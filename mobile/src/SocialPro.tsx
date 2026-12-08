import React,{useEffect,useRef,useState} from 'react';
import {AppState,Text,View,Switch} from 'react-native';
import {MessagesSquare,UserRound} from 'lucide-react-native';
import {inbox,friendProfile,shareProgressGet,shareProgressSet,presenceGet,presenceSet} from './evolutionApi';
import {friendlyError} from './account';
import {progressRank} from './progression';
import {Btn,Card,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {gold} from './theme';
import {useLiveUpdates} from './liveUpdates';
function useActiveLoad<T>(load:()=>Promise<T>,interval=15000){
 const [data,setData]=useState<T|null>(null),[error,setError]=useState(false),[busy,setBusy]=useState(false),alive=useRef(true),lock=useRef(false);
 const reload=async()=>{if(lock.current||!alive.current||AppState.currentState!=='active')return;lock.current=true;setBusy(true);try{const next=await load();if(alive.current){setData(next);setError(false);}}catch{if(alive.current){setData(null);setError(true);}}finally{lock.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;void reload();const timer=setInterval(()=>void reload(),interval);const sub=AppState.addEventListener('change',state=>{if(state==='active')void reload();else setData(null);});return()=>{alive.current=false;clearInterval(timer);sub.remove();};},[]);
 return {data,error,busy,reload};
}
export function InboxPanel({open,uid}:{open:(id:string,name:string)=>void;uid:string}){
 const {data,error,busy,reload}=useActiveLoad(inbox);const connected=useLiveUpdates(uid,true,()=>void reload());
 return <Card><MessagesSquare color={gold} size={26}/><Text style={s.title}>Мессенджер</Text><Text style={s.muted}>{connected?'Realtime подключён':'Резервное обновление'} · последние диалоги между друзьями</Text><Btn label="Обновить" secondary disabled={busy} run={()=>void reload()}/>{error&&<Text style={s.muted}>Не удалось загрузить диалоги.</Text>}{data?.map(d=><View key={d.id} style={{padding:12,borderRadius:14,backgroundColor:'#171514',gap:6}}><Text style={s.title}>{d.name}{d.unread?' · '+d.unread+' новых':''}</Text><Text style={s.body} numberOfLines={2}>{d.body}</Text><Text style={s.muted}>{new Date(d.created_at).toLocaleString('ru-RU')}</Text><Btn label="Открыть диалог" run={()=>open(d.id,d.name)}/></View>)}{data?.length===0&&<Text style={s.muted}>Начните диалог с другом.</Text>}</Card>;
}
export function FriendProfilePanel({id,close}:{id:string;close:()=>void}){
 const {data,error,busy,reload}=useActiveLoad(()=>friendProfile(id),60000);
 return <Card><UserRound color={gold} size={30}/><Text style={s.title}>{data?.name??'Профиль друга'}</Text>{data&&data.xp!==null&&<><Text style={s.gold}>{progressRank(data.xp).rank} · уровень {progressRank(data.xp).level}</Text><Text style={s.body}>{data.xp} XP</Text>{!!data.title&&<Text style={s.gold}>{data.title}</Text>}</>}{data&&data.xp===null&&<Text style={s.muted}>Друг не открыл дополнительные данные.</Text>}{error&&<Text style={s.muted}>Профиль недоступен.</Text>}<Btn label="Обновить" secondary disabled={busy} run={()=>void reload()}/><Btn label="Закрыть" secondary run={close}/></Card>;
}
export function ShareProgressPanel(){
 const [enabled,setEnabled]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),toast=useToast();
 useEffect(()=>{let active=true;void shareProgressGet().then(v=>{if(active){setEnabled(v);setReady(true);}}).catch(()=>{});return()=>{active=false;};},[]);
 return <Card><Text style={s.title}>Приватность профиля</Text><Text style={s.muted}>Дополнительные данные доступны только друзьям. По умолчанию выключено.</Text><View style={s.row}><Text style={[s.body,{flex:1}]}>Показывать XP и титул</Text><Switch disabled={!ready||busy} value={enabled} onValueChange={v=>{setBusy(true);void shareProgressSet(v).then(()=>setEnabled(v)).catch(e=>toast({kind:'error',title:'Не удалось сохранить',body:friendlyError(e)})).finally(()=>setBusy(false));}}/></View></Card>;
}


export function PresencePanel(){
 const [enabled,setEnabled]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),toast=useToast();
 useEffect(()=>{let active=true;void presenceGet().then(v=>{if(active){setEnabled(v);setReady(true);}}).catch(()=>{});return()=>{active=false;};},[]);
 return <Card><Text style={s.title}>Статус общения</Text><Text style={s.muted}>Только друзья видят, что вы открыли диалог или печатаете. По умолчанию выключено.</Text><View style={s.row}><Text style={[s.body,{flex:1}]}>Показывать активность</Text><Switch disabled={!ready||busy} value={enabled} onValueChange={v=>{setBusy(true);void presenceSet(v).then(()=>setEnabled(v)).catch(e=>toast({kind:'error',title:'Не удалось сохранить',body:friendlyError(e)})).finally(()=>setBusy(false));}}/></View></Card>;
}
