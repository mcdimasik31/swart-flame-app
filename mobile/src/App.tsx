import React,{useEffect,useRef,useState,useCallback} from 'react';
import {ActivityIndicator,Alert,AppState,BackHandler,FlatList,Linking,Pressable,ScrollView,StatusBar,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {useFonts} from 'expo-font';
import {Image} from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import * as DocumentPicker from 'expo-document-picker';
import {useAudioPlayer,useAudioPlayerStatus,setAudioModeAsync} from 'expo-audio';
import Slider from '@react-native-community/slider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Heart,Search,Play,Pause,SkipBack,SkipForward,Shuffle,Repeat,UserRound,Bell} from 'lucide-react-native';
import Animated,{FadeInDown} from 'react-native-reanimated';
import {fonts} from './fonts';
import Intro from './Intro';
import {PermissionIntro,NotificationCenter,useNotificationDelivery} from './notifications';
import HomeScreen,{EventsScreen} from './HomeScreen';
import BonusScreen from './BonusScreen';
import type {Banner} from './BannerCarousel';
import AccountScreen from './AccountScreen';
import {ToastProvider,useToast} from './Toast';
import {Profile,MaxPost,accountConfigured,restoreProfile,readMaxPosts,quoteProduct,friendlyError,readBannerImages,recordVisit,VisitMonth} from './account';
import {useReducedMotion} from 'react-native-reanimated';
import {font,gold,charcoal,darkTheme,Theme} from './theme';
import SideDrawer,{Section} from './SideDrawer';
import BottomMenu from './BottomMenu';
import {Catalog,Entry,initialCatalog,readCache,fetchCatalog,configured,safeHttps,title,body} from './catalog';

void SplashScreen.preventAutoHideAsync().catch(()=>{});
const brand=require('../assets/brand.png');
type Prefs={favorites:string[]};
const defaults:Prefs={favorites:[]};
const PREF='sf.settings.v1';
function cleanPrefs(value:unknown):Prefs {
 const p=value as Partial<Prefs>|null;
 return {favorites:Array.isArray(p?.favorites)?p.favorites.filter((x):x is string=>typeof x==='string'):[]};
}
function Txt({children,theme,size=14,bold=false,muted=false,style}:{children:React.ReactNode;theme:Theme;size?:number;bold?:boolean;muted?:boolean;style?:any}){
 return <Text style={[{color:muted?theme.muted:theme.text,fontFamily:bold?font.bold:font.regular,fontSize:size,lineHeight:Math.ceil(size*1.45)},style]}>{children}</Text>;
}
function Card({theme,children,style}:{theme:Theme;children:React.ReactNode;style?:any}){
 return <View style={[styles.card,{backgroundColor:theme.surface,borderColor:theme.line},style]}>{children}</View>;
}
function Action({label,onPress,secondary=false,theme,disabled=false}:{label:string;onPress:()=>void;secondary?:boolean;theme:Theme;disabled?:boolean}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>[styles.action,{backgroundColor:secondary?theme.surface:gold,borderColor:secondary?theme.line:gold,opacity:disabled?0.4:pressed?0.7:1}]}><Text style={{fontFamily:font.semi,fontSize:13,color:secondary?theme.text:charcoal,textAlign:'center'}}>{label}</Text></Pressable>;
}
function Art({url='',style}:{url?:string;style?:any}){
 return <Image source={safeHttps(url)?{uri:url}:brand} placeholder={brand} contentFit={safeHttps(url)?'cover':'contain'} transition={180} cachePolicy="memory-disk" style={[{backgroundColor:charcoal,borderRadius:12},style]}/>;
}
function Heading({theme,title:heading,sub}:{theme:Theme;title:string;sub:string}){
 return <View style={{gap:3,marginBottom:7}}><Txt theme={theme} size={29} bold>{heading}</Txt><Txt theme={theme} muted>{sub}</Txt></View>;
}
function Empty({theme,children}:{theme:Theme;children:React.ReactNode}){return <Card theme={theme}><Txt theme={theme} muted>{children}</Txt></Card>;}
async function open(url:string){if(!safeHttps(url))return;try{await Linking.openURL(url);}catch{Alert.alert('Не удалось открыть ссылку');}}
function Books({books,theme,favorites,toggle,purchase}:{books:Entry[];theme:Theme;favorites:string[];toggle:(id:string)=>void;purchase:(item:Entry)=>void}){
 const [query,setQuery]=useState(''),[only,setOnly]=useState(false);
 const q=query.toLocaleLowerCase().trim();
 const list=books.filter(e=>(!only||favorites.includes(e.id))&&(title(e)+' '+body(e)).toLocaleLowerCase().includes(q));
 return <FlatList data={list} keyExtractor={e=>e.id} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" ListHeaderComponent={<View style={{gap:12,marginBottom:12}}><Heading theme={theme} title={'Книги'} sub={'Библиотека автора'}/><View style={[styles.search,{backgroundColor:theme.surface,borderColor:theme.line}]}><Search color={theme.muted} size={20}/><TextInput value={query} onChangeText={setQuery} placeholder={'Поиск книг'} placeholderTextColor={theme.muted} style={{flex:1,color:theme.text,fontFamily:font.regular,fontSize:14}}/></View><View style={styles.row}><Action label={'Все'} theme={theme} secondary={only} onPress={()=>setOnly(false)}/><Action label={'Избранное'} theme={theme} secondary={!only} onPress={()=>setOnly(true)}/></View></View>}
 ListEmptyComponent={<Empty theme={theme}>{books.length===0?'Книги пока не добавлены.':'Ничего не найдено.'}</Empty>}
 renderItem={({item})=><Card theme={theme}><View style={[styles.row,{alignItems:'flex-start'}]}><Art url={item.image} style={{width:90,height:128}}/><View style={{flex:1,gap:5}}><Txt theme={theme} bold size={17}>{title(item)}</Txt><Txt theme={theme} muted>{body(item)}</Txt></View><Pressable accessibilityLabel={'Избранное'} accessibilityRole="button" accessibilityState={{selected:favorites.includes(item.id)}} onPress={()=>toggle(item.id)} hitSlop={9}><Heart color={favorites.includes(item.id)?gold:theme.muted} fill={favorites.includes(item.id)?gold:'transparent'}/></Pressable></View>{item.read?<Action theme={theme} label={'Читать онлайн'} onPress={()=>void open(item.read)}/>:(item.buy||item.productId)?<Action theme={theme} label={'Купить'} onPress={()=>purchase(item)}/>:<Txt theme={theme} muted size={12}>{'Ссылка пока недоступна'}</Txt>}</Card>}
 ItemSeparatorComponent={()=> <View style={{height:12}}/>}/>;
}
type Track={id:string;name:string;uri:string;image?:string};
function clock(seconds:number){const n=Math.max(0,Math.floor(seconds||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
function AuthorScreen({catalog,theme}:{catalog:Catalog;theme:Theme}){
 const a=catalog.author;return <ScrollView contentContainerStyle={styles.content}><Heading theme={theme} title={'Создатель'} sub={'Творчество и биография'}/><Card theme={theme} style={{alignItems:'center'}}><Art url={a.photo} style={{width:152,height:152,borderRadius:76}}/><Txt theme={theme} size={24} bold>{a.name}</Txt><Txt theme={theme} bold>{'Биография'}</Txt><Txt theme={theme}>{a.bioRu||'Биография будет добавлена позже.'}</Txt>{a.links.map((link,i)=><Action key={i} theme={theme} secondary label={link.label} onPress={()=>void open(link.url)}/>)}</Card></ScrollView>;
}
function ContentScreen({heading,sub,entries,theme,empty,action,purchase}:{heading:string;sub:string;entries:Entry[];theme:Theme;empty:string;action:string;purchase:(item:Entry)=>void}){
 return <FlatList data={entries} keyExtractor={e=>e.id} contentContainerStyle={styles.content}
 ListHeaderComponent={<Heading theme={theme} title={heading} sub={sub}/>}
 ListEmptyComponent={<Empty theme={theme}>{empty}</Empty>}
 renderItem={({item})=><Card theme={theme}>{item.image!==''&&<Art url={item.image} style={{width:'100%',height:180}}/>}<Txt theme={theme} bold size={19}>{title(item)}</Txt><Txt theme={theme}>{body(item)}</Txt>{(item.buy||item.read||item.productId)&&<Action theme={theme} label={action} onPress={()=>{if(item.buy||item.productId)purchase(item);else void open(item.read);}}/>}</Card>}
 ItemSeparatorComponent={()=> <View style={{height:12}}/>}/>;
}
function Shell(){
 const toast=useToast();
 const [prefs,setPrefs]=useState(defaults),[ready,setReady]=useState(false);
 const [catalog,setCatalog]=useState(initialCatalog),[refreshing,setRefreshing]=useState(false),[offline,setOffline]=useState(false);
 const [selected,setSelected]=useState<Section|'account'|'notifications'|'events'|'bonuses'>('home');
 const [drawerOpen,setDrawerOpen]=useState(false);
 const [profile,setProfile]=useState<Profile|null>(null),[restoring,setRestoring]=useState(accountConfigured);
 const [maxPosts,setMaxPosts]=useState<MaxPost[]>([]);
 const delivery=useNotificationDelivery(profile);
 const [banners,setBanners]=useState<Banner[]>([]),[visits,setVisits]=useState<VisitMonth|null>(null),[visitBusy,setVisitBusy]=useState(false),[visitError,setVisitError]=useState(false);
 const visitJob=useRef(0);
 const checkVisit=useCallback(async()=>{if(!profile)return;const run=++visitJob.current;setVisitBusy(true);setVisitError(false);try{const data=await recordVisit();if(run===visitJob.current)setVisits(data);}catch{if(run===visitJob.current)setVisitError(true);}finally{if(run===visitJob.current)setVisitBusy(false);}},[profile?.id]);
 useEffect(()=>{setVisits(null);setVisitError(false);setVisitBusy(false);if(profile)void checkVisit();const sub=AppState.addEventListener('change',s=>{if(s==='active'&&profile)void checkVisit();});return()=>{visitJob.current++;sub.remove();};},[checkVisit]);
 useEffect(()=>{let active=true;void restoreProfile().then(p=>{if(active)setProfile(p);}).catch(()=>{}).finally(()=>{if(active)setRestoring(false);});return()=>{active=false;};},[]);
 const theme=darkTheme;
 const reducedMotion=useReducedMotion();
 const [track,setTrack]=useState<Track|null>(null),[queue,setQueue]=useState<Track[]>([]),[shuffle,setShuffle]=useState(false),[repeat,setRepeat]=useState(0);
 const player=useAudioPlayer(null,{updateInterval:400});const status=useAudioPlayerStatus(player);
 const busy=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{let active=true;AsyncStorage.getItem(PREF).then(v=>{if(active&&v)setPrefs(cleanPrefs(JSON.parse(v)));}).catch(()=>{}).finally(()=>{if(active)setReady(true);});return()=>{active=false;};},[]);
 useEffect(()=>{if(ready)void AsyncStorage.setItem(PREF,JSON.stringify(prefs)).catch(()=>{});},[prefs,ready]);
 const refresh=useCallback(async()=>{if((!configured&&!accountConfigured)||busy.current)return;busy.current=true;setRefreshing(true);try{const jobs:Promise<void>[]=[];if(configured)jobs.push(fetchCatalog().then(data=>{if(mounted.current)setCatalog(data);}));if(accountConfigured){jobs.push(readMaxPosts().then(data=>{if(mounted.current)setMaxPosts(data);}));jobs.push(readBannerImages().then(data=>{if(mounted.current)setBanners(data);}).catch(()=>{}));}const results=await Promise.allSettled(jobs);if(mounted.current)setOffline(results.some(r=>r.status==='rejected'));}catch{if(mounted.current)setOffline(true);}finally{busy.current=false;if(mounted.current)setRefreshing(false);}},[]);
 useEffect(()=>{let active=true;void readCache().then(c=>{if(active){setCatalog(c);void refresh();}});return()=>{active=false;};},[refresh]);
 useEffect(()=>{const sub=AppState.addEventListener('change',s=>{if(s==='active')void refresh();});return()=>sub.remove();},[refresh]);
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(drawerOpen){setDrawerOpen(false);return true;}if(selected!=='home'){setSelected('home');return true;}return false;});return()=>sub.remove();},[selected,drawerOpen]);
 const play=async(next:Track,list:Track[])=>{try{await setAudioModeAsync({playsInSilentMode:true,shouldPlayInBackground:true,interruptionMode:'doNotMix'});player.replace({uri:next.uri});player.setActiveForLockScreen(true,{title:next.name,artist:'Swart Flame',...(next.image&&safeHttps(next.image)?{artworkUrl:next.image}:{})});player.play();setTrack(next);setQueue(list);}catch{toast({kind:'error',title:'Ошибка воспроизведения'});}};
 const navigateTrack=(delta:number,auto=false)=>{if(!track||!queue.length)return;const i=queue.findIndex(e=>e.id===track.id);let next=i+delta;if(shuffle&&queue.length>1){next=(i+1+Math.floor(Math.random()*(queue.length-1)))%queue.length;}if(next>=queue.length||next<0){if(auto&&repeat!==2)return;next=(next+queue.length)%queue.length;}void play(queue[next],queue);};
 useEffect(()=>{player.loop=repeat===1;},[player,repeat]);
 useEffect(()=>{if(status.didJustFinish&&repeat!==1)navigateTrack(1,true);},[status.didJustFinish]);
 const chooseFile=async()=>{try{const result=await DocumentPicker.getDocumentAsync({type:'audio/*',copyToCacheDirectory:true});if(!result.canceled){const a=result.assets[0];const next={id:'local:'+a.uri,name:a.name,uri:a.uri};await play(next,[next]);}}catch{toast({kind:'error',title:'Не удалось открыть аудиофайл'});}};
 const tracks=catalog.tracks.filter(e=>safeHttps(e.audio)).map(e=>({id:e.id,name:title(e),uri:e.audio,image:e.image}));
 const playing=status.playing;
 const togglePlay=()=>{if(!track)return;if(playing)player.pause();else player.play();};

 const purchase=async(item:Entry)=>{
  if(item.productId){
   if(!profile){setSelected('account');toast({kind:'info',title:'Скидка 10%',body:'Войдите, чтобы получить персональную цену.'});return;}
   try{const q=await quoteProduct(item.productId);const money=(n:number)=>(n/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';Alert.alert(q.name,'Обычная цена: '+money(q.original_kopecks)+'\nВаша цена: '+money(q.final_kopecks)+'\nСкидка 10%. Оплата пока не подключена.');}catch(e){toast({kind:'error',title:'Цена не подтверждена',body:friendlyError(e)});}
  }else if(item.buy){Alert.alert('Внешний магазин','Скидка Swart Flame применяется только при поддержке магазином. Открыть страницу?', [{text:'Отмена',style:'cancel'},{text:'Открыть',onPress:()=>void open(item.buy)}]);}
 };
 if(!ready)return <View style={{flex:1,backgroundColor:theme.background,justifyContent:'center'}}><ActivityIndicator color={gold}/></View>;
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}} edges={['top','left','right']}><StatusBar barStyle="light-content"/><View style={[styles.header,{borderBottomColor:theme.line}]}><Art style={{width:48,height:48}}/><View style={{flex:1}}><Txt theme={theme} size={19} bold>Swart Flame</Txt><Txt theme={theme} size={11} muted>Черное Пламя</Txt></View><Pressable accessibilityRole="button" accessibilityLabel="Уведомления" onPress={()=>setSelected('notifications')} style={{padding:8}}><Bell color={gold} size={23}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Личный кабинет" onPress={()=>setSelected('account')} style={{padding:10}}><UserRound color={gold} size={25}/></Pressable></View>
 {offline&&<View style={{paddingHorizontal:16,paddingVertical:6}}><Txt theme={theme} muted size={12}>Нет связи · сохранённые данные</Txt></View>}
 <Animated.View key={selected} entering={reducedMotion?undefined:FadeInDown.duration(220)} style={{flex:1}}>
 {selected==='home'&&<HomeScreen catalog={catalog} maxPosts={maxPosts} refreshing={refreshing} refresh={()=>void refresh()} canRefresh={configured||accountConfigured} banners={banners} onEvents={()=>setSelected('events')} onBonuses={()=>setSelected('bonuses')}/>}
 {selected==='events'&&<EventsScreen catalog={catalog}/>}
 {selected==='bonuses'&&<BonusScreen profile={profile} data={visits} busy={visitBusy} error={visitError} onLogin={()=>setSelected('account')} onRefresh={()=>void checkVisit()}/>}
 {selected==='notifications'&&<NotificationCenter profile={profile} delivery={delivery} onLogin={()=>setSelected('account')}/>}
 {selected==='account'&&<AccountScreen profile={profile} onProfile={setProfile} restoring={restoring}/>}
 {selected==='books'&&<Books books={catalog.books} theme={theme} favorites={prefs.favorites} purchase={item=>void purchase(item)} toggle={id=>setPrefs(p=>({...p,favorites:p.favorites.includes(id)?p.favorites.filter(x=>x!==id):[...p.favorites,id]}))}/>}
 {selected==='music'&&<FlatList data={catalog.tracks} keyExtractor={e=>e.id} contentContainerStyle={styles.content} ListHeaderComponent={<View style={{gap:14,marginBottom:14}}><Heading theme={theme} title={'Музыка'} sub={'Авторские композиции'}/><View style={styles.hero}><Art url={track?.image} style={{width:166,height:166,alignSelf:'center'}}/><Text style={{color:'white',fontFamily:font.bold,fontSize:18,textAlign:'center'}}>{track?.name||'Выбери композицию'}</Text><Slider value={status.currentTime||0} minimumValue={0} maximumValue={status.duration||1} onSlidingComplete={v=>void player.seekTo(v)} disabled={!track||!status.duration} minimumTrackTintColor={gold} maximumTrackTintColor="#555" thumbTintColor={gold}/><View style={[styles.row,{justifyContent:'space-between'}]}><Text style={styles.time}>{clock(status.currentTime)}</Text><Text style={styles.time}>{clock(status.duration)}</Text></View><View style={[styles.row,{justifyContent:'center'}]}><Pressable accessibilityLabel={'Предыдущий'} onPress={()=>navigateTrack(-1)}><SkipBack color={gold}/></Pressable><Pressable accessibilityLabel={playing?'Пауза':'Играть'} onPress={togglePlay} disabled={!track} style={styles.play}>{playing?<Pause color={charcoal}/>:<Play color={charcoal}/>}</Pressable><Pressable accessibilityLabel={'Следующий'} onPress={()=>navigateTrack(1)}><SkipForward color={gold}/></Pressable></View><View style={[styles.row,{justifyContent:'center'}]}><Pressable accessibilityLabel={'Случайный порядок'} accessibilityState={{selected:shuffle}} onPress={()=>setShuffle(x=>!x)} style={{padding:12}}><Shuffle color={shuffle?gold:'#AAA'}/></Pressable><Pressable accessibilityLabel={'Повтор'} onPress={()=>setRepeat(x=>(x+1)%3)} style={styles.row}><Repeat color={repeat?gold:'#AAA'}/><Text style={styles.time}>{repeat===1?'1':repeat===2?'∞':'—'}</Text></Pressable></View></View><Action label={'Открыть аудиофайл'} theme={theme} secondary onPress={()=>void chooseFile()}/></View>}
 ListEmptyComponent={<Empty theme={theme}>{'Авторские треки пока не опубликованы.'}</Empty>} renderItem={({item})=><Card theme={theme}><View style={styles.row}><Art url={item.image} style={{width:56,height:56}}/><View style={{flex:1}}><Txt theme={theme} bold>{title(item)}</Txt><Txt theme={theme} muted size={12}>Swart Flame</Txt></View><Pressable disabled={!safeHttps(item.audio)} accessibilityLabel={'Воспроизвести'} onPress={()=>{const next=tracks.find(x=>x.id===item.id);if(next)void play(next,tracks);}}><Play color={safeHttps(item.audio)?theme.activeText:theme.muted}/></Pressable></View></Card>} ItemSeparatorComponent={()=> <View style={{height:12}}/>}/>}
 {selected==='creator'&&<AuthorScreen catalog={catalog} theme={theme}/>}
 {selected==='merch'&&<ContentScreen heading="Мерч" sub="Фирменная коллекция" entries={catalog.merch} theme={theme} empty="Товары пока не добавлены." action="Купить" purchase={item=>void purchase(item)}/>}
 {selected==='treasure'&&<ContentScreen heading="Казачий клад" sub="Тематический проект" entries={catalog.treasure} theme={theme} empty="Материалы пока не опубликованы." action="Подробнее" purchase={item=>void purchase(item)}/>}
 {selected==='tournament'&&<ContentScreen heading="Турнир" sub="События и соревнования" entries={catalog.tournament} theme={theme} empty="Информация о турнирах пока не опубликована." action="Подробнее" purchase={item=>void purchase(item)}/>}
 {selected==='game'&&<ContentScreen heading="Игра" sub="Игровые проекты Swart Flame" entries={catalog.game} theme={theme} empty="Информация об игре пока не опубликована." action="Подробнее" purchase={item=>void purchase(item)}/>}
 {selected==='contacts'&&<ScrollView contentContainerStyle={styles.content}><Heading theme={theme} title="Контакты" sub="Официальные ресурсы"/>{catalog.author.links.length===0?<Empty theme={theme}>Контакты пока не добавлены.</Empty>:catalog.author.links.map((link,i)=><Card key={i} theme={theme}><Action theme={theme} label={link.label} secondary onPress={()=>void open(link.url)}/></Card>)}</ScrollView>}
 </Animated.View>
 {selected!=='music'&&track&&<View style={[styles.mini,{backgroundColor:theme.surface,borderColor:theme.line}]}><Pressable onPress={()=>setSelected('music')} style={{flex:1}}><Txt theme={theme} bold>{track.name}</Txt></Pressable><Pressable onPress={togglePlay} accessibilityLabel={playing?'Пауза':'Играть'}>{playing?<Pause color={theme.activeText}/>:<Play color={theme.activeText}/>}</Pressable></View>}
 <BottomMenu selected={selected} opened={drawerOpen} onOpen={()=>setDrawerOpen(x=>!x)}/>
 <SideDrawer open={drawerOpen} close={()=>setDrawerOpen(false)} selected={selected==='account'||selected==='notifications'||selected==='events'||selected==='bonuses'?null:selected} select={section=>{setSelected(section);setDrawerOpen(false);}} reducedMotion={reducedMotion} refresh={(configured||accountConfigured)?()=>void refresh():undefined} refreshing={refreshing}/>
 </SafeAreaView>;
}
export default function App(){
 const [loaded,error]=useFonts(fonts);
 const [intro,setIntro]=useState(true);
 if(!loaded&&!error)return null;
 return <SafeAreaProvider>{intro?<Intro done={()=>setIntro(false)}/>:<ToastProvider><Shell/><PermissionIntro/></ToastProvider>}</SafeAreaProvider>;
}
const styles=StyleSheet.create({content:{padding:16,gap:12,paddingBottom:24},card:{borderRadius:19,padding:15,borderWidth:1,gap:10},header:{paddingHorizontal:16,paddingVertical:9,flexDirection:'row',alignItems:'center',gap:12,borderBottomWidth:StyleSheet.hairlineWidth},row:{flexDirection:'row',alignItems:'center',gap:12,flexWrap:'wrap'},action:{paddingHorizontal:14,paddingVertical:12,borderRadius:12,borderWidth:1,minHeight:44,justifyContent:'center'},hero:{backgroundColor:charcoal,padding:18,borderRadius:22,gap:10},search:{flexDirection:'row',alignItems:'center',borderRadius:14,borderWidth:1,paddingHorizontal:12,minHeight:50,gap:8},time:{color:'#D0D0D0',fontFamily:font.medium,fontSize:12},play:{width:56,height:56,borderRadius:28,backgroundColor:gold,alignItems:'center',justifyContent:'center'},mini:{marginHorizontal:12,padding:12,borderRadius:14,borderWidth:1,flexDirection:'row',alignItems:'center',gap:12}});
