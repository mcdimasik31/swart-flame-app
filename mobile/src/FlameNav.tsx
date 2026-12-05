import React,{useEffect,useState} from 'react';
import {View,Text,Pressable,StyleSheet,AccessibilityInfo} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import Animated,{useSharedValue,useAnimatedProps,useAnimatedStyle,withSpring,ReduceMotion} from 'react-native-reanimated';
import {Newspaper,BookOpen,Music,UserRound,Settings} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import {font,gold,charcoal,Theme} from './theme';
const APath=Animated.createAnimatedComponent(Path);
const icons=[Newspaper,BookOpen,Music,UserRound,Settings];
const spring={damping:20,stiffness:180,mass:0.8,reduceMotion:ReduceMotion.System};
export default function FlameNav({selected,select,labels,theme}:{selected:number;select:(n:number)=>void;labels:string[];theme:Theme}){
 const [width,setWidth]=useState(0);const center=useSharedValue(0);const [reduced,setReduced]=useState(false);
 const size=Math.min(25,Math.max(16,width/10-13));
 useEffect(()=>{let mounted=true;AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(mounted)setReduced(v);});const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',setReduced);return()=>{mounted=false;sub.remove();};},[]);
 useEffect(()=>{if(width>0)center.value=reduced?(selected+.5)*width/5:withSpring((selected+.5)*width/5,spring);},[selected,width,reduced,center]);
 const shape=useAnimatedProps(()=>{
  const c=Math.min(width-size,Math.max(size,center.value));const r=size+4;const t=27;const edge=6;const bottom=91;
  return {d:'M 0 '+(t+12)+' Q 0 '+t+' 12 '+t+' L '+Math.max(12,c-r-edge)+' '+t+
   ' C '+(c-r)+' '+t+' '+(c-r)+' '+(t+size+7)+' '+c+' '+(t+size+7)+
   ' C '+(c+r)+' '+(t+size+7)+' '+(c+r)+' '+t+' '+Math.min(width-12,c+r+edge)+' '+t+
   ' L '+(width-12)+' '+t+' Q '+width+' '+t+' '+width+' '+(t+12)+' L '+width+' '+(bottom-12)+
   ' Q '+width+' '+bottom+' '+(width-12)+' '+bottom+' L 12 '+bottom+' Q 0 '+bottom+' 0 '+(bottom-12)+' Z'};
 });
 const orb=useAnimatedStyle(()=>({transform:[{translateX:Math.min(Math.max(0,center.value-size),Math.max(0,width-size*2))}]}));
 const Current=icons[selected];
 return <View style={[styles.shell,{backgroundColor:theme.background}]} onLayout={e=>{const w=e.nativeEvent.layout.width;if(width===0)center.value=(selected+.5)*w/5;setWidth(w);}}>
  {width>0&&<><Svg width={width} height={92} style={StyleSheet.absoluteFill}><APath animatedProps={shape} fill={theme.surface}/></Svg>
  <Animated.View pointerEvents="none" style={[styles.orb,{width:size*2,height:size*2,borderRadius:size,backgroundColor:gold},orb]}><Current color={charcoal} size={25} strokeWidth={2.2}/></Animated.View></>}
  <View style={styles.row}>{icons.map((Icon,i)=><Pressable key={i} accessibilityRole="tab" accessibilityState={{selected:selected===i}} accessibilityLabel={labels[i]} onPress={()=>{if(i!==selected){void Haptics.selectionAsync().catch(()=>{});select(i);}}} style={styles.tab}>
    <View style={styles.iconSlot}>{selected!==i&&<Icon color={theme.muted} size={23} strokeWidth={1.8}/>}</View>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.72} style={{color:selected===i?theme.activeText:theme.muted,fontFamily:selected===i?font.bold:font.medium,fontSize:10,textAlign:'center'}}>{labels[i]}</Text>
  </Pressable>)}</View>
 </View>;
}
const styles=StyleSheet.create({shell:{height:94,marginHorizontal:10},orb:{position:'absolute',top:3,left:0,alignItems:'center',justifyContent:'center',elevation:3},row:{flexDirection:'row',position:'absolute',top:27,bottom:3,left:0,right:0},tab:{flex:1,minWidth:0,alignItems:'center',justifyContent:'flex-end',paddingBottom:9,paddingHorizontal:2},iconSlot:{height:33,justifyContent:'center',alignItems:'center'}});
