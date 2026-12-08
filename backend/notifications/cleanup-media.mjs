import {pathToFileURL} from 'node:url';
export function validPath(path){return typeof path==='string'&&/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|webp|mp4|m4a)$/.test(path);}
async function main(){
 const {SF_SUPABASE_URL:base,SF_SUPABASE_SERVICE_ROLE_KEY:service}=process.env;
 if(!base||!service)throw Error('Missing backend configuration');
 const u=new URL(base);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Invalid backend URL');
 const headers={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
 const request=async(path,method,body)=>{const r=await fetch(new URL(path,u),{method,headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('HTTP '+r.status);const t=await r.text();return t?JSON.parse(t):null;};
 let rows;try{rows=await request('/rest/v1/rpc/sf_chat_cleanup_claim','POST',{});}catch(e){if(e.message==='HTTP 404'){console.log('Cleanup migration not enabled');return;}throw e;}
 if(!Array.isArray(rows)||rows.some(r=>!validPath(r.path)||!/^[a-f0-9-]{36}$/.test(r.id)))throw Error('Invalid cleanup response');
 if(rows.length)await request('/storage/v1/object/sf-chat-private','DELETE',{prefixes:rows.map(r=>r.path)});
 let removed=0;for(const row of rows)if(await request('/rest/v1/rpc/sf_chat_cleanup_finish','POST',{p_id:row.id}))removed++;
 console.log('Unused private media reservations removed: '+removed+' / '+rows.length);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)main().catch(e=>{console.error(e.message);process.exitCode=1;});
