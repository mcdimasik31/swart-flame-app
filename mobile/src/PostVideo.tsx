import React from 'react';
import {View} from 'react-native';
import {useVideoPlayer,VideoView} from 'expo-video';
export default function PostVideo({uri}:{uri:string}){
 const player=useVideoPlayer(uri,p=>{p.loop=false;});
 return <View style={{width:'100%',aspectRatio:16/9,borderRadius:14,overflow:'hidden',backgroundColor:'#090909'}}><VideoView player={player} style={{width:'100%',height:'100%'}} nativeControls contentFit="contain"/></View>;
}
