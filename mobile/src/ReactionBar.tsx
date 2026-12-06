import React,{useEffect,useRef,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {Flame,HandHeart,Sparkles} from 'lucide-react-native';
import {ExtraReaction,Profile,reactionsGet,reactionSet,friendlyError} from './account';
import {useToast} from './Toast';
import {font,gold} from './theme';
const kinds=[{id:'fire',label:'Огонь',Icon:Flame},{id:'applause',label:'Поддержка',Icon:HandHeart},{id:'wow',label:'Восхищение',Icon:Sparkles}] as const;
export default function ReactionBar({post,profile,onLogin}:{post:string;profile:Profile|null;onLogin:()=>void}){
 const toast=useToast(),[data,setData]=useState<Awaited<ReturnType<typeof reactionsGet>>|null>(null),[busy,setBusy]=useState(false);const alive=useRef(true),lock=useRef(false);
 useEffect(()=>{alive.current=true;void reactionsGet(post,!!profile).then(v=>{if(alive.current)setData(v);}).catch(()=>{});return()=>{alive.current=false;};},[]);
 const react=async(id:ExtraReaction)=>{if(!profile){onLogin();return;}if(lock.current||!data)return;lock.current=true;setBusy(true);try{await reactionSet(post,data.mine===id?null:id);const v=await reactionsGet(post,true);if(alive.current)setData(v);}catch(e){toast({kind:'error',title:'Реакция не сохранена',body:friendlyError(e)});}finally{lock.current=false;if(alive.current)setBusy(false);}};
 if(!data)return null;
 return <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{kinds.map(({id,label,Icon})=><Pressable key={id} accessibilityRole="button" accessibilityLabel={label+' '+data[id]} accessibilityState={{selected:data.mine===id}} disabled={busy} onPress={()=>void react(id)} style={{flexDirection:'row',gap:6,alignItems:'center',paddingHorizontal:12,paddingVertical:9,borderRadius:18,backgroundColor:data.mine===id?'#41341B':'#343434',opacity:busy?.7:1}}><Icon color={data.mine===id?gold:'#DDD'} size={18}/><Text style={{fontFamily:font.semi,color:data.mine===id?gold:'#DDD'}}>{data[id]}</Text></Pressable>)}</View>;
}
