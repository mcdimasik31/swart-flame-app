import React,{useEffect,useRef,useState} from 'react';
import {Text,View,ActivityIndicator} from 'react-native';
import {ThreadComment,commentsThread,commentSubmitThread,commentReport,friendlyError,Profile} from './account';
import {Btn,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {useDialog} from './Dialog';
import {gold} from './theme';
export default function CommentsPanel({post,profile,onLogin}:{post:string;profile:Profile|null;onLogin:()=>void}){
 const toast=useToast(),dialog=useDialog(),[rows,setRows]=useState<ThreadComment[]>([]),[body,setBody]=useState(''),[reply,setReply]=useState<ThreadComment|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);const lock=useRef(false),alive=useRef(true);
 const load=async()=>{const r=await commentsThread(post,!!profile);if(alive.current)setRows(r);};
 const ordered=rows.filter(c=>!c.parent_id).flatMap(root=>[root,...rows.filter(c=>c.parent_id===root.id).sort((a,b)=>a.created_at.localeCompare(b.created_at))]);
 const run=async(action:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError(false);try{await action();}catch(e){if(alive.current)setError(true);toast({kind:'error',title:'Не удалось выполнить запрос',body:friendlyError(e)});}finally{lock.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;void run(load);return()=>{alive.current=false;};},[]);
 return <View style={{gap:10,borderTopWidth:1,borderTopColor:'#444',paddingTop:12}}><Text style={s.title}>Комментарии</Text>{busy&&<ActivityIndicator color={gold}/>}
 {error&&<Text style={s.muted}>Комментарии временно недоступны.</Text>}
 {ordered.map(c=><View key={c.id} style={{gap:5,backgroundColor:'#1A1A1A',borderRadius:12,padding:12,marginLeft:c.parent_id?20:0,borderLeftWidth:c.parent_id?2:0,borderLeftColor:gold}}><Text style={s.gold}>{c.display_name}{c.creator?' · Творитель':''}{c.pinned?' · Закреплено':''}{c.parent_id?' · Ответ':''}</Text><Text style={s.body}>{c.body}</Text><Text style={s.muted}>{c.state==='pending'?'На модерации':c.state==='rejected'?'Отклонён':new Date(c.created_at).toLocaleString('ru-RU')}</Text>{c.state==='approved'&&!c.parent_id&&<Btn label="Ответить" secondary disabled={busy} run={()=>{if(!profile){onLogin();return;}setReply(c);}}/>}{profile&&!c.own&&c.state==='approved'&&<Btn label="Пожаловаться" secondary disabled={busy} run={()=>dialog('Пожаловаться на комментарий?','Комментарий будет передан творителю на проверку.',[{text:'Отмена',style:'cancel'},{text:'Отправить',onPress:()=>void run(async()=>{await commentReport(c.id);toast({kind:'success',title:'Жалоба отправлена'});})}])}/>}</View>)}
 {!rows.length&&!busy&&<Text style={s.muted}>Пока нет комментариев.</Text>}{profile?<>{reply&&<View style={s.row}><Text style={[s.gold,{flex:1}]}>Ответ: {reply.display_name}</Text><Btn label="Отмена" secondary run={()=>setReply(null)}/></View>}<Field label={reply?'Ваш ответ':'Ваш комментарий'} value={body} change={setBody} multi max={1000}/><Btn label="Отправить на модерацию" disabled={busy||!body.trim()} run={()=>void run(async()=>{await commentSubmitThread(post,body,reply?.id??null);setBody('');setReply(null);await load();toast({kind:'success',title:'Комментарий на проверке'});})}/></>:<Btn label="Войти для комментария" run={onLogin}/>}<Btn label="Обновить комментарии" secondary disabled={busy} run={()=>void run(load)}/></View>;
}
