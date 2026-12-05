import React from 'react';
import {View,Text} from 'react-native';
import {Flame,Shield,Swords,ShieldCheck,Gem,Crown} from 'lucide-react-native';
import {rankFor} from './ranks';
import {font,gold} from './theme';
export default function RankCard({visits,creator}:{visits:number;creator:boolean}){
 const {level,rank,next,progress}=rankFor(visits),Icon=creator?Crown:({flame:Flame,shield:Shield,swords:Swords,guard:ShieldCheck,gem:Gem}[rank.icon]);const color=creator?gold:rank.color;
 return <View style={{backgroundColor:'#201E1B',borderRadius:18,padding:15,gap:12,borderWidth:1,borderColor:color+'55'}}><View style={{flexDirection:'row',alignItems:'center',gap:12}}><View style={{width:58,height:58,borderRadius:18,backgroundColor:color+'22',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:color}}><Icon color={color} size={29}/></View><View style={{flex:1,gap:4}}><Text style={{fontFamily:font.bold,fontSize:17,color}}>{creator?'Творитель вселенной':rank.name}</Text><Text style={{fontFamily:font.regular,fontSize:12,color:'#CCC'}}>{creator?'Администратор · назначается владельцем':'Уровень '+level+' · '+visits+' дней посещения'}</Text></View></View>{!creator&&<><View style={{height:6,backgroundColor:'#444',borderRadius:3}}><View style={{height:6,borderRadius:3,backgroundColor:color,width:(progress*100)+'%' as any}}/></View><Text style={{fontFamily:font.regular,fontSize:12,color:'#CCC'}}>{next?'Следующий ранг: '+next.name+' · уровень '+next.min:'Максимальный ранг достигнут'}</Text></>}</View>;
}
