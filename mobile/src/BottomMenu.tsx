import React,{useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Path,Defs,LinearGradient,Stop} from 'react-native-svg';
import {Menu} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import {font,gold,charcoal} from './theme';
import {sections,Section} from './SideDrawer';

type Screen=Section|'account'|'notifications';
export default function BottomMenu({selected,onOpen}:{selected:Screen;onOpen:()=>void}){
 const [width,setWidth]=useState(0);
 const c=width/2;
 const label=selected==='account'?'Личный кабинет':selected==='notifications'?'Уведомления':sections.find(s=>s.id===selected)?.label??'Главная';
 const open=()=>{void Haptics.selectionAsync().catch(()=>{});onOpen();};
 // Panel and button are independent. The notch leaves a visible 6dp gap around the orb.
 const top='M 1 36 Q 1 24 14 24 H '+(c-55)+' C '+(c-35)+' 24 '+(c-34)+' 57 '+c+' 57 C '+(c+34)+' 57 '+(c+35)+' 24 '+(c+55)+' 24 H '+(width-14)+' Q '+(width-1)+' 24 '+(width-1)+' 36';
 const body=top+' V 78 Q '+(width-1)+' 86 '+(width-9)+' 86 H 9 Q 1 86 1 78 Z';
 return <View style={styles.root} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
  {width>120&&<Svg pointerEvents="none" width={width} height={87} style={StyleSheet.absoluteFill}><Defs><LinearGradient id="dock" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#383838"/><Stop offset="1" stopColor="#292929"/></LinearGradient></Defs><Path d={body} fill="url(#dock)" stroke="#4E4E4E" strokeWidth={1}/><Path d={top} fill="none" stroke="#88713B" strokeWidth={1.3}/></Svg>}
  <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={'Открыть меню. Текущий раздел: '+label} style={({pressed})=>[styles.touch,{opacity:pressed?0.82:1}]}>
   <View style={styles.orb}><Menu size={23} strokeWidth={2.5} color={charcoal}/></View>
   <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.75} style={styles.label}>{label}</Text>
  </Pressable>
 </View>;
}
const styles=StyleSheet.create({root:{height:87,marginHorizontal:8,backgroundColor:'transparent',alignItems:'center',justifyContent:'center'},touch:{width:160,height:87,alignItems:'center',justifyContent:'flex-start'},orb:{position:'absolute',top:1,width:48,height:48,borderRadius:24,backgroundColor:gold,alignItems:'center',justifyContent:'center',elevation:2},label:{position:'absolute',top:63,left:0,right:0,textAlign:'center',color:gold,fontFamily:font.semi,fontSize:14,lineHeight:19}});
