import 'react-native-url-polyfill/auto';
import {useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {createClient} from '@supabase/supabase-js';
import {liveCredentials,liveAccessToken} from './account';
export function useLiveUpdates(uid:string|null,enabled:boolean,onChange:()=>void,feed=false){
 const cb=useRef(onChange);cb.current=onChange;
 const [connected,setConnected]=useState(false);
 useEffect(()=>{
  if(!enabled||(!uid&&!feed))return;
  const {base,key}=liveCredentials();if(!base||!key)return;
  let closed=false;
  const client=createClient(base,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:uid?liveAccessToken:async()=>null});
  const channel=client.channel('sf-live-'+(uid??'guest')+'-'+(feed?'feed':'chat'));
  const signal=()=>{if(!closed&&AppState.currentState==='active')cb.current();};
  if(uid)channel.on('postgres_changes',{event:'INSERT',schema:'public',table:'sf_live_signal',filter:'user_id=eq.'+uid},signal).on('postgres_changes',{event:'UPDATE',schema:'public',table:'sf_live_signal',filter:'user_id=eq.'+uid},signal);
  if(feed)channel.on('postgres_changes',{event:'UPDATE',schema:'public',table:'sf_feed_signal'},signal);
  channel.subscribe(s=>{if(!closed){setConnected(s==='SUBSCRIBED');if(s==='SUBSCRIBED')signal();}});
  const sub=AppState.addEventListener('change',s=>{if(s==='active')signal();});
  return()=>{closed=true;sub.remove();void client.removeChannel(channel);client.realtime.disconnect();};
 },[uid,enabled,feed]);
 return connected;
}
