import React,{useEffect,useRef,useState,useCallback,useMemo} from 'react';
import {ActivityIndicator,Alert,AppState,BackHandler,FlatList,Linking,Pressable,ScrollView,StatusBar,StyleSheet,Text,TextInput,View,Switch} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {useFonts} from 'expo-font';
import {Image} from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import * as DocumentPicker from 'expo-document-picker';
import {useAudioPlayer,useAudioPlayerStatus,setAudioModeAsync} from 'expo-audio';
import Slider from '@react-native-community/slider';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Heart,Search,Play,Pause,SkipBack,SkipForward,Shuffle,Repeat,UserRound,Bell,Maximize2,Minimize2,Music,Plus,Check} from 'lucide-react-native';
import Animated,{FadeInDown} from 'react-native-reanimated';
import {fonts} from './fonts';
import Intro from './Intro';
import {PermissionIntro,NotificationCenter,useNotificationDelivery} from './notifications';
import HomeScreen,{EventsScreen} from './HomeScreen';
import BonusScreen from './BonusScreen';
import type {Banner} from './BannerCarousel';
import AccountScreen from './AccountScreen';
import LibraryScreen from './LibraryScreen';
import ShopScreen from './ShopScreen';
import QuestTournament from './QuestTournament';
import GameScreen,{ProjectMaterials} from './GameScreen';
import SupportPanel from './SupportPanel';
import SearchScreen from './SearchScreen';
import StudioScreen from './StudioScreen';
import LoreScreen from './LoreScreen';
import SocialScreen from './SocialScreen';
import EvolutionScreen from './EvolutionScreen';
import {MusicCollection,cleanCollections,orderedTracks,toggleTrack} from './musicCollections';
import Snow from './Season';
import {ToastProvider,useToast} from './Toast';
import {DialogProvider,useDialog} from './Dialog';
import {UpdatePanel,useUpdateCheck} from './UpdatePanel';
import {WidgetPanel,useProgressWidget} from './WidgetPanel';
import {widgetRoute} from './widgetData';
import {Profile,MaxPost,accountConfigured,restoreProfile,readMaxPosts,quoteProduct,friendlyError,readBannerImages,recordVisit,VisitMonth,readStudioPosts,StudioPost,readStudioCatalog,StudioItem,FeedMetric,feedMetrics,interactPost,readPublicCache,savePublicCache,musicLibrary,MusicLibrary,noticeTarget,refreshOwnProfile} from './account';
import {useReducedMotion} from 'react-native-reanimated';
import {font,gold,charcoal,darkTheme,Theme,design} from './theme';
import SideDrawer,{Section} from './SideDrawer';
import SparksShop from './SparksShop';
import BottomMenu from './BottomMenu';
import {Catalog,Entry,initialCatalog,readCache,fetchCatalog,configured,safeHttps,title,body} from './catalog';

void SplashScreen.preventAutoHideAsync().catch(()=>{});
const brand=require('../assets/brand.png');
type Prefs={favorites:string[];playlist:string[];musicCollections:MusicCollection[];snow:boolean;saved:string[]};
const defaults:Prefs={favorites:[],playlist:[],musicCollections:[],snow:true,saved:[]};
const PREF='sf.settings.v1';
function cleanPrefs(value:unknown):Prefs {
 const p=value as Partial<Prefs>|null;
 return {favorites:Array.isArray(p?.favorites)?p.favorites.filter((x):x is string=>typeof x==='string'):[],playlist:Array.isArray(p?.playlist)?p.playlist.filter((x):x is string=>typeof x==='string'):[],musicCollections:cleanCollections(p?.musicCollections),snow:p?.snow!==false,saved:Array.isArray(p?.saved)?p.saved.filter((x):x is string=>typeof x==='string'):[]};
}
function Txt({children,theme,size=14,bold=false,muted=false,style}:{children:React.ReactNode;theme:Theme;size?:number;bold?:boolean;muted?:boolean;style?:any}){
 return <Text style={[{color:muted?theme.muted:theme.text,fontFamily:bold?font.bold:font.regular,fontSize:size,lineHeight:Math.ceil(size*1.45)},style]}>{children}</Text>;
}
function Card({theme,children,style}:{theme:Theme;children:React.ReactNode;style?:any}){
 const reduced=useReducedMotion();return <Animated.View entering={reduced?undefined:FadeInDown.duration(180)} style={[styles.card,{backgroundColor:theme.surface,borderColor:theme.line},style]}>{children}</Animated.View>;
}
function Action({label,onPress,secondary=false,theme,disabled=false}:{label:string;onPress:()=>void;secondary?:boolean;theme:Theme;disabled?:boolean}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={()=>{void Haptics.selectionAsync().catch(()=>{});onPress();}} style={({pressed})=>[styles.action,{backgroundColor:secondary?theme.surface:gold,borderColor:secondary?theme.line:gold,opacity:disabled?0.4:pressed?0.7:1}]}><Text style={{fontFamily:font.semi,fontSize:13,color:secondary?theme.text:charcoal,textAlign:'center'}}>{label}</Text></Pressable>;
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
 const toast=useToast(),dialog=useDialog();const updates=useUpdateCheck();
 const [prefs,setPrefs]=useState(defaults),[ready,setReady]=useState(false);
 const [baseCatalog,setCatalog]=useState(initialCatalog),[studioItems,setStudioItems]=useState<StudioItem[]>([]),[refreshing,setRefreshing]=useState(false),[offline,setOffline]=useState(false);
 const catalog=useMemo<Catalog>(()=>{const catalog:Catalog={...baseCatalog};for(const k of ['books','tracks','merch','treasure','tournament','game','events'] as const){catalog[k]=[...baseCatalog[k],...studioItems.filter(i=>i.section===k).map(i=>({id:'studio-catalog:'+i.id,titleRu:i.title,bodyRu:i.body,image:safeHttps(i.image)?i.image:'',read:safeHttps(i.read_url)?i.read_url:'',buy:safeHttps(i.buy_url)?i.buy_url:'',audio:safeHttps(i.audio)?i.audio:'',date:i.updated_at,productId:''}))];}return catalog;},[baseCatalog,studioItems]);
 const [selected,setSelected]=useState<Section|'account'|'notifications'|'events'|'bonuses'|'studio'|'player'|'search'|'saved'>('home');
 const [drawerOpen,setDrawerOpen]=useState(false);
 const [profile,setProfile]=useState<Profile|null>(null),[restoring,setRestoring]=useState(accountConfigured);
 const widget=useProgressWidget(profile,restoring,selected);
 useEffect(()=>{let active=true;const navigate=(url:string|null)=>{const route=widgetRoute(url);if(active&&route){setDrawerOpen(false);setSelected(route);}};void Linking.getInitialURL().then(navigate).catch(()=>{});const sub=Linking.addEventListener('url',e=>navigate(e.url));return()=>{active=false;sub.remove();};},[]);
 const [maxPosts,setMaxPosts]=useState<MaxPost[]>([]),[studioPosts,setStudioPosts]=useState<StudioPost[]>([]);
 const delivery=useNotificationDelivery(profile,id=>{setDrawerOpen(false);setSelected('notifications');if(id)void noticeTarget(id).then(p=>{if(p){setSelected('home');dialog(p.title,p.body);}}).catch(()=>{});});
 useEffect(()=>{if(selected==='notifications'||selected==='studio')void delivery.refreshUnread();},[selected,delivery.refreshUnread]);
 const [metrics,setMetrics]=useState<Record<string,FeedMetric>>({});const metricLock=useRef(new Set<string>());
 useEffect(()=>{let active=true;setMetrics({});const load=()=>void feedMetrics(!!profile).then(rows=>{if(active)setMetrics(Object.fromEntries(rows.map(r=>[r.post_id,r])));}).catch(()=>{});if(accountConfigured)load();return()=>{active=false;};},[profile?.id,studioPosts]);
 const engage=async(id:string,liked:boolean|null,view:boolean)=>{if(!profile){if(liked!==null){toast({kind:'info',title:'Войдите, чтобы поставить лайк'});setSelected('account');}return;}if(metricLock.current.has(id))return;metricLock.current.add(id);try{const m=await interactPost(id,liked,view);setMetrics(old=>({...old,[id]:m}));}catch(e){if(liked!==null)toast({kind:'error',title:'Реакция не сохранена',body:friendlyError(e)});}finally{metricLock.current.delete(id);}};
 const [banners,setBanners]=useState<Banner[]>([]),[visits,setVisits]=useState<VisitMonth|null>(null),[visitBusy,setVisitBusy]=useState(false),[visitError,setVisitError]=useState(false);
 const visitJob=useRef(0);
 const checkVisit=useCallback(async()=>{if(!profile)return;const run=++visitJob.current;setVisitBusy(true);setVisitError(false);try{const data=await recordVisit();if(run===visitJob.current)setVisits(data);}catch{if(run===visitJob.current)setVisitError(true);}finally{if(run===visitJob.current)setVisitBusy(false);}},[profile?.id]);
 useEffect(()=>{setVisits(null);setVisitError(false);setVisitBusy(false);if(profile)void checkVisit();const sub=AppState.addEventListener('change',s=>{if(s==='active'&&profile)void checkVisit();});return()=>{visitJob.current++;sub.remove();};},[checkVisit]);
 useEffect(()=>{let active=true;void restoreProfile().then(p=>{if(active)setProfile(p);}).catch(()=>{}).finally(()=>{if(active)setRestoring(false);});return()=>{active=false;};},[]);
 const theme=darkTheme;
 const reducedMotion=useReducedMotion();
 const [musicData,setMusicData]=useState<MusicLibrary>({albums:[],details:[]}),[albumId,setAlbumId]=useState<string|null>(null),[showLyrics,setShowLyrics]=useState(false);
 const [playlistOnly,setPlaylistOnly]=useState(false),[musicCollection,setMusicCollection]=useState<string|null>(null),[collectionName,setCollectionName]=useState(''),[musicQuery,setMusicQuery]=useState('');
 const [track,setTrack]=useState<Track|null>(null),[queue,setQueue]=useState<Track[]>([]),[shuffle,setShuffle]=useState(false),[repeat,setRepeat]=useState(0);
 const player=useAudioPlayer(null,{updateInterval:400});const status=useAudioPlayerStatus(player);
 const [sleepUntil,setSleepUntil]=useState(0),[sleepRemaining,setSleepRemaining]=useState(0);const sleepRef=useRef(0);
 const setSleep=(minutes:number)=>{sleepRef.current=minutes?Date.now()+minutes*60000:0;setSleepUntil(sleepRef.current);setSleepRemaining(minutes*60);};
 useEffect(()=>{if(!sleepUntil)return;const tick=()=>{const left=Math.max(0,Math.ceil((sleepUntil-Date.now())/1000));setSleepRemaining(left);if(!left&&sleepRef.current===sleepUntil){sleepRef.current=0;setSleepUntil(0);player.pause();}};const id=setInterval(tick,1000);const sub=AppState.addEventListener('change',s=>{if(s==='active')tick();});tick();return()=>{clearInterval(id);sub.remove();};},[sleepUntil,player]);
 const busy=useRef(false),mounted=useRef(true),feedSequence=useRef(0);
 const [feedError,setFeedError]=useState(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{let active=true;AsyncStorage.getItem(PREF).then(v=>{if(active&&v)setPrefs(cleanPrefs(JSON.parse(v)));}).catch(()=>{}).finally(()=>{if(active)setReady(true);});return()=>{active=false;};},[]);
 useEffect(()=>{if(ready)void AsyncStorage.setItem(PREF,JSON.stringify(prefs)).catch(()=>{});},[prefs,ready]);
 const refreshPosts=useCallback(async()=>{if(!accountConfigured)return;const seq=++feedSequence.current;try{const data=await readStudioPosts();if(mounted.current&&seq===feedSequence.current){setStudioPosts(data);setFeedError(false);savePublicCache({posts:data});}}catch{if(mounted.current&&seq===feedSequence.current)setFeedError(true);}},[]);
 const refresh=useCallback(async()=>{if((!configured&&!accountConfigured)||busy.current)return;busy.current=true;setRefreshing(true);try{const jobs:Promise<void>[]=[];if(configured)jobs.push(fetchCatalog().then(data=>{if(mounted.current)setCatalog(data);}));if(accountConfigured){jobs.push(readMaxPosts().then(data=>{if(mounted.current)setMaxPosts(data);savePublicCache({max:data});}));jobs.push(readBannerImages().then(data=>{if(mounted.current)setBanners(data);savePublicCache({banners:data});}).catch(()=>{}));jobs.push(refreshPosts());jobs.push(readStudioCatalog().then(data=>{if(mounted.current)setStudioItems(data);savePublicCache({catalog:data});}).catch(()=>{}));}const results=await Promise.allSettled(jobs);if(mounted.current)setOffline(results.some(r=>r.status==='rejected'));}catch{if(mounted.current)setOffline(true);}finally{busy.current=false;if(mounted.current)setRefreshing(false);}},[refreshPosts]);
 useEffect(()=>{let active=true;void Promise.all([readCache(),readPublicCache()]).then(([c,s])=>{if(active){setCatalog(c);if(s.posts&&feedSequence.current===0)setStudioPosts(s.posts);if(s.max)setMaxPosts(s.max);if(s.banners)setBanners(s.banners);if(s.catalog)setStudioItems(s.catalog);void refresh();}});return()=>{active=false;};},[refresh]);
 useEffect(()=>{const sub=AppState.addEventListener('change',s=>{if(s==='active'){void refresh();void refreshPosts();}});return()=>sub.remove();},[refresh,refreshPosts]);
 useEffect(()=>{if(!accountConfigured||!['home','saved','events','search'].includes(selected))return;void refreshPosts();const timer=setInterval(()=>{if(AppState.currentState==='active')void refreshPosts();},45000);return()=>clearInterval(timer);},[selected,refreshPosts]);
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(drawerOpen){setDrawerOpen(false);return true;}if(selected!=='home'){setSelected('home');return true;}return false;});return()=>sub.remove();},[selected,drawerOpen]);
 const play=async(next:Track,list:Track[])=>{try{await setAudioModeAsync({playsInSilentMode:true,shouldPlayInBackground:true,interruptionMode:'doNotMix'});player.replace({uri:next.uri});player.setActiveForLockScreen(true,{title:next.name,artist:'Swart Flame',...(next.image&&safeHttps(next.image)?{artworkUrl:next.image}:{})});player.play();setTrack(next);setQueue(list);}catch{toast({kind:'error',title:'Ошибка воспроизведения'});}};
 const navigateTrack=(delta:number,auto=false)=>{if(!track||!queue.length)return;const i=queue.findIndex(e=>e.id===track.id);let next=i+delta;if(shuffle&&queue.length>1){next=(i+1+Math.floor(Math.random()*(queue.length-1)))%queue.length;}if(next>=queue.length||next<0){if(auto&&repeat!==2)return;next=(next+queue.length)%queue.length;}void play(queue[next],queue);};
 useEffect(()=>{player.loop=repeat===1;},[player,repeat]);
 useEffect(()=>{if(status.didJustFinish&&repeat!==1)navigateTrack(1,true);},[status.didJustFinish]);
 const chooseFile=async()=>{try{const result=await DocumentPicker.getDocumentAsync({type:'audio/*',copyToCacheDirectory:true});if(!result.canceled){const a=result.assets[0];const next={id:'local:'+a.uri,name:a.name,uri:a.uri};await play(next,[next]);}}catch{toast({kind:'error',title:'Не удалось открыть аудиофайл'});}};
 const tracks=catalog.tracks.filter(e=>safeHttps(e.audio)).map(e=>({id:e.id,name:title(e),uri:e.audio,image:e.image}));
 useEffect(()=>{if(selected!=='music')return;let active=true;void musicLibrary().then(v=>{if(active)setMusicData(v);}).catch(()=>{});return()=>{active=false;};},[selected]);
 const activeAlbum=musicData.albums.find(a=>a.id===albumId);
 const albumTracks=activeAlbum?musicData.details.filter(d=>d.album_id===activeAlbum.id).sort((a,b)=>a.track_no-b.track_no||a.track_id.localeCompare(b.track_id)).map(d=>'studio-catalog:'+d.track_id):null;
 const lyrics=musicData.details.find(d=>'studio-catalog:'+d.track_id===track?.id)?.lyrics??'';
 useEffect(()=>setShowLyrics(false),[track?.id]);
 const activeCollection=prefs.musicCollections.find(c=>c.name===musicCollection);
 const collectionIds=activeCollection?activeCollection.tracks:playlistOnly?prefs.playlist:albumTracks;
 const matchesMusic=(name:string)=>name.toLowerCase().includes(musicQuery.trim().toLowerCase());
 const visibleTracks=orderedTracks(tracks,collectionIds).filter(t=>matchesMusic(t.name));
 const visibleMusic=orderedTracks(catalog.tracks,collectionIds).filter(t=>matchesMusic(title(t)));
 const createCollection=()=>{const name=collectionName.trim();if(!name||name.length>40||prefs.musicCollections.length>=30||prefs.musicCollections.some(c=>c.name.toLowerCase()===name.toLowerCase())){toast({kind:'warning',title:'Введите уникальное название плейлиста (до 40 символов)'});return;}setPrefs(p=>({...p,musicCollections:[...p.musicCollections,{name,tracks:[]}]}));setMusicCollection(name);setPlaylistOnly(false);setAlbumId(null);setCollectionName('');};
 const addToCollection=(id:string)=>{if(!prefs.musicCollections.length){toast({kind:'info',title:'Сначала создайте плейлист'});return;}dialog('Добавить композицию','Выберите плейлист.',[...prefs.musicCollections.map(c=>({text:(c.tracks.includes(id)?'✓ ':'')+c.name,onPress:()=>setPrefs(p=>({...p,musicCollections:p.musicCollections.map(x=>x.name===c.name?{...x,tracks:toggleTrack(x.tracks,id)}:x)}))})),{text:'Отмена',style:'cancel'}]);};
 const deleteCollection=()=>{if(!activeCollection)return;const name=activeCollection.name;dialog('Удалить плейлист?',name+' — композиции останутся в каталоге.',[{text:'Отмена',style:'cancel'},{text:'Удалить',style:'destructive',onPress:()=>{setPrefs(p=>({...p,musicCollections:p.musicCollections.filter(c=>c.name!==name)}));setMusicCollection(null);}}]);};
 const playing=status.playing;
 const togglePlay=()=>{if(!track)return;if(playing)player.pause();else player.play();};

 const purchase=async(item:Entry)=>{
  if(item.productId){
   if(!profile){setSelected('account');toast({kind:'info',title:'Скидка 10%',body:'Войдите, чтобы получить персональную цену.'});return;}
   try{const q=await quoteProduct(item.productId);const money=(n:number)=>(n/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';dialog(q.name,'Обычная цена: '+money(q.original_kopecks)+'\nВаша цена: '+money(q.final_kopecks)+'\nСкидка 10%. Оплата пока не подключена.');}catch(e){toast({kind:'error',title:'Цена не подтверждена',body:friendlyError(e)});}
  }else if(item.buy){dialog('Внешний магазин','Скидка Swart Flame применяется только при поддержке магазином. Открыть страницу?', [{text:'Отмена',style:'cancel'},{text:'Открыть',onPress:()=>void open(item.buy)}]);}
 };
 if(!ready)return <View style={{flex:1,backgroundColor:theme.background,justifyContent:'center'}}><ActivityIndicator color={gold}/></View>;
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}} edges={['top','left','right']}><StatusBar barStyle="light-content"/><View style={[styles.header,{borderBottomColor:theme.line}]}><Art style={{width:48,height:48}}/><View style={{flex:1}}><Txt theme={theme} size={19} bold>Swart Flame</Txt><Txt theme={theme} size={11} muted>Черное Пламя</Txt></View><Pressable accessibilityRole="button" accessibilityLabel={delivery.unread>0?`Уведомления, непрочитанных: ${delivery.unread}`:"Уведомления"} onPress={()=>setSelected('notifications')} style={{padding:8}}><Bell color={gold} size={23}/>{delivery.unread>0&&<View style={{position:'absolute',right:0,top:0,minWidth:18,height:18,paddingHorizontal:3,borderRadius:9,backgroundColor:gold,justifyContent:'center',alignItems:'center'}}><Text style={{color:charcoal,fontFamily:font.bold,fontSize:10}}>{delivery.unread>99?'99+':delivery.unread}</Text></View>}</Pressable><Pressable accessibilityRole="button" accessibilityLabel="Личный кабинет" onPress={()=>setSelected('account')} style={{padding:10}}><UserRound color={gold} size={25}/></Pressable></View>
 {feedError&&['home','saved','events','search'].includes(selected)&&<Pressable accessibilityRole="button" onPress={()=>void refreshPosts()} style={{paddingHorizontal:16,paddingVertical:9}}><Txt theme={theme} muted size={12}>Не удалось обновить публикации. Нажмите, чтобы повторить.</Txt></Pressable>}
 {offline&&<View style={{paddingHorizontal:16,paddingVertical:6}}><Txt theme={theme} muted size={12}>Нет связи · сохранённые данные</Txt></View>}
 <Animated.View key={selected} entering={reducedMotion?undefined:FadeInDown.duration(220)} style={{flex:1}}>
 {(selected==='home'||selected==='saved')&&<HomeScreen profile={profile} onLogin={()=>setSelected('account')} catalog={catalog} maxPosts={maxPosts} studioPosts={studioPosts} refreshing={refreshing} refresh={()=>void refresh()} canRefresh={configured||accountConfigured} banners={banners} onEvents={()=>setSelected('events')} onBonuses={()=>setSelected('bonuses')} savedOnly={selected==='saved'} saved={prefs.saved} toggleSaved={id=>setPrefs(p=>({...p,saved:p.saved.includes(id)?p.saved.filter(x=>x!==id):[...p.saved,id]}))} metrics={metrics} onInteract={(id,liked,view)=>void engage(id,liked,view)} onSearch={()=>setSelected('search')}/>}
 {selected==='search'&&<SearchScreen catalog={catalog} posts={studioPosts} maxPosts={maxPosts} onSection={setSelected}/>}
 {selected==='events'&&<EventsScreen catalog={catalog} studioPosts={studioPosts}/>}
 {selected==='bonuses'&&<BonusScreen profile={profile} data={visits} busy={visitBusy} error={visitError} onLogin={()=>setSelected('account')} onRefresh={()=>void checkVisit()}/>}
 {selected==='notifications'&&<NotificationCenter profile={profile} delivery={delivery} onLogin={()=>setSelected('account')}/>}
 {selected==='account'&&<AccountScreen profile={profile} onProfile={setProfile} restoring={restoring} onStudio={()=>setSelected('studio')} onSettings={()=>setSelected('settings')}/>}
 {selected==='studio'&&<StudioScreen profile={profile} onChange={()=>{void refreshPosts();void refresh();void delivery.refreshUnread();void refreshOwnProfile().then(p=>setProfile(current=>current?.id===p.id?p:current)).catch(()=>{});}}/>}
 {selected==='settings'&&<ScrollView contentContainerStyle={styles.content}><Heading theme={theme} title="Настройки" sub="Оформление и уведомления"/><Card theme={theme}><View style={styles.row}><View style={{flex:1}}><Txt theme={theme} bold>Зимнее оформление</Txt><Txt theme={theme} muted size={12}>Лёгкий снег на главной в декабре, январе и феврале</Txt></View><Switch value={prefs.snow} onValueChange={snow=>setPrefs(p=>({...p,snow}))} trackColor={{false:'#555',true:'#78601A'}} thumbColor={prefs.snow?gold:'#AAA'}/></View><Action label="Настройки уведомлений" theme={theme} secondary onPress={()=>setSelected('notifications')}/></Card><WidgetPanel state={widget}/><UpdatePanel state={updates}/></ScrollView>}
 {selected==='player'&&<ScrollView contentContainerStyle={styles.content}><Heading theme={theme} title="Сейчас играет" sub="Музыка Swart Flame"/><Card theme={theme} style={{alignItems:'center',padding:20}}><Art url={track?.image} style={{width:'100%',maxWidth:360,aspectRatio:1}}/><Txt theme={theme} bold size={23} style={{textAlign:'center'}}>{track?.name??'Выбери композицию'}</Txt><Txt theme={theme} muted>Swart Flame</Txt><Slider style={{width:'100%'}} value={status.currentTime||0} minimumValue={0} maximumValue={status.duration||1} onSlidingComplete={v=>void player.seekTo(v)} disabled={!track||!status.duration} minimumTrackTintColor={gold} maximumTrackTintColor="#555" thumbTintColor={gold}/><View style={[styles.row,{width:'100%',justifyContent:'space-between'}]}><Text style={styles.time}>{clock(status.currentTime)}</Text><Text style={styles.time}>{clock(status.duration)}</Text></View><View style={[styles.row,{justifyContent:'center',gap:24}]}><Pressable accessibilityLabel="Предыдущий трек" onPress={()=>navigateTrack(-1)}><SkipBack color={gold} size={29}/></Pressable><Pressable accessibilityLabel={playing?'Пауза':'Играть'} disabled={!track} onPress={togglePlay} style={[styles.play,{width:70,height:70,borderRadius:35}]}>{playing?<Pause color={charcoal} size={30}/>:<Play color={charcoal} size={30}/>}</Pressable><Pressable accessibilityLabel="Следующий трек" onPress={()=>navigateTrack(1)}><SkipForward color={gold} size={29}/></Pressable></View><View style={styles.row}><Pressable accessibilityLabel="Случайный порядок" onPress={()=>setShuffle(x=>!x)} style={{padding:12}}><Shuffle color={shuffle?gold:'#AAA'}/></Pressable><Pressable accessibilityLabel="Повтор" onPress={()=>setRepeat(x=>(x+1)%3)} style={styles.row}><Repeat color={repeat?gold:'#AAA'}/><Text style={styles.time}>{repeat===1?'1':repeat===2?'∞':'—'}</Text></Pressable></View><View style={{width:'100%',gap:8}}><Txt theme={theme} bold>Таймер сна</Txt><Txt theme={theme} muted size={12}>{sleepUntil?'Осталось '+clock(sleepRemaining):'Остановить музыку через'}</Txt><View style={[styles.row,{justifyContent:'center'}]}>{[15,30,60].map(n=><Action key={n} label={n+' мин'} theme={theme} secondary onPress={()=>setSleep(n)}/>)}{sleepUntil>0&&<Action label="Отменить" theme={theme} secondary onPress={()=>setSleep(0)}/>}</View></View><Action label="Вернуться к композициям" theme={theme} secondary onPress={()=>setSelected('music')}/></Card><Card theme={theme}><Txt theme={theme} bold>Очередь воспроизведения</Txt>{queue.map(t=><Pressable key={t.id} onPress={()=>void play(t,queue)} style={{paddingVertical:12}}><Txt theme={theme} style={{color:track?.id===t.id?gold:'#FFF'}}>{t.name}</Txt></Pressable>)}</Card></ScrollView>}
 {selected==='books'&&<LibraryScreen books={catalog.books} profile={profile} onLogin={()=>setSelected('account')} favorites={prefs.favorites} purchase={item=>void purchase(item)} toggle={id=>setPrefs(p=>({...p,favorites:p.favorites.includes(id)?p.favorites.filter(x=>x!==id):[...p.favorites,id]}))}/>}
 {selected==='music'&&<FlatList data={visibleMusic} keyExtractor={e=>e.id} contentContainerStyle={styles.content} ListHeaderComponent={<View style={{gap:14,marginBottom:14}}><Heading theme={theme} title={'Музыка'} sub={'Авторские композиции'}/><View style={styles.hero}><Art url={track?.image} style={{width:166,height:166,alignSelf:'center'}}/><Text style={{color:'white',fontFamily:font.bold,fontSize:18,textAlign:'center'}}>{track?.name||'Выбери композицию'}</Text><Slider value={status.currentTime||0} minimumValue={0} maximumValue={status.duration||1} onSlidingComplete={v=>void player.seekTo(v)} disabled={!track||!status.duration} minimumTrackTintColor={gold} maximumTrackTintColor="#555" thumbTintColor={gold}/><View style={[styles.row,{justifyContent:'space-between'}]}><Text style={styles.time}>{clock(status.currentTime)}</Text><Text style={styles.time}>{clock(status.duration)}</Text></View><View style={[styles.row,{justifyContent:'center'}]}><Pressable accessibilityLabel={'Предыдущий'} onPress={()=>navigateTrack(-1)}><SkipBack color={gold}/></Pressable><Pressable accessibilityLabel={playing?'Пауза':'Играть'} onPress={togglePlay} disabled={!track} style={styles.play}>{playing?<Pause color={charcoal}/>:<Play color={charcoal}/>}</Pressable><Pressable accessibilityLabel={'Следующий'} onPress={()=>navigateTrack(1)}><SkipForward color={gold}/></Pressable></View><View style={[styles.row,{justifyContent:'center'}]}><Pressable accessibilityLabel={'Случайный порядок'} accessibilityState={{selected:shuffle}} onPress={()=>setShuffle(x=>!x)} style={{padding:12}}><Shuffle color={shuffle?gold:'#AAA'}/></Pressable><Pressable accessibilityLabel={'Повтор'} onPress={()=>setRepeat(x=>(x+1)%3)} style={styles.row}><Repeat color={repeat?gold:'#AAA'}/><Text style={styles.time}>{repeat===1?'1':repeat===2?'∞':'—'}</Text></Pressable></View></View>{!!lyrics&&<Card theme={theme}><Action theme={theme} secondary label={showLyrics?'Скрыть текст':'Текст песни'} onPress={()=>setShowLyrics(v=>!v)}/>{showLyrics&&<Txt theme={theme}>{lyrics}</Txt>}</Card>}<Action label='Полноэкранный плеер' theme={theme} secondary onPress={()=>setSelected('player')}/><TextInput accessibilityLabel="Поиск музыки" value={musicQuery} onChangeText={setMusicQuery} placeholder="Поиск композиции" placeholderTextColor={theme.muted} style={{padding:12,borderRadius:12,backgroundColor:theme.surface,color:theme.text,fontFamily:font.regular}}/><View style={[styles.row,{flexWrap:'wrap'}]}><Action label='Все треки' theme={theme} secondary={playlistOnly||!!activeCollection||!!activeAlbum} onPress={()=>{setPlaylistOnly(false);setMusicCollection(null);setAlbumId(null);}}/><Action label='Избранное' theme={theme} secondary={!playlistOnly||!!activeCollection} onPress={()=>{setPlaylistOnly(true);setMusicCollection(null);setAlbumId(null);}}/>{prefs.musicCollections.map(c=><Action key={c.name} label={c.name+' · '+c.tracks.length} theme={theme} secondary={activeCollection?.name!==c.name} onPress={()=>{setMusicCollection(c.name);setPlaylistOnly(false);setAlbumId(null);}}/>)}</View>{!!musicData.albums.length&&<Card theme={theme}><Txt theme={theme} bold>Альбомы</Txt><View style={[styles.row,{flexWrap:'wrap'}]}>{musicData.albums.map(a=><Pressable key={a.id} accessibilityRole="button" accessibilityState={{selected:albumId===a.id}} onPress={()=>{setAlbumId(a.id);setMusicCollection(null);setPlaylistOnly(false);}} style={{width:126,padding:8,borderRadius:12,backgroundColor:albumId===a.id?'#41341B':'#1A1A1A',gap:6}}><Art url={a.cover} style={{width:110,height:110}}/><Txt theme={theme} bold>{a.title}</Txt></Pressable>)}</View>{activeAlbum&&<Txt theme={theme} muted>{activeAlbum.description}</Txt>}</Card>}<Card theme={theme}><Txt theme={theme} bold>Мои плейлисты</Txt><TextInput accessibilityLabel="Название плейлиста" value={collectionName} onChangeText={setCollectionName} maxLength={40} placeholder="Название нового плейлиста" placeholderTextColor={theme.muted} style={{padding:12,borderRadius:12,backgroundColor:'#1A1A1A',color:theme.text,fontFamily:font.regular}}/><Action label="Создать плейлист" theme={theme} onPress={createCollection} disabled={!collectionName.trim()||prefs.musicCollections.length>=30}/>{activeCollection&&<Action label="Удалить выбранный плейлист" theme={theme} secondary onPress={deleteCollection}/>}<Txt theme={theme} muted size={12}>До 30 плейлистов, хранятся на устройстве. Добавляйте треки из общего списка через кнопку +.</Txt></Card><Action label={'Открыть аудиофайл'} theme={theme} secondary onPress={()=>void chooseFile()}/></View>}
 ListEmptyComponent={<Empty theme={theme}>{musicQuery?'Ничего не найдено.':playlistOnly||activeCollection||activeAlbum?'Список пуст. Добавляй композиции из общего списка.':'Авторские треки пока не опубликованы.'}</Empty>} renderItem={({item})=><Card theme={theme}><View style={styles.row}><Art url={item.image} style={{width:56,height:56}}/><View style={{flex:1}}><Txt theme={theme} bold>{title(item)}</Txt><Txt theme={theme} muted size={12}>Swart Flame</Txt></View><Pressable disabled={!safeHttps(item.audio)} accessibilityLabel={'Воспроизвести'} onPress={()=>{const next=visibleTracks.find(x=>x.id===item.id);if(next)void play(next,visibleTracks);}}><Play color={safeHttps(item.audio)?theme.activeText:theme.muted}/></Pressable><Pressable accessibilityLabel={prefs.playlist.includes(item.id)?'Удалить из избранного':'В избранное'} disabled={!safeHttps(item.audio)} onPress={()=>setPrefs(p=>({...p,playlist:toggleTrack(p.playlist,item.id)}))} style={{padding:8}}><Heart color={gold} fill={prefs.playlist.includes(item.id)?gold:'transparent'}/></Pressable><Pressable accessibilityLabel="Добавить или убрать из плейлиста" disabled={!safeHttps(item.audio)} onPress={()=>addToCollection(item.id)} style={{padding:8}}><Plus color={gold}/></Pressable></View></Card>} ItemSeparatorComponent={()=> <View style={{height:12}}/>}/>}
 {selected==='evolution'&&<EvolutionScreen key={profile?.id??'guest'} profile={profile} onLogin={()=>setSelected('account')}/>}
 {selected==='social'&&<SocialScreen key={profile?.id??'guest'} profile={profile} onLogin={()=>setSelected('account')}/>}
 {selected==='lore'&&<LoreScreen key={profile?.id??'guest'} profile={profile} onLogin={()=>setSelected('account')}/>}
 {selected==='creator'&&<AuthorScreen catalog={catalog} theme={theme}/>}
 {selected==='sparks'&&<SparksShop key={profile?.id??'guest'} profile={profile} onLogin={()=>setSelected('account')}/>}
 {selected==='merch'&&<ShopScreen key={profile?.id??'guest'} items={catalog.merch} profile={profile} onLogin={()=>setSelected('account')} purchase={item=>void purchase(item)}/>}
 {selected==='treasure'&&<QuestTournament key={profile?.id??'guest'} mode="quest" profile={profile} onLogin={()=>setSelected('account')}><ProjectMaterials entries={catalog.treasure}/></QuestTournament>}
 {selected==='tournament'&&<QuestTournament key={profile?.id??'guest'} mode="tournament" profile={profile} onLogin={()=>setSelected('account')}><ProjectMaterials entries={catalog.tournament}/></QuestTournament>}
 {selected==='game'&&<GameScreen entries={catalog.game}/>}
 {selected==='contacts'&&<ScrollView contentContainerStyle={styles.content}><Heading theme={theme} title="Контакты" sub="Официальные ресурсы"/><SupportPanel key={profile?.id??'guest'} profile={profile} onLogin={()=>setSelected('account')}/>{catalog.author.links.length===0?<Empty theme={theme}>Контакты пока не добавлены.</Empty>:catalog.author.links.map((link,i)=><Card key={i} theme={theme}><Action theme={theme} label={link.label} secondary onPress={()=>void open(link.url)}/></Card>)}</ScrollView>}
 </Animated.View>
 {selected==='home'&&<Snow enabled={prefs.snow}/>}
 {selected!=='music'&&selected!=='player'&&track&&<View style={[styles.mini,{backgroundColor:theme.surface,borderColor:theme.line}]}><Pressable onPress={()=>setSelected('player')} style={{flex:1}}><Txt theme={theme} bold>{track.name}</Txt></Pressable><Pressable onPress={togglePlay} accessibilityLabel={playing?'Пауза':'Играть'}>{playing?<Pause color={theme.activeText}/>:<Play color={theme.activeText}/>}</Pressable></View>}
 <BottomMenu selected={selected} opened={drawerOpen} reducedMotion={reducedMotion} onOpen={()=>setDrawerOpen(x=>!x)} onHome={()=>{setDrawerOpen(false);setSelected('home');}} onSettings={()=>{setDrawerOpen(false);setSelected('settings');}}/>
 <SideDrawer open={drawerOpen} close={()=>setDrawerOpen(false)} selected={selected==='account'||selected==='notifications'||selected==='events'||selected==='bonuses'||selected==='studio'||selected==='player'||selected==='search'||selected==='saved'?null:selected} select={section=>{setSelected(section);setDrawerOpen(false);}} reducedMotion={reducedMotion} refresh={(configured||accountConfigured)?()=>void refresh():undefined} refreshing={refreshing}/>
 </SafeAreaView>;
}
export default function App(){
 const [loaded,error]=useFonts(fonts);
 const [intro,setIntro]=useState(true);
 if(!loaded&&!error)return null;
 return <SafeAreaProvider>{intro?<Intro done={()=>setIntro(false)}/>:<ToastProvider><DialogProvider><Shell/><PermissionIntro/></DialogProvider></ToastProvider>}</SafeAreaProvider>;
}
const styles=StyleSheet.create({content:{padding:design.space,gap:design.gap,paddingBottom:24},card:{borderRadius:design.radius,padding:design.space,borderWidth:0,gap:design.gap},header:{paddingHorizontal:16,paddingVertical:9,flexDirection:'row',alignItems:'center',gap:12,borderBottomWidth:StyleSheet.hairlineWidth},row:{flexDirection:'row',alignItems:'center',gap:12,flexWrap:'wrap'},action:{paddingHorizontal:14,paddingVertical:12,borderRadius:design.buttonRadius,borderWidth:1,minHeight:design.touch,justifyContent:'center'},hero:{backgroundColor:charcoal,padding:18,borderRadius:22,gap:10},search:{flexDirection:'row',alignItems:'center',borderRadius:14,borderWidth:1,paddingHorizontal:12,minHeight:50,gap:8},time:{color:'#D0D0D0',fontFamily:font.medium,fontSize:12},play:{width:56,height:56,borderRadius:28,backgroundColor:gold,alignItems:'center',justifyContent:'center'},mini:{marginHorizontal:12,padding:12,borderRadius:14,borderWidth:1,flexDirection:'row',alignItems:'center',gap:12}});
