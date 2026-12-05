import React,{useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import {Menu} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import {font,gold,charcoal} from './theme';
import {sections,Section} from './SideDrawer';

type Screen=Section|'account'|'notifications';
export default function BottomMenu({selected,onOpen}:{selected:Screen;onOpen:()=>void}){
 const [width,setWidth]=useState(0);
 const center=width/2;
 const label=selected==='account'?'Личный кабинет':selected==='notifications'?'Уведомления':sections.find(s=>s.id===selected)?.label??'Главная';
 const open=()=>{void Haptics.selectionAsync().catch(()=>{});onOpen();};
 const notch=width>140?'M 0 42 Q 0 28 14 28 H '+(center-65)+' C '+(center-45)+' 28 '+(center-43)+' 72 '+center+' 72 C '+(center+43)+' 72 '+(center+45)+' 28 '+(center+65)+' 28 H '+(width-14)+' Q '+width+' 28 '+width+' 42 V 96 Q '+width+' 104 '+(width-8)+' 104 H 8 Q 0 104 0 96 Z':'';
 return <View style={styles.root} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
  {width>140&&<Svg pointerEvents="none" width={width} height={104} style={StyleSheet.absoluteFill}><Path d={notch} fill={charcoal}/></Svg>}
  <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={'Открыть меню. Текущий раздел: '+label} style={({pressed})=>[styles.touch,{opacity:pressed?0.82:1}]}>
   <View style={styles.orb}><Menu size={30} strokeWidth={2.5} color={charcoal}/></View>
   <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.75} style={styles.label}>{label}</Text>
  </Pressable>
 </View>;
}
const styles=StyleSheet.create({root:{height:104,marginHorizontal:8,backgroundColor:'transparent',alignItems:'center',justifyContent:'center'},touch:{width:'100%',height:104,alignItems:'center',justifyContent:'flex-start'},orb:{position:'absolute',top:3,width:62,height:62,borderRadius:31,backgroundColor:gold,alignItems:'center',justifyContent:'center',elevation:3},label:{position:'absolute',top:77,left:12,right:12,textAlign:'center',color:gold,fontFamily:font.semi,fontSize:16,lineHeight:22}});
