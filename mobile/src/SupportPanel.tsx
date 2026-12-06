import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {Profile,SupportTicket,supportList,supportCreate,supportReply,friendlyError} from './account';
import {Btn,Card,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
const states={open:'Открыто',answered:'Есть ответ',closed:'Закрыто'} as const;
export default function SupportPanel({profile,admin=false,onLogin}:{profile:Profile|null;admin?:boolean;onLogin?:()=>void}){
 const toast=useToast(),[rows,setRows]=useState<SupportTicket[]>([]),[title,setTitle]=useState(''),[body,setBody]=useState(''),[selected,setSelected]=useState(''),[reply,setReply]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const lock=useRef(false),alive=useRef(true);
 const load=async()=>{if(profile){const v=await supportList(admin);if(alive.current)setRows(v);}};
 const run=async(action:()=>Promise<void>,success?:string)=>{if(lock.current)return;lock.current=true;setBusy(true);setError(false);try{await action();if(success){toast({kind:'success',title:success});await load();}}catch(e){if(alive.current)setError(true);toast({kind:'error',title:'Операция не выполнена',body:friendlyError(e)});}finally{lock.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;setRows([]);void run(load);return()=>{alive.current=false;};},[]);
 if(!profile)return <Card><Text style={s.title}>Поддержка</Text><Text style={s.muted}>Войдите, чтобы отправить обращение.</Text><Btn label="Войти" run={()=>onLogin?.()}/></Card>;
 return <View style={{gap:12}}><Text style={s.title}>{admin?'Обращения участников':'Поддержка'}</Text>{error&&<Text style={s.muted}>Проверьте соединение и миграцию 009.</Text>}{!admin&&<Card><Field label="Тема" value={title} change={setTitle}/><Field label="Сообщение" value={body} change={setBody} multi max={4000}/><Text style={s.muted}>Не указывайте пароли, коды и банковские данные.</Text><Btn label="Отправить обращение" disabled={busy||!title.trim()||!body.trim()} run={()=>void run(async()=>{await supportCreate(title,body);setTitle('');setBody('');},'Обращение отправлено')}/></Card>}
 {rows.map(t=><Card key={t.id}><Text style={s.title}>{t.subject}</Text><Text style={s.gold}>{states[t.state]}</Text><Text style={s.muted}>{new Date(t.created_at).toLocaleString('ru-RU')}</Text><Text style={s.body}>{t.body}</Text>{!!t.reply&&<><Text style={s.gold}>Ответ творителя</Text><Text style={s.body}>{t.reply}</Text></>}{admin&&<><Text selectable style={s.muted}>Участник: {t.user_id}</Text>{selected===t.id?<><Field label="Ответ" value={reply} change={setReply} multi max={4000}/><Btn label="Ответить" disabled={busy||!reply.trim()} run={()=>void run(async()=>{await supportReply(t.id,reply,false);setSelected('');},'Ответ сохранён')}/><Btn label="Ответить и закрыть" secondary disabled={busy||!reply.trim()} run={()=>void run(async()=>{await supportReply(t.id,reply,true);setSelected('');},'Обращение закрыто')}/></>:<Btn label="Написать ответ" secondary disabled={busy} run={()=>{setSelected(t.id);setReply(t.reply);}}/>}</>}</Card>)}
 {!rows.length&&!busy&&<Text style={s.muted}>Обращений пока нет.</Text>}<Btn label="Обновить" secondary disabled={busy} run={()=>void run(load)}/></View>;
}
