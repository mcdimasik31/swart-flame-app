// Validate only the selected build profile; never print credentials.
function verify(env,config){
 const production=env.SF_PRODUCTION==='1';
 const expected=production?'com.swartflame.app':'com.swartflame.app.debug';
 if(config.android.package!==expected)throw Error('Incorrect Android package for build profile');
 if(!production){
  if(config.android.googleServicesFile||config.extra.eas.projectId)throw Error('Production push configuration leaked into preview');
  return;
 }
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(config.extra.eas.projectId))throw Error('Missing or invalid production Expo Project ID');
 let firebase;
 try{firebase=JSON.parse(env.SF_GOOGLE_SERVICES_JSON||'');}catch{throw Error('Missing or invalid production Firebase JSON');}
 if(!firebase?.project_info?.project_id||!firebase?.project_info?.project_number)throw Error('Invalid Firebase project metadata');
 const matches=Array.isArray(firebase.client)?firebase.client.filter(c=>c?.client_info?.android_client_info?.package_name===expected):[];
 if(matches.length!==1||!matches[0]?.client_info?.mobilesdk_app_id||!matches[0]?.api_key?.some(k=>k?.current_key))throw Error('Firebase JSON must contain exactly one complete production Android client');
 if(config.android.googleServicesFile!=='./google-services.json')throw Error('Production Firebase file not configured');
}
if(require.main===module){
 verify(process.env,require('../app.config.js')({config:{}}));
 console.log(process.env.SF_PRODUCTION==='1'?'Production push configuration OK':'Preview isolated from production Firebase');
}
module.exports={verify};
