import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import {z} from 'zod';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {fetch as expoFetch} from 'expo/fetch';
import {safeHttps} from './catalogSchema';
import {ApiError,ConnectionError,parseApiError,friendlyError} from './authErrors';
export {friendlyError};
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
 try{response=await (path.startsWith('/storage/v1/')?expoFetch:fetch)(base+path,{...options,signal:ctrl.signal,redirect:'error',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...options.headers}});}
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
export async function register(email:string,password:string,name:string){
 // Server assigns citizen role. No role is accepted from registration form.
 await api('/auth/v1/signup',{method:'POST',body:JSON.stringify({email,password,data:{display_name:name}})});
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
export async function readBannerImages():Promise<{id:string;url:string;name:string}[]>{
 if(!accountConfigured)return [];
 const rows=z.array(z.object({name:z.string(),revision:z.string()})).max(50).parse(await api('/rest/v1/rpc/sf_list_banners',{method:'POST',body:'{}'}));
 return rows.map(r=>({id:r.name+':'+r.revision,name:r.name,url:base+'/storage/v1/object/public/sf-banners/'+encodeURIComponent(r.name)+'?v='+encodeURIComponent(r.revision)}));
}
const visitSchema=z.object({today:z.string(),month:z.string(),days:z.number().int().min(28).max(31),visited:z.array(z.number().int().min(1).max(31)),reward:z.string().nullable(),eligible:z.boolean(),previous:z.object({month:z.string(),reward:z.string().nullable(),eligible:z.boolean()})});
export type VisitMonth=z.infer<typeof visitSchema>;
export async function recordVisit():Promise<VisitMonth>{
 return visitSchema.parse(await authorized('/rest/v1/rpc/sf_record_visit',{method:'POST',body:'{}'}));
}

export async function resendConfirmation(email:string){
 await api('/auth/v1/resend',{method:'POST',body:JSON.stringify({type:'signup',email})});
}

const studioPostSchema=z.object({id:z.string().uuid(),kind:z.enum(['news','promotion','giveaway','tournament','event','book']),title:z.string(),body:z.string(),image:z.string(),published_at:z.string(),pinned:z.boolean().default(false),event_at:z.string().nullable().default(null),story_until:z.string().nullable().default(null)});
export type StudioPost=z.infer<typeof studioPostSchema>;
export async function readStudioPosts():Promise<StudioPost[]>{
 if(!accountConfigured)return [];
 try{return z.array(studioPostSchema).parse(await api('/rest/v1/sf_studio_posts?select=id,kind,title,body,image,published_at,pinned,event_at,story_until&order=pinned.desc,published_at.desc&limit=100'));}catch(e){if(!(e instanceof ApiError)||e.status!==400)throw e;return z.array(studioPostSchema).parse(await api('/rest/v1/sf_studio_posts?select=id,kind,title,body,image,published_at&order=published_at.desc&limit=100'));}
}
const detailsSchema=z.object({avatar:z.enum(['flame','shield','star','crown','book','music']),created_at:z.string(),visits:z.number().int().nonnegative(),email_verified:z.boolean()});
export type ProfileDetails=z.infer<typeof detailsSchema>;
export async function readProfileDetails(){return detailsSchema.parse(await authorized('/rest/v1/rpc/sf_profile_details',{method:'POST',body:'{}'}));}
export async function setAvatar(avatar:ProfileDetails['avatar']){await authorized('/rest/v1/rpc/sf_set_avatar',{method:'POST',body:JSON.stringify({p_avatar:avatar})});}
async function studioRpc(name:string,data:Record<string,unknown>={}){return authorized('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(data)});}
export async function studioOverview(){return z.object({users:z.number(),posts:z.number(),banners:z.number(),visits_today:z.number(),reward:z.string().nullable()}).parse(await studioRpc('sf_studio_overview'));}
export async function saveStudioPost(id:string|null,kind:StudioPost['kind'],title:string,body:string,image:string){return studioRpc('sf_studio_save_post',{p_id:id,p_kind:kind,p_title:title,p_body:body,p_image:image});}
export async function deleteStudioPost(id:string){await studioRpc('sf_studio_delete_post',{p_id:id});}
export async function saveReward(month:string,reward:string){await studioRpc('sf_studio_reward',{p_month:month,p_reward:reward});}
export async function studioNotify(audience:'self'|'all',kind:string,title:string,body:string){return z.number().parse(await studioRpc('sf_studio_notify',{p_audience:audience,p_kind:kind,p_title:title,p_body:body}));}
export async function uploadBanner(name:string,mime:string,bytes:ArrayBuffer){
 if(!/^[a-zA-Z0-9_-]{1,90}\.(jpg|jpeg|png|webp)$/.test(name)||bytes.byteLength<1||bytes.byteLength>6*1024*1024)throw new Error('Invalid banner');
 await authorized('/storage/v1/object/sf-banners/'+encodeURIComponent(name),{method:'POST',headers:{'Content-Type':mime,'x-upsert':'false'},body:bytes});
}
export async function deleteBanner(name:string){if(!name||name.includes('/'))throw new Error('Invalid banner name');await authorized('/storage/v1/object/sf-banners',{method:'DELETE',body:JSON.stringify({prefixes:[name]})});}

export async function allStudioPosts(){return z.array(studioPostSchema).parse(await studioRpc('sf_studio_posts_all'));}
export async function saveStudioPostV2(id:string|null,kind:StudioPost['kind'],title:string,body:string,image:string,publish:string|null,pinned:boolean,event:string|null,story:boolean){return studioRpc('sf_studio_save_post_v2',{p_id:id,p_kind:kind,p_title:title,p_body:body,p_image:image,p_publish_at:publish,p_pinned:pinned,p_event_at:event,p_story:story});}
const metricsSchema=z.object({post_id:z.string().uuid(),likes:z.number().int().nonnegative(),views:z.number().int().nonnegative(),liked:z.boolean()});
export type FeedMetric=z.infer<typeof metricsSchema>;
export async function feedMetrics(signedIn:boolean){return z.array(metricsSchema).parse(await (signedIn?studioRpc('sf_feed_metrics'):api('/rest/v1/rpc/sf_feed_metrics',{method:'POST',body:'{}'})));}
export async function interactPost(id:string,liked:boolean|null,view:boolean){return metricsSchema.parse(await studioRpc('sf_post_interact',{p_post:id,p_liked:liked,p_view:view}));}
const studioCatalogSchema=z.object({id:z.string().uuid(),section:z.enum(['books','tracks','merch','treasure','tournament','game','events']),title:z.string(),body:z.string(),image:z.string(),read_url:z.string(),buy_url:z.string(),audio:z.string(),updated_at:z.string()});
export type StudioItem=z.infer<typeof studioCatalogSchema>;
export async function readStudioCatalog(){if(!accountConfigured)return [];return z.array(studioCatalogSchema).parse(await api('/rest/v1/sf_studio_catalog?select=id,section,title,body,image,read_url,buy_url,audio,updated_at&order=updated_at.desc&limit=1000'));}
export async function saveCatalogItem(id:string|null,item:Omit<StudioItem,'id'|'updated_at'>){return studioRpc('sf_catalog_save',{p_id:id,p_section:item.section,p_title:item.title,p_body:item.body,p_image:item.image,p_read:item.read_url,p_buy:item.buy_url,p_audio:item.audio});}
export async function deleteCatalogItem(id:string){await studioRpc('sf_catalog_delete',{p_id:id});}
export async function studioUsers(query:string){return z.array(z.object({id:z.string().uuid(),display_name:z.string(),role:z.enum(['citizen','creator']),created_at:z.string(),visits:z.number()})).parse(await studioRpc('sf_studio_users',{p_query:query}));}
export async function studioAudit(){return z.array(z.object({id:z.string(),action:z.string(),target:z.string(),created_at:z.string()})).parse(await studioRpc('sf_studio_audit_list'));}

export async function requestPasswordRecovery(email:string){
 await api('/auth/v1/recover',{method:'POST',body:JSON.stringify({email})});
}
export async function recoverPassword(email:string,code:string,password:string){
 if(!/^\d{6,10}$/.test(code)||password.length<8)throw new Error('Invalid recovery data');
 // The temporary recovery session never replaces the existing app session.
 const temporary=sessionSchema.parse(await api('/auth/v1/verify',{method:'POST',body:JSON.stringify({email,token:code,type:'recovery'})}));
 try{await api('/auth/v1/user',{method:'PUT',body:JSON.stringify({password})},temporary.access_token);}
 finally{await api('/auth/v1/logout?scope=local',{method:'POST'},temporary.access_token).catch(()=>{});}
}
const publicCache=z.object({posts:z.array(studioPostSchema).max(100).optional(),max:z.array(postSchema).max(50).optional(),catalog:z.array(studioCatalogSchema).max(1000).optional(),banners:z.array(z.object({id:z.string(),name:z.string(),url:z.string().refine(safeHttps)})).max(50).optional()});
export type PublicCache=z.infer<typeof publicCache>;
const publicCacheKey='sf.public.v2:'+base;
export async function readPublicCache():Promise<PublicCache>{
 if(!accountConfigured)return {};
 try{const s=await AsyncStorage.getItem(publicCacheKey);if(s&&s.length<2000000)return publicCache.parse(JSON.parse(s));}catch{}
 return {};
}
let cacheQueue:Promise<void>=Promise.resolve();
export function savePublicCache(patch:PublicCache){
 if(!accountConfigured)return;
 cacheQueue=cacheQueue.then(async()=>{try{const current=await readPublicCache(),next=publicCache.parse({...current,...patch}),s=JSON.stringify(next);if(s.length<2000000)await AsyncStorage.setItem(publicCacheKey,s);}catch{}});
}
