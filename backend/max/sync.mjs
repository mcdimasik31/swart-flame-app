import {pathToFileURL} from 'node:url';
export function safePublicUrl(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&['max.ru','www.max.ru'].includes(u.hostname)?u.href:null;}catch{return null;}
}
export function normalizePosts(messages,channelUrl){
 if(!Array.isArray(messages))throw Error('Unexpected MAX response');
 const fallback=safePublicUrl(channelUrl);
 if(!fallback)throw Error('Public MAX channel URL is required');
 const posts=new Map();
 for(const m of messages){
  if(m?.recipient?.chat_type!=='channel')throw Error('Not a channel feed');
  const id=m.body?.mid;
  if(typeof id!=='string'||!id||id.length>240)continue;
  const stamp=Number(m.timestamp);
  if(!Number.isFinite(stamp)||stamp<=0)continue;
  const date=new Date(stamp);
  if(Number.isNaN(date.getTime()))continue;
  const body=typeof m.body?.text==='string'?m.body.text.trim().slice(0,50000):'';
  if(!body&&!m.body?.attachments?.length)continue;
  posts.set(id,{id,body:body||'Публикация с вложением — откройте канал MAX.',published_at:date.toISOString(),url:safePublicUrl(m.url)||fallback});
 }
 return [...posts.values()].sort((a,b)=>b.published_at.localeCompare(a.published_at)).slice(0,100);
}
async function request(url,options){
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(20000),redirect:'error'});
 if(!r.ok)throw Error('HTTP '+r.status+' from '+new URL(url).hostname);
 return r;
}
async function main(){
 const {SF_MAX_BOT_TOKEN:token,SF_MAX_CHAT_ID:chat,SF_MAX_CHANNEL_URL:channel,SF_SUPABASE_URL:base,SF_SUPABASE_SERVICE_ROLE_KEY:service}=process.env;
 if(!token||!chat||!channel||!base||!service)throw Error('MAX or Supabase configuration missing');
 if(!/^-?\d+$/.test(chat)||!safePublicUrl(channel))throw Error('Invalid public channel configuration');
 const u=new URL(base);
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Invalid server URL');
 // TLS validation remains enabled. Set NODE_EXTRA_CA_CERTS before launching Node if required.
 const url=new URL('https://platform-api2.max.ru/messages');
 url.searchParams.set('chat_id',chat);url.searchParams.set('count','100');
 const response=await request(url,{headers:{Authorization:token}});
 const data=await response.json();
 const posts=normalizePosts(data.messages,channel);
 await request(new URL('/rest/v1/rpc/sf_replace_max_posts',u),{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({posts})});
 console.log('Published '+posts.length+' public MAX posts.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)main().catch(e=>{console.error(e.message);process.exitCode=1;});
