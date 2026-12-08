import React from 'react';
import {Text,TextStyle,StyleProp} from 'react-native';
import {gold} from './theme';
export function postTokens(body:string){
 return body.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|[@#][\p{L}\p{N}_-]+)/gu).filter(Boolean);
}
export default function RichPostText({body,style,numberOfLines}:{body:string;style:StyleProp<TextStyle>;numberOfLines?:number}){
 return <Text style={style} numberOfLines={numberOfLines}>{postTokens(body).map((t,i)=>t.startsWith('**')&&t.endsWith('**')&&t.length>4?<Text key={i} style={{fontWeight:'bold'}}>{t.slice(2,-2)}</Text>:t.startsWith('*')&&t.endsWith('*')&&t.length>2?<Text key={i} style={{fontStyle:'italic'}}>{t.slice(1,-1)}</Text>:(t.startsWith('#')||t.startsWith('@'))?<Text key={i} style={{color:gold}}>{t}</Text>:<Text key={i}>{t}</Text>)}</Text>;
}
