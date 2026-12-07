import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {runtimeState,runtimeSet,runtimeDiagnostics,friendlyError} from './account';
import {Btn,Card,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {useDialog} from './Dialog';
export default function RuntimePanel(){
 const [state,setState]=useState<Awaited<ReturnType<typeof runtimeState>>|null>(null),[data,setData]=useState<Awaited<ReturnType<typeof runtimeDiagnostics>>|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),lock=useRef(false),toast=useToast(),dialog=useDialog();
 const load=async()=>{const [v,d]=await Promise.all([runtimeState(),runtimeDiagnostics()]);setState(v);setData(d);setMessage(v.message);};
 const run=async(f:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await f();}catch(e){toast({kind:'error',title:'Операция не выполнена',body:friendlyError(e)});}finally{lock.current=false;setBusy(false);}};
 useEffect(()=>{void run(load);},[]);
 return <Card><Text style={s.title}>Диагностика и управление</Text><Btn label="Обновить состояние" secondary disabled={busy} run={()=>void run(load)}/>{data&&<><Text style={s.gold}>Сервер доступен</Text><Text style={s.body}>Время сервера: {new Date(data.server_at).toLocaleString('ru-RU')}</Text><Text style={s.body}>Push: ожидают {data.queued} · ошибки {data.failed}</Text><Text style={s.body}>Realtime: {data.realtime?'таблица подключена к публикации':'не настроен'}</Text><Text style={s.body}>Действующие ограничения: {data.restrictions}</Text></>}{state&&<><Text style={s.title}>{state.maintenance?'Технические работы включены':'Обычный режим'}</Text><Text style={s.muted}>Только A+ управляет режимом. Он ограничивает основные операции пользователей; публичные ресурсы и вход в аккаунт остаются доступны.</Text><Field label="Сообщение пользователям" value={message} change={setMessage} max={500} multi/><Btn label={state.maintenance?'Завершить технические работы':'Включить технические работы'} disabled={busy||!data?.can_manage} run={()=>dialog('Изменить режим?',state.maintenance?'Возобновить доступ':'Ограничить основные операции участников',[{text:'Отмена',style:'cancel'},{text:'Подтвердить',onPress:()=>void run(async()=>{await runtimeSet(!state.maintenance,message);await load();toast({kind:'success',title:'Режим изменён'});})}])}/></>}</Card>;
}
