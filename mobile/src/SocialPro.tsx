import React,{useEffect,useRef,useState} from 'react';
import {AppState,Text,View,Switch,Pressable,ActivityIndicator} from 'react-native';
import {MessagesSquare,UserRound} from 'lucide-react-native';
import {inbox,friendProfile,shareProgressGet,shareProgressSet,presenceGet,presenceSet} from './evolutionApi';
import {friendlyError} from './account';
import {progressRank} from './progression';
import {Btn,Card,Field,styles as s} from './CommerceUI';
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
 const [query,setQuery]=useState(''),[unreadOnly,setUnreadOnly]=useState(false);
 const term=query.trim().toLocaleLowerCase('ru-RU');
 const unreadCount=data?.filter(d=>d.unread>0).length??0;
 const rows=(data??[]).filter(d=>(!unreadOnly||d.unread>0)&&(!term||d.name.toLocaleLowerCase('ru-RU').includes(term)));
 return <Card><View style={s.row}><MessagesSquare color={gold} size={26}/><Text style={s.title}>Мессенджер</Text></View><Text style={s.muted}>{connected?'Realtime подключён':'Резервное обновление'}</Text>
 <Field label="Поиск диалогов по имени" value={query} change={setQuery} max={60}/>
 <View style={s.row}><Btn label="Все" secondary={unreadOnly} run={()=>setUnreadOnly(false)}/><Btn label={`Непрочитанные · ${unreadCount}`} secondary={!unreadOnly} run={()=>setUnreadOnly(true)}/><Btn label="Обновить" secondary disabled={busy} run={()=>void reload()}/></View>
 {busy&&!data&&<ActivityIndicator color={gold}/>}
 {error&&<Text style={s.muted}>Не удалось загрузить диалоги. Попробуйте обновить.</Text>}
 {rows.map(d=><Pressable key={d.id} accessibilityRole="button" accessibilityLabel={`Диалог с ${d.name}${d.unread?' — непрочитанных: '+d.unread:''}`} onPress={()=>open(d.id,d.name)} style={({pressed})=>({padding:12,borderRadius:18,backgroundColor:'#171514',gap:6,opacity:pressed?0.75:1})}><View style={{flexDirection:'row',alignItems:'center',gap:10}}><View style={{width:44,height:44,borderRadius:15,backgroundColor:'#302820',alignItems:'center',justifyContent:'center'}}><UserRound color={gold} size={23}/></View><View style={{flex:1,gap:3}}><Text style={s.title} numberOfLines={1}>{d.name}</Text><Text style={s.muted} numberOfLines={2}>{d.body||'Вложение'}</Text></View>{d.unread>0&&<View style={{backgroundColor:gold,borderRadius:12,paddingHorizontal:9,paddingVertical:4}}><Text style={{color:'#171514',fontWeight:'bold'}}>{d.unread>99?'99+':d.unread}</Text></View>}</View><Text style={s.muted}>{new Date(d.created_at).toLocaleString('ru-RU')}</Text></Pressable>)}
 {data&&!rows.length&&<Text style={s.muted}>{term?'Диалоги не найдены.':unreadOnly?'Все сообщения прочитаны.':'Начните диалог с другом.'}</Text>}</Card>;
}
export function FriendProfilePanel({id,close}:{id:string;close:()=>void}){
 const {data,error,busy,reload}=useActiveLoad(()=>friendProfile(id),60000);
 const rank=data&&data.xp!==null?progressRank(data.xp):null;
 return <Card><View style={{alignItems:'center',gap:10}}><View style={{width:76,height:76,borderRadius:25,backgroundColor:'#302820',alignItems:'center',justifyContent:'center'}}><UserRound color={gold} size={40}/></View><Text style={s.heading}>{data?.name??'Профиль друга'}</Text>{data&&<Text style={s.muted}>Друг · Swart Flame</Text>}</View>
 {busy&&!data&&<ActivityIndicator color={gold}/>}
 {rank&&data&&<View style={{backgroundColor:'#171514',padding:14,borderRadius:18,gap:8}}><Text style={s.gold}>{rank.rank}</Text><View style={s.row}><View style={{flex:1}}><Text style={s.muted}>Уровень</Text><Text style={s.heading}>{rank.level}</Text></View><View style={{flex:1}}><Text style={s.muted}>Опыт</Text><Text style={s.heading}>{data.xp} XP</Text></View></View>{!!data.title&&<Text style={s.gold}>{data.title}</Text>}</View>}
 {data&&data.xp===null&&<Text style={s.muted}>Друг не открыл дополнительные данные.</Text>}{error&&<Text style={s.muted}>Профиль недоступен.</Text>}<View style={s.row}><Btn label="Обновить" secondary disabled={busy} run={()=>void reload()}/><Btn label="Закрыть" secondary run={close}/></View></Card>;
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
