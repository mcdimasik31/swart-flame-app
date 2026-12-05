import {z} from 'zod';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import local from '../../content/catalog.example.json';

export function safeHttps(value:string):boolean {
 try { const u=new URL(value);return u.protocol==='https:' && !!u.hostname && !u.username && !u.password; } catch{return false;}
}
const link=z.string().max(4096).refine(v=>v===''||safeHttps(v));
const entry=z.object({id:z.string().min(1).max(160),titleRu:z.string().default(''),titleEn:z.string().default(''),
 bodyRu:z.string().default(''),bodyEn:z.string().default(''),image:link.default(''),date:z.string().default(''),
 read:link.default(''),buy:link.default(''),audio:link.default('')}).refine(v=>!!(v.titleRu.trim()||v.titleEn.trim()));
const entries=z.array(entry).max(2000).refine(a=>new Set(a.map(x=>x.id)).size===a.length);
export const schema=z.object({schemaVersion:z.literal(1),news:entries,books:entries,tracks:entries,
 author:z.object({name:z.string().min(1),bioRu:z.string().default(''),bioEn:z.string().default(''),photo:link.default(''),
 links:z.array(z.object({label:z.string().min(1),url:link.refine(v=>v!=='')})).max(100)})});
export type Catalog=z.infer<typeof schema>;
export type Entry=z.infer<typeof entry>;
export const initialCatalog=schema.parse(local);
export const title=(e:Entry,ru:boolean)=>ru?e.titleRu||e.titleEn:e.titleEn||e.titleRu;
export const body=(e:Entry,ru:boolean)=>ru?e.bodyRu||e.bodyEn:e.bodyEn||e.bodyRu;
export const endpoint=String(Constants.expoConfig?.extra?.catalogUrl??'').trim();
export const configured=safeHttps(endpoint);
const cacheKey='sf.catalog.v1:'+endpoint;
const maxChars=2*1024*1024;
export async function readCache():Promise<Catalog>{
 if(!configured)return initialCatalog;
 try { const value=await AsyncStorage.getItem(cacheKey); if(value&&value.length<=maxChars)return schema.parse(JSON.parse(value)); }catch{}
 return initialCatalog;
}
export async function fetchCatalog():Promise<Catalog>{
 if(!configured)throw new Error('No catalog URL');
 const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),10000);
 try{
  const result=await fetch(endpoint,{signal:ctrl.signal,headers:{Accept:'application/json'},redirect:'error'});
  if(!result.ok||!safeHttps(result.url||endpoint))throw new Error('Catalog HTTP');
  const length=Number(result.headers.get('content-length')||0);if(length>maxChars)throw new Error('Catalog too large');
  const text=await result.text();if(text.length>maxChars||new TextEncoder().encode(text).length>maxChars)throw new Error('Catalog too large');
  const catalog=schema.parse(JSON.parse(text));
  await AsyncStorage.setItem(cacheKey,text);
  return catalog;
 }finally{clearTimeout(timeout);}
}
