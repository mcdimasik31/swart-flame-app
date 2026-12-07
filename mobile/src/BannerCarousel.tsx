import React,{useEffect,useRef,useState} from 'react';
import {AppState,ScrollView,View,Text} from 'react-native';
import {ZoomImage} from './ZoomImage';
import {useReducedMotion} from 'react-native-reanimated';
import {font,gold} from './theme';
export type Banner={id:string;url:string;name?:string};
export default function BannerCarousel({images}:{images:Banner[]}){
 const [width,setWidth]=useState(0),[index,setIndex]=useState(0),[active,setActive]=useState(AppState.currentState==='active');
 const ref=useRef<ScrollView>(null),current=useRef(0),drag=useRef(false);
 const reduced=useReducedMotion(),signature=images.map(b=>b.id).join('|');
 useEffect(()=>{current.current=0;setIndex(0);ref.current?.scrollTo({x:0,animated:false});},[signature,width]);
 useEffect(()=>{const s=AppState.addEventListener('change',v=>setActive(v==='active'));return()=>s.remove();},[]);
 useEffect(()=>{if(!active||reduced||width<1||images.length<2)return;const t=setInterval(()=>{if(drag.current)return;const next=(current.current+1)%images.length;current.current=next;setIndex(next);ref.current?.scrollTo({x:next*width,animated:true});},5000);return()=>clearInterval(t);},[active,reduced,width,signature,images.length]);
 return <View onLayout={e=>setWidth(e.nativeEvent.layout.width)} style={{width:'100%',backgroundColor:'#000'}}>
 {images.length===0?<View style={{height:Math.max(140,width*9/16),alignItems:'center',justifyContent:'center'}}><Text style={{fontFamily:font.regular,color:'#AAA'}}>Баннеры пока не добавлены</Text></View>:width>0&&<ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScrollBeginDrag={()=>{drag.current=true;}} onScrollEndDrag={()=>{drag.current=false;}} onMomentumScrollEnd={e=>{const n=Math.max(0,Math.min(images.length-1,Math.round(e.nativeEvent.contentOffset.x/width)));current.current=n;setIndex(n);drag.current=false;}}>
 {images.map((b,i)=><ZoomImage key={b.id} source={{uri:b.url}} accessibilityLabel={'Баннер '+(i+1)} contentFit="cover" cachePolicy="memory-disk" style={{width,height:width*9/16}}/>)}</ScrollView>}
 {images.length>1&&<View pointerEvents="none" style={{position:'absolute',bottom:10,left:0,right:0,flexDirection:'row',justifyContent:'center',gap:5}}>{images.map((b,i)=><View key={b.id} style={{width:i===index?16:6,height:6,borderRadius:3,backgroundColor:i===index?gold:'#FFFFFF80'}}/>)}</View>}
 </View>;
}
