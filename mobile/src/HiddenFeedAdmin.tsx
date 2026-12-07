import React,{useState,useRef} from 'react';
import {Text,View} from 'react-native';
import {friendlyError,hiddenFeedList,hiddenFeedSet} from './account';
import {Btn,Card,styles as s} from './CommerceUI';
import {useToast} from './Toast';
export default function HiddenFeedAdmin({onChange}:{onChange:()=>void}){
 const [rows,setRows]=useState<string[]>([]),[busy,setBusy]=useState(false),toast=useToast(),lock=useRef(false);
 const run=async(f:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await f();setRows(await hiddenFeedList());}catch(e){toast({kind:'error',title:'Операция не выполнена',body:friendlyError(e)});}finally{lock.current=false;setBusy(false);}};
 return <Card><Text style={s.title}>Скрытые внешние публикации</Text><Text style={s.muted}>Оригиналы на MAX и в исходном каталоге не удаляются.</Text><Btn label="Загрузить список" disabled={busy} run={()=>void run(async()=>{})}/>{rows.map(id=><View key={id}><Text style={s.muted}>{id}</Text><Btn label="Восстановить" secondary disabled={busy} run={()=>void run(async()=>{await hiddenFeedSet(id,false);onChange();})}/></View>)}</Card>;
}
