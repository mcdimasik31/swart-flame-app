import React,{useEffect,useRef,useState} from 'react';
import {AppState,Text,View,Switch} from 'react-native';
import * as Crypto from 'expo-crypto';
import {MessagesSquare,Shield,UserRound} from 'lucide-react-native';
import {inbox,friendProfile,clanChat,clanSend,clanReport,clanReports,clanModerate,shareProgressGet,shareProgressSet} from './evolutionApi';
import {friendlyError} from './account';
import {progressRank} from './progression';
import {Btn,Card,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {useDialog} from './Dialog';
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
 return <Card><UserRound color={gold} size={30}/><Text style={s.title}>{data?.name??'Профиль друга'}</Text>{data&&data.xp!==null&&<><Text style={s.gold}>{progressRank(data.xp).rank} · уровень {progressRank(data.xp).level}</Text><Text style={s.body}>{data.xp} XP</Text>{!!data.title&&<Text style={s.gold}>{data.title}</Text>}{!!data.clan&&<Text style={s.muted}>Клан: {data.clan}</Text>}</>}{data&&data.xp===null&&<Text style={s.muted}>Друг не открыл дополнительные данные.</Text>}{error&&<Text style={s.muted}>Профиль недоступен.</Text>}<Btn label="Обновить" secondary disabled={busy} run={()=>void reload()}/><Btn label="Закрыть" secondary run={close}/></Card>;
}
export function ClanChatPanel({id,uid,close}:{id:string;uid:string;close:()=>void}){
 const {data,error,busy,reload}=useActiveLoad(()=>clanChat(id),10000),[body,setBody]=useState(''),[sending,setSending]=useState(false);
 const lock=useRef(false),pending=useRef<{id:string;body:string}|null>(null),toast=useToast(),dialog=useDialog();
 const send=async()=>{if(lock.current||!body.trim())return;lock.current=true;setSending(true);try{const value=body.trim();if(pending.current?.body!==value)pending.current={id:Crypto.randomUUID(),body:value};await clanSend(id,pending.current.id,value);pending.current=null;setBody('');await reload();}catch(e){toast({kind:'error',title:'Не удалось отправить',body:friendlyError(e)});}finally{lock.current=false;setSending(false);}};
 return <Card><Shield size={26} color={gold}/><Text style={s.title}>Чат клана</Text><Text style={s.muted}>Последние 100 сообщений · только для участников</Text>{error&&<Text style={s.muted}>Чат недоступен.</Text>}{data?.map(m=><View key={m.id} style={{padding:10,borderRadius:12,backgroundColor:'#171514',gap:4}}><Text style={s.gold}>{m.name}</Text><Text style={s.body}>{m.body}</Text><Text style={s.muted}>{new Date(m.created_at).toLocaleString('ru-RU')}</Text>{m.sender!==uid&&<Btn label="Пожаловаться" secondary run={()=>dialog('Отправить жалобу?','Модератор увидит это сообщение.',[{text:'Отмена',style:'cancel'},{text:'Отправить',onPress:()=>void clanReport(m.id).then(()=>toast({kind:'success',title:'Жалоба отправлена'})).catch(e=>toast({kind:'error',title:'Ошибка',body:friendlyError(e)}))}])}/>}</View>)}<Field label="Сообщение" value={body} change={setBody} max={1000} multi/><Btn label="Отправить" disabled={sending||!body.trim()} run={()=>void send()}/><Btn label="Обновить" secondary disabled={busy} run={()=>void reload()}/><Btn label="Закрыть чат" secondary run={close}/></Card>;
}

export function ShareProgressPanel(){
 const [enabled,setEnabled]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),toast=useToast();
 useEffect(()=>{let active=true;void shareProgressGet().then(v=>{if(active){setEnabled(v);setReady(true);}}).catch(()=>{});return()=>{active=false;};},[]);
 return <Card><Text style={s.title}>Приватность профиля</Text><Text style={s.muted}>Дополнительные данные доступны только друзьям. По умолчанию выключено.</Text><View style={s.row}><Text style={[s.body,{flex:1}]}>Показывать XP, титул и клан</Text><Switch disabled={!ready||busy} value={enabled} onValueChange={v=>{setBusy(true);void shareProgressSet(v).then(()=>setEnabled(v)).catch(e=>toast({kind:'error',title:'Не удалось сохранить',body:friendlyError(e)})).finally(()=>setBusy(false));}}/></View></Card>;
}

export function ClanModerationPanel(){
 const [data,setData]=useState<Awaited<ReturnType<typeof clanReports>>>([]),[busy,setBusy]=useState(false),toast=useToast(),dialog=useDialog(),lock=useRef(false);
 const run=async(f:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await f();setData(await clanReports());}catch(e){toast({kind:'error',title:'Операция не выполнена',body:friendlyError(e)});}finally{lock.current=false;setBusy(false);}};
 useEffect(()=>{void run(async()=>{});},[]);
 const moderate=(id:string,hide:boolean)=>dialog('Подтвердить?',hide?'Скрыть сообщение у участников клана':'Закрыть жалобу',[{text:'Отмена',style:'cancel'},{text:'Подтвердить',onPress:()=>void run(()=>clanModerate(id,hide))}]);
 return <Card><Text style={s.title}>Жалобы на клановый чат</Text><Btn label="Обновить" secondary disabled={busy} run={()=>void run(async()=>{})}/>{data.map(r=><View key={r.id} style={{gap:6}}><Text style={s.gold}>{r.clan} · {r.sender}</Text><Text style={s.body}>{r.body}</Text><View style={s.row}><Btn label="Скрыть" disabled={busy} run={()=>moderate(r.id,true)}/><Btn label="Отклонить" secondary disabled={busy} run={()=>moderate(r.id,false)}/></View></View>)}{!data.length&&!busy&&<Text style={s.muted}>Нет новых жалоб</Text>}</Card>;
}
