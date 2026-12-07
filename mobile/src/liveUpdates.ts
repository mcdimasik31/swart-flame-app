import 'react-native-url-polyfill/auto';
import {useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {createClient} from '@supabase/supabase-js';
import {liveCredentials,liveAccessToken} from './account';
export function useLiveUpdates(uid:string|null,enabled:boolean,onChange:()=>void,feed=false){
 const cb=useRef(onChange);cb.current=onChange;
 const [connected,setConnected]=useState(false),[active,setActive]=useState(AppState.currentState==='active');
 useEffect(()=>{const sub=AppState.addEventListener('change',s=>setActive(s==='active'));return()=>sub.remove();},[]);
 useEffect(()=>{
  setConnected(false);
  if(!enabled||!active||(!uid&&!feed))return;
  const {base,key}=liveCredentials();if(!base||!key)return;
  let closed=false;
  try{
   const client=createClient(base,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:uid?liveAccessToken:async()=>null});
   const channel=client.channel('sf-live-'+(uid??'guest')+'-'+(feed?'feed':'chat'));
   const signal=()=>{if(!closed&&AppState.currentState==='active')cb.current();};
   if(uid&&!feed)channel.on('postgres_changes',{event:'INSERT',schema:'public',table:'sf_live_signal',filter:'user_id=eq.'+uid},signal).on('postgres_changes',{event:'UPDATE',schema:'public',table:'sf_live_signal',filter:'user_id=eq.'+uid},signal);
   if(feed)channel.on('postgres_changes',{event:'UPDATE',schema:'public',table:'sf_feed_signal'},signal);
   channel.subscribe(s=>{if(!closed){setConnected(s==='SUBSCRIBED');if(s==='SUBSCRIBED')signal();}});
   return()=>{closed=true;void client.removeChannel(channel).catch(()=>{}).finally(()=>client.realtime.disconnect());};
  }catch{return;}
 },[uid,enabled,feed,active]);
 return active&&connected;
}
