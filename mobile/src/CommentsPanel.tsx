import React,{useEffect,useRef,useState} from 'react';
import {Text,View,ActivityIndicator} from 'react-native';
import {Comment,commentsList,commentSubmit,commentReport,friendlyError,Profile} from './account';
import {Btn,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {useDialog} from './Dialog';
import {gold} from './theme';
export default function CommentsPanel({post,profile,onLogin}:{post:string;profile:Profile|null;onLogin:()=>void}){
 const toast=useToast(),dialog=useDialog(),[rows,setRows]=useState<Comment[]>([]),[body,setBody]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false);const lock=useRef(false),alive=useRef(true);
 const load=async()=>{const r=await commentsList(post,!!profile);if(alive.current)setRows(r);};
 const run=async(action:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError(false);try{await action();}catch(e){if(alive.current)setError(true);toast({kind:'error',title:'Не удалось выполнить запрос',body:friendlyError(e)});}finally{lock.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;void run(load);return()=>{alive.current=false;};},[]);
 return <View style={{gap:10,borderTopWidth:1,borderTopColor:'#444',paddingTop:12}}><Text style={s.title}>Комментарии</Text>{busy&&<ActivityIndicator color={gold}/>}
 {error&&<Text style={s.muted}>Комментарии временно недоступны.</Text>}
 {rows.map(c=><View key={c.id} style={{gap:5,backgroundColor:'#1A1A1A',borderRadius:12,padding:12}}><Text style={s.gold}>{c.display_name}{c.creator?' · Творитель':''}{c.pinned?' · Закреплено':''}</Text><Text style={s.body}>{c.body}</Text><Text style={s.muted}>{c.state==='pending'?'На модерации':c.state==='rejected'?'Отклонён':new Date(c.created_at).toLocaleString('ru-RU')}</Text>{profile&&!c.own&&c.state==='approved'&&<Btn label="Пожаловаться" secondary disabled={busy} run={()=>dialog('Пожаловаться на комментарий?','Комментарий будет передан творителю на проверку.',[{text:'Отмена',style:'cancel'},{text:'Отправить',onPress:()=>void run(async()=>{await commentReport(c.id);toast({kind:'success',title:'Жалоба отправлена'});})}])}/>}</View>)}
 {!rows.length&&!busy&&<Text style={s.muted}>Пока нет комментариев.</Text>}{profile?<><Field label="Ваш комментарий" value={body} change={setBody} multi max={1000}/><Btn label="Отправить на модерацию" disabled={busy||!body.trim()} run={()=>void run(async()=>{await commentSubmit(post,body);setBody('');await load();toast({kind:'success',title:'Комментарий на проверке'});})}/></>:<Btn label="Войти для комментария" run={onLogin}/>}<Btn label="Обновить комментарии" secondary disabled={busy} run={()=>void run(load)}/></View>;
}
