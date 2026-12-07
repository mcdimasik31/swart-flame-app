import React from 'react';
import {ZoomImage} from './ZoomImage';
export default function PhotoPreview({uri,title,height=180}:{uri:string;title:string;height?:number}){
 return <ZoomImage source={{uri}} photoTitle={title} contentFit="cover" cachePolicy="memory-disk" style={{width:'100%',height,borderRadius:12}}/>;
}
