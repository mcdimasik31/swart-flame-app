import React,{useRef,useState} from 'react';
import {ActivityIndicator,Modal,PanResponder,Pressable,StyleSheet,Text,View,ViewStyle,StyleProp} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Image} from 'expo-image';
import {X,Plus,Minus,Maximize2} from 'lucide-react-native';
import {useReducedMotion} from 'react-native-reanimated';
import {gold,font} from './theme';
type Props=React.ComponentProps<typeof Image>&{photoTitle?:string};
type Position={scale:number;x:number;y:number};
const initial={scale:1,x:0,y:0};
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
export function ZoomImage({photoTitle,style,source,...props}:Props){
 const [open,setOpen]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(false),[position,setPosition]=useState<Position>(initial);
 const current=useRef<Position>(initial),bounds=useRef({width:0,height:0}),start=useRef<Position>(initial),distance=useRef(0),reduced=useReducedMotion();
 const change=(p:Position)=>{const scale=clamp(p.scale,1,5),maxX=bounds.current.width*(scale-1)/2,maxY=bounds.current.height*(scale-1)/2;const next={scale,x:clamp(p.x,-maxX,maxX),y:clamp(p.y,-maxY,maxY)};current.current=next;setPosition(next);};
 const reset=()=>change(initial);
 const gesture=useRef(PanResponder.create({
  onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,
  onPanResponderGrant:()=>{start.current={...current.current};distance.current=0;},
  onPanResponderMove:(e,g)=>{const t=e.nativeEvent.touches;if(t.length>=2){const d=Math.hypot(t[0].pageX-t[1].pageX,t[0].pageY-t[1].pageY);if(!distance.current){distance.current=Math.max(1,d);start.current={...current.current};}change({...start.current,scale:start.current.scale*d/distance.current});}else if(distance.current===0){change({...start.current,x:start.current.x+g.dx,y:start.current.y+g.dy});}},
  onPanResponderRelease:()=>{distance.current=0;},onPanResponderTerminate:()=>{distance.current=0;}
 })).current;
 const previewable=!!source&&typeof source==='object'&&!Array.isArray(source)&&'uri' in source&&typeof source.uri==='string'&&!!source.uri;
 if(!previewable)return <Image source={source} style={style} {...props}/>;
 const close=()=>{setOpen(false);reset();};
 return <><Pressable accessibilityRole="button" accessibilityLabel="Открыть фотографию на весь экран" onPress={()=>{reset();setLoading(true);setError(false);setOpen(true);}} style={[style as unknown as StyleProp<ViewStyle>,{overflow:'hidden'}]}><Image {...props} source={source} style={{width:'100%',height:'100%'}}/></Pressable>
 {open&&<Modal visible animationType={reduced?'none':'fade'} onRequestClose={close}><SafeAreaView style={{flex:1,backgroundColor:'#000'}}><View style={{padding:14,flexDirection:'row',alignItems:'center',gap:12}}><Text numberOfLines={2} style={{flex:1,color:'#FFF',fontFamily:font.semi,fontSize:15}}>{photoTitle||'Фотография'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Закрыть фотографию" onPress={close} style={{padding:10}}><X color={gold} size={28}/></Pressable></View><View style={{flex:1,overflow:'hidden'}} onLayout={e=>{bounds.current=e.nativeEvent.layout;}} {...gesture.panHandlers}><Image source={source} contentFit="contain" cachePolicy={props.cachePolicy??'memory'} style={[StyleSheet.absoluteFillObject,{transform:[{translateX:position.x},{translateY:position.y},{scale:position.scale}]}]} onLoadEnd={()=>setLoading(false)} onError={()=>{setLoading(false);setError(true);}}/>{loading&&<ActivityIndicator color={gold} size="large" style={{position:'absolute',top:'48%',alignSelf:'center'}}/>}{error&&<Text style={{position:'absolute',top:'48%',alignSelf:'center',color:'#FFF'}}>Не удалось загрузить фото</Text>}</View><View style={{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:18,padding:12}}><Pressable accessibilityRole="button" accessibilityLabel="Уменьшить" onPress={()=>change({...current.current,scale:current.current.scale-0.5})} style={{padding:10}}><Minus color={gold}/></Pressable><Text style={{color:'#FFF',fontFamily:font.semi}}>{Math.round(position.scale*100)}%</Text><Pressable accessibilityRole="button" accessibilityLabel="Увеличить" onPress={()=>change({...current.current,scale:current.current.scale+0.5})} style={{padding:10}}><Plus color={gold}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Сбросить масштаб" onPress={reset} style={{padding:10}}><Maximize2 color={gold}/></Pressable></View><Text style={{color:'#AAA',textAlign:'center',paddingBottom:12,fontFamily:font.regular,fontSize:12}}>Разведите пальцы для увеличения · перемещайте фото</Text></SafeAreaView></Modal>}</>;
}
