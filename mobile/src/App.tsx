import React,{useEffect,useRef,useState,useCallback} from 'react';
import {ActivityIndicator,Alert,BackHandler,FlatList,Linking,Pressable,RefreshControl,ScrollView,Share,StatusBar,StyleSheet,Switch,Text,TextInput,View,useColorScheme} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {useFonts} from 'expo-font';
import {Image} from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import * as DocumentPicker from 'expo-document-picker';
import {useAudioPlayer,useAudioPlayerStatus,setAudioModeAsync} from 'expo-audio';
import {getLocales} from 'expo-localization';
import Slider from '@react-native-community/slider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Heart,RefreshCw,Search,Play,Pause,SkipBack,SkipForward,Shuffle,Repeat} from 'lucide-react-native';
import Animated,{FadeIn} from 'react-native-reanimated';
import {fonts} from './fonts';
import {useReducedMotion} from 'react-native-reanimated';
import {font,gold,charcoal,palette,Theme} from './theme';
import FlameNav from './FlameNav';
import {Catalog,Entry,initialCatalog,readCache,fetchCatalog,configured,safeHttps,title,body} from './catalog';

void SplashScreen.preventAutoHideAsync().catch(()=>{});
const brand=require('../assets/brand.jpg');
type Prefs={theme:'dark'|'light'|'system';lang:'ru'|'en'|'system';notifications:boolean;favorites:string[]};
const defaults:Prefs={theme:'dark',lang:'system',notifications:false,favorites:[]};
const PREF='sf.settings.v1';
const t=(ru:boolean,r:string,e:string)=>ru?r:e;
function cleanPrefs(value:unknown):Prefs {
 const p=value as Partial<Prefs>|null;
 return {theme:p?.theme==='light'||p?.theme==='system'?p.theme:'dark',
  lang:p?.lang==='ru'||p?.lang==='en'?p.lang:'system',notifications:p?.notifications===true,
  favorites:Array.isArray(p?.favorites)?p.favorites.filter((x):x is string=>typeof x==='string'):[]};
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
 return <Image source={safeHttps(url)?{uri:url}:brand} placeholder={brand} contentFit={safeHttps(url)?'cover':'contain'} transition={180} cachePolicy="memory-disk" style={[{backgroundColor:'#090909',borderRadius:12},style]}/>;
}
function Heading({theme,title:heading,sub}:{theme:Theme;title:string;sub:string}){
 return <View style={{gap:3,marginBottom:7}}><Txt theme={theme} size={29} bold>{heading}</Txt><Txt theme={theme} muted>{sub}</Txt></View>;
}
function Empty({theme,children}:{theme:Theme;children:React.ReactNode}){return <Card theme={theme}><Txt theme={theme} muted>{children}</Txt></Card>;}
async function open(url:string,ru:boolean){if(!safeHttps(url))return;try{await Linking.openURL(url);}catch{Alert.alert(t(ru,'Не удалось открыть ссылку','Could not open link'));}}
function Post({item,theme,ru}:{item:Entry;theme:Theme;ru:boolean}){
 const [expanded,setExpanded]=useState(false);
 const description=body(item,ru);
 return <Card theme={theme}>{item.image!==''&&<Art url={item.image} style={{width:'100%',height:182}}/>}<Txt theme={theme} muted size={12}>{item.date}</Txt><Txt theme={theme} bold size={19}>{title(item,ru)}</Txt>
  <Text numberOfLines={expanded?undefined:4} style={{fontFamily:font.regular,color:theme.text,fontSize:14,lineHeight:22}}>{description}</Text>
  <View style={styles.row}>{description!==''&&<Action label={expanded?t(ru,'Свернуть','Less'):t(ru,'Ещё','More')} secondary theme={theme} onPress={()=>setExpanded(!expanded)}/>}<Action label={t(ru,'Поделиться','Share')} secondary theme={theme} onPress={()=>void Share.share({message:title(item,ru)+'\n'+description}).catch(()=>{})}/></View></Card>;
}
function News({catalog,theme,ru,refreshing,refresh}:{catalog:Catalog;theme:Theme;ru:boolean;refreshing:boolean;refresh:()=>void}){
 return <FlatList data={catalog.news} keyExtractor={e=>e.id} contentContainerStyle={styles.content} refreshControl={configured?<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={gold} colors={[gold]}/>:undefined}
 ListHeaderComponent={<View style={{gap:14,marginBottom:14}}><Heading theme={theme} title={t(ru,'Новости','News')} sub={t(ru,'События и новинки','Events and releases')}/><View style={styles.hero}><Art style={{height:170,width:'100%'}}/><Text style={{color:gold,fontFamily:font.black,fontSize:25}}>SWART FLAME</Text><Text style={{color:'#E6E6E6',fontFamily:font.medium,fontSize:13}}>{t(ru,'Мир авторского творчества','A world of creativity')}</Text></View>{catalog.news.length===0&&<Empty theme={theme}>{t(ru,'Публикаций пока нет.','No posts yet.')}</Empty>}</View>}
 renderItem={({item})=><Post item={item} theme={theme} ru={ru}/>} ItemSeparatorComponent={()=> <View style={{height:12}}/>}/>;
}
function Books({books,theme,ru,favorites,toggle}:{books:Entry[];theme:Theme;ru:boolean;favorites:string[];toggle:(id:string)=>void}){
 const [query,setQuery]=useState(''),[only,setOnly]=useState(false);
 const q=query.toLocaleLowerCase().trim();
 const list=books.filter(e=>(!only||favorites.includes(e.id))&&(title(e,ru)+' '+body(e,ru)).toLocaleLowerCase().includes(q));
 return <FlatList data={list} keyExtractor={e=>e.id} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" ListHeaderComponent={<View style={{gap:12,marginBottom:12}}><Heading theme={theme} title={t(ru,'Книги','Books')} sub={t(ru,'Библиотека автора','Author library')}/><View style={[styles.search,{backgroundColor:theme.surface,borderColor:theme.line}]}><Search color={theme.muted} size={20}/><TextInput value={query} onChangeText={setQuery} placeholder={t(ru,'Поиск книг','Search books')} placeholderTextColor={theme.muted} style={{flex:1,color:theme.text,fontFamily:font.regular,fontSize:14}}/></View><View style={styles.row}><Action label={t(ru,'Все','All')} theme={theme} secondary={only} onPress={()=>setOnly(false)}/><Action label={t(ru,'Избранное','Favorites')} theme={theme} secondary={!only} onPress={()=>setOnly(true)}/></View></View>}
 ListEmptyComponent={<Empty theme={theme}>{books.length===0?t(ru,'Книги пока не добавлены.','No books yet.'):t(ru,'Ничего не найдено.','No results.')}</Empty>}
 renderItem={({item})=><Card theme={theme}><View style={[styles.row,{alignItems:'flex-start'}]}><Art url={item.image} style={{width:90,height:128}}/><View style={{flex:1,gap:5}}><Txt theme={theme} bold size={17}>{title(item,ru)}</Txt><Txt theme={theme} muted>{body(item,ru)}</Txt></View><Pressable accessibilityLabel={t(ru,'Избранное','Favorite')} accessibilityRole="button" accessibilityState={{selected:favorites.includes(item.id)}} onPress={()=>toggle(item.id)} hitSlop={9}><Heart color={favorites.includes(item.id)?gold:theme.muted} fill={favorites.includes(item.id)?gold:'transparent'}/></Pressable></View>{item.read?<Action theme={theme} label={t(ru,'Читать онлайн','Read online')} onPress={()=>void open(item.read,ru)}/>:item.buy?<Action theme={theme} label={t(ru,'Купить','Buy')} onPress={()=>void open(item.buy,ru)}/>:<Txt theme={theme} muted size={12}>{t(ru,'Ссылка пока недоступна','Link unavailable')}</Txt>}</Card>}
 ItemSeparatorComponent={()=> <View style={{height:12}}/>}/>;
}
type Track={id:string;name:string;uri:string;image?:string};
function clock(seconds:number){const n=Math.max(0,Math.floor(seconds||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
function AuthorScreen({catalog,ru,theme}:{catalog:Catalog;ru:boolean;theme:Theme}){
 const a=catalog.author;return <ScrollView contentContainerStyle={styles.content}><Heading theme={theme} title={t(ru,'Об авторе','About the author')} sub={t(ru,'Творчество и биография','Creativity and biography')}/><Card theme={theme} style={{alignItems:'center'}}><Art url={a.photo} style={{width:152,height:152,borderRadius:76}}/><Txt theme={theme} size={24} bold>{a.name}</Txt><Txt theme={theme} bold>{t(ru,'Биография','Biography')}</Txt><Txt theme={theme}>{(ru?a.bioRu||a.bioEn:a.bioEn||a.bioRu)||t(ru,'Биография будет добавлена позже.','Biography will be added later.')}</Txt>{a.links.map((link,i)=><Action key={i} theme={theme} secondary label={link.label} onPress={()=>void open(link.url,ru)}/>)}</Card></ScrollView>;
}
function Shell(){
 const [prefs,setPrefs]=useState(defaults),[ready,setReady]=useState(false);
 const [catalog,setCatalog]=useState(initialCatalog),[refreshing,setRefreshing]=useState(false),[sync,setSync]=useState<'local'|'cached'|'online'|'offline'>('local');
 const [selected,setSelected]=useState(0);
 const sys=useColorScheme(),ru=prefs.lang==='ru'||(prefs.lang==='system'&&getLocales()[0]?.languageCode==='ru');
 const theme=palette(prefs.theme==='dark'||(prefs.theme==='system'&&sys==='dark'));
 const reducedMotion=useReducedMotion();
 const [track,setTrack]=useState<Track|null>(null),[queue,setQueue]=useState<Track[]>([]),[shuffle,setShuffle]=useState(false),[repeat,setRepeat]=useState(0);
 const player=useAudioPlayer(null,{updateInterval:400});const status=useAudioPlayerStatus(player);
 const busy=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{let active=true;AsyncStorage.getItem(PREF).then(v=>{if(active&&v)setPrefs(cleanPrefs(JSON.parse(v)));}).catch(()=>{}).finally(()=>{if(active)setReady(true);});return()=>{active=false;};},[]);
 useEffect(()=>{if(ready)void AsyncStorage.setItem(PREF,JSON.stringify(prefs)).catch(()=>{});},[prefs,ready]);
 const refresh=useCallback(async()=>{if(!configured||busy.current)return;busy.current=true;setRefreshing(true);try{const data=await fetchCatalog();if(mounted.current){setCatalog(data);setSync('online');}}catch{if(mounted.current)setSync('offline');}finally{busy.current=false;if(mounted.current)setRefreshing(false);}},[]);
 useEffect(()=>{let active=true;void readCache().then(c=>{if(active){setCatalog(c);setSync(configured?'cached':'local');void refresh();}});return()=>{active=false;};},[refresh]);
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(selected!==0){setSelected(0);return true;}return false;});return()=>sub.remove();},[selected]);
 const play=async(next:Track,list:Track[])=>{try{await setAudioModeAsync({playsInSilentMode:true,shouldPlayInBackground:true,interruptionMode:'doNotMix'});player.replace({uri:next.uri});player.setActiveForLockScreen(true,{title:next.name,artist:'Swart Flame',...(next.image&&safeHttps(next.image)?{artworkUrl:next.image}:{})});player.play();setTrack(next);setQueue(list);}catch{Alert.alert(t(ru,'Ошибка воспроизведения','Playback error'));}};
 const navigateTrack=(delta:number,auto=false)=>{if(!track||!queue.length)return;const i=queue.findIndex(e=>e.id===track.id);let next=i+delta;if(shuffle&&queue.length>1){next=(i+1+Math.floor(Math.random()*(queue.length-1)))%queue.length;}if(next>=queue.length||next<0){if(auto&&repeat!==2)return;next=(next+queue.length)%queue.length;}void play(queue[next],queue);};
 useEffect(()=>{player.loop=repeat===1;},[player,repeat]);
 useEffect(()=>{if(status.didJustFinish&&repeat!==1)navigateTrack(1,true);},[status.didJustFinish]);
 const chooseFile=async()=>{try{const result=await DocumentPicker.getDocumentAsync({type:'audio/*',copyToCacheDirectory:true});if(!result.canceled){const a=result.assets[0];const next={id:'local:'+a.uri,name:a.name,uri:a.uri};await play(next,[next]);}}catch{Alert.alert(t(ru,'Не удалось открыть аудиофайл','Cannot open audio file'));}};
 const tracks=catalog.tracks.filter(e=>safeHttps(e.audio)).map(e=>({id:e.id,name:title(e,ru),uri:e.audio,image:e.image}));
 const toggleNotification=async(value:boolean)=>{if(!value){setPrefs(p=>({...p,notifications:false}));return;}try{await Notifications.setNotificationChannelAsync('news',{name:t(ru,'Новости','News'),importance:Notifications.AndroidImportance.DEFAULT});let permission=await Notifications.getPermissionsAsync();if(!permission.granted)permission=await Notifications.requestPermissionsAsync();setPrefs(p=>({...p,notifications:permission.granted}));if(!permission.granted)Alert.alert(t(ru,'Разрешение не предоставлено','Permission not granted'));}catch{Alert.alert(t(ru,'Не удалось запросить разрешение','Permission request failed'));}};
 const tabs=ru?['Новости','Книги','Музыка','Автор','Настройки']:['News','Books','Music','Author','Settings'];
 const playing=status.playing;
 const togglePlay=()=>{if(!track)return;if(playing)player.pause();else player.play();};
 const syncLabel=refreshing?t(ru,'Синхронизация…','Syncing…'):sync==='online'?t(ru,'Каталог обновлён','Catalog updated'):sync==='offline'?t(ru,'Нет связи · сохранённые данные','Offline · saved content'):configured?t(ru,'Сохранённый каталог','Saved catalog'):t(ru,'Сервер пока не подключён','Server not configured');
 useEffect(()=>{if(ready)void SplashScreen.hideAsync().catch(()=>{});},[ready]);
 if(!ready)return <View style={{flex:1,backgroundColor:theme.background,justifyContent:'center'}}><ActivityIndicator color={gold}/></View>;
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}} edges={['top','bottom','left','right']}><StatusBar barStyle={theme.dark?'light-content':'dark-content'}/><View style={[styles.header,{borderBottomColor:theme.line}]}><Art style={{width:45,height:45}}/><View style={{flex:1}}><Txt theme={theme} size={20} bold>Swart Flame</Txt><Txt theme={theme} size={11} muted>{t(ru,'Черное Пламя','Books · Music · Creativity')}</Txt></View>{configured&&<Pressable accessibilityLabel={t(ru,'Обновить','Refresh')} onPress={()=>void refresh()} disabled={refreshing} style={{padding:10}}>{refreshing?<ActivityIndicator color={gold}/>:<RefreshCw color={theme.activeText}/>}</Pressable>}</View>
 <Animated.View key={selected} entering={reducedMotion?undefined:FadeIn.duration(180)} style={{flex:1}}>
 {selected===0&&<News catalog={catalog} theme={theme} ru={ru} refreshing={refreshing} refresh={()=>void refresh()}/>}
 {selected===1&&<Books books={catalog.books} theme={theme} ru={ru} favorites={prefs.favorites} toggle={id=>setPrefs(p=>({...p,favorites:p.favorites.includes(id)?p.favorites.filter(x=>x!==id):[...p.favorites,id]}))}/>}
 {selected===2&&<FlatList data={catalog.tracks} keyExtractor={e=>e.id} contentContainerStyle={styles.content} ListHeaderComponent={<View style={{gap:14,marginBottom:14}}><Heading theme={theme} title={t(ru,'Музыка','Music')} sub={t(ru,'Авторские композиции','Original music')}/><View style={styles.hero}><Art url={track?.image} style={{width:166,height:166,alignSelf:'center'}}/><Text style={{color:'white',fontFamily:font.bold,fontSize:18,textAlign:'center'}}>{track?.name||t(ru,'Выбери композицию','Choose a track')}</Text><Slider value={status.currentTime||0} minimumValue={0} maximumValue={status.duration||1} onSlidingComplete={v=>void player.seekTo(v)} disabled={!track||!status.duration} minimumTrackTintColor={gold} maximumTrackTintColor="#555" thumbTintColor={gold}/><View style={[styles.row,{justifyContent:'space-between'}]}><Text style={styles.time}>{clock(status.currentTime)}</Text><Text style={styles.time}>{clock(status.duration)}</Text></View><View style={[styles.row,{justifyContent:'center'}]}><Pressable accessibilityLabel={t(ru,'Предыдущий','Previous')} onPress={()=>navigateTrack(-1)}><SkipBack color={gold}/></Pressable><Pressable accessibilityLabel={playing?t(ru,'Пауза','Pause'):t(ru,'Играть','Play')} onPress={togglePlay} disabled={!track} style={styles.play}>{playing?<Pause color={charcoal}/>:<Play color={charcoal}/>}</Pressable><Pressable accessibilityLabel={t(ru,'Следующий','Next')} onPress={()=>navigateTrack(1)}><SkipForward color={gold}/></Pressable></View><View style={[styles.row,{justifyContent:'center'}]}><Pressable accessibilityLabel={t(ru,'Случайный порядок','Shuffle')} accessibilityState={{selected:shuffle}} onPress={()=>setShuffle(x=>!x)} style={{padding:12}}><Shuffle color={shuffle?gold:'#AAA'}/></Pressable><Pressable accessibilityLabel={t(ru,'Повтор','Repeat')} onPress={()=>setRepeat(x=>(x+1)%3)} style={styles.row}><Repeat color={repeat?gold:'#AAA'}/><Text style={styles.time}>{repeat===1?'1':repeat===2?'∞':'—'}</Text></Pressable></View></View><Action label={t(ru,'Открыть аудиофайл','Open audio file')} theme={theme} secondary onPress={()=>void chooseFile()}/></View>}
 ListEmptyComponent={<Empty theme={theme}>{t(ru,'Авторские треки пока не опубликованы.','No author tracks published yet.')}</Empty>} renderItem={({item})=><Card theme={theme}><View style={styles.row}><Art url={item.image} style={{width:56,height:56}}/><View style={{flex:1}}><Txt theme={theme} bold>{title(item,ru)}</Txt><Txt theme={theme} muted size={12}>Swart Flame</Txt></View><Pressable disabled={!safeHttps(item.audio)} accessibilityLabel={t(ru,'Воспроизвести','Play')} onPress={()=>{const next=tracks.find(x=>x.id===item.id);if(next)void play(next,tracks);}}><Play color={safeHttps(item.audio)?theme.activeText:theme.muted}/></Pressable></View></Card>} ItemSeparatorComponent={()=> <View style={{height:12}}/>}/>}
 {selected===3&&<AuthorScreen catalog={catalog} ru={ru} theme={theme}/>}
 {selected===4&&<ScrollView contentContainerStyle={styles.content}><Heading theme={theme} title={t(ru,'Настройки','Settings')} sub={t(ru,'Персонализация','Personalization')}/><Card theme={theme}><Txt theme={theme} bold size={18}>{t(ru,'Обновление контента','Content sync')}</Txt><Txt theme={theme} muted>{syncLabel}</Txt>{configured&&<Action label={t(ru,'Обновить сейчас','Refresh now')} theme={theme} onPress={()=>void refresh()} disabled={refreshing}/>}</Card><Card theme={theme}><Txt theme={theme} bold size={18}>{t(ru,'Оформление','Appearance')}</Txt>{(['dark','light','system'] as const).map((v,i)=><Action key={v} label={(ru?['Тёмная','Светлая','Системная']:['Dark','Light','System'])[i]} theme={theme} secondary={prefs.theme!==v} onPress={()=>setPrefs(p=>({...p,theme:v}))}/>)}</Card><Card theme={theme}><Txt theme={theme} bold size={18}>{t(ru,'Язык','Language')}</Txt>{(['ru','en','system'] as const).map((v,i)=><Action key={v} label={['Русский','English',t(ru,'Системный','System')][i]} theme={theme} secondary={prefs.lang!==v} onPress={()=>setPrefs(p=>({...p,lang:v}))}/>)}</Card><Card theme={theme}><View style={styles.row}><View style={{flex:1}}><Txt theme={theme} bold>{t(ru,'Уведомления','Notifications')}</Txt><Txt theme={theme} muted size={12}>{t(ru,'Push-сервер пока не подключён.','Push server not configured.')}</Txt></View><Switch value={prefs.notifications} onValueChange={v=>void toggleNotification(v)} trackColor={{true:'#846600'}} thumbColor={prefs.notifications?gold:'#BDBDBD'}/></View></Card><Card theme={theme} style={{alignItems:'center'}}><Art style={{width:76,height:76}}/><Txt theme={theme} bold>Swart Flame</Txt><Txt theme={theme} muted>1.0.0 · React Native</Txt></Card></ScrollView>}
 </Animated.View>
 {selected!==2&&track&&<View style={[styles.mini,{backgroundColor:theme.surface,borderColor:theme.line}]}><Pressable onPress={()=>setSelected(2)} style={{flex:1}}><Txt theme={theme} bold>{track.name}</Txt></Pressable><Pressable onPress={togglePlay} accessibilityLabel={playing?t(ru,'Пауза','Pause'):t(ru,'Играть','Play')}>{playing?<Pause color={theme.activeText}/>:<Play color={theme.activeText}/>}</Pressable></View>}
 <FlameNav selected={selected} select={setSelected} labels={tabs} theme={theme}/>
 </SafeAreaView>;
}
export default function App(){
 const [loaded,error]=useFonts(fonts);
 if(!loaded&&!error)return null;
 return <SafeAreaProvider><Shell/></SafeAreaProvider>;
}
const styles=StyleSheet.create({content:{padding:16,gap:12,paddingBottom:24},card:{borderRadius:19,padding:15,borderWidth:1,gap:10},header:{paddingHorizontal:16,paddingVertical:9,flexDirection:'row',alignItems:'center',gap:12,borderBottomWidth:StyleSheet.hairlineWidth},row:{flexDirection:'row',alignItems:'center',gap:12,flexWrap:'wrap'},action:{paddingHorizontal:14,paddingVertical:12,borderRadius:12,borderWidth:1,minHeight:44,justifyContent:'center'},hero:{backgroundColor:charcoal,padding:18,borderRadius:22,gap:10},search:{flexDirection:'row',alignItems:'center',borderRadius:14,borderWidth:1,paddingHorizontal:12,minHeight:50,gap:8},time:{color:'#D0D0D0',fontFamily:font.medium,fontSize:12},play:{width:56,height:56,borderRadius:28,backgroundColor:gold,alignItems:'center',justifyContent:'center'},mini:{marginHorizontal:12,padding:12,borderRadius:14,borderWidth:1,flexDirection:'row',alignItems:'center',gap:12}});
