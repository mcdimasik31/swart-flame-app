import React,{useEffect,useRef,useState} from 'react';
import {Animated,AppState,StyleSheet,View,useWindowDimensions} from 'react-native';
import {useReducedMotion} from 'react-native-reanimated';
export default function Snow({enabled}:{enabled:boolean}){
 const {width,height}=useWindowDimensions(),reduced=useReducedMotion(),[active,setActive]=useState(AppState.currentState==='active');
 const progress=useRef(new Animated.Value(0)).current;
 const winter=[0,1,11].includes(new Date().getMonth());
 useEffect(()=>{const s=AppState.addEventListener('change',v=>setActive(v==='active'));return()=>s.remove();},[]);
 useEffect(()=>{progress.stopAnimation();progress.setValue(0);if(!enabled||!winter||!active||reduced)return;const animation=Animated.loop(Animated.timing(progress,{toValue:1,duration:18000,useNativeDriver:true,isInteraction:false}));animation.start();return()=>animation.stop();},[enabled,winter,active,reduced,progress]);
 if(!enabled||!winter||!active||reduced)return null;
 return <View pointerEvents="none" style={[StyleSheet.absoluteFill,{overflow:'hidden',zIndex:5}]}>{Array.from({length:12},(_,i)=><Animated.View key={i} style={{position:'absolute',left:width*((i*37%97)/100),top:-20,width:2+i%3,height:2+i%3,borderRadius:3,backgroundColor:'#FFF',opacity:.25+i%3*.1,transform:[{translateY:progress.interpolate({inputRange:[0,1],outputRange:[-height*(i%4)/4,height+20]})},{translateX:progress.interpolate({inputRange:[0,1],outputRange:[0,i%2?18:-18]})}]}}/>)}</View>;
}
