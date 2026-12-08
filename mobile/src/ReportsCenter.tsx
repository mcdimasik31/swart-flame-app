import React,{useEffect,useRef,useState} from 'react';
import {View,Text} from 'react-native';
import {evolutionAdmin,evolutionAdminState} from './evolutionApi';
import {Btn,Card,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {useDialog} from './Dialog';
import {friendlyError} from './account';
import CommunityStudio from './CommunityStudio';
export default function ReportsCenter(){
 const [tab,setTab]=useState<'messages'|'comments'>('messages'),[rows,setRows]=useState<Awaited<ReturnType<typeof evolutionAdminState>>['reports']>([]),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const toast=useToast(),dialog=useDialog(),lock=useRef(false);
 const run=async(f:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError(false);try{await f();setRows((await evolutionAdminState()).reports);}catch(e){setError(true);toast({kind:'error',title:'Ошибка',body:friendlyError(e)});}finally{lock.current=false;setBusy(false);}};
 useEffect(()=>{void run(async()=>{});},[]);
 const moderate=(id:string,hide:boolean)=>dialog('Рассмотреть жалобу?',hide?'Скрыть сообщение у обоих участников':'Оставить сообщение',[{text:'Отмена',style:'cancel'},{text:'Подтвердить',onPress:()=>void run(()=>evolutionAdmin(hide?'hide_report':'dismiss_report',{id}))}]);
 return <View style={{gap:12}}><Card><Text style={s.title}>Центр жалоб</Text><Text style={s.muted}>Доступны только сообщения, на которые поступила жалоба, и комментарии с жалобами.</Text><View style={s.row}><Btn label={'Сообщения · '+rows.length} secondary={tab!=='messages'} run={()=>setTab('messages')}/><Btn label="Комментарии" secondary={tab!=='comments'} run={()=>setTab('comments')}/></View></Card>{tab==='comments'?<CommunityStudio mode="comments" reportedOnly/>:<><Btn label="Обновить" secondary disabled={busy} run={()=>void run(async()=>{})}/>{error&&<Text style={s.muted}>Не удалось загрузить жалобы.</Text>}{rows.map(r=><Card key={r.id}><Text style={s.gold}>{r.sender}</Text><Text style={s.body}>{r.body}</Text><View style={s.row}><Btn label="Скрыть" disabled={busy} run={()=>moderate(r.id,true)}/><Btn label="Отклонить" secondary disabled={busy} run={()=>moderate(r.id,false)}/></View></Card>)}{!rows.length&&!busy&&!error&&<Text style={s.muted}>Нет новых жалоб</Text>}</>}</View>;
}
