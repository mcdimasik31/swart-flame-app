import React,{useEffect,useRef,useState} from 'react';
import {AppState,Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {MessageCircle,Shield} from 'lucide-react-native';
import {Profile,friendlyError} from './account';
import {chat,sendMessage,reportMessage,clansList,clanAction} from './evolutionApi';
import {Btn,Card,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {useDialog} from './Dialog';
import {gold} from './theme';
import {ClanChatPanel} from './SocialPro';
export function FriendChat({profile,other,name,close}:{profile:Profile;other:string;name:string;close:()=>void}){
 const toast=useToast(),dialog=useDialog(),lock=useRef(false),alive=useRef(true),pending=useRef<{id:string;body:string}|null>(null);
 const [rows,setRows]=useState<Awaited<ReturnType<typeof chat>>>([]),[body,setBody]=useState(''),[busy,setBusy]=useState(false);
 const load=async()=>{const v=await chat(other);if(alive.current)setRows(v);};
 const run=async(f:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await f();}catch(e){if(alive.current){setRows([]);toast({kind:'error',title:'Чат недоступен',body:friendlyError(e)});}}finally{lock.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;void run(load);const refresh=()=>{if(AppState.currentState!=='active'||lock.current)return;lock.current=true;void load().catch(()=>{if(alive.current)setRows([]);}).finally(()=>{lock.current=false;});};const timer=setInterval(refresh,15000);const sub=AppState.addEventListener('change',s=>{if(s==='active')refresh();else setRows([]);});return()=>{alive.current=false;clearInterval(timer);sub.remove();};},[other]);
 return <Card><MessageCircle color={gold}/><Text style={s.title}>Диалог · {name}</Text><Text style={s.muted}>Последние 100 сообщений. Обновляются каждые 15 секунд в открытом диалоге. Только между друзьями. Жалоба передаёт выбранное сообщение модератору.</Text><Btn label="Обновить чат" secondary disabled={busy} run={()=>void run(load)}/>{rows.map(m=><View key={m.id} style={{alignSelf:m.sender===profile.id?'flex-end':'flex-start',maxWidth:'95%',backgroundColor:m.sender===profile.id?'#3A301D':'#181818',borderRadius:13,padding:10,gap:5}}><Text style={s.body}>{m.body}</Text><Text style={s.muted}>{new Date(m.created_at).toLocaleString('ru-RU')}{m.sender===profile.id?(m.read_at?' · Прочитано':' · Отправлено'):''}</Text>{m.sender!==profile.id&&<Btn label="Пожаловаться" secondary disabled={busy} run={()=>dialog('Отправить жалобу?','Модератор увидит только это сообщение.',[{text:'Отмена',style:'cancel'},{text:'Отправить',onPress:()=>void run(async()=>{await reportMessage(m.id);toast({kind:'success',title:'Жалоба отправлена'});})}])}/>}</View>)}<Field label="Сообщение" value={body} change={setBody} max={1000} multi/><Btn label="Отправить" disabled={busy||!body.trim()} run={()=>void run(async()=>{const text=body.trim();if(pending.current?.body!==text)pending.current={id:Crypto.randomUUID(),body:text};await sendMessage(other,pending.current.id,text);pending.current=null;setBody('');await load();})}/><Btn label="Закрыть диалог" secondary run={close}/></Card>;
}
export function ClansPanel({uid}:{uid:string}){
 const toast=useToast(),dialog=useDialog(),lock=useRef(false),alive=useRef(true);
 const [rows,setRows]=useState<Awaited<ReturnType<typeof clansList>>>([]),[name,setName]=useState(''),[desc,setDesc]=useState(''),[busy,setBusy]=useState(false),[showChat,setShowChat]=useState(false);
 const load=async()=>{const v=await clansList();if(alive.current)setRows(v);};
 const run=async(f:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await f();}catch(e){if(alive.current)toast({kind:'error',title:'Операция не выполнена',body:friendlyError(e)});}finally{lock.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;void run(load);return()=>{alive.current=false;};},[]);
 const mine=rows.find(c=>c.mine);
 return <Card><Shield color={gold}/><Text style={s.title}>Кланы вселенной</Text><Text style={s.muted}>Открытые объединения до 50 участников. Один клан на аккаунт. При выходе главы права переходят старейшему участнику.</Text><Btn label="Обновить кланы" secondary disabled={busy} run={()=>void run(load)}/>{mine&&<Btn label={showChat?'Скрыть чат':'Чат моего клана'} secondary run={()=>setShowChat(v=>!v)}/>} {mine&&showChat&&<ClanChatPanel key={mine.id} id={mine.id} uid={uid} close={()=>setShowChat(false)}/>}{!mine&&<><Field label="Название нового клана" value={name} change={setName} max={40}/><Field label="Описание" value={desc} change={setDesc} max={300} multi/><Btn label="Создать клан" disabled={busy||name.trim().length<3} run={()=>void run(async()=>{await clanAction('create',null,name,desc);setName('');setDesc('');await load();})}/></>}{rows.map(c=><View key={c.id} style={{backgroundColor:'#181818',borderRadius:12,padding:12,gap:6}}><Text style={s.title}>{c.name}</Text><Text style={s.body}>{c.description}</Text><Text style={s.muted}>{c.members}/50{c.mine?' · Ваш клан':''}{c.own?' · Глава':''}</Text>{c.mine?<Btn label="Покинуть клан" secondary disabled={busy} run={()=>dialog('Покинуть клан?',c.name,[{text:'Отмена',style:'cancel'},{text:'Покинуть',onPress:()=>void run(async()=>{await clanAction('leave');await load();})}])}/>:!mine&&<Btn label="Вступить" disabled={busy||c.members>=50} run={()=>void run(async()=>{await clanAction('join',c.id);await load();})}/>}</View>)}</Card>;
}
