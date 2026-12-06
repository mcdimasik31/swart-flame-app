import React,{useEffect,useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Svg,{Path} from 'react-native-svg';
import Animated,{Easing,useAnimatedProps,useAnimatedStyle,useSharedValue,withTiming} from 'react-native-reanimated';
import {Home,Menu,Settings,X} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import {font,gold,charcoal} from './theme';
import {DOCK_HEIGHT,DOCK_OVERLAP,ORB_SIZE,ORB_TOP,LABEL_TOP,dockPath,dockBottomInset,dockCenter,activeDockIndex} from './dockGeometry';
const MovingPath=Animated.createAnimatedComponent(Path);
const tabs=[{label:'Главная',Icon:Home},{label:'Меню',Icon:Menu},{label:'Настройки',Icon:Settings}] as const;
export default function BottomMenu({selected,opened,onOpen,onHome,onSettings,reducedMotion}:{selected:string;opened:boolean;onOpen:()=>void;onHome:()=>void;onSettings:()=>void;reducedMotion:boolean}){
 const [width,setWidth]=useState(0),{bottom}=useSafeAreaInsets();
 const h=DOCK_HEIGHT+dockBottomInset(bottom,Platform.OS==='android'),active=activeDockIndex(selected,opened);
 const position=useSharedValue(active);
 useEffect(()=>{position.value=withTiming(active,{duration:reducedMotion?0:340,easing:Easing.inOut(Easing.cubic)});},[active,reducedMotion,position]);
 const animatedProps=useAnimatedProps(()=>({d:dockPath(width,h,dockCenter(width,position.value))}));
 const orbStyle=useAnimatedStyle(()=>({transform:[{translateX:dockCenter(width,position.value)-ORB_SIZE/2}]}));
 const ActiveIcon=active===1&&opened?X:tabs[active].Icon;
 const actions=[onHome,onOpen,onSettings];
 return <View pointerEvents="box-none" style={[s.root,{height:h,marginTop:-DOCK_OVERLAP}]} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
 {width>120?<><View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width={width} height={h}><MovingPath animatedProps={animatedProps} fill="#000"/></Svg></View><Animated.View pointerEvents="none" style={[s.orb,orbStyle]}><ActiveIcon size={24} strokeWidth={2.5} color={charcoal}/></Animated.View></>:<View pointerEvents="none" style={[StyleSheet.absoluteFill,{top:DOCK_OVERLAP,backgroundColor:'#000'}]}/>}
 <View pointerEvents="box-none" style={s.tabs}>{tabs.map(({label,Icon},i)=><Pressable key={label} onPress={()=>{void Haptics.selectionAsync().catch(()=>{});actions[i]();}} accessibilityRole="button" accessibilityLabel={i===1&&opened?'Закрыть меню':label} accessibilityState={{selected:active===i,...(i===1?{expanded:opened}:{})}} style={({pressed})=>[s.touch,{opacity:pressed?.7:1}]}>
 {active!==i&&<View style={s.inactiveIcon}><Icon size={23} color="#C4C4C4" strokeWidth={2}/></View>}
 <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={[s.label,{color:active===i?gold:'#C4C4C4'}]}>{label}</Text>
 </Pressable>)}</View>
 </View>;
}
const s=StyleSheet.create({root:{width:'100%',zIndex:30,backgroundColor:'transparent'},tabs:{flexDirection:'row',height:DOCK_HEIGHT},touch:{flex:1,height:DOCK_HEIGHT,alignItems:'center'},orb:{position:'absolute',top:ORB_TOP,left:0,width:ORB_SIZE,height:ORB_SIZE,borderRadius:ORB_SIZE/2,backgroundColor:gold,alignItems:'center',justifyContent:'center'},inactiveIcon:{position:'absolute',top:36,alignItems:'center',justifyContent:'center',height:26},label:{position:'absolute',top:LABEL_TOP,left:4,right:4,textAlign:'center',fontFamily:font.semi,fontSize:13,lineHeight:20}});
