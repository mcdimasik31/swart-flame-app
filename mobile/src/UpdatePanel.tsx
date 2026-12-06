import React,{useEffect,useRef,useState} from 'react';
import {AppState,Linking,Text,View} from 'react-native';
import Constants from 'expo-constants';
import {RefreshCw,ShieldCheck} from 'lucide-react-native';
import {Btn,Card,styles as s} from './CommerceUI';
import {manifestUrl,parseUpdate,productionId,UpdateManifest} from './updateManifest';
import {useDialog} from './Dialog';
import {gold} from './theme';
const pkg=Constants.expoConfig?.android?.package??'',version=Constants.expoConfig?.version??'1.0.0',code=Constants.expoConfig?.android?.versionCode??0;
const production=pkg===productionId&&code>0;
async function check():Promise<UpdateManifest|null>{
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),15000);
 try{const r=await fetch(manifestUrl,{signal:ctrl.signal});if(r.status===404)return null;if(!r.ok)throw Error('Update service unavailable');const raw=await r.text();if(raw.length>16000)throw Error('Invalid update metadata');const v=JSON.parse(raw);if(typeof v?.versionCode!=='number'||v.packageId!==productionId)throw Error('Invalid update metadata');if(v.versionCode<=code)return null;const m=parseUpdate(v,pkg,code);if(!m)throw Error('Invalid update metadata');return m;}finally{clearTimeout(timer);}
}
export function useUpdateCheck(){
 const [update,setUpdate]=useState<UpdateManifest|null>(null),[busy,setBusy]=useState(false),[result,setResult]=useState(''),lock=useRef(false),last=useRef(0),alive=useRef(true);
 const refresh=async(manual=false)=>{if(!production||lock.current||(!manual&&Date.now()-last.current<3600000))return;lock.current=true;last.current=Date.now();setBusy(true);try{const m=await check();if(alive.current){setUpdate(m);setResult(m?'Доступна новая версия.':'Более новая опубликованная версия не найдена.');}}catch{if(alive.current)setResult('Не удалось проверить обновления. Попробуйте позже.');}finally{lock.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;void refresh();const sub=AppState.addEventListener('change',s=>{if(s==='active')void refresh();});return()=>{alive.current=false;sub.remove();};},[]);
 return {update,busy,result,refresh:()=>void refresh(true)};
}
export function UpdatePanel({state}:{state:ReturnType<typeof useUpdateCheck>}){
 const dialog=useDialog();const u=state.update;
 return <Card><View style={s.row}><RefreshCw color={gold}/><Text style={s.title}>Обновление приложения</Text></View><Text style={s.body}>Версия {version} · сборка {code}</Text>{!production?<><Text style={s.muted}>Тестовая версия. Не заменяет production-приложение. Устанавливайте тестовые APK из Releases.</Text><Btn label="Открыть тестовые сборки" secondary run={()=>void Linking.openURL('https://github.com/mcdimasik31/swart-flame-app/releases').catch(()=>{})}/></>:<><Btn label={state.busy?'Проверяем…':'Проверить обновления'} disabled={state.busy} secondary run={state.refresh}/>{!!state.result&&<Text style={s.muted}>{state.result}</Text>}{u&&<><Text style={s.gold}>Доступна {u.version} · сборка {u.versionCode}</Text><Text style={s.body}>{u.notes}</Text><Text style={s.muted}>Android проверит совместимость подписи при установке. Данные сохраняются при совпадении идентификатора и подписи. Скачать APK можно в браузере.</Text><Btn label="Скачать обновление" run={()=>dialog('Скачать обновление?', 'Будет открыт официальный релиз GitHub. Установка подтверждается в Android.',[{text:'Отмена',style:'cancel'},{text:'Скачать',onPress:()=>void Linking.openURL(u.apkUrl).catch(()=>{})}])}/></>}</>}<View style={s.row}><ShieldCheck color={gold} size={18}/><Text style={[s.muted,{flex:1}]}>Обновления только из официального репозитория Swart Flame.</Text></View></Card>;
}
