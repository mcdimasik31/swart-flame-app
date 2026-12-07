import React,{useEffect,useState,useCallback,useRef} from 'react';
import {AppState,Alert,Linking,Modal,Pressable,ScrollView,StyleSheet,Switch,Text,View} from 'react-native';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Bell,BookOpen,Gift,Trophy,ShoppingBag,Clock,ShieldCheck,Mail,Image as ImageIcon,Newspaper,CheckCircle2} from 'lucide-react-native';
import {z} from 'zod';
import {Profile,authorized,accountConfigured,noticeTarget} from './account';
import {useDialog} from './Dialog';
import {useToast} from './Toast';
import {noticeError,isMissingNoticeRpc} from './noticeErrors';
import {channelId,soundFile,newNotices,NoticeSnapshot} from './noticeSnapshot';
import {charcoal,gold,font} from './theme';
const permissionKey='sf.permissions.intro.v1';
const projectId=String(Constants.expoConfig?.extra?.eas?.projectId??'');
const pushConfigured=/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(projectId);
const kinds={news:{label:'Новости',icon:Newspaper},promotion:{label:'Акции',icon:ShoppingBag},giveaway:{label:'Розыгрыши',icon:Gift},tournament:{label:'Турниры',icon:Trophy},book:{label:'Книги',icon:BookOpen},reminder:{label:'Напоминания',icon:Clock},account:{label:'Аккаунт',icon:ShieldCheck}};
type Kind=keyof typeof kinds;
const itemSchema=z.object({id:z.string().uuid(),kind:z.enum(['news','promotion','giveaway','tournament','book','reminder','account']),title:z.string(),body:z.string(),created_at:z.string(),read_at:z.string().nullable()});
type Notice=z.infer<typeof itemSchema>;
Notifications.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:false})});
async function channels(){
 await Promise.all(Object.entries(kinds).map(([id,k])=>Notifications.setNotificationChannelAsync(channelId(id),{name:k.label+' · Swart Flame',importance:Notifications.AndroidImportance.HIGH,lightColor:gold,sound:soundFile,enableVibrate:true,vibrationPattern:[0,120,80,120]})));
}
export async function askNotifications(){
 await channels();
 const current=await Notifications.getPermissionsAsync();
 if(current.granted)return true;
 if(!current.canAskAgain)return false;
 return (await Notifications.requestPermissionsAsync()).granted;
}
export function PermissionIntro(){
 const [visible,setVisible]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;void AsyncStorage.getItem(permissionKey).then(v=>{if(active&&!v)setVisible(true);}).catch(()=>{});return()=>{active=false;};},[]);
 const finish=async(request:boolean)=>{
  if(busy)return;setBusy(true);
  try{if(request)await askNotifications();await AsyncStorage.setItem(permissionKey,'1');setVisible(false);}catch{Alert.alert('Не удалось запросить разрешение','Разрешение можно изменить в центре уведомлений.');setVisible(false);}finally{setBusy(false);}
 };
 return <Modal visible={visible} transparent animationType="fade" onRequestClose={()=>void finish(false)}>
  <View style={styles.overlay}><View style={styles.card}>
  <Bell color={gold} size={34}/><Text style={styles.heading}>Разрешения приложения</Text>
  <Text style={styles.body}>Выберите, хотите ли вы получать новости, акции и напоминания. Отказ не ограничит доступ к приложению.</Text>
  <View style={styles.row}><Bell color={gold} size={22}/><Text style={styles.flexText}>Уведомления и обычные напоминания</Text></View>
  <View style={styles.row}><ImageIcon color={gold} size={22}/><Text style={styles.flexText}>Фото и видео — доступ к выбранным файлам при необходимости</Text></View>
  <View style={styles.row}><Clock color={gold} size={22}/><Text style={styles.flexText}>Точные будильники — отдельное разрешение при появлении функции</Text></View>
  <Pressable disabled={busy} style={styles.button} onPress={()=>void finish(true)}><Text style={styles.buttonText}>Разрешить уведомления</Text></Pressable>
  <Pressable disabled={busy} style={{padding:12}} onPress={()=>void finish(false)}><Text style={styles.gold}>Не сейчас</Text></Pressable>
  </View></View>
 </Modal>;
}
async function rpc(name:string,body:Record<string,unknown>){return authorized('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(body)});}
async function ack(data:Record<string,unknown>|undefined){
 const id=data?.notificationId;
 if(typeof id==='string'&&z.string().uuid().safeParse(id).success)await rpc('sf_ack_notice',{p_id:id});
}
export function useNotificationDelivery(profile:Profile|null,onOpen:(id?:string)=>void){
 const [granted,setGranted]=useState(false),[connected,setConnected]=useState(false),[unread,setUnread]=useState(0),[revision,setRevision]=useState(0);
 const unreadSequence=useRef(0),snapshot=useRef<NoticeSnapshot|null>(null),connectedRef=useRef(false),openRef=useRef(onOpen),pollLock=useRef(false),owner=useRef(profile?.id);
 openRef.current=onOpen;owner.current=profile?.id;
 const refreshUnread=useCallback(async()=>{
  if(pollLock.current)return;
  const uid=profile?.id;if(!uid){setUnread(0);return;}
  pollLock.current=true;const seq=++unreadSequence.current;
  try{
   let next:NoticeSnapshot;
   try{next=z.object({count:z.number().int().nonnegative(),recent:z.array(z.object({id:z.string(),kind:z.string(),created_at:z.string()}))}).parse(await rpc('sf_notice_snapshot',{}));}
   catch{const count=z.number().int().nonnegative().parse(await rpc('sf_notice_unread_count',{}));if(seq===unreadSequence.current&&owner.current===uid)setUnread(count);return;}
   if(seq!==unreadSequence.current||owner.current!==uid)return;
   const fresh=newNotices(snapshot.current,next);
   const changed=!snapshot.current||snapshot.current.count!==next.count||fresh.length>0;
   snapshot.current=next;setUnread(next.count);if(changed)setRevision(x=>x+1);
   // When remote delivery is not connected, announce newly observed notices once in foreground.
   // Native Android channel handles sound/vibration, including silent mode.
   if(fresh.length&&!connectedRef.current&&AppState.currentState==='active'&&(await Notifications.getPermissionsAsync()).granted&&owner.current===uid){
    await channels();
    if(owner.current!==uid||connectedRef.current||AppState.currentState!=='active')return;
    await Notifications.scheduleNotificationAsync({content:{title:'Swart Flame',body:fresh.length===1?'У вас новое уведомление.':'Новые уведомления: '+fresh.length,sound:soundFile,data:{localNotice:true}},trigger:{channelId:channelId(fresh[0].kind)}});
   }
  }catch{}finally{pollLock.current=false;}
 },[profile?.id]);
 useEffect(()=>{snapshot.current=null;setUnread(0);void refreshUnread();const sub=AppState.addEventListener('change',s=>{if(s==='active')void refreshUnread();});const timer=setInterval(()=>{if(AppState.currentState==='active')void refreshUnread();},12000);return()=>{unreadSequence.current++;sub.remove();clearInterval(timer);};},[refreshUnread]);
 const sync=useCallback(async()=>{
  try{
   await channels();const p=await Notifications.getPermissionsAsync();setGranted(p.granted);
   if(!profile||!accountConfigured){connectedRef.current=false;setConnected(false);return;}
   if(!p.granted||!pushConfigured){
    const old=await SecureStore.getItemAsync('sf.push.token');
    if(old)await rpc('sf_remove_device',{p_token:old}).catch(()=>{});
    connectedRef.current=false;setConnected(false);return;
   }
   await channels();
   const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;
   try{await rpc('sf_register_device_v2',{p_token:token});}catch{await rpc('sf_register_device',{p_token:token});}
   await SecureStore.setItemAsync('sf.push.token',token);connectedRef.current=true;setConnected(true);
  }catch{connectedRef.current=false;setConnected(false);}
 },[profile?.id]);
 useEffect(()=>{void sync();const app=AppState.addEventListener('change',s=>{if(s==='active')void sync();});return()=>app.remove();},[sync]);
 useEffect(()=>{
  if(!profile)return;
  const r=Notifications.addNotificationReceivedListener(n=>{void ack(n.request.content.data).catch(()=>{});void refreshUnread();});
  const handle=(n:Notifications.NotificationResponse)=>{const d=n.notification.request.content.data;if(d?.notificationId||d?.localNotice){void ack(d).catch(()=>{});void refreshUnread();openRef.current(typeof d.notificationId==='string'?d.notificationId:undefined);}void Notifications.clearLastNotificationResponseAsync().catch(()=>{});};
  const s=Notifications.addNotificationResponseReceivedListener(handle);
  void Notifications.getLastNotificationResponseAsync().then(n=>{if(n)handle(n);}).catch(()=>{});
  return()=>{r.remove();s.remove();};
 },[profile?.id]);
 const applyUnread=(count:number)=>{unreadSequence.current++;setUnread(count);};
 return {granted,connected,sync,unread,refreshUnread,revision,applyUnread};
}
type Delivery=ReturnType<typeof useNotificationDelivery>;
export function NotificationCenter({profile,delivery,onLogin}:{profile:Profile|null;delivery:Delivery;onLogin:()=>void}){
 const dialog=useDialog(),toast=useToast();
 const generation=useRef(0),mutation=useRef(false),owner=useRef(profile?.id);owner.current=profile?.id;
 const [muted,setMuted]=useState<string[]>([]),[categoriesReady,setCategoriesReady]=useState(false);
 const [items,setItems]=useState<Notice[]>([]),[fallback,setFallback]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const refresh=async()=>{
  if(mutation.current)return;
  const uid=profile?.id,seq=++generation.current;
  if(!uid){setItems([]);return;}
  setBusy(true);
  try{
   let a:unknown;
   try{a=await rpc('sf_notice_list',{});}catch(e){if(!isMissingNoticeRpc(e))throw e;a=await authorized('/rest/v1/sf_notices?select=id,kind,title,body,created_at,read_at&order=created_at.desc&limit=100');}
   const rows=z.array(itemSchema).parse(a);
   if(seq!==generation.current||owner.current!==uid)return;
   setItems(rows);setMessage('');
   void delivery.refreshUnread();
   try{const categories=z.array(z.string()).parse(await rpc('sf_notice_categories',{}));if(seq===generation.current&&owner.current===uid){setMuted(categories);setCategoriesReady(true);}}catch{}
   try{const b=await rpc('sf_email_preference',{});if(seq===generation.current&&owner.current===uid)setFallback(b===true);}catch{}
  }catch(e){if(seq===generation.current&&owner.current===uid)setMessage(noticeError(e,'Не удалось обновить уведомления.'));}
  finally{if(seq===generation.current&&owner.current===uid)setBusy(false);}
 };
 useEffect(()=>{setItems([]);setMessage('');setMuted([]);setCategoriesReady(false);return()=>{generation.current++;};},[profile?.id]);
 useEffect(()=>{void refresh();},[profile?.id,delivery.revision]);
 const changeEmail=async(v:boolean)=>{
  if(busy||!profile)return;setBusy(true);
  try{await rpc('sf_set_email_preference',{p_enabled:v});setFallback(v);}catch{setMessage('Не удалось сохранить настройку.');}finally{setBusy(false);}
 };
 const updateAll=async(clear:boolean)=>{
  if(!profile||mutation.current)return;
  const uid=profile.id;
  mutation.current=true;generation.current++;setBusy(true);setMessage('');
  let succeeded=false;
  try{
   let count:number;
   try{const r=z.object({affected:z.number().int().nonnegative(),unread:z.number().int().nonnegative()}).parse(await rpc('sf_notice_change_all',{p_clear:clear}));count=r.unread;}
   catch(e){if(!isMissingNoticeRpc(e))throw e;await rpc(clear?'sf_notice_dismiss_all':'sf_notice_mark_all',{});count=0;}
   if(owner.current!==uid)return;
   succeeded=true;
   // Only update local state after the server confirms the operation.
   if(clear)setItems([]);else setItems(rows=>rows.map(r=>({...r,read_at:r.read_at??new Date().toISOString()})));
   delivery.applyUnread(count);
   setMessage('');
   toast({kind:'success',title:clear?'Уведомления очищены':'Все уведомления прочитаны'});
  }catch(e){if(owner.current===uid){const body=noticeError(e,clear?'Не удалось очистить уведомления.':'Не удалось отметить уведомления прочитанными.');setMessage(body);toast({kind:'error',title:'Операция не выполнена',body});}}
  finally{mutation.current=false;if(owner.current===uid){setBusy(false);if(succeeded)void refresh();}}
 };
 const allow=async()=>{
  try{await Linking.openSettings();}catch{setMessage('Не удалось открыть настройки Android.');}
 };
 return <ScrollView contentContainerStyle={styles.content}>
 <Text style={styles.heading}>Уведомления</Text><Text style={styles.gold}>Непрочитанных: {delivery.unread}</Text>
 <View style={styles.card}>
  <View style={styles.row}><Bell color={gold}/><Text style={styles.flexText}>Push-уведомления: {delivery.granted?'разрешены':'отключены'}</Text></View>
  <Text style={styles.muted}>{delivery.connected?'Устройство подключено':pushConfigured?'Доставка ещё не подключена':'Push-сервис пока не настроен'}</Text>
  <Pressable style={styles.button} onPress={()=>void allow()}><Text style={styles.buttonText}>Управление разрешением</Text></Pressable><Pressable style={styles.button} onPress={()=>void (async()=>{try{if(!await askNotifications()){setMessage('Разрешите уведомления в Android.');return;}await Notifications.scheduleNotificationAsync({content:{title:'Swart Flame',body:'Проверка фирменного звука',sound:soundFile},trigger:{channelId:channelId('news')}});await delivery.sync();}catch{setMessage('Не удалось проверить звук.');}})()}><Text style={styles.buttonText}>Проверить звук</Text></Pressable><Text style={styles.muted}>Громкость, звук и вибрацию регулирует Android. При выключенной удалённой доставке новые уведомления проверяются каждые 12 секунд только в открытом приложении.</Text>
  {profile&&categoriesReady&&<View style={{gap:7}}><Text style={styles.gold}>Категории рассылок</Text>{Object.entries(kinds).filter(([id])=>id!=='account').map(([id,k])=><View key={id} style={styles.row}><Text style={styles.flexText}>{k.label}</Text><Switch disabled={busy} value={!muted.includes(id)} onValueChange={v=>{if(busy)return;const uid=profile.id;setBusy(true);void rpc('sf_notice_set_category',{p_kind:id,p_enabled:v}).then(()=>{if(owner.current===uid)setMuted(a=>v?a.filter(x=>x!==id):[...a,id]);}).catch(()=>setMessage('Не удалось сохранить категорию.')).finally(()=>setBusy(false));}}/></View>)}</View>}
  <View style={styles.row}><Mail color={gold}/><Text style={styles.flexText}>Резервная доставка на почту</Text><Switch disabled={busy} value={fallback} onValueChange={v=>{if(!profile){onLogin();return;}void changeEmail(v);}} trackColor={{true:'#79600B'}} thumbColor={fallback?gold:'#BDBDBD'}/></View>
  <Text style={styles.muted}>С вашего согласия отправим письмо при ошибке push или отсутствии подтверждения в течение 30 минут. Иногда письмо может прийти вместе с push.</Text>
 </View>
 {!profile?<Pressable accessibilityRole="button" onPress={onLogin} style={styles.button}><Text style={styles.buttonText}>Войти для получения уведомлений</Text></Pressable>:<Pressable disabled={busy} onPress={()=>void refresh()} style={{padding:10}}><Text style={styles.gold}>{busy?'Обновление…':'Обновить'}</Text></Pressable>}
 {profile&&items.length>0&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}><Pressable disabled={busy} onPress={()=>void updateAll(false)} style={{padding:12,borderRadius:12,backgroundColor:'#383838'}}><Text style={styles.gold}>Прочитать все</Text></Pressable><Pressable disabled={busy} onPress={()=>dialog('Очистить уведомления?','Все текущие уведомления будут скрыты только в вашем аккаунте. Ожидающая доставка этих уведомлений будет остановлена.',[{text:'Отмена',style:'cancel'},{text:'Очистить',style:'destructive',onPress:()=>void updateAll(true)}])} style={{padding:12,borderRadius:12,backgroundColor:'#383838'}}><Text style={styles.gold}>Очистить</Text></Pressable></View>}
 {!!message&&<Text style={styles.muted}>{message}</Text>}
 {items.length===0&&!busy&&<Text style={styles.muted}>Уведомлений нет.</Text>}
 {items.map(n=>{const Icon=kinds[n.kind as Kind].icon;return <Pressable key={n.id} style={styles.card} onPress={()=>{void noticeTarget(n.id).then(p=>dialog(p?.title??n.title,p?.body??n.body)).catch(()=>dialog(n.title,n.body));void rpc('sf_read_notice',{p_id:n.id}).then(()=>{setItems(a=>a.map(x=>x.id===n.id?{...x,read_at:new Date().toISOString()}:x));void delivery.refreshUnread();}).catch(()=>{});}}>
 <View style={styles.row}><Icon color={gold} size={24}/><Text style={[styles.flexText,{fontFamily:font.bold}]}>{n.title}</Text>{n.read_at?<CheckCircle2 color="#A1A1A1" size={17}/>:<Text style={styles.gold}>НОВОЕ</Text>}</View>
 <Text style={styles.muted}>{kinds[n.kind as Kind].label} · {new Date(n.created_at).toLocaleString('ru-RU')}</Text><Text style={styles.body}>{n.body}</Text>
 </Pressable>;})}
 </ScrollView>;
}
const styles=StyleSheet.create({content:{padding:16,gap:12,paddingBottom:24},overlay:{flex:1,backgroundColor:'#000B',justifyContent:'center',padding:18},card:{backgroundColor:'#262626',borderRadius:18,padding:16,gap:12},heading:{fontFamily:font.bold,fontSize:23,color:'#FFF'},body:{fontFamily:font.regular,fontSize:14,color:'#EEE',lineHeight:21},muted:{fontFamily:font.regular,fontSize:12,color:'#BDBDBD',lineHeight:19},row:{flexDirection:'row',alignItems:'center',gap:10},flexText:{flex:1,color:'#FFF',fontFamily:font.medium,fontSize:14},button:{backgroundColor:gold,borderRadius:12,padding:14,alignItems:'center'},buttonText:{color:charcoal,fontFamily:font.bold,fontSize:13},gold:{color:gold,fontFamily:font.semi,fontSize:13,textAlign:'center'}});
