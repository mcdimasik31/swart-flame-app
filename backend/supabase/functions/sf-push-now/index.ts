// Deploy with webhook secret authentication; never invoke from a mobile client.
const json=(status:number,result:Record<string,unknown>)=>new Response(JSON.stringify(result),{status,headers:{'Content-Type':'application/json'}});
async function equalSecret(a:string,b:string){
 const enc=new TextEncoder();const [x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode(b))]);
 const aa=new Uint8Array(x),bb=new Uint8Array(y);let diff=0;for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];return diff===0;
}
Deno.serve(async(req)=>{
 if(req.method!=='POST')return json(405,{ok:false});
 const expected=Deno.env.get('SF_PUSH_WEBHOOK_SECRET')??'';
 if(expected.length<32||!await equalSecret(req.headers.get('x-sf-webhook-secret')??'',expected))return json(403,{ok:false});
 const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),expo=Deno.env.get('SF_EXPO_ACCESS_TOKEN');
 if(!base||!service)return json(503,{ok:false});
 const db=async(name:string,body:Record<string,unknown>)=>{
  const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Database request failed');return await r.json();
 };
 try{
  const raw=await req.text();if(raw.length>65536)return json(413,{ok:false});const p=JSON.parse(raw);
  if(p.type!=='INSERT'||p.schema!=='public'||p.table!=='sf_notices'||typeof p.record?.id!=='string'||!/^[a-f0-9-]{36}$/.test(p.record.id))return json(400,{ok:false});
  const id=p.record.id,lease=crypto.randomUUID();
  const n=await db('sf_push_claim',{p_id:id,p_lease:lease});
  if(!n)return json(200,{ok:true,skipped:true});
  const finish=async(state:string,ticket:string|null)=>{const ok=await db('sf_push_finish',{p_id:id,p_lease:lease,p_state:state,p_ticket:ticket,p_token:state==='sent'?n.device_token:null});if(!ok)throw Error('Lease expired');};
  if(!n.device_token){await finish('failed',null);return json(200,{ok:true,device:false});}
  const published=typeof n.public_post_title==='string'&&n.public_post_title.length>0;
  const image=published&&typeof n.public_post_image==='string'&&/^https:\/\//i.test(n.public_post_image)&&n.public_post_image.length<=1000?n.public_post_image:null;
  const body={to:n.device_token,title:published?n.public_post_title.slice(0,100):'Swart Flame',body:published?String(n.public_post_body||'').slice(0,160):'У вас новое уведомление в приложении.',channelId:n.sound_version===2?'sf_v2_'+n.kind:n.kind,sound:'default',data:{notificationId:id},priority:'high',ttl:1800,...(image?{richContent:{image}}:{})};
  const r=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{'Content-Type':'application/json',...(expo?{Authorization:'Bearer '+expo}:{})},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Provider request failed');const ticket=(await r.json()).data;
  if(ticket?.status==='ok'&&ticket.id)await finish('sent',ticket.id);
  else if(ticket?.status==='error')await finish('failed',null);
  else throw Error('Unknown provider result');
  return json(200,{ok:true});
 }catch{return json(502,{ok:false});}
});
