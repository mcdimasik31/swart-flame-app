import React,{useEffect,useRef,useState} from 'react';
import {Alert,Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {notifyV2,studioUsers,friendlyError} from './account';
import {Btn,Card,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {useDialog} from './Dialog';
const kinds=[['news','Новости'],['promotion','Акции'],['giveaway','Розыгрыши'],['tournament','Турнир'],['book','Книги'],['reminder','Напоминание'],['account','Аккаунт']] as const;
type Audience='self'|'all'|'user';
export default function DispatchStudio({onChange}:{onChange:()=>void}){
 const toast=useToast(),dialog=useDialog(),[kind,setKind]=useState('news'),[title,setTitle]=useState(''),[body,setBody]=useState(''),[query,setQuery]=useState(''),[users,setUsers]=useState<Awaited<ReturnType<typeof studioUsers>>>([]),[target,setTarget]=useState(''),[busy,setBusy]=useState(false),[selfUntil,setSelfUntil]=useState(0),[sendUntil,setSendUntil]=useState(0),[now,setNow]=useState(Date.now()),[result,setResult]=useState('');
 const lock=useRef(false),pending=useRef<{signature:string;id:string}|null>(null);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),500);return()=>clearInterval(t);},[]);
 const left=(until:number)=>Math.max(0,Math.ceil((until-now)/1000));
 const run=async(action:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await action();}catch(e){toast({kind:'error',title:'Не удалось выполнить операцию',body:friendlyError(e)});}finally{lock.current=false;setBusy(false);}};
 const send=(audience:Audience)=>{
  if(busy||left(audience==='self'?selfUntil:sendUntil)>0)return;
  if(!title.trim()||!body.trim()||(audience==='user'&&!target)){toast({kind:'warning',title:'Заполните заголовок, сообщение и получателя'});return;}
  const t=title.trim(),b=body.trim(),recipient=audience==='user'?target:null;
  dialog('Подтвердить отправку',audience==='self'?'Тест только в ваш аккаунт.':audience==='all'?'Уведомление всем подтверждённым участникам.':'Уведомление выбранному участнику.',[{text:'Отмена',style:'cancel'},{text:'Отправить',onPress:()=>void run(async()=>{
   const signature=JSON.stringify([audience,kind,t,b,recipient]);if(pending.current?.signature!==signature)pending.current={signature,id:Crypto.randomUUID()};
   const r=await notifyV2(audience,kind,t,b,recipient,pending.current.id);
   const seconds=r.retry_after??(audience==='self'?10:60),until=Date.now()+seconds*1000;
   setNow(Date.now());if(audience==='self')setSelfUntil(until);else setSendUntil(until);
   if(r.retry_after){pending.current=null;toast({kind:'warning',title:'Повторите через '+seconds+' с',body:'Ограничение частоты отправки. Данные введены корректно.'});return;}
   pending.current=null;setResult('Создано уведомлений: '+r.recipients+'. Они доступны в центре уведомлений. Push и почта требуют подключённой доставки.');
   toast({kind:'success',title:'Уведомления созданы',body:'Получателей: '+r.recipients});onChange();
  })}]);
 };
 return <Card><Text style={s.title}>Рассылки</Text><Text style={s.muted}>Тест себе — каждые 10 секунд. Общая и адресная рассылка — раз в минуту. Тест не блокирует рассылку всем.</Text><View style={s.row}>{kinds.map(([id,label])=><Btn key={id} label={label} secondary={kind!==id} disabled={busy} run={()=>setKind(id)}/>)}</View><Field label="Заголовок" value={title} change={setTitle}/><Field label="Сообщение" value={body} change={setBody} multi max={4000}/><Btn label={left(selfUntil)?'Тест через '+left(selfUntil)+' с':'Тест только себе'} disabled={busy||left(selfUntil)>0} run={()=>send('self')}/><Btn label={left(sendUntil)?'Рассылка через '+left(sendUntil)+' с':'Отправить всем'} secondary disabled={busy||left(sendUntil)>0} run={()=>send('all')}/><Text style={s.title}>Отдельному участнику</Text><Field label="Имя или UUID" value={query} change={setQuery} max={100}/><Btn label="Найти участника" secondary disabled={busy} run={()=>void run(async()=>{setUsers(await studioUsers(query));setTarget('');})}/>{users.map(u=><Btn key={u.id} label={u.display_name+' · '+u.id.slice(0,8)} secondary={target!==u.id} disabled={busy} run={()=>setTarget(u.id)}/>)}<Btn label="Отправить выбранному" secondary disabled={busy||!target||left(sendUntil)>0} run={()=>send('user')}/>{!!result&&<Text style={s.muted}>{result}</Text>}</Card>;
}
