export type UpdateManifest={packageId:string;version:string;versionCode:number;apkUrl:string;sha256:string;notes:string};
export const productionId='com.swartflame.app';
export const manifestUrl='https://github.com/mcdimasik31/swart-flame-app/releases/latest/download/update.json';
export function parseUpdate(value:unknown,packageId:string,current:number):UpdateManifest|null{
 if(packageId!==productionId||!value||typeof value!=='object')return null;
 const v=value as Record<string,unknown>;
 if(v.packageId!==productionId||typeof v.version!=='string'||!/^\d+\.\d+\.\d+$/.test(v.version)||typeof v.versionCode!=='number'||!Number.isSafeInteger(v.versionCode)||v.versionCode<=current||v.versionCode>2147483647||typeof v.sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.sha256)||typeof v.apkUrl!=='string'||typeof v.notes!=='string'||v.notes.length>4000)return null;
 const expected='https://github.com/mcdimasik31/swart-flame-app/releases/download/v'+v.version+'-'+v.versionCode+'/Swart-Flame-'+v.version+'.apk';
 if(v.apkUrl!==expected)return null;
 return {packageId:productionId,version:v.version,versionCode:v.versionCode,apkUrl:v.apkUrl,sha256:v.sha256,notes:v.notes};
}
