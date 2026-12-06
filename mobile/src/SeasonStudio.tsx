import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {seasonCreate,seasonsAdmin,friendlyError} from './account';
import {Btn,Card,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {useDialog} from './Dialog';
export default function SeasonStudio(){
 const toast=useToast(),dialog=useDialog(),[rows,setRows]=useState<Awaited<ReturnType<typeof seasonsAdmin>>>([]),[title,setTitle]=useState(''),[description,setDescription]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 const load=async()=>setRows(await seasonsAdmin());
 const run=async(action:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await action();}catch(e){toast({kind:'error',title:'Операция не выполнена',body:friendlyError(e)});}finally{lock.current=false;setBusy(false);}};
 useEffect(()=>{void run(load);},[]);
 return <View style={{gap:12}}><Card><Text style={s.title}>Создать сезон</Text><Text style={s.muted}>Даты по Москве, максимум 181 календарный день. Сезоны не пересекаются; после создания даты фиксируются. Призы за 100, 500 и 1000 XP — 50, 150 и 300 Искр.</Text><Field label="Название сезона" value={title} change={setTitle} max={100}/><Field label="Описание" value={description} change={setDescription} max={1000} multi/><Field label="Начало (ГГГГ-ММ-ДД)" value={start} change={setStart} max={10}/><Field label="Конец (ГГГГ-ММ-ДД)" value={end} change={setEnd} max={10}/><Btn label="Создать сезон" disabled={busy} run={()=>{if(!title.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||end<start){toast({kind:'warning',title:'Проверьте название и даты'});return;}dialog('Создать сезон?',title+' · '+start+' — '+end,[{text:'Отмена',style:'cancel'},{text:'Создать',onPress:()=>void run(async()=>{await seasonCreate(title,description,start,end);setTitle('');setDescription('');await load();toast({kind:'success',title:'Сезон создан'});})}]);}}/></Card>{rows.map(r=><Card key={r.id}><Text style={s.title}>{r.title}</Text><Text style={s.gold}>{r.starts_on} — {r.ends_on}</Text><Text style={s.body}>{r.description}</Text></Card>)}<Btn label="Обновить" secondary disabled={busy} run={()=>void run(load)}/></View>;
}
