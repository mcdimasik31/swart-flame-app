import React,{useState} from 'react';
import {Modal,Pressable,Text,View,ActivityIndicator} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Image} from 'expo-image';
import {X,Maximize2} from 'lucide-react-native';
import {useReducedMotion} from 'react-native-reanimated';
import {gold,font} from './theme';
export default function PhotoPreview({uri,title,height=180}:{uri:string;title:string;height?:number}){
 const [open,setOpen]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(false),reduced=useReducedMotion();
 return <><Pressable accessibilityRole="button" accessibilityLabel="Открыть фотографию на весь экран" onPress={()=>{setOpen(true);setLoading(true);setError(false);}}><Image source={{uri}} contentFit="cover" cachePolicy="memory-disk" transition={reduced?0:180} style={{width:'100%',height,borderRadius:12}}/><View pointerEvents="none" style={{position:'absolute',right:8,bottom:8,padding:7,borderRadius:10,backgroundColor:'#0009'}}><Maximize2 color="#FFF" size={18}/></View></Pressable>
 {open&&<Modal visible animationType={reduced?'none':'fade'} onRequestClose={()=>setOpen(false)}><SafeAreaView style={{flex:1,backgroundColor:'#000'}}><View style={{padding:14,flexDirection:'row',alignItems:'center',gap:12}}><Text numberOfLines={2} style={{flex:1,color:'#FFF',fontFamily:font.semi,fontSize:15}}>{title||'Фотография'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Закрыть фотографию" onPress={()=>setOpen(false)} hitSlop={10} style={{padding:8}}><X color={gold} size={28}/></Pressable></View><View style={{flex:1,justifyContent:'center'}}><Image source={{uri}} contentFit="contain" cachePolicy="memory-disk" style={{width:'100%',height:'100%'}} onLoadEnd={()=>setLoading(false)} onError={()=>{setLoading(false);setError(true);}}/>{loading&&<ActivityIndicator color={gold} size="large" style={{position:'absolute',alignSelf:'center'}}/>}{error&&<Text style={{position:'absolute',alignSelf:'center',color:'#FFF',fontFamily:font.regular}}>Не удалось загрузить фото</Text>}</View></SafeAreaView></Modal>}</>;
}
