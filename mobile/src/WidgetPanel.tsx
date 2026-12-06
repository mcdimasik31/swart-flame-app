import React,{useEffect,useRef,useState} from 'react';
import {AppState,Text,View,Switch} from 'react-native';
import nativeWidget from '../modules/sf-widget';
import {Profile,progressSummary,missionsSummary} from './account';
import {progressRank} from './progression';
import {Btn,Card,styles as s} from './CommerceUI';
import {useToast} from './Toast';
export function useProgressWidget(profile:Profile|null,restoring:boolean,screen:string){
 const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false);
 const owner=useRef(profile?.id??''),lock=useRef(false),generation=useRef(0);owner.current=profile?.id??'';
 useEffect(()=>{if(restoring||!nativeWidget)return;generation.current++;try{setEnabled(nativeWidget.bind(owner.current));}catch{setEnabled(false);}},[profile?.id,restoring]);
 const refresh=async()=>{
  const uid=owner.current,seq=generation.current;
  if(!nativeWidget||!uid||!enabled||restoring||lock.current)return;
  lock.current=true;setBusy(true);
  try{
   const [p,m]=await Promise.all([progressSummary(),missionsSummary().catch(()=>null)]);
   if(owner.current!==uid||generation.current!==seq)return;
   const tasks=m?.tasks.filter(t=>t.period==='daily')??[];
   nativeWidget.update(uid,'Искры: '+p.balance,'Уровень '+progressRank(p.xp).level,m?'Задания: '+tasks.filter(t=>t.progress>=t.target).length+'/'+tasks.length:'Задания —');
  }catch{}finally{lock.current=false;setBusy(false);}
 };
 useEffect(()=>{if(!enabled||!profile||restoring)return;void refresh();const sub=AppState.addEventListener('change',s=>{if(s==='active')void refresh();});const timer=setInterval(()=>{if(AppState.currentState==='active')void refresh();},60000);return()=>{sub.remove();clearInterval(timer);};},[profile?.id,enabled,restoring,screen]);
 const toggle=(v:boolean)=>{if(!nativeWidget||!owner.current)return;generation.current++;try{nativeWidget.setEnabled(owner.current,v);setEnabled(v);}catch{setEnabled(false);}};
 return {available:!!nativeWidget,enabled,busy,refresh:()=>void refresh(),toggle,pin:()=>nativeWidget?.requestPin()??false,loggedIn:!!profile};
}
export function WidgetPanel({state}:{state:ReturnType<typeof useProgressWidget>}){
 const toast=useToast();
 return <Card><Text style={s.title}>Виджет Android</Text><Text style={s.muted}>Искры, уровень и выполненные задания на рабочем столе. Данные могут видеть люди, имеющие доступ к экрану устройства. Обновляются при работе приложения, не в фоне.</Text>{!state.available?<Text style={s.muted}>Виджет недоступен в этой сборке.</Text>:<><View style={s.row}><Text style={[s.body,{flex:1}]}>Показывать прогресс</Text><Switch disabled={!state.loggedIn} value={state.enabled} onValueChange={state.toggle}/></View>{!state.loggedIn&&<Text style={s.muted}>Войдите в аккаунт, чтобы включить прогресс.</Text>}<Btn label="Добавить на рабочий стол" secondary run={()=>{try{if(state.pin())return;}catch{}toast({kind:'info',title:'Добавьте виджет вручную',body:'Удерживайте свободное место на рабочем столе → Виджеты → Swart Flame.'});}}/>{state.enabled&&<Btn label={state.busy?'Обновление…':'Обновить данные виджета'} disabled={state.busy} secondary run={state.refresh}/>}</>}</Card>;
}
