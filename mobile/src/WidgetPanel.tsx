import React,{useEffect,useRef,useState} from 'react';
import {AppState,Text,View,Switch} from 'react-native';
import {Flame,Star,CalendarDays,Bell,CheckSquare,Gift,UserRound} from 'lucide-react-native';
import nativeWidget,{WidgetSize} from '../modules/sf-widget';
import {Profile,progressSummary,missionsSummary,readStudioPosts,authorized} from './account';
import {widgetDashboard} from './widgetData';
import {progressRank} from './progression';
import {Btn,Card,styles as s} from './CommerceUI';
import {useToast} from './Toast';

export function useProgressWidget(profile:Profile|null,restoring:boolean,screen:string){
 const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false);
 const owner=useRef(profile?.id??''),lock=useRef(false),generation=useRef(0);owner.current=profile?.id??'';
 useEffect(()=>{if(restoring||!nativeWidget)return;generation.current++;try{setEnabled(nativeWidget.bind(owner.current));}catch{setEnabled(false);}},[profile?.id,restoring]);
 const refresh=async()=>{
  const uid=owner.current,seq=generation.current;
  if(!nativeWidget||!uid||!profile||profile.id!==uid||!enabled||restoring||lock.current)return;
  lock.current=true;setBusy(true);
  try{
   const [p,m,posts,raw]=await Promise.all([progressSummary(),missionsSummary().catch(()=>null),readStudioPosts().catch(()=>[]),authorized('/rest/v1/rpc/sf_notice_unread_count',{method:'POST',body:'{}'}).catch(()=>null)]);
   if(owner.current!==uid||generation.current!==seq)return;
   const unread=typeof raw==='number'&&Number.isInteger(raw)&&raw>=0?raw:null;
   nativeWidget.updateDashboard(uid,JSON.stringify(widgetDashboard(profile,{balance:p.balance,...progressRank(p.xp)},m?.tasks??null,unread,posts)));
  }catch{}finally{lock.current=false;setBusy(false);}
 };
 useEffect(()=>{if(!enabled||!profile||restoring)return;void refresh();const sub=AppState.addEventListener('change',s=>{if(s==='active')void refresh();});const timer=setInterval(()=>{if(AppState.currentState==='active')void refresh();},60000);return()=>{sub.remove();clearInterval(timer);};},[profile?.id,profile?.display_name,profile?.role,profile?.admin_flag,enabled,restoring,screen]);
 const toggle=(v:boolean)=>{if(!nativeWidget||!owner.current)return;generation.current++;try{nativeWidget.setEnabled(owner.current,v);setEnabled(v);}catch{setEnabled(false);}};
 return {available:!!nativeWidget,enabled,busy,refresh:()=>void refresh(),toggle,pin:(size:WidgetSize)=>nativeWidget?.requestPin(size)??false,loggedIn:!!profile};
}
const gold='#FFC107',cream='#FFF5E0',muted='#C6BBA7';
function WidgetPreview({size}:{size:WidgetSize}){
 const small=size==='small',large=size==='large';
 const items=[{Icon:CheckSquare,label:'Задания',value:'2/5'},{Icon:Bell,label:'Новости',value:'3'},{Icon:CalendarDays,label:'Событие',value:'19:00'},...(large?[{Icon:Gift,label:'Магазин',value:'Искры'}]:[])];
 return <View accessibilityLabel="Пример внешнего вида Android-виджета" style={{backgroundColor:'#303031',borderRadius:18,padding:12,gap:8}}>
 <View style={{padding:small?8:11,borderRadius:22,borderWidth:1,borderColor:'#D49A31',backgroundColor:'#211710',gap:small?4:7}}>
 <View style={{flexDirection:'row',alignItems:'center',gap:6}}><Flame size={small?19:25} color={gold} fill={gold}/><Text style={{flex:1,fontFamily:'serif',fontSize:small?14:18,fontWeight:'bold',color:cream}}>Swart Flame</Text><Text style={{borderRadius:12,borderWidth:1,borderColor:gold,paddingHorizontal:8,paddingVertical:2,color:gold,fontWeight:'bold'}}>A+</Text></View>
 {large&&<View style={{flexDirection:'row',alignItems:'center',gap:8}}><UserRound color={gold} size={28}/><View><Text style={{color:cream,fontWeight:'bold'}}>Участник вселенной</Text><Text style={{color:muted,fontSize:10}}>Творитель вселенной</Text></View></View>}
 <View style={{flexDirection:'row',gap:8}}>{[{Icon:Flame,label:'Искры',value:'250'},{Icon:Star,label:'Уровень',value:'4'}].map(({Icon,label,value})=><View key={label} style={{flex:1,flexDirection:'row',alignItems:'center',gap:6}}><Icon color={gold} fill={gold} size={small?19:26}/><View><Text style={{color:muted,fontSize:10}}>{label}</Text><Text style={{color:cream,fontWeight:'bold',fontSize:17}}>{value}</Text></View></View>)}</View>
 <View style={{flexDirection:'row',alignItems:'center',gap:6}}><View style={{flex:1,height:5,borderRadius:4,backgroundColor:'#55412B'}}><View style={{width:'40%',height:5,borderRadius:4,backgroundColor:gold}}/></View><Text style={{color:gold,fontSize:10,fontWeight:'bold'}}>40%</Text></View>
 {!small&&<><View style={{flexDirection:'row',gap:3}}>{items.map(({Icon,label,value})=><View key={label} style={{flex:1,minWidth:0,paddingVertical:5,paddingHorizontal:2,borderWidth:1,borderColor:'#5F492C',borderRadius:11,backgroundColor:'#181411',alignItems:'center'}}><Icon color={gold} size={19}/><Text numberOfLines={1} adjustsFontSizeToFit style={{color:cream,fontSize:10}}>{label}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{color:gold,fontSize:11,fontWeight:'bold'}}>{value}</Text></View>)}</View><Text style={{fontSize:9,color:muted}}>Данные: 07.12 12:00</Text></>}
 </View><Text style={s.muted}>Предпросмотр · условные данные</Text></View>;
}
export function WidgetPanel({state}:{state:ReturnType<typeof useProgressWidget>}){
 const toast=useToast(),[size,setSize]=useState<WidgetSize>('medium');
 const sizes=[['small','Малый 4×1'],['medium','Средний 4×2'],['large','Большой 4×3']] as const;
 return <Card><Text style={s.title}>Виджеты Swart Flame</Text><View style={s.row}>{sizes.map(([id,label])=><Btn key={id} label={label} secondary={id!==size} run={()=>setSize(id)}/>)}</View><WidgetPreview size={size}/><Text style={s.muted}>Нажмите на Искры, уровень, задания, уведомления или событие для перехода в приложение. Имя, роль и прогресс могут видеть люди с доступом к рабочему столу. Обновление при открытии приложения и каждую минуту в активном приложении; без фоновой синхронизации.</Text>{!state.available?<Text style={s.muted}>Виджет недоступен в этой сборке.</Text>:<><View style={s.row}><Text style={[s.body,{flex:1}]}>Показывать мои данные</Text><Switch disabled={!state.loggedIn} value={state.enabled} onValueChange={state.toggle}/></View>{!state.loggedIn&&<Text style={s.muted}>Войдите в аккаунт, чтобы включить прогресс.</Text>}<Btn label="Добавить выбранный виджет" secondary run={()=>{try{if(state.pin(size))return;}catch{}toast({kind:'info',title:'Добавьте виджет вручную',body:'Удерживайте свободное место на рабочем столе → Виджеты → Swart Flame.'});}}/>{state.enabled&&<Btn label={state.busy?'Обновление…':'Обновить данные виджета'} disabled={state.busy} secondary run={state.refresh}/>}</>}</Card>;
}
