import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import {z} from 'zod';
import {safeHttps} from './catalogSchema';
import {ApiError,ConnectionError,parseApiError,friendlyError} from './authErrors';
import {normalizePhone} from './phone';
export {friendlyError,normalizePhone};
const extra=Constants.expoConfig?.extra;
const base=String(extra?.supabaseUrl??'').trim().replace(/\/+$/,'');
const key=String(extra?.supabaseKey??'').trim();
export const accountConfigured=safeHttps(base)&&!!key;
const storage='sf.refresh.v1';
const profileSchema=z.object({id:z.string().uuid(),display_name:z.string(),role:z.enum(['citizen','creator'])});
export type Profile=z.infer<typeof profileSchema>;
const sessionSchema=z.object({access_token:z.string().min(1),refresh_token:z.string().min(1)});
type Session=z.infer<typeof sessionSchema>;
let session:Session|null=null;
let refreshJob:Promise<Session|null>|null=null;
let epoch=0;
async function api(path:string,options:RequestInit={},token?:string):Promise<unknown>{
 if(!accountConfigured)throw new Error('Сервис аккаунтов ещё не подключён.');
 const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),25000);
 try{
 let response:Response;
 try{response=await fetch(base+path,{...options,signal:ctrl.signal,redirect:'error',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...options.headers}});}
 catch{throw new ConnectionError(ctrl.signal.aborted?'timeout':'network');}
 if(response.status===204)return null;
 const text=await response.text();
 let data:unknown=null;
 if(text){try{data=JSON.parse(text);}catch{if(response.ok)throw new Error('Invalid API response');}}
 if(!response.ok)throw parseApiError(response.status,data,path.split('?')[0].split('/').pop()??'');
 return data;
 }finally{clearTimeout(timeout);}
}
async function remember(s:Session,expected:number){if(epoch!==expected)throw new Error('Сессия изменена');await SecureStore.setItemAsync(storage,s.refresh_token);if(epoch!==expected){await SecureStore.deleteItemAsync(storage);throw new Error('Сессия изменена');}session=s;return s;}
async function refreshSession():Promise<Session|null>{
 if(refreshJob)return refreshJob;
 const expected=epoch;
 refreshJob=(async()=>{
  const refreshToken=await SecureStore.getItemAsync(storage);
  if(!refreshToken||epoch!==expected)return null;
  try{return await remember(sessionSchema.parse(await api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:refreshToken})})),expected);}
  catch(e){if(epoch===expected&&(e instanceof ApiError&&(e.status===400||e.status===401||e.status===403))){session=null;await SecureStore.deleteItemAsync(storage);return null;}throw e;}
 })();
 try{return await refreshJob;}finally{refreshJob=null;}
}
export async function authorized(path:string,options:RequestInit={}){
 let s=session??await refreshSession();if(!s)throw new Error('Войдите в аккаунт.');
 try{return await api(path,options,s.access_token);}catch(e){if(!(e instanceof ApiError)||e.status!==401)throw e;s=await refreshSession();if(!s)throw new Error('Войдите повторно.');return api(path,options,s.access_token);}
}
async function getProfile():Promise<Profile>{
 const data=await authorized('/rest/v1/sf_profiles?select=id,display_name,role');
 return z.array(profileSchema).length(1).parse(data)[0];
}
export async function restoreProfile():Promise<Profile|null>{
 if(!accountConfigured)return null;
 const s=await refreshSession();return s?getProfile():null;
}
export async function register(email:string,password:string,name:string,phone:string){
 // Server assigns citizen role. No role is accepted from registration form.
 await api('/auth/v1/signup',{method:'POST',body:JSON.stringify({email,password,data:{display_name:name,registration_phone:phone}})});
}
export async function login(email:string,password:string):Promise<Profile>{
 const expected=++epoch;
 const s=sessionSchema.parse(await api('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})}));
 await remember(s,expected);return getProfile();
}
export async function logout(){
 try{await authorized('/rest/v1/rpc/sf_remove_device',{method:'POST',body:JSON.stringify({p_token:await SecureStore.getItemAsync('sf.push.token')??''})});}catch{}
 await SecureStore.deleteItemAsync('sf.push.token').catch(()=>{});
 const s=session;epoch++;session=null;
 await SecureStore.deleteItemAsync(storage);
 if(s)await api('/auth/v1/logout',{method:'POST'},s.access_token).catch(()=>{});
}
const quoteSchema=z.object({name:z.string(),original_kopecks:z.number().int().nonnegative(),final_kopecks:z.number().int().nonnegative(),discount_percent:z.literal(10)});
export async function quoteProduct(id:string){
 return z.array(quoteSchema).length(1).parse(await authorized('/rest/v1/rpc/sf_quote',{method:'POST',body:JSON.stringify({product_id:id})}))[0];
}
const postSchema=z.object({id:z.string(),body:z.string(),published_at:z.string(),url:z.string().nullable()});
export type MaxPost=z.infer<typeof postSchema>;
export async function readMaxPosts():Promise<MaxPost[]>{
 if(!accountConfigured)return [];
 return z.array(postSchema).parse(await api('/rest/v1/sf_max_posts?select=id,body,published_at,url&order=published_at.desc&limit=50'));
}
export async function readAccountPhone(){
 const data=z.object({phone:z.string().nullable().optional(),phone_confirmed_at:z.string().nullable().optional(),user_metadata:z.object({registration_phone:z.string().optional()}).optional()}).parse(await authorized('/auth/v1/user'));
 return {phone:data.phone_confirmed_at&&data.phone?('+'+data.phone.replace(/^\+/,'')):'',pending:data.user_metadata?.registration_phone??''};
}
export async function requestPhoneCode(phone:string){
 if(!normalizePhone(phone))throw new Error('Некорректный номер');
 await authorized('/auth/v1/user',{method:'PUT',body:JSON.stringify({phone})});
}
export async function confirmPhoneCode(phone:string,code:string){
 const expected=epoch;
 const result=await api('/auth/v1/verify',{method:'POST',body:JSON.stringify({phone,token:code,type:'phone_change'})},session?.access_token);
 const parsed=sessionSchema.safeParse(result);
 if(parsed.success)await remember(parsed.data,expected);
 return readAccountPhone();
}

export async function readBannerImages():Promise<{id:string;url:string}[]>{
 if(!accountConfigured)return [];
 const rows=z.array(z.object({name:z.string(),revision:z.string()})).max(50).parse(await api('/rest/v1/rpc/sf_list_banners',{method:'POST',body:'{}'}));
 return rows.map(r=>({id:r.name+':'+r.revision,url:base+'/storage/v1/object/public/sf-banners/'+encodeURIComponent(r.name)+'?v='+encodeURIComponent(r.revision)}));
}
const visitSchema=z.object({today:z.string(),month:z.string(),days:z.number().int().min(28).max(31),visited:z.array(z.number().int().min(1).max(31)),reward:z.string().nullable(),eligible:z.boolean(),previous:z.object({month:z.string(),reward:z.string().nullable(),eligible:z.boolean()})});
export type VisitMonth=z.infer<typeof visitSchema>;
export async function recordVisit():Promise<VisitMonth>{
 return visitSchema.parse(await authorized('/rest/v1/rpc/sf_record_visit',{method:'POST',body:'{}'}));
}
