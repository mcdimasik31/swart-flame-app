const fs=require('node:fs');
function normalizeFingerprint(value){
 const normalized=String(value??'').trim().replace(/:/g,'').toLowerCase();
 if(!/^[a-f0-9]{64}$/.test(normalized))throw Error('Missing or invalid pinned release certificate SHA-256');
 return normalized;
}
function verifyRelease(expected,signature,badging,config){
 const pinned=normalizeFingerprint(expected);
 const signers=[...signature.matchAll(/^Signer #\d+ certificate SHA-256 digest:\s*([a-fA-F0-9:]+)\s*$/gm)].map(m=>normalizeFingerprint(m[1]));
 if(signers.length!==1||signers[0]!==pinned)throw Error('Release signer does not match the pinned certificate');
 const pkg=badging.match(/^package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'/m);
 if(!pkg||pkg[1]!=='com.swartflame.app'||pkg[1]!==config.android.package||pkg[2]!==String(config.android.versionCode)||pkg[3]!==config.version)throw Error('APK package or version differs from release configuration');
}
if(require.main===module){
 if(process.env.SF_PRODUCTION!=='1')throw Error('Production check required');
 const expected=process.env.SF_RELEASE_CERT_SHA256;
 if(process.argv[2]==='--fingerprint-only'){normalizeFingerprint(expected);console.log('Pinned release fingerprint format OK');}
 else {verifyRelease(expected,fs.readFileSync(process.argv[2],'utf8'),fs.readFileSync(process.argv[3],'utf8'),require('../app.config.js')({config:{}}));console.log('APK package, version and pinned signer verified');}
}
module.exports={normalizeFingerprint,verifyRelease};
