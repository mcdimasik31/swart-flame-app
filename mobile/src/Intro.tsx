import React,{useEffect,useRef,useState} from 'react';
import {Animated,StyleSheet,View,useWindowDimensions} from 'react-native';
import {Image} from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import Constants from 'expo-constants';
import {useReducedMotion} from 'react-native-reanimated';
import {gold,charcoal,font} from './theme';

export default function Intro({done}:{done:()=>void}){
 const reduced=useReducedMotion(),{width,height}=useWindowDimensions();
 const fade=useRef(new Animated.Value(1)).current;
 const callback=useRef(done);callback.current=done;
 const name='Swart Flame',version='Версия: '+(Constants.expoConfig?.version??'1.0.0');
 const [typed,setTyped]=useState(0),[imageReady,setImageReady]=useState(false);
 useEffect(()=>{const t=setTimeout(()=>setImageReady(true),1600);return()=>clearTimeout(t);},[]);
 const total=name.length+version.length;
 // The image occupies a fixed responsive rectangle; no zoom, crop or distortion.
 const size=Math.max(80,Math.min(width-40,height*.56,420));
 useEffect(()=>{
  if(!imageReady)return;
  let live=true,timer:ReturnType<typeof setTimeout>|undefined;
  const step=(i:number)=>{
   if(!live)return;setTyped(i);
   if(i<total){timer=setTimeout(()=>step(i+1),i===name.length?180:65);}
   else timer=setTimeout(()=>Animated.timing(fade,{toValue:0,duration:450,useNativeDriver:true}).start(({finished})=>{if(finished&&live)callback.current();}),650);
  };
  const frame=requestAnimationFrame(()=>{void SplashScreen.hideAsync().catch(()=>{}).finally(()=>{
   if(!live)return;
   if(reduced){setTyped(total);callback.current();return;}
   timer=setTimeout(()=>step(1),200);
  });});
  return()=>{live=false;cancelAnimationFrame(frame);if(timer)clearTimeout(timer);fade.stopAnimation();};
 },[reduced,total,name.length,fade,imageReady]);
 return <View style={styles.root}><Animated.View style={[styles.center,{opacity:fade}]}>
  <Image source={require('../assets/brand.png')} contentFit="contain" onLoadEnd={()=>setImageReady(true)} style={{width:size,height:size}}/>
  <Animated.Text style={[styles.name,{fontFamily:font.bold}]}>{name.slice(0,typed)}</Animated.Text>
  <Animated.Text style={styles.version}>{version.slice(0,Math.max(0,typed-name.length))}</Animated.Text>
 </Animated.View></View>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:'#000000',alignItems:'center',justifyContent:'center'},center:{alignItems:'center',paddingHorizontal:20},name:{color:gold,fontSize:46,marginTop:16,textAlign:'center',minHeight:62},version:{color:'#BDBDBD',fontFamily:font.medium,fontSize:14,marginTop:12,minHeight:22}});
