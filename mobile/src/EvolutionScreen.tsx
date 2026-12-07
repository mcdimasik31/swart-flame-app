import React,{useEffect,useRef,useState} from 'react';
import {ScrollView,Text,View} from 'react-native';
import Animated,{FadeInDown,useReducedMotion} from 'react-native-reanimated';
import {Archive,Flame,Gift,KeyRound,Shield,Star} from 'lucide-react-native';
import {Profile,friendlyError} from './account';
import {EvolutionState,evolutionState,evolutionReward,solvePuzzle} from './evolutionApi';
import {Btn,Card,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {gold} from './theme';
export default function EvolutionScreen({profile,onLogin}:{profile:Profile|null;onLogin:()=>void}){
 const toast=useToast(),reduced=useReducedMotion(),lock=useRef(false),alive=useRef(true);
 const [data,setData]=useState<EvolutionState|null>(null),[busy,setBusy]=useState(false),[code,setCode]=useState(''),[answers,setAnswers]=useState<Record<string,string>>({});
 const load=async()=>{const v=await evolutionState();if(alive.current)setData(v);};
 const run=async(f:()=>Promise<void>)=>{if(lock.current||!profile)return;lock.current=true;setBusy(true);try{await f();}catch(e){if(alive.current)toast({kind:'error',title:'Не удалось выполнить операцию',body:friendlyError(e)});}finally{lock.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;if(profile)void run(load);return()=>{alive.current=false;};},[profile?.id]);
 const reward=(action:Parameters<typeof evolutionReward>[0],value='')=>void run(async()=>{const r=await evolutionReward(action,value);toast({kind:r.ok?'success':'warning',title:r.message,body:r.ok&&r.sparks!==undefined?'Награда: '+r.sparks+' Искр · '+r.xp+' XP':undefined});await load();if(r.ok&&action==='code')setCode('');});
 return <ScrollView contentContainerStyle={s.root} keyboardShouldPersistTaps="handled">
 <Animated.View entering={reduced?undefined:FadeInDown.duration(250)}><Card><Flame size={36} color={gold}/><Text style={s.heading}>Эволюция вселенной</Text><Text style={s.muted}>Сокровищница · титулы · тайны Черного Пламени</Text></Card></Animated.View>
 {!profile?<Card><Text style={s.body}>Войдите, чтобы получать награды.</Text><Btn label="Войти" run={onLogin}/></Card>:<><Btn label={busy?'Обновление…':'Обновить'} secondary disabled={busy} run={()=>void run(load)}/>
 {!data&&!busy&&<Text style={s.muted}>Данные недоступны. Проверьте подключение и миграцию 022.</Text>}
 {data&&<><Card><Archive size={34} color={gold}/><Text style={s.title}>Ежедневный сундук</Text><Text style={s.body}>{data.chest?'Сегодня получено: '+data.chest+' Искр':'Бесплатная награда: 10–30 Искр и 10 XP, один раз в день.'}</Text><Text style={s.muted}>Обновляется в полночь по Москве. Без покупок и ставок.</Text><Btn label={data.chest?'Сундук открыт':'Открыть сундук'} disabled={busy||!!data.chest} run={()=>reward('chest')}/></Card>
 <Card><Gift color={gold}/><Text style={s.title}>Промокод вселенной</Text><Field label="Код" value={code} change={setCode} max={32}/><Btn label="Активировать" disabled={busy||code.trim().length<6} run={()=>reward('code',code)}/></Card>
 <Card><Shield color={gold}/><Text style={s.title}>Коллекция трёх рамок</Text><Text style={s.gold}>{data.collection}/3</Text><View style={{height:7,backgroundColor:'#403827',borderRadius:5}}><View style={{height:7,width:(data.collection/3*100)+'%' as any,backgroundColor:gold,borderRadius:5}}/></View><Text style={s.muted}>Огненная рамка, Щит атамана, Корона легенды. Награда за комплект — 100 XP и 100 Искр.</Text><Btn label={data.collection_claimed?'Получено':'Забрать награду'} disabled={busy||data.collection!==3||data.collection_claimed} run={()=>reward('collection')}/></Card>
 <Card><Star color={gold}/><Text style={s.title}>Титулы</Text><Text style={s.body}>{data.title||'Титул не выбран'}</Text>{data.titles.map(t=><Btn key={t} label={t||'Без титула'} secondary={t!==data.title} disabled={busy||t===data.title} run={()=>reward('title',t)}/>)}<Text style={s.muted}>Титулы открываются за посещения, квесты, победы и XP.</Text></Card>
 <Text style={s.title}>Тайны вселенной</Text>{!data.puzzles.length&&<Card><Text style={s.muted}>Творитель ещё не опубликовал загадки.</Text></Card>}{data.puzzles.map(p=><Card key={p.id}><KeyRound color={gold}/><Text style={s.title}>{p.title}</Text><Text style={s.body}>{p.question}</Text><Text style={s.gold}>{p.xp} XP · {p.sparks} Искр</Text>{p.solved?<Text style={s.muted}>Тайна раскрыта</Text>:<><Field label="Ваш ответ" value={answers[p.id]??''} change={v=>setAnswers(a=>({...a,[p.id]:v}))} max={200}/><Btn label="Проверить" disabled={busy||!answers[p.id]?.trim()} run={()=>void run(async()=>{const r=await solvePuzzle(p.id,answers[p.id]);toast({kind:r.ok?'success':'warning',title:r.message});if(r.ok)await load();})}/></>}</Card>)}</>}
 </>}</ScrollView>;
}
