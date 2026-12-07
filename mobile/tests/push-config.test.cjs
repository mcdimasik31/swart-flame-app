const test=require('node:test');
const assert=require('node:assert/strict');
const {verify}=require('../scripts/check-push-config.cjs');
const config=require('../app.config.js');
const firebase=JSON.stringify({project_info:{project_id:'test',project_number:'123'},client:[{client_info:{android_client_info:{package_name:'com.swartflame.app'},mobilesdk_app_id:'test'},api_key:[{current_key:'test'}]}]});
const production={SF_PRODUCTION:'1',SF_EXPO_PROJECT_ID:'09db344c-257d-44ad-aafa-3e6510893e74',SF_GOOGLE_SERVICES_JSON:firebase};
function withEnv(env,fn){
 const saved=Object.fromEntries(Object.keys(production).map(k=>[k,process.env[k]]));
 try{for(const k of Object.keys(production))delete process.env[k];Object.assign(process.env,env);return fn(config({config:{}}));}
 finally{for(const k of Object.keys(saved)){if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];}}
}
test('preview never includes production Firebase or Expo ID even if supplied',()=>withEnv({...production,SF_PRODUCTION:'0'},c=>{assert.equal(c.android.package,'com.swartflame.app.debug');assert.equal(c.android.googleServicesFile,undefined);assert.equal(c.extra.eas.projectId,'');verify({...production,SF_PRODUCTION:'0'},c);}));
test('production uses matching Firebase and Expo ID',()=>withEnv(production,c=>{assert.equal(c.android.googleServicesFile,'./google-services.json');verify(production,c);}));
test('production rejects mismatched Firebase package and missing credentials early',()=>withEnv(production,c=>{assert.throws(()=>verify({...production,SF_GOOGLE_SERVICES_JSON:firebase.replace('com.swartflame.app','com.swartflame.app.debug')},c),/production Android client/);assert.throws(()=>verify({...production,SF_GOOGLE_SERVICES_JSON:''},c),/Firebase JSON/);}));
