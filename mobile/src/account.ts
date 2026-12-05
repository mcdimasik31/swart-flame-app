import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import {z} from 'zod';
import {safeHttps} from './catalogSchema';
const extra=Constants.expoConfig?.extra;
const base=String(extra?.supabaseUrl??'').replace(/\/+$/,'');
const key=String(extra?.supabaseKey??'');
export const accountConfigured=safeHttps(base)&&!!key;
const storage='sf.refresh.v1';
const profileSchema=z.object({id:z.string().uuid(),display_name:z.string(),role:z.enum(['citizen','creator'])});
export type Profile=z.infer<typeof profileSchema>;
const sessionSchema=z.object({access_token:z.string().min(1),refresh_token:z.string().min(1)});
type Session=z.infer<typeof sessionSchema>;
let session:Session|null=null;
let refreshJob:Promise<Session|null>|null=null;
let epoch=0;
class ApiError extends Error{constructor(public status:number){super('API '+status);}}
async function api(path:string,options:RequestInit={},token?:string):Promise<unknown>{
 if(!accountConfigured)throw new Error('Сервис аккаунтов ещё не подключён.');
 const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),12000);
 try{
 const response=await fetch(base+path,{...options,signal:ctrl.signal,redirect:'error',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...options.headers}});
 if(!response.ok)throw new ApiError(response.status);
 if(response.status===204)return null;
 const text=await response.text();return text?JSON.parse(text):null;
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
export function friendlyError(e:unknown){
 if(e instanceof ApiError){if(e.status===429)return 'Слишком много попыток. Попробуйте позже.';if(e.status===400||e.status===401)return 'Проверьте данные для входа и подтверждение почты.';if(e.status===403)return 'Доступ запрещён.';}
 return 'Не удалось выполнить запрос. Проверьте подключение и повторите.';
}

export function normalizePhone(value:string){
 const p=value.trim().replace(/[\s()-]/g,'');
 return /^\+[1-9]\d{7,14}$/.test(p)?p:null;
}
export async function readAccountPhone(){
 const data=z.object({phone:z.string().nullable().optional(),phone_confirmed_at:z.string().nullable().optional(),user_metadata:z.object({registration_phone:z.string().optional()}).optional()}).parse(await authorized('/auth/v1/user'));
 return {phone:data.phone_confirmed_at?data.phone??'':'',pending:data.user_metadata?.registration_phone??''};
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
