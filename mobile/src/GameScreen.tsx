import React from 'react';
import {ScrollView,Text,Linking,View} from 'react-native';
import {ZoomImage} from './ZoomImage';
import {Gamepad2} from 'lucide-react-native';
import {Entry,safeHttps} from './catalog';
import {Btn,Card,styles as s} from './CommerceUI';
import {gold} from './theme';
export function ProjectMaterials({entries}:{entries:Entry[]}){
 return <View style={{gap:12}}>{entries.map(e=><Card key={e.id}><Text style={s.title}>{e.titleRu}</Text>{e.date&&<Text style={s.muted}>{Number.isFinite(Date.parse(e.date))?new Date(e.date).toLocaleDateString('ru-RU'):e.date}</Text>}<Text style={s.body}>{e.bodyRu}</Text>{safeHttps(e.read)&&<Btn label="Открыть официальный материал" secondary run={()=>void Linking.openURL(e.read).catch(()=>{})}/>}{safeHttps(e.buy)&&<Btn label="Открыть ссылку проекта" run={()=>void Linking.openURL(e.buy).catch(()=>{})}/>}</Card>)}</View>;
}
export default function GameScreen({entries}:{entries:Entry[]}){
 const artwork=entries.filter(e=>safeHttps(e.image));
 return <ScrollView contentContainerStyle={s.root}><Card><Gamepad2 color={gold} size={34}/><Text style={s.heading}>Чёрное Пламя</Text><Text style={s.gold}>Догнать и уничтожить</Text><Text style={s.body}>Игровой проект вселенной Swart Flame</Text></Card>{artwork.length>0&&<Card><Text style={s.title}>Галерея</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:10}}>{artwork.map(e=><ZoomImage key={e.id} source={{uri:e.image}} contentFit="contain" style={{width:240,height:150,borderRadius:12,backgroundColor:'#151515'}}/>)}</ScrollView></Card>}<Text style={s.title}>Материалы игры и обновления</Text><ProjectMaterials entries={entries}/>{!entries.length&&<Text style={s.muted}>Материалы, правила и ссылки на версии появятся после публикации в студии.</Text>}</ScrollView>;
}
