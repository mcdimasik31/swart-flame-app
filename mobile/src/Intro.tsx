import React,{useEffect,useRef} from 'react';
import {Animated,Easing,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {Image} from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import Constants from 'expo-constants';
import {useReducedMotion} from 'react-native-reanimated';
import {gold,charcoal,font} from './theme';
import {vasekFamily} from './vasek.generated';

const brand=require('../assets/brand.jpg');
export default function Intro({done}:{done:()=>void}){
 const reduced=useReducedMotion(),{width,height}=useWindowDimensions();
 const logo=useRef(new Animated.Value(0)).current;
 const name=useRef(new Animated.Value(0)).current;
 const version=useRef(new Animated.Value(0)).current;
 const overall=useRef(new Animated.Value(1)).current;
 const callback=useRef(done);callback.current=done;
 const size=Math.min(250,width*.64,height*.40);
 useEffect(()=>{
  let live=true;
  const start=()=>{
   if(!live)return;
   if(reduced){callback.current();return;}
   sequence.start(({finished})=>{if(finished&&live)callback.current();});
  };
  const sequence=Animated.sequence([
   Animated.timing(logo,{toValue:1,duration:950,easing:Easing.out(Easing.cubic),useNativeDriver:true}),
   Animated.timing(name,{toValue:1,duration:440,useNativeDriver:true}),
   Animated.timing(version,{toValue:1,duration:360,useNativeDriver:true}),
   Animated.delay(650),
   Animated.timing(overall,{toValue:0,duration:450,useNativeDriver:true})
  ]);
  const frame=requestAnimationFrame(()=>{void SplashScreen.hideAsync().catch(()=>{}).finally(start);});
  return()=>{live=false;cancelAnimationFrame(frame);sequence.stop();};
 },[reduced,logo,name,version,overall]);
 return <View style={styles.root}><Animated.View style={[styles.center,{opacity:overall}]}>
  <Animated.View style={{opacity:logo,transform:[{scale:logo.interpolate({inputRange:[0,1],outputRange:[.66,1]})}]}}>
   <Image source={brand} contentFit="contain" style={{width:size,height:size,borderRadius:24}}/>
  </Animated.View>
  <Animated.Text style={[styles.name,{fontFamily:vasekFamily,opacity:name,transform:[{translateY:name.interpolate({inputRange:[0,1],outputRange:[12,0]})}]}]}>Swart Flame</Animated.Text>
  <Animated.Text style={[styles.version,{opacity:version}]}>Версия: {Constants.expoConfig?.version??'1.0.0'}</Animated.Text>
 </Animated.View></View>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:charcoal,alignItems:'center',justifyContent:'center'},center:{alignItems:'center',paddingHorizontal:20},name:{color:gold,fontSize:46,marginTop:16,textAlign:'center'},version:{color:'#BDBDBD',fontFamily:font.medium,fontSize:14,marginTop:12}});
