import React,{useEffect,useRef,useState} from 'react';
import {Animated,Easing,Platform,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Image} from 'expo-image';
import {Home,BookOpen,ShoppingBag,Archive,Trophy,Gamepad2,Music,UserRound,Contact,X,ChevronRight,RefreshCw,Settings,Search,Bookmark,Users,Flame,Gift} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import {gold,charcoal,darkTheme,font} from './theme';
import {DOCK_HEIGHT,dockBottomInset} from './dockGeometry';

export const sections=[
 {id:'home',label:'Главная',Icon:Home},
 {id:'books',label:'Книги',Icon:BookOpen},
 {id:'merch',label:'Мерч',Icon:ShoppingBag},
 {id:'sparks',label:'Магазин за Искры',Icon:Flame},
 {id:'evolution',label:'Эволюция вселенной',Icon:Gift},
 {id:'treasure',label:'Казачий клад',Icon:Archive},
 {id:'tournament',label:'Турнир',Icon:Trophy},
 {id:'game',label:'Игра',Icon:Gamepad2},
 {id:'music',label:'Музыка',Icon:Music},
 {id:'social',label:'Сообщество',Icon:Users},
 {id:'lore',label:'Энциклопедия',Icon:BookOpen},
 {id:'creator',label:'Создатель',Icon:UserRound},
 {id:'contacts',label:'Контакты',Icon:Contact},
 {id:'search',label:'Поиск',Icon:Search},
 {id:'saved',label:'Сохранённые',Icon:Bookmark},
 {id:'settings',label:'Настройки',Icon:Settings},
] as const;
export type Section=typeof sections[number]['id'];
const brand=require('../assets/brand.png');
export default function SideDrawer({open,close,selected,select,reducedMotion,refresh,refreshing}:{open:boolean;close:()=>void;selected:Section|null;select:(section:Section)=>void;reducedMotion:boolean;refresh?:()=>void;refreshing:boolean}){
 const {width,height}=useWindowDimensions();const insets=useSafeAreaInsets();
 const panelWidth=Math.min(400,width-24);
 const panelHeight=Math.min(590,Math.max(180,height-insets.top-dockBottomInset(insets.bottom,Platform.OS==='android')-DOCK_HEIGHT-24));
 const progress=useRef(new Animated.Value(0)).current;
 const [visible,setVisible]=useState(open);
 useEffect(()=>{
  if(open)setVisible(true);
  if(!open&&!visible)return;
  const animation=Animated.timing(progress,{toValue:open?1:0,duration:reducedMotion?0:open?310:240,easing:open?Easing.out(Easing.cubic):Easing.inOut(Easing.cubic),useNativeDriver:true});
  animation.start(({finished})=>{if(finished&&!open)setVisible(false);});
  return()=>animation.stop();
 },[open,visible,reducedMotion,progress]);
 if(!visible)return null;
 return <View pointerEvents={open?'auto':'none'} style={[styles.root,{bottom:DOCK_HEIGHT+dockBottomInset(insets.bottom,Platform.OS==='android')}]}>
   <Animated.View style={[StyleSheet.absoluteFill,{backgroundColor:'#000',opacity:progress.interpolate({inputRange:[0,1],outputRange:[0,.48]})}]}/>
   <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Закрыть меню" onPress={close}/>
   <Animated.View accessibilityViewIsModal style={[styles.panel,{width:panelWidth,height:panelHeight,opacity:progress,transform:[{translateY:progress.interpolate({inputRange:[0,1],outputRange:[30,0]})},{scale:progress.interpolate({inputRange:[0,1],outputRange:[.96,1]})}]}]}>
    <View style={{flex:1}}>
     <View style={styles.handle}/><View style={styles.header}>
      <Image source={brand} style={{width:68,height:68,borderRadius:16}} contentFit="contain"/>
      <View style={{flex:1,gap:3}}><Text style={styles.brand}>SWART FLAME</Text><Text style={styles.sub}>Черное Пламя</Text></View>
      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Закрыть меню" style={{padding:10}}><X color={gold} size={26}/></Pressable>
     </View>
     <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
      <Text style={styles.caption}>РАЗДЕЛЫ</Text>
      {sections.filter(s=>s.id!=='home'&&s.id!=='settings').map(({id,label,Icon})=>{const active=selected===id;return <Pressable key={id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:active}} onPress={()=>{void Haptics.selectionAsync().catch(()=>{});select(id);}} style={({pressed})=>[styles.item,{backgroundColor:active?gold:pressed?'#383838':'transparent'}]}>
        <Icon size={23} strokeWidth={2} color={active?charcoal:gold}/>
        <Text style={[styles.label,{color:active?charcoal:darkTheme.text,fontFamily:active?font.bold:font.medium}]}>{label}</Text>
        <ChevronRight size={17} color={active?charcoal:darkTheme.muted}/>
      </Pressable>;})}
     </ScrollView>
     <View style={styles.footer}>{refresh&&<Pressable accessibilityRole="button" disabled={refreshing} onPress={refresh} style={{flexDirection:'row',alignItems:'center',gap:10,paddingBottom:12}}><RefreshCw color={gold} size={19}/><Text style={styles.sub}>{refreshing?'Обновление…':'Обновить контент'}</Text></Pressable>}<Text style={styles.sub}>SWART FLAME · 1.0.0</Text></View>
    </View>
   </Animated.View>
 </View>;
}
const styles=StyleSheet.create({root:{position:'absolute',top:0,left:0,right:0,zIndex:20,justifyContent:'flex-end',alignItems:'center',paddingBottom:10},handle:{alignSelf:'center',width:40,height:4,borderRadius:2,backgroundColor:'#666',marginTop:10},panel:{backgroundColor:'#202020F5',borderRadius:22,overflow:'hidden',elevation:18},header:{padding:16,flexDirection:'row',alignItems:'center',gap:10,borderBottomColor:'#404040',borderBottomWidth:StyleSheet.hairlineWidth},brand:{fontFamily:font.bold,fontSize:15,color:gold},sub:{fontFamily:font.medium,fontSize:11,color:'#BDBDBD'},list:{padding:14,gap:5},caption:{fontFamily:font.semi,fontSize:11,color:'#A0A0A0',marginBottom:8,paddingHorizontal:12,letterSpacing:1.6},item:{minHeight:54,borderRadius:13,flexDirection:'row',alignItems:'center',gap:14,paddingHorizontal:14,paddingVertical:10},label:{flex:1,fontSize:14},footer:{padding:18,borderTopColor:'#404040',borderTopWidth:StyleSheet.hairlineWidth}});
