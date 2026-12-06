import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {pollGet,pollVote,Profile,friendlyError} from './account';
import {Btn,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {gold} from './theme';
export default function PollPanel({post,profile,onLogin}:{post:string;profile:Profile|null;onLogin:()=>void}){
 const toast=useToast(),[poll,setPoll]=useState<Awaited<ReturnType<typeof pollGet>>>(null),[busy,setBusy]=useState(false);const lock=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;void pollGet(post,!!profile).then(p=>{if(alive.current)setPoll(p);}).catch(()=>{});return()=>{alive.current=false;};},[post,profile?.id]);
 if(!poll)return null;
 const total=poll.counts?.reduce((a,b)=>a+b,0)??0;
 const vote=async(i:number)=>{if(!profile){onLogin();return;}if(lock.current)return;lock.current=true;setBusy(true);try{await pollVote(poll.id,i);const p=await pollGet(post,true);if(alive.current)setPoll(p);}catch(e){toast({kind:'error',title:'Голос не сохранён',body:friendlyError(e)});}finally{lock.current=false;if(alive.current)setBusy(false);}};
 return <View style={{gap:8,padding:12,borderRadius:12,backgroundColor:'#1A1A1A'}}><Text style={s.gold}>Опрос</Text><Text style={s.title}>{poll.question}</Text>{poll.options.map((o,i)=><View key={i} style={{gap:5}}>{poll.counts?<><Text style={s.body}>{poll.mine===i+1?'✓ ':''}{o} · {total?Math.round(poll.counts[i]*100/total):0}%</Text><View style={{height:6,backgroundColor:'#444',borderRadius:3}}><View style={{height:6,backgroundColor:gold,borderRadius:3,width:((total?poll.counts[i]*100/total:0)+'%') as any}}/></View></>:<Btn label={o} secondary disabled={busy||poll.closed} run={()=>void vote(i+1)}/>}</View>)}<Text style={s.muted}>{poll.closed?'Голосование завершено':'До '+new Date(poll.closes_at).toLocaleString('ru-RU')}{poll.counts?' · Голосов: '+total:''}</Text></View>;
}
