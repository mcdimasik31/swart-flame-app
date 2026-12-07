import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {ShieldAlert} from 'lucide-react-native';
import {Restriction,restrictionAdmin,restrictionSet,friendlyError} from './account';
import {Btn,Card,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {useDialog} from './Dialog';
import {gold} from './theme';
export default function RestrictionPanel({id}:{id:string}){
 const [data,setData]=useState<Restriction>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[scope,setScope]=useState<'account'|'communication'>('communication'),[days,setDays]=useState('7'),[reason,setReason]=useState(''),toast=useToast(),dialog=useDialog(),lock=useRef(false);
 const load=async()=>{setData(await restrictionAdmin(id));setReady(true);};
 const run=async(f:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await f();}catch(e){toast({kind:'error',title:'Операция не выполнена',body:friendlyError(e)});}finally{lock.current=false;setBusy(false);}};
 useEffect(()=>{void run(load);},[id]);
 const apply=(clear=false)=>{const n=Number(days);if(reason.trim().length<3||(!clear&&(!/^\d{1,3}$/.test(days)||n>365))){toast({kind:'warning',title:'Укажите причину и срок 0–365 дней'});return;}dialog('Подтвердить ограничение?',clear?'Снять действующее ограничение':scope==='account'?'Ограничить основные функции аккаунта':'Запретить сообщения и комментарии',[{text:'Отмена',style:'cancel'},{text:'Подтвердить',style:'destructive',onPress:()=>void run(async()=>{await restrictionSet(id,clear?'clear':scope,clear?0:n,reason);await load();setReason('');toast({kind:'success',title:'Ограничение обновлено'});})}]);};
 return <Card><ShieldAlert color={gold}/><Text style={s.title}>Ограничения участника</Text><Text style={s.muted}>{ready?(data?(data.scope==='account'?'Основные функции ограничены':'Общение ограничено')+' · '+(data.until_at?new Date(data.until_at).toLocaleString('ru-RU'):'бессрочно'):'Нет действующих ограничений'):'Статус не загружен'}</Text>{data&&<Text style={s.body}>{data.reason}</Text>}<View style={s.row}><Btn label="Общение" secondary={scope!=='communication'} run={()=>setScope('communication')}/><Btn label="Аккаунт" secondary={scope!=='account'} run={()=>setScope('account')}/></View><Field label="Срок, дней (0 — бессрочно)" value={days} change={setDays} numeric max={3}/><Field label="Причина" value={reason} change={setReason} multi max={500}/><Btn label="Установить ограничение" disabled={busy||!ready} run={()=>apply()}/>{data&&<Btn label="Снять ограничение" secondary disabled={busy} run={()=>apply(true)}/>}<Btn label="Обновить статус" secondary disabled={busy} run={()=>void run(load)}/><Text style={s.muted}>Владелец A+ защищён. Ограничение аккаунта блокирует основные серверные RPC и экран приложения, но не удаляет аккаунт.</Text></Card>;
}
