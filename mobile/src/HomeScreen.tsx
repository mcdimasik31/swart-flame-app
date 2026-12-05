import React,{useState} from 'react';
import {FlatList,Pressable,RefreshControl,StyleSheet,Text,View,Linking} from 'react-native';
import {Image} from 'expo-image';
import {Newspaper,ArrowUpRight,CalendarDays,Gift} from 'lucide-react-native';
import {Catalog,Entry,safeHttps} from './catalog';
import {MaxPost,StudioPost} from './account';
import Animated,{FadeInDown,useReducedMotion} from 'react-native-reanimated';
import LoadingCards from './LoadingCards';
import BannerCarousel,{Banner} from './BannerCarousel';
import {font,gold,charcoal} from './theme';
type Post={id:string;title:string;body:string;date:string;category:string;image?:string;url?:string};
function dateLabel(s:string){const d=new Date(s);return s&&!isNaN(d.getTime())?d.toLocaleDateString('ru-RU'):s;}
function PostCard({post}:{post:Post}){
 const [expanded,setExpanded]=useState(false);const reduced=useReducedMotion();
 return <Animated.View entering={reduced?undefined:FadeInDown.duration(220)} style={styles.card}>{post.image&&safeHttps(post.image)?<Image source={{uri:post.image}} contentFit="cover" style={{width:'100%',height:180,borderRadius:12}}/>:null}
 <Text style={styles.meta}>{post.category} {post.date?' · '+dateLabel(post.date):''}</Text>
 {!!post.title&&<Text style={styles.title}>{post.title}</Text>}
 <Text style={styles.body} numberOfLines={expanded?undefined:5}>{post.body}</Text>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:14}}>
 {post.body.length>0&&<Pressable onPress={()=>setExpanded(x=>!x)} style={{paddingVertical:8}}><Text style={styles.link}>{expanded?'Свернуть':'Читать далее'}</Text></Pressable>}
 {post.url&&safeHttps(post.url)?<Pressable onPress={()=>void Linking.openURL(post.url!).catch(()=>{})} style={{paddingVertical:8,flexDirection:'row',gap:5,alignItems:'center'}}><Text style={styles.link}>Открыть источник</Text><ArrowUpRight color={gold} size={16}/></Pressable>:null}
 </View></Animated.View>;
}
export default function HomeScreen({catalog,maxPosts,studioPosts,refreshing,refresh,canRefresh,banners,onEvents,onBonuses}:{catalog:Catalog;maxPosts:MaxPost[];studioPosts:StudioPost[];refreshing:boolean;refresh:()=>void;canRefresh:boolean;banners:Banner[];onEvents:()=>void;onBonuses:()=>void}){
 const local=(e:Entry,category:string):Post=>({id:'local:'+category+':'+e.id,title:e.titleRu,body:e.bodyRu,date:e.date,category,image:e.image,url:e.read});
 const studio=studioPosts.map(p=>({id:'studio:'+p.id,title:p.title,body:p.body,date:p.published_at,category:({news:'Новости',promotion:'Акции',giveaway:'Розыгрыши',tournament:'Турниры',event:'События',book:'Книги'}[p.kind]),image:p.image}));
 const all=[...studio,...catalog.news.map(e=>local(e,'Новости')),...catalog.promotions.map(e=>local(e,'Акции')),...catalog.results.map(e=>local(e,'Розыгрыши')),...maxPosts.map(p=>({id:'max:'+p.id,title:'',body:p.body,date:p.published_at,category:'MAX',url:p.url??undefined}))];
 all.sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0));
 return <FlatList data={all} keyExtractor={p=>p.id} contentContainerStyle={{paddingBottom:24}} refreshControl={canRefresh?<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[gold]} tintColor={gold}/>:undefined}
 ListHeaderComponent={<View style={{gap:14,marginBottom:14}}><Text style={[styles.heading,{marginHorizontal:16,marginTop:16}]}>Главная</Text><BannerCarousel images={banners}/><View style={{flexDirection:'row',gap:10,paddingHorizontal:16}}><Pressable accessibilityRole="button" onPress={onEvents} style={styles.tile}><CalendarDays size={28} color={gold}/><Text style={styles.title}>События</Text><Text style={styles.meta}>Акции, турниры и ивенты</Text></Pressable><Pressable accessibilityRole="button" onPress={onBonuses} style={styles.tile}><Gift size={28} color={gold}/><Text style={styles.title}>Бонусы за вход</Text><Text style={styles.meta}>Ежедневный календарь</Text></Pressable></View><Text style={[styles.title,{marginHorizontal:16}]}>Новости и события</Text></View>}
 renderItem={({item})=><View style={{marginHorizontal:16}}><PostCard post={item}/></View>} ItemSeparatorComponent={()=> <View style={{height:12}}/>}
 ListEmptyComponent={refreshing?<LoadingCards/>:<View style={[styles.card,{marginHorizontal:16}]}><Newspaper color={gold}/><Text style={styles.body}>Публикаций пока нет.</Text></View>}/>;
}
export function EventsScreen({catalog,studioPosts}:{catalog:Catalog;studioPosts:StudioPost[]}){const rows=[...studioPosts.filter(p=>['promotion','giveaway','tournament','event'].includes(p.kind)).map(p=>({e:{id:'studio:'+p.id,titleRu:p.title,bodyRu:p.body,date:p.published_at,image:p.image,read:''},kind:({news:'Новости',promotion:'Акции',giveaway:'Розыгрыши',tournament:'Турниры',event:'События',book:'Книги'}[p.kind])})),...catalog.promotions.map(e=>({e,kind:'Акции'})),...catalog.tournament.map(e=>({e,kind:'Турниры'})),...catalog.events.map(e=>({e,kind:'События'})),...catalog.results.map(e=>({e,kind:'Розыгрыши'}))];return <FlatList data={rows} keyExtractor={r=>r.kind+':'+r.e.id} contentContainerStyle={styles.content} ListHeaderComponent={<Text style={[styles.heading,{marginBottom:14}]}>События</Text>} renderItem={({item:{e,kind}})=><PostCard post={{id:e.id,title:e.titleRu,body:e.bodyRu,date:e.date,category:kind,image:e.image,url:e.read}}/>} ItemSeparatorComponent={()=> <View style={{height:12}}/>} ListEmptyComponent={<Text style={styles.body}>Событий пока нет.</Text>}/>;}
const styles=StyleSheet.create({tile:{flex:1,backgroundColor:'#262626',borderRadius:16,padding:12,minHeight:116,gap:8},content:{padding:16,paddingBottom:24},heading:{fontFamily:font.bold,fontSize:29,color:'#FFF'},hero:{backgroundColor:'#252525',borderRadius:20,padding:18,gap:8,alignItems:'center'},brand:{fontFamily:font.black,fontSize:24,color:gold},title:{fontFamily:font.bold,fontSize:18,color:'#FFF'},body:{fontFamily:font.regular,fontSize:14,lineHeight:21,color:'#E5E5E5'},meta:{fontFamily:font.medium,fontSize:12,color:gold},link:{fontFamily:font.semi,fontSize:13,color:gold},card:{backgroundColor:'#262626',borderRadius:18,padding:15,gap:10},chip:{paddingHorizontal:12,paddingVertical:9,borderRadius:20}});
