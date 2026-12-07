import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
export function shouldEmail(n,now=Date.now()){
 return !!n.email&&!n.email_sent_at&&!n.acknowledged_at&&(n.push_state==='failed'||now-Date.parse(n.created_at)>=30*60*1000)&&(!n.email_attempt_at||now-Date.parse(n.email_attempt_at)>=15*60*1000);
}
export function pushPayload(n){
 const publicPost=typeof n.public_post_title==='string'&&n.public_post_title.length>0;
 const image=publicPost&&typeof n.public_post_image==='string'&&/^https:\/\//i.test(n.public_post_image)&&n.public_post_image.length<=1000?n.public_post_image:null;
 return {to:n.device_token,title:publicPost?n.public_post_title.slice(0,100):'Swart Flame',body:publicPost?String(n.public_post_body||'').slice(0,160):'У вас новое уведомление в приложении.',channelId:n.sound_version===2?'sf_v2_'+n.kind:n.kind,sound:'default',data:{notificationId:n.id},priority:'high',ttl:1800,...(image?{richContent:{image}}:{})};
}
async function main(){
 const {SF_SUPABASE_URL:base,SF_SUPABASE_SERVICE_ROLE_KEY:service,SF_EXPO_ACCESS_TOKEN:expoToken,SF_RESEND_API_KEY:emailKey,SF_EMAIL_FROM:from}=process.env;
 if(!base||!service)throw Error('Missing backend configuration');
 const u=new URL(base);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Invalid backend URL');
 const request=async(url,opts={})=>{
  const r=await fetch(url,{...opts,redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('HTTP '+r.status+' from '+new URL(url).hostname);
  const t=await r.text();return t?JSON.parse(t):null;
 };
 const db=(path,body,method='POST')=>request(new URL('/rest/v1/'+path,u),{method,headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const patch=(id,data)=>db('sf_notices?id=eq.'+encodeURIComponent(id),data,'PATCH');
 const expo=(path,body)=>request('https://exp.host/--/api/v2/push/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(expoToken?{Authorization:'Bearer '+expoToken}:{})},body:JSON.stringify(body)});
 let v3=true;
 try{await db('rpc/sf_materialize_due_campaigns',{});}catch(e){if(!String(e).includes('HTTP 404'))throw e;v3=false;}
 const batch=async()=>{if(v3){try{return await db('rpc/sf_delivery_batch_v3',{p_limit:100});}catch(e){if(!String(e).includes('HTTP 404'))throw e;v3=false;}}try{return await db('rpc/sf_delivery_batch_v2',{p_limit:100});}catch(e){if(!String(e).includes('HTTP 404'))throw e;return db('rpc/sf_delivery_batch',{p_limit:100});}};
 const rows=await batch();
 let errors=0;
 for(const n of rows){
  try{
   if(n.push_state==='queued'){
    const lease=randomUUID();let claimed=null,leaseSupported=true;
    try{claimed=await db('rpc/sf_push_claim',{p_id:n.id,p_lease:lease});}catch(e){if(!String(e).includes('HTTP 404'))throw e;leaseSupported=false;}
    if(leaseSupported&&!claimed)continue;
    if(claimed)Object.assign(n,claimed);
    const finish=async(state,ticket=null)=>{if(leaseSupported){const ok=await db('rpc/sf_push_finish',{p_id:n.id,p_lease:lease,p_state:state,p_ticket:ticket,p_token:state==='sent'?n.device_token:null});if(!ok)throw Error('Push lease no longer owned');}else await patch(n.id,state==='sent'?{push_state:'sent',push_ticket:ticket,push_token:n.device_token,push_at:new Date().toISOString()}:{push_state:'failed'});n.push_state=state;};
    if(!n.device_token){await finish('failed');}
    else{
     const ticket=(await expo('send',pushPayload(n))).data;
     if(ticket?.status==='ok'&&ticket.id){await finish('sent',ticket.id);}
     else if(ticket?.status==='error'){await finish('failed');}
     else throw Error('Unexpected push response');
    }
   }else if(n.push_ticket&&Date.now()-Date.parse(n.push_at)>15*60*1000){
    const r=(await expo('getReceipts',{ids:[n.push_ticket]})).data?.[n.push_ticket];
    if(r?.status==='error'){await patch(n.id,{push_state:'failed',push_ticket:null});n.push_state='failed';}
    else if(r?.status==='ok')await patch(n.id,{push_ticket:null,...(v3?{provider_accepted_at:new Date().toISOString()}:{})});
    else if(Date.now()-Date.parse(n.push_at)>24*60*60*1000)await patch(n.id,{push_ticket:null});
   }
   if(emailKey&&from&&shouldEmail(n)){
    // Re-read consent, current acknowledgment and pending state before email.
    const current=(await batch()).find(x=>x.id===n.id);
    if(!current||!shouldEmail(current))continue;
    await patch(n.id,{email_attempt_at:new Date().toISOString()});
    // A generic message avoids exposing personal notification content in email.
    await request('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+emailKey,'Content-Type':'application/json','Idempotency-Key':'sf-notice-'+n.id},body:JSON.stringify({from,to:[current.email],subject:'Новое уведомление Swart Flame',text:'У вас новое уведомление. Откройте приложение Swart Flame и перейдите в раздел «Уведомления». Управление резервной доставкой доступно в приложении.'})});
    await patch(n.id,{email_sent_at:new Date().toISOString()});
   }
  }catch(e){errors++;console.error('Delivery error: '+(e instanceof Error?e.message:'Unknown error'));}
 }
 console.log('Processed '+rows.length+' notices; errors '+errors);
 if(errors)process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)main().catch(e=>{console.error(e.message);process.exitCode=1;});
