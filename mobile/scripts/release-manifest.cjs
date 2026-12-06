const fs=require('node:fs');const crypto=require('node:crypto');
const version=process.env.SF_RELEASE_VERSION,code=Number(process.env.SF_RELEASE_CODE),tag=process.env.SF_RELEASE_TAG;
if(process.env.SF_PRODUCTION!=='1'||!/^\d+\.\d+\.\d+$/.test(version??'')||!Number.isSafeInteger(code)||code<1||tag!=='v'+version+'-'+code)throw Error('Invalid production manifest');
const filename='Swart-Flame-'+version+'.apk';
const sha256=crypto.createHash('sha256').update(fs.readFileSync('dist/'+filename)).digest('hex');
fs.writeFileSync('dist/update.json',JSON.stringify({packageId:'com.swartflame.app',version,versionCode:code,apkUrl:'https://github.com/mcdimasik31/swart-flame-app/releases/download/'+tag+'/'+filename,sha256,notes:'Обновление Swart Flame. Подробности на странице релиза.'},null,2)+'\n');
