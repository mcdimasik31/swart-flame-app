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
const adminFlagSchema=z.enum(['','A','A+']);
const profileSchema=z.object({id:z.string().uuid(),display_name:z.string(),role:z.enum(['citizen','creator']),admin_flag:adminFlagSchema.optional()});
export type Profile=z.infer<typeof profileSchema>;
const sessionSchema=z.object({access_token:z.string().min(1),refresh_token:z.string().min(1)});
type Session=z.infer<typeof sessionSchema>;
let session:Session|null=null;
export async function liveAccessToken(){return (session??await refreshSession())?.access_token??null;}
let refreshJob:Promise<Session|null>|null=null;
let epoch=0;
async function api(path:string,options:RequestInit={},token?:string):Promise<unknown>{
 if(!accountConfigured)throw new Error('Сервис аккаунтов ещё не подключён.');
 const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),path.startsWith('/storage/v1/object/sf-post-video/')||path.startsWith('/storage/v1/object/sf-chat-private/')?120000:25000);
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
 const profile=z.array(profileSchema).length(1).parse(data)[0];
 if(profile.role==='creator'){try{profile.admin_flag=adminFlagSchema.parse(await studioRpc('sf_my_admin_flag'));}catch{}}
 return profile;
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

const studioPostSchema=z.object({id:z.string().uuid(),kind:z.enum(['news','promotion','giveaway','tournament','event','book']),title:z.string(),body:z.string(),image:z.string(),published_at:z.string(),pinned:z.boolean().default(false),event_at:z.string().nullable().default(null),story_until:z.string().nullable().default(null),gallery:z.array(z.string()).default([]),video:z.string().default('')});
export type StudioPost=z.infer<typeof studioPostSchema>;
export async function readStudioPosts():Promise<StudioPost[]>{
 if(!accountConfigured)return [];
 try{return z.array(studioPostSchema).parse(await api('/rest/v1/sf_studio_posts?select=id,kind,title,body,image,published_at,pinned,event_at,story_until,gallery,video&order=pinned.desc,published_at.desc&limit=100'));}catch(e){if(!(e instanceof ApiError)||e.status!==400)throw e;try{return z.array(studioPostSchema).parse(await api('/rest/v1/sf_studio_posts?select=id,kind,title,body,image,published_at,pinned,event_at,story_until&order=pinned.desc,published_at.desc&limit=100'));}catch(e2){if(!(e2 instanceof ApiError)||e2.status!==400)throw e2;return z.array(studioPostSchema).parse(await api('/rest/v1/sf_studio_posts?select=id,kind,title,body,image,published_at&order=published_at.desc&limit=100'));}}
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
const publicCache=z.object({hidden:z.array(z.string().max(300)).max(10000).optional(),posts:z.array(studioPostSchema).max(100).optional(),max:z.array(postSchema).max(50).optional(),catalog:z.array(studioCatalogSchema).max(1000).optional(),banners:z.array(z.object({id:z.string(),name:z.string(),url:z.string().refine(safeHttps)})).max(50).optional()});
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

const chapterSchema=z.object({id:z.string().uuid(),book_id:z.string().uuid(),chapter_no:z.number(),title:z.string(),body:z.string()});
const reviewSchema=z.object({id:z.string().uuid(),display_name:z.string(),stars:z.number(),body:z.string(),created_at:z.string()});
export type Chapter=z.infer<typeof chapterSchema>;
export async function readChapters(book:string){return z.array(chapterSchema).parse(await api('/rest/v1/sf_book_chapters?select=id,book_id,chapter_no,title,body&book_id=eq.'+encodeURIComponent(book)+'&order=chapter_no&limit=100'));}
export async function readReviews(book:string){return z.array(reviewSchema).parse(await api('/rest/v1/rpc/sf_book_reviews_public',{method:'POST',body:JSON.stringify({p_book:book})}));}
export async function submitReview(book:string,stars:number,body:string){await studioRpc('sf_book_review_submit',{p_book:book,p_stars:stars,p_body:body});}
export async function saveChapter(book:string,no:number,title:string,body:string){await studioRpc('sf_book_save_chapter',{p_book:book,p_no:no,p_title:title,p_body:body});}
export async function deleteChapter(id:string){await studioRpc('sf_book_delete_chapter',{p_id:id});}
export async function reviewQueue(){return z.array(z.object({id:z.string(),book_title:z.string(),display_name:z.string(),stars:z.number(),body:z.string(),state:z.string()})).parse(await studioRpc('sf_book_review_queue'));}
export async function moderateReview(id:string,approved:boolean){await studioRpc('sf_book_review_moderate',{p_id:id,p_approved:approved});}
const variantSchema=z.object({id:z.string().uuid(),product_id:z.string().uuid(),label:z.string(),price_kopecks:z.number().int(),stock:z.number().int(),active:z.boolean()});
export type ShopVariant=z.infer<typeof variantSchema>;
export async function shopVariants(admin=false){return z.array(variantSchema).parse(await (admin?studioRpc('sf_shop_variants_admin'):api('/rest/v1/sf_shop_variants?select=id,product_id,label,price_kopecks,stock,active&order=label&limit=1000')));}
export async function saveVariant(id:string|null,product:string,label:string,price:number,stock:number,active:boolean){await studioRpc('sf_shop_save_variant',{p_id:id,p_product:product,p_label:label,p_price:price,p_stock:stock,p_active:active});}
const promoSchema=z.object({code:z.string(),discount:z.number(),expires_at:z.string(),max_uses:z.number(),used:z.number(),active:z.boolean()});
export async function shopPromos(){return z.array(promoSchema).parse(await studioRpc('sf_shop_promos_admin'));}
export async function savePromo(code:string,discount:number,expires:string,max:number,active:boolean){await studioRpc('sf_shop_save_promo',{p_code:code,p_discount:discount,p_expires:expires,p_max:max,p_active:active});}
const shopLine=z.object({id:z.string().uuid(),title:z.string(),label:z.string(),qty:z.number().int(),price_kopecks:z.number().int()});
const shopQuoteSchema=z.object({subtotal:z.number(),discount:z.number(),total:z.number(),promo:z.string().nullable(),items:z.array(shopLine)});
export type ShopQuote=z.infer<typeof shopQuoteSchema>;
export type CartLine={id:string;qty:number};
export async function shopQuote(items:CartLine[],code:string){return shopQuoteSchema.parse(await studioRpc('sf_shop_quote',{p_items:items,p_code:code}));}
export async function shopCheckout(items:CartLine[],code:string,request:string,total:number){return z.string().uuid().parse(await studioRpc('sf_shop_checkout',{p_items:items,p_code:code,p_request:request,p_expected_total:total}));}
const orderSchema=shopQuoteSchema.extend({id:z.string().uuid(),user_id:z.string().uuid(),request_id:z.string().uuid(),state:z.enum(['new','confirmed','completed','cancelled']),created_at:z.string()});
export type ShopOrder=z.infer<typeof orderSchema>;
export async function shopOrders(admin=false){return z.array(orderSchema).parse(await studioRpc('sf_shop_orders_list',{p_admin:admin}));}
export async function changeOrder(id:string,state:ShopOrder['state']){await studioRpc('sf_shop_order_state',{p_id:id,p_state:state});}

export async function notifyV2(audience:'self'|'all'|'user',kind:string,title:string,body:string,target:string|null,request:string){
 return z.object({recipients:z.number().int().nonnegative(),retry_after:z.number().int().positive().optional(),duplicate:z.boolean().optional()}).parse(await studioRpc('sf_studio_notify_v2',{p_audience:audience,p_kind:kind,p_title:title,p_body:body,p_target:target,p_request:request}));
}
const questSchema=z.object({id:z.string().uuid(),step_no:z.number(),title:z.string(),task:z.string(),hint:z.string(),state:z.enum(['done','open','locked'])});
export type QuestStep=z.infer<typeof questSchema>;
async function publicRpc(name:string,data:Record<string,unknown>={},signedIn=false){return signedIn?studioRpc(name,data):api('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(data)});}
export async function questList(signedIn:boolean){return z.array(questSchema).parse(await publicRpc('sf_quest_list',{},signedIn));}
export async function questAnswer(id:string,answer:string){return z.boolean().parse(await studioRpc('sf_quest_answer',{p_id:id,p_answer:answer}));}
const questAdminSchema=questSchema.omit({state:true}).extend({answer:z.string()});
export type QuestAdmin=z.infer<typeof questAdminSchema>;
export async function questAdmin(){return z.array(questAdminSchema).parse(await studioRpc('sf_quest_admin'));}
export async function questSave(id:string|null,no:number,title:string,task:string,hint:string,answer:string){return studioRpc('sf_quest_save',{p_id:id,p_no:no,p_title:title,p_task:task,p_hint:hint,p_answer:answer});}
const tournamentSchema=z.object({id:z.string().uuid(),title:z.string(),rules:z.string(),prize:z.string(),starts_at:z.string(),capacity:z.number(),state:z.enum(['registration','playing','finished','cancelled']),registered:z.number(),joined:z.boolean()});
export type Tournament=z.infer<typeof tournamentSchema>;
const matchSchema=z.object({id:z.string().uuid(),round_no:z.number(),slot:z.number(),a_name:z.string().nullable(),b_name:z.string().nullable(),winner_name:z.string().nullable()});
export type TournamentMatch=z.infer<typeof matchSchema>;
export async function tournamentList(signedIn:boolean){return z.array(tournamentSchema).parse(await publicRpc('sf_tournament_list',{},signedIn));}
export async function tournamentBracket(id:string){return z.array(matchSchema).parse(await publicRpc('sf_tournament_bracket',{p_id:id}));}
export async function tournamentJoin(id:string,join:boolean){await studioRpc('sf_tournament_join',{p_id:id,p_join:join});}
export async function tournamentCreate(title:string,rules:string,prize:string,start:string,capacity:number){return studioRpc('sf_tournament_create',{p_title:title,p_rules:rules,p_prize:prize,p_start:start,p_capacity:capacity});}
export async function tournamentStart(id:string){await studioRpc('sf_tournament_start',{p_id:id});}
export async function tournamentResult(id:string,side:1|2){await studioRpc('sf_tournament_result',{p_match:id,p_side:side});}
export async function tournamentCancel(id:string){await studioRpc('sf_tournament_cancel',{p_id:id});}

const supportSchema=z.object({id:z.string().uuid(),user_id:z.string().uuid(),subject:z.string(),body:z.string(),reply:z.string(),state:z.enum(['open','answered','closed']),created_at:z.string(),updated_at:z.string()});
export type SupportTicket=z.infer<typeof supportSchema>;
export async function supportList(admin=false){return z.array(supportSchema).parse(await studioRpc('sf_support_list',{p_admin:admin}));}
export async function supportCreate(subject:string,body:string){return studioRpc('sf_support_create',{p_subject:subject,p_body:body});}
export async function supportReply(id:string,reply:string,close:boolean){await studioRpc('sf_support_reply',{p_id:id,p_reply:reply,p_close:close});}
const analyticsSchema=z.object({users:z.number(),visits:z.number(),unique_visitors:z.number(),orders:z.number(),open_tickets:z.number(),daily:z.array(z.object({day:z.string(),visits:z.number()})),top_posts:z.array(z.object({title:z.string(),views:z.number(),likes:z.number()}))});
export async function studioAnalytics(from:string,to:string){return analyticsSchema.parse(await studioRpc('sf_studio_analytics',{p_from:from,p_to:to}));}

const rewardSchema=z.object({id:z.string(),title:z.string(),description:z.string(),cost:z.number().int(),owned:z.boolean()});
const progressSchema=z.object({xp:z.number().int(),earned:z.number().int(),balance:z.number().int(),visits:z.number(),quests:z.number(),tournaments:z.number(),wins:z.number(),leaderboard:z.boolean(),rewards:z.array(rewardSchema),history:z.array(z.object({event_key:z.string(),kind:z.string(),xp:z.number(),sparks:z.number(),created_at:z.string()}))});
export type Progress=z.infer<typeof progressSchema>;
export async function progressSummary(){return progressSchema.parse(await studioRpc('sf_progress_summary'));}
export async function claimReward(id:string){await studioRpc('sf_claim_reward',{p_id:id});}
export async function setLeaderboard(enabled:boolean){await studioRpc('sf_set_leaderboard',{p_enabled:enabled});}
export async function leaderboard(){return z.array(z.object({display_name:z.string(),xp:z.number()})).parse(await studioRpc('sf_leaderboard'));}
export async function renameProfile(name:string){await studioRpc('sf_profile_rename',{p_name:name});return getProfile();}
export async function rewardsAdmin(){return z.array(rewardSchema.omit({owned:true}).extend({active:z.boolean()})).parse(await studioRpc('sf_rewards_admin'));}
export async function rewardSave(id:string,title:string,description:string,cost:number,active:boolean){await studioRpc('sf_reward_save',{p_id:id,p_title:title,p_description:description,p_cost:cost,p_active:active});}
const commentSchema=z.object({id:z.string(),display_name:z.string(),body:z.string(),state:z.string(),pinned:z.boolean(),created_at:z.string(),own:z.boolean(),creator:z.boolean()});
export type Comment=z.infer<typeof commentSchema>;
export async function commentsList(post:string,signedIn:boolean){return z.array(commentSchema).parse(await publicRpc('sf_comments_list',{p_post:post},signedIn));}
export async function commentSubmit(post:string,body:string){await studioRpc('sf_comment_submit',{p_post:post,p_body:body});}
export async function commentReport(id:string){await studioRpc('sf_comment_report',{p_id:id});}
export async function commentQueue(){return z.array(z.object({id:z.string(),post_title:z.string(),display_name:z.string(),body:z.string(),state:z.string(),pinned:z.boolean(),reports:z.number()})).parse(await studioRpc('sf_comment_queue'));}
export async function commentModerate(id:string,state:'approved'|'rejected',pinned:boolean){await studioRpc('sf_comment_moderate',{p_id:id,p_state:state,p_pinned:pinned});}

function avatarPath(uid:string){return 'sf-private-avatars/'+z.string().uuid().parse(uid)+'/avatar';}
export async function uploadProfilePhoto(uid:string,mime:string,bytes:ArrayBuffer){
 if(!['image/jpeg','image/png','image/webp'].includes(mime)||bytes.byteLength<12||bytes.byteLength>2097152)throw Error('Invalid image');
 const b=new Uint8Array(bytes);
 const valid=mime==='image/jpeg'?b[0]===255&&b[1]===216&&b[2]===255:mime==='image/png'?b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71:mime==='image/webp'&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP';
 if(!valid)throw Error('Invalid image format');
 await authorized('/storage/v1/object/'+avatarPath(uid),{method:'POST',headers:{'Content-Type':mime,'x-upsert':'true'},body:bytes});
}
export async function profilePhoto(uid:string):Promise<string|null>{
 try{
 const p=avatarPath(uid);
 const r=z.object({signedURL:z.string()}).parse(await authorized('/storage/v1/object/sign/'+p,{method:'POST',body:JSON.stringify({expiresIn:600})}));
 const u=new URL(r.signedURL.startsWith('/object/sign/')?'/storage/v1'+r.signedURL:r.signedURL,base);
 if(u.origin!==new URL(base).origin||u.pathname!=='/storage/v1/object/sign/'+p||!u.searchParams.get('token'))throw Error('Invalid signed image URL');
 return u.toString();
 }catch(e){if(e instanceof ApiError&&(e.status===400||e.status===404))return null;throw e;}
}
export async function removeProfilePhoto(uid:string){await authorized('/storage/v1/object/sf-private-avatars',{method:'DELETE',body:JSON.stringify({prefixes:[z.string().uuid().parse(uid)+'/avatar']})});}

const seasonSchema=z.object({id:z.string(),title:z.string(),description:z.string(),starts_on:z.string(),ends_on:z.string()});
const missionSchema=z.object({id:z.string(),label:z.string(),period:z.enum(['daily','weekly']),progress:z.number(),target:z.number(),xp:z.number(),sparks:z.number(),claimed:z.boolean()});
const missionsSchema=z.object({today:z.string(),tasks:z.array(missionSchema),season:seasonSchema.extend({xp:z.number(),milestones:z.array(z.object({threshold:z.number(),sparks:z.number(),claimed:z.boolean()}))}).nullable()});
export type Missions=z.infer<typeof missionsSchema>;
export async function missionsSummary(){return missionsSchema.parse(await studioRpc('sf_mission_summary'));}
export async function claimMission(id:string){await studioRpc('sf_claim_mission',{p_id:id});}
export async function claimSeason(id:string,threshold:number){await studioRpc('sf_claim_season',{p_id:id,p_threshold:threshold});}
export async function seasonLeaders(){return z.array(z.object({display_name:z.string(),xp:z.number()})).parse(await studioRpc('sf_season_leaders'));}
export async function seasonsAdmin(){return z.array(seasonSchema).parse(await studioRpc('sf_seasons_admin'));}
export async function seasonCreate(title:string,description:string,start:string,end:string){await studioRpc('sf_season_create',{p_title:title,p_description:description,p_start:start,p_end:end});}
const styleSchema=z.object({frame:z.enum(['','frame_ember','frame_guardian','frame_legend']),cover:z.enum(['','cover_flame','cover_night']),title:z.enum(['','title_legend'])});
export type ProfileStyle=z.infer<typeof styleSchema>;
export async function myStyle(){return styleSchema.parse(await studioRpc('sf_my_style'));}
export async function equipStyle(slot:keyof ProfileStyle,id:string){await studioRpc('sf_equip_style',{p_slot:slot,p_id:id});}

const loreBase=z.object({id:z.string(),category:z.enum(['history','characters','places','artifacts','chronology']),title:z.string(),body:z.string(),image:z.string(),min_xp:z.number().int()});
export type LoreCategory=z.infer<typeof loreBase>['category'];
export async function loreList(signedIn:boolean){return z.array(loreBase.extend({locked:z.boolean()})).parse(await publicRpc('sf_lore_list',{},signedIn));}
export async function loreAdmin(){return z.array(loreBase.extend({published:z.boolean()})).parse(await studioRpc('sf_lore_admin'));}
export async function loreSave(id:string|null,category:LoreCategory,title:string,body:string,image:string,minXp:number,published:boolean){await studioRpc('sf_lore_save',{p_id:id,p_category:category,p_title:title,p_body:body,p_image:image,p_min_xp:minXp,p_published:published});}
const pollSchema=z.object({id:z.string(),question:z.string(),options:z.array(z.string()),closed:z.boolean(),closes_at:z.string(),mine:z.number().int().nullable(),counts:z.array(z.number()).nullable()});
export async function pollGet(post:string,signedIn:boolean){return pollSchema.nullable().parse(await publicRpc('sf_poll_get',{p_post:post},signedIn));}
export async function pollVote(id:string,choice:number){await studioRpc('sf_poll_vote',{p_id:id,p_choice:choice});}
export async function pollCreate(post:string,question:string,options:string[],closes:string){await studioRpc('sf_poll_create',{p_post:post,p_question:question,p_options:options,p_closes:closes});}
export async function pollsAdmin(){return z.array(z.object({id:z.string(),question:z.string(),post_id:z.string(),closes_at:z.string(),closed:z.boolean(),votes:z.number()})).parse(await studioRpc('sf_polls_admin'));}
export async function pollClose(id:string){await studioRpc('sf_poll_close',{p_id:id});}

const socialSchema=z.object({visible:z.boolean(),blocked:z.array(z.object({id:z.string(),name:z.string()})),people:z.array(z.object({id:z.string(),name:z.string(),following:z.boolean(),follows_me:z.boolean(),friendship:z.enum(['none','incoming','outgoing','friend'])}))});
export type SocialData=z.infer<typeof socialSchema>;
export async function socialList(query=''){return socialSchema.parse(await studioRpc('sf_social_list',{p_query:query}));}
export async function socialVisibility(enabled:boolean){await studioRpc('sf_social_visibility',{p_enabled:enabled});}
export async function socialAction(id:string,action:'follow'|'unfollow'|'request'|'accept'|'remove'|'block'|'unblock'){await studioRpc('sf_social_action',{p_target:id,p_action:action});}

export type ExtraReaction='fire'|'applause'|'wow';
const reactionsSchema=z.object({fire:z.number().int().nonnegative(),applause:z.number().int().nonnegative(),wow:z.number().int().nonnegative(),mine:z.enum(['fire','applause','wow']).nullable()});
export async function reactionsGet(post:string,signedIn:boolean){return reactionsSchema.parse(await publicRpc('sf_reactions_get',{p_post:post},signedIn));}
export async function reactionSet(post:string,reaction:ExtraReaction|null){await studioRpc('sf_reaction_set',{p_post:post,p_reaction:reaction});}
const threadSchema=commentSchema.extend({parent_id:z.string().nullable(),edited_at:z.string().nullable().optional()});
export type ThreadComment=z.infer<typeof threadSchema>;
export async function commentsThread(post:string,signedIn:boolean):Promise<ThreadComment[]>{
 try{return z.array(threadSchema).parse(await publicRpc('sf_comments_thread',{p_post:post},signedIn));}
 catch(e){if(!(e instanceof ApiError)||e.code!=='PGRST202')throw e;return (await commentsList(post,signedIn)).map(c=>({...c,parent_id:null}));}
}
export async function commentSubmitThread(post:string,body:string,parent:string|null){
 if(parent===null)return commentSubmit(post,body);
 await studioRpc('sf_comment_submit_v2',{p_post:post,p_body:body,p_parent:parent});
}
export async function commentQueueThread(){return z.array(z.object({id:z.string(),post_title:z.string(),display_name:z.string(),body:z.string(),state:z.string(),pinned:z.boolean(),reports:z.number(),parent_id:z.string().nullable()})).parse(await studioRpc('sf_comment_queue_v2'));}

const albumSchema=z.object({id:z.string(),title:z.string(),description:z.string(),cover:z.string()});
const trackDetailsSchema=z.object({track_id:z.string(),album_id:z.string().nullable(),track_no:z.number().int(),lyrics:z.string()});
const musicLibrarySchema=z.object({albums:z.array(albumSchema),details:z.array(trackDetailsSchema)});
export type MusicLibrary=z.infer<typeof musicLibrarySchema>;
export async function musicLibrary(){return musicLibrarySchema.parse(await publicRpc('sf_music_library'));}
export async function musicAdmin(){return z.object({albums:z.array(albumSchema.extend({published:z.boolean()})),details:z.array(trackDetailsSchema)}).parse(await studioRpc('sf_music_admin'));}
export async function albumSave(id:string|null,title:string,description:string,cover:string,published:boolean){await studioRpc('sf_album_save',{p_id:id,p_title:title,p_description:description,p_cover:cover,p_published:published});}
export async function trackDetailsSave(track:string,album:string|null,no:number,lyrics:string){await studioRpc('sf_music_details_save',{p_track:track,p_album:album,p_no:no,p_lyrics:lyrics});}

export async function uploadPostImage(name:string,mime:string,bytes:ArrayBuffer){
 if(!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)||!['image/jpeg','image/png','image/webp'].includes(mime)||bytes.byteLength<1||bytes.byteLength>6*1024*1024)throw new Error('Недопустимое изображение');
 await authorized('/storage/v1/object/sf-post-images/'+encodeURIComponent(name),{method:'POST',headers:{'Content-Type':mime,'x-upsert':'false'},body:bytes});
 return base+'/storage/v1/object/public/sf-post-images/'+encodeURIComponent(name);
}
const adminMemberSchema=z.object({id:z.string().uuid(),display_name:z.string(),role:z.enum(['citizen','creator']),avatar:z.enum(['flame','shield','star','crown','book','music']),created_at:z.string(),verified:z.boolean(),xp:z.number().int(),balance:z.number().int(),is_owner:z.boolean(),admin_flag:adminFlagSchema.optional(),can_edit:z.boolean(),can_assign_role:z.boolean()});
export type AdminMember=z.infer<typeof adminMemberSchema>;
export async function studioMember(id:string){return adminMemberSchema.parse(await studioRpc('sf_studio_member',{p_id:id}));}
export async function studioMemberSave(previous:AdminMember,next:{display_name:string;role:AdminMember['role'];avatar:AdminMember['avatar'];xp:number;balance:number},reason:string,request:string){
 return adminMemberSchema.parse(await studioRpc('sf_studio_member_save',{p_id:previous.id,p_name:next.display_name,p_role:next.role,p_avatar:next.avatar,p_xp:next.xp,p_balance:next.balance,p_expected_xp:previous.xp,p_expected_balance:previous.balance,p_reason:reason,p_request:request}));
}
export async function notifyV3(audience:'self'|'all'|'user',kind:string,title:string,body:string,target:string|null,request:string,schedule:string|null,post:string|null){
 return z.object({recipients:z.number().int().nonnegative(),retry_after:z.number().int().positive().optional(),duplicate:z.boolean().optional(),scheduled:z.boolean().optional()}).parse(await studioRpc('sf_studio_notify_v3',{p_audience:audience,p_kind:kind,p_title:title,p_body:body,p_target:target,p_request:request,p_schedule:schedule,p_post:post}));
}
export async function campaignHistory(){return z.array(z.object({id:z.string().uuid(),title:z.string(),audience:z.string(),kind:z.string(),created_at:z.string(),scheduled_for:z.string(),state:z.enum(['pending','queued','cancelled']),recipients:z.number(),waiting:z.number(),accepted:z.number(),provider_accepted:z.number(),failed:z.number(),read:z.number(),emailed:z.number()})).parse(await studioRpc('sf_studio_campaign_history'));}
export async function cancelCampaign(id:string){await studioRpc('sf_studio_cancel_campaign',{p_id:id});}
export async function noticeTarget(id:string){return z.object({id:z.string().uuid(),title:z.string(),body:z.string(),image:z.string()}).nullable().parse(await studioRpc('sf_notice_target',{p_id:id}));}

export async function studioUsersWithFlags(query:string){return z.array(z.object({id:z.string().uuid(),display_name:z.string(),role:z.enum(['citizen','creator']),created_at:z.string(),visits:z.number(),admin_flag:adminFlagSchema})).parse(await studioRpc('sf_studio_users_flags',{p_query:query}));}
export async function refreshOwnProfile(){return getProfile();}

export async function commentDeleteAdmin(id:string){await studioRpc('sf_comment_delete_admin',{p_id:id});}
export async function hiddenFeedList(){if(!accountConfigured)return [];return z.array(z.string()).parse(await api('/rest/v1/rpc/sf_hidden_feed_list',{method:'POST',body:'{}'}));}
export async function hiddenFeedSet(id:string,hidden:boolean){await studioRpc('sf_hidden_feed_set',{p_id:id,p_hidden:hidden});}

const authorOverrideSchema=z.object({name:z.string(),bioRu:z.string(),photo:z.string(),links:z.array(z.object({label:z.string(),url:z.string().refine(safeHttps)}))});
export type AuthorOverride=z.infer<typeof authorOverrideSchema>;
export async function authorOverride(){if(!accountConfigured)return null;return authorOverrideSchema.nullable().parse(await api('/rest/v1/rpc/sf_author_get',{method:'POST',body:'{}'}));}
export async function authorSave(a:AuthorOverride){await studioRpc('sf_author_save',{p_name:a.name,p_bio:a.bioRu,p_photo:a.photo,p_links:a.links});}

export async function saveStudioPostV3(id:string|null,kind:StudioPost['kind'],title:string,body:string,image:string,publish:string|null,pinned:boolean,event:string|null,story:boolean,gallery:string[],video:string){return studioRpc('sf_studio_save_post_v3',{p_id:id,p_kind:kind,p_title:title,p_body:body,p_image:image,p_publish_at:publish,p_pinned:pinned,p_event_at:event,p_story:story,p_gallery:gallery,p_video:video});}
export async function uploadPostVideo(name:string,bytes:ArrayBuffer){
 if(!/^[0-9a-f-]{36}\.mp4$/.test(name)||bytes.byteLength<1||bytes.byteLength>20*1024*1024)throw new Error('MP4 до 20 МБ');
 await authorized('/storage/v1/object/sf-post-video/'+encodeURIComponent(name),{method:'POST',headers:{'Content-Type':'video/mp4','x-upsert':'false'},body:bytes});
 return base+'/storage/v1/object/public/sf-post-video/'+encodeURIComponent(name);
}
export async function editOwnComment(id:string,body:string){await studioRpc('sf_comment_edit',{p_id:id,p_body:body});}
const restrictionSchema=z.object({scope:z.enum(['account','communication']),until_at:z.string().nullable(),reason:z.string()}).nullable();
export type Restriction=z.infer<typeof restrictionSchema>;
export async function myRestriction(){return restrictionSchema.parse(await studioRpc('sf_my_restriction'));}
export async function restrictionAdmin(id:string){return restrictionSchema.parse(await studioRpc('sf_restriction_admin',{p_uid:id}));}
export async function restrictionSet(id:string,scope:'account'|'communication'|'clear',days:number,reason:string){await studioRpc('sf_restriction_set',{p_uid:id,p_scope:scope,p_days:days,p_reason:reason});}
export async function proAnalytics(){return z.object({comments:z.number(),messages:z.number(),clans:z.number(),restrictions:z.number()}).parse(await studioRpc('sf_pro_analytics'));}

export function liveCredentials(){return {base,key};}

export async function uploadChatMedia(other:string,id:string,kind:'image'|'video'|'voice',mime:string,bytes:ArrayBuffer){
 const path=z.string().parse(await studioRpc('sf_chat_reserve',{p_other:other,p_id:id,p_kind:kind,p_mime:mime,p_bytes:bytes.byteLength}));
 if(!/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|webp|mp4|m4a)$/.test(path))throw Error('Invalid attachment path');
 await authorized('/storage/v1/object/sf-chat-private/'+path,{method:'POST',headers:{'Content-Type':mime,'x-upsert':'false'},body:bytes});
 return path;
}
export async function chatMediaUrl(path:string){
 if(!/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|webp|mp4|m4a)$/.test(path))throw Error('Invalid attachment path');
 const r=z.object({signedURL:z.string()}).parse(await authorized('/storage/v1/object/sign/sf-chat-private/'+path,{method:'POST',body:JSON.stringify({expiresIn:300})}));
 const url=r.signedURL.startsWith('/storage/v1/')?base+r.signedURL:r.signedURL.startsWith('/object/sign/')?base+'/storage/v1'+r.signedURL:r.signedURL;
 if(!url.startsWith(base+'/storage/v1/object/sign/sf-chat-private/'))throw Error('Invalid signed URL');
 return url;
}
export async function runtimeState(){return z.object({maintenance:z.boolean(),message:z.string()}).parse(await api('/rest/v1/rpc/sf_runtime_get',{method:'POST',body:'{}'}));}
export async function runtimeSet(enabled:boolean,message:string){await studioRpc('sf_runtime_set',{p_enabled:enabled,p_message:message});}
export async function runtimeDiagnostics(){return z.object({can_manage:z.boolean(),server_at:z.string(),queued:z.number(),failed:z.number(),realtime:z.boolean(),restrictions:z.number()}).parse(await studioRpc('sf_runtime_diagnostics'));}
export async function storySeen(id:string){await studioRpc('sf_story_seen',{p_id:id});}
export async function storyCount(id:string){return z.number().parse(await api('/rest/v1/rpc/sf_story_count',{method:'POST',body:JSON.stringify({p_id:id})}));}

export async function postTrash(){return z.array(z.object({id:z.string(),title:z.string(),archived_at:z.string(),published_at:z.string()})).parse(await studioRpc('sf_post_trash'));}
export async function postRestore(id:string){await studioRpc('sf_post_restore',{p_id:id});}
export async function postHistory(id:string){return z.array(z.object({id:z.string(),created_at:z.string(),title:z.string(),body:z.string()})).parse(await studioRpc('sf_post_history',{p_id:id}));}
export async function postVersionRestore(id:string,version:string){await studioRpc('sf_post_version_restore',{p_id:id,p_version:version});}
