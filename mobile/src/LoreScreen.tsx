import React,{useEffect,useState} from 'react';
import {ScrollView,Text,View,ActivityIndicator} from 'react-native';
import {BookOpen,Lock} from 'lucide-react-native';
import {loreList,Profile,LoreCategory} from './account';
import {Btn,Card,Field,styles as s} from './CommerceUI';
import {gold} from './theme';
import PhotoPreview from './PhotoPreview';
import {safeHttps} from './catalogSchema';
export const loreCategories:Record<LoreCategory,string>={history:'История',characters:'Персонажи',places:'Локации',artifacts:'Артефакты',chronology:'Хронология'};
export default function LoreScreen({profile,onLogin}:{profile:Profile|null;onLogin:()=>void}){
 const [rows,setRows]=useState<Awaited<ReturnType<typeof loreList>>>([]),[busy,setBusy]=useState(true),[error,setError]=useState(false),[category,setCategory]=useState<LoreCategory|null>(null),[query,setQuery]=useState(''),[expanded,setExpanded]=useState<string|null>(null),[refresh,setRefresh]=useState(0);
 useEffect(()=>{let active=true;setBusy(true);setError(false);setRows([]);setExpanded(null);void loreList(!!profile).then(v=>{if(active)setRows(v);}).catch(()=>{if(active)setError(true);}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[profile?.id,refresh]);
 const list=rows.filter(r=>(!category||r.category===category)&&r.title.toLowerCase().includes(query.trim().toLowerCase()));
 return <ScrollView contentContainerStyle={s.root} keyboardShouldPersistTaps="handled"><BookOpen size={34} color={gold}/><Text style={s.heading}>Энциклопедия вселенной</Text><Text style={s.muted}>История и материалы от творителя.</Text><Field label="Поиск по названию" value={query} change={setQuery}/><View style={s.row}><Btn label="Все" secondary={category!==null} run={()=>setCategory(null)}/>{Object.entries(loreCategories).map(([k,v])=><Btn key={k} label={v} secondary={category!==k} run={()=>setCategory(k as LoreCategory)}/>)}</View>{busy&&<ActivityIndicator color={gold}/>}{error&&<Card><Text style={s.muted}>Не удалось загрузить энциклопедию. Проверьте подключение и миграцию 016.</Text><Btn label="Повторить" run={()=>setRefresh(x=>x+1)}/></Card>}{list.map(r=><Card key={r.id}><Text style={s.muted}>{loreCategories[r.category]}</Text><Text style={s.title}>{r.title}</Text>{r.locked?<><Lock color={gold}/><Text style={s.gold}>Откроется при {r.min_xp} XP</Text>{!profile&&<Btn label="Войти" run={onLogin}/>}</>:<>{expanded===r.id&&<>{safeHttps(r.image)&&<PhotoPreview uri={r.image} title={r.title}/>}<Text style={s.body}>{r.body}</Text></>}<Btn label={expanded===r.id?'Свернуть':'Читать'} secondary run={()=>setExpanded(x=>x===r.id?null:r.id)}/></>}</Card>)}{!busy&&!error&&!list.length&&<Card><Text style={s.muted}>Материалы пока не опубликованы.</Text></Card>}</ScrollView>;
}
