import React,{useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Svg,{Path} from 'react-native-svg';
import {Menu,X} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import {font,gold,charcoal} from './theme';
import {sections,Section} from './SideDrawer';
import {DOCK_HEIGHT,DOCK_OVERLAP,ORB_SIZE,ORB_TOP,LABEL_TOP,dockPath,dockBottomInset} from './dockGeometry';
type Screen=Section|'account'|'notifications'|'events'|'bonuses'|'studio'|'player';
export default function BottomMenu({selected,opened,onOpen}:{selected:Screen;opened:boolean;onOpen:()=>void}){
 const [width,setWidth]=useState(0),{bottom}=useSafeAreaInsets();
 const h=DOCK_HEIGHT+dockBottomInset(bottom,Platform.OS==='android');
 const label=selected==='account'?'Личный кабинет':selected==='notifications'?'Уведомления':selected==='events'?'События':selected==='bonuses'?'Бонусы за вход':selected==='studio'?'Студия творителя':selected==='player'?'Плеер':sections.find(s=>s.id===selected)?.label??'Главная';
 return <View pointerEvents="box-none" style={[s.root,{height:h,marginTop:-DOCK_OVERLAP}]} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
 {width>120?<View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width={width} height={h}><Path d={dockPath(width,h)} fill="#000"/></Svg></View>:<View pointerEvents="none" style={[StyleSheet.absoluteFill,{top:DOCK_OVERLAP,backgroundColor:'#000'}]}/>}
 <Pressable onPress={()=>{void Haptics.selectionAsync().catch(()=>{});onOpen();}} accessibilityRole="button" accessibilityState={{expanded:opened}} accessibilityLabel={opened?'Закрыть меню':'Открыть меню. '+label} style={({pressed})=>[s.touch,{opacity:pressed?0.82:1}]}>
 <View style={s.orb}>{opened?<X size={23} strokeWidth={2.5} color={charcoal}/>:<Menu size={23} strokeWidth={2.5} color={charcoal}/>}</View>
 <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.75} style={s.label}>{opened?'Закрыть':label}</Text>
 </Pressable>
 </View>;
}
const s=StyleSheet.create({root:{width:'100%',zIndex:30,backgroundColor:'transparent',alignItems:'center',justifyContent:'flex-start'},touch:{width:200,height:DOCK_HEIGHT,alignItems:'center'},orb:{position:'absolute',top:ORB_TOP,width:ORB_SIZE,height:ORB_SIZE,borderRadius:ORB_SIZE/2,backgroundColor:gold,alignItems:'center',justifyContent:'center'},label:{position:'absolute',top:LABEL_TOP,left:0,right:0,textAlign:'center',color:gold,fontFamily:font.semi,fontSize:14,lineHeight:20}});
