// Read-only preflight. Never print keys, response bodies, or personal data.
const base=(process.env.SF_SUPABASE_URL||'').trim();
const key=(process.env.SF_SUPABASE_PUBLISHABLE_KEY||'').trim();
async function main(){
 if(!base&&!key){console.log('Supabase: not configured; local preview only.');return;}
 if(!base||!key)throw Error('Both SF_SUPABASE_URL and SF_SUPABASE_PUBLISHABLE_KEY are required.');
 const u=new URL(base);
 if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||u.username||u.password||u.search||u.hash||u.pathname!=='/'||u.port)throw Error('Invalid hosted Supabase project URL.');
 if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Use a publishable key, not a server secret.');
 const get=path=>fetch(new URL(path,u),{headers:{apikey:key},redirect:'error',signal:AbortSignal.timeout(15000)});
 const auth=await get('/auth/v1/settings');
 if(!auth.ok)throw Error('Auth settings HTTP '+auth.status);
 console.log('Supabase Auth endpoint: OK.');
 const feed=await get('/rest/v1/sf_max_posts?select=id&limit=1');
 if(!feed.ok||!Array.isArray(await feed.json()))throw Error('Public feed unavailable (HTTP '+feed.status+'). Check SQL migration and Data API.');
 console.log('Public MAX feed: OK.');
 const profiles=await get('/rest/v1/sf_profiles?select=id&limit=1');
 if(![401,403].includes(profiles.status))throw Error('Anonymous profile access must be denied (HTTP '+profiles.status+'). Check database grants.');
 console.log('Anonymous access to private profiles: denied as expected.');
}
main().catch(e=>{console.error('Supabase preflight failed:',e instanceof Error && !/fetch failed|Invalid URL/i.test(e.message)?e.message:'Connection or URL error');process.exitCode=1;});
