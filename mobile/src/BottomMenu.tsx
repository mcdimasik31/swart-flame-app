import React,{useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Svg,{Path} from 'react-native-svg';
import {Menu,X} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import {font,gold,charcoal} from './theme';
import {sections,Section} from './SideDrawer';

type Screen=Section|'account'|'notifications'|'events'|'bonuses';
export default function BottomMenu({selected,opened,onOpen}:{selected:Screen;opened:boolean;onOpen:()=>void}){
 const [width,setWidth]=useState(0);
 const c=width/2;const {bottom}=useSafeAreaInsets();const h=78+bottom;
 const label=selected==='account'?'Личный кабинет':selected==='notifications'?'Уведомления':selected==='events'?'События':selected==='bonuses'?'Бонусы за вход':sections.find(s=>s.id===selected)?.label??'Главная';
 const open=()=>{void Haptics.selectionAsync().catch(()=>{});onOpen();};
 // Panel and button are independent. The notch leaves a visible 6dp gap around the orb.
 const top='M 0 24 H '+(c-55)+' C '+(c-35)+' 24 '+(c-34)+' 57 '+c+' 57 C '+(c+34)+' 57 '+(c+35)+' 24 '+(c+55)+' 24 H '+width;
 const body=top+' V '+h+' H 0 Z';
 return <View style={[styles.root,{height:h}]} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
  {width>120&&<View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width={width} height={h}><Path d={body} fill="#000000"/></Svg></View>}
  <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={'Открыть меню. Текущий раздел: '+label} style={({pressed})=>[styles.touch,{opacity:pressed?0.82:1}]}>
   <View style={styles.orb}>{opened?<X size={23} color={charcoal}/>:<Menu size={23} strokeWidth={2.5} color={charcoal}/>}</View>
   <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.75} style={styles.label}>{opened?'Закрыть':label}</Text>
  </Pressable>
 </View>;
}
const styles=StyleSheet.create({root:{height:78,width:'100%',zIndex:30,backgroundColor:'transparent',alignItems:'center',justifyContent:'center'},touch:{width:160,height:78,alignItems:'center',justifyContent:'flex-start'},orb:{position:'absolute',top:1,width:48,height:48,borderRadius:24,backgroundColor:gold,alignItems:'center',justifyContent:'center',elevation:2},label:{position:'absolute',top:58,left:0,right:0,textAlign:'center',color:gold,fontFamily:font.semi,fontSize:14,lineHeight:19}});
