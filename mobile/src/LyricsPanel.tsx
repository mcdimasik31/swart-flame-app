import React,{useMemo} from 'react';
import {Text,View,ScrollView,Pressable} from 'react-native';
import {timedLyrics,lyricIndex} from './lyrics';
import {font,gold} from './theme';
export default function LyricsPanel({text,seconds,seek}:{text:string;seconds:number;seek:(n:number)=>void}){
 const lines=useMemo(()=>timedLyrics(text),[text]),active=lyricIndex(lines,seconds);
 if(!lines.length)return <Text style={{color:'#EEE',fontFamily:font.regular,lineHeight:24}}>{text}</Text>;
 return <View style={{gap:8}}><Text style={{color:gold,fontFamily:font.semi,fontSize:18}}>{lines[active]?.text??'Начало композиции'}</Text><Text style={{color:'#AAA',fontFamily:font.regular,fontSize:12}}>{lines[active+1]?.text??''}</Text><ScrollView style={{maxHeight:280}} nestedScrollEnabled>{lines.map((l,i)=><Pressable key={i} onPress={()=>seek(l.at)} style={{paddingVertical:8}}><Text style={{color:i===active?gold:'#BBB',fontFamily:i===active?font.semi:font.regular,fontSize:15}}>{l.text}</Text></Pressable>)}</ScrollView></View>;
}
