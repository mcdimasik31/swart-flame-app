import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import local from './catalog.local.json';
import {schema,safeHttps,parseCatalog,MAX_CATALOG_BYTES} from './catalogSchema';
import type {Catalog,Entry} from './catalogSchema';
export type {Catalog,Entry} from './catalogSchema';
export {safeHttps} from './catalogSchema';
export const initialCatalog=schema.parse(local);
export const title=(e:Entry,ru:boolean)=>ru?e.titleRu||e.titleEn:e.titleEn||e.titleRu;
export const body=(e:Entry,ru:boolean)=>ru?e.bodyRu||e.bodyEn:e.bodyEn||e.bodyRu;
export const endpoint=String(Constants.expoConfig?.extra?.catalogUrl??'').trim();
export const configured=safeHttps(endpoint);
const cacheKey='sf.catalog.v1:'+endpoint;
const maxChars=MAX_CATALOG_BYTES;
export async function readCache():Promise<Catalog>{
 if(!configured)return initialCatalog;
 try { const value=await AsyncStorage.getItem(cacheKey); if(value&&value.length<=maxChars)return parseCatalog(value); }catch{}
 return initialCatalog;
}
export async function fetchCatalog():Promise<Catalog>{
 if(!configured)throw new Error('No catalog URL');
 const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),10000);
 try{
  const result=await fetch(endpoint,{signal:ctrl.signal,headers:{Accept:'application/json'},redirect:'error'});
  if(!result.ok||!safeHttps(result.url||endpoint))throw new Error('Catalog HTTP');
  const length=Number(result.headers.get('content-length')||0);if(length>maxChars)throw new Error('Catalog too large');
  const text=await result.text();
  const catalog=parseCatalog(text);
  await AsyncStorage.setItem(cacheKey,text);
  return catalog;
 }finally{clearTimeout(timeout);}
}
