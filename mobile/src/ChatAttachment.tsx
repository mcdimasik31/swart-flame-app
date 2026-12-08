import {compressedPhoto} from './photoCompression';
import React,{useEffect,useRef,useState} from 'react';
import {AppState,Text,View} from 'react-native';
import {useAudioRecorder,RecordingPresets,AudioModule,setAudioModeAsync,useAudioPlayer,useAudioPlayerStatus} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import {File} from 'expo-file-system';
import {Btn,styles as s} from './CommerceUI';
import {chatMediaUrl,friendlyError} from './account';
import {useToast} from './Toast';
import {ZoomImage} from './ZoomImage';
import PostVideo from './PostVideo';
export type Attachment={uri:string;kind:'image'|'video'|'voice';mime:string;name:string};
export function AttachmentPicker({disabled,onPick}:{disabled:boolean;onPick:(a:Attachment)=>void}){
 const recorder=useAudioRecorder(RecordingPresets.HIGH_QUALITY),toast=useToast();
 const [recording,setRecording]=useState(false),[busy,setBusy]=useState(false);
 const active=useRef(false),mounted=useRef(true),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const stop=async(keep:boolean)=>{
  if(!active.current)return;active.current=false;if(timer.current)clearTimeout(timer.current);
  try{await recorder.stop();const uri=recorder.uri;if(keep&&uri&&mounted.current)onPick({uri,kind:'voice',mime:'audio/mp4',name:'Голосовое сообщение'});else if(uri){try{new File(uri).delete();}catch{}}}
  catch(e){if(mounted.current)toast({kind:'error',title:'Не удалось записать',body:friendlyError(e)});}
  finally{await setAudioModeAsync({allowsRecording:false,shouldPlayInBackground:true}).catch(()=>{});if(mounted.current){setRecording(false);setBusy(false);}}
 };
 useEffect(()=>{mounted.current=true;const sub=AppState.addEventListener('change',state=>{if(state!=='active')void stop(false);});return()=>{mounted.current=false;sub.remove();void stop(false);};},[]);
 const start=async()=>{if(active.current||busy)return;setBusy(true);try{const p=await AudioModule.requestRecordingPermissionsAsync();if(!p.granted){toast({kind:'warning',title:'Разрешите микрофон для голосовых сообщений'});return;}if(!mounted.current||AppState.currentState!=='active')return;await setAudioModeAsync({allowsRecording:true,playsInSilentMode:true,shouldPlayInBackground:false});await recorder.prepareToRecordAsync();if(!mounted.current||AppState.currentState!=='active'){await recorder.stop().catch(()=>{});await setAudioModeAsync({allowsRecording:false,shouldPlayInBackground:true});return;}recorder.record();active.current=true;setRecording(true);timer.current=setTimeout(()=>void stop(true),60000);}catch(e){await setAudioModeAsync({allowsRecording:false,shouldPlayInBackground:true}).catch(()=>{});toast({kind:'error',title:'Не удалось начать запись',body:friendlyError(e)});}finally{if(mounted.current)setBusy(false);}};
 const pick=async()=>{try{const r=await DocumentPicker.getDocumentAsync({type:['image/jpeg','image/png','image/webp','video/mp4','audio/mp4','audio/m4a','audio/x-m4a'],copyToCacheDirectory:true});if(r.canceled)return;const a=r.assets[0],file=new File(a.uri),mime=a.mimeType??file.type;const kind=mime.startsWith('image/')?'image':mime==='video/mp4'?'video':'voice';const max=kind==='image'?6:kind==='voice'?5:20;if(!['image/jpeg','image/png','image/webp','video/mp4','audio/mp4','audio/m4a','audio/x-m4a'].includes(mime)||file.size<1||file.size>(kind==='image'&&mime==='image/jpeg'?15:max)*1024*1024){toast({kind:'warning',title:'Неподдерживаемый тип или слишком большой файл'});return;}if(kind==='image'){const photo=await compressedPhoto(a.uri,mime);if(photo.size>6*1024*1024){toast({kind:'warning',title:'Фото после обработки до 6 МБ'});return;}onPick({uri:photo.uri,kind,mime:photo.mime,name:a.name});}else onPick({uri:a.uri,kind,mime,name:a.name});}catch(e){toast({kind:'error',title:'Не удалось выбрать файл',body:friendlyError(e)});}};
 return <View style={s.row}>{recording?<><Text style={s.gold}>Запись · до 60 секунд</Text><Btn label="Завершить запись" run={()=>void stop(true)}/><Btn label="Отмена" secondary run={()=>void stop(false)}/></>:<><Btn label="Прикрепить файл" secondary disabled={disabled||busy} run={()=>void pick()}/><Btn label="Записать голосовое" secondary disabled={disabled||busy} run={()=>void start()}/></>}</View>;
}
export function ChatAttachment({path,kind}:{path:string;kind:'image'|'video'|'voice'}){
 const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),toast=useToast(),player=useAudioPlayer(null),status=useAudioPlayerStatus(player);
 const open=async()=>{if(busy)return;setBusy(true);try{const u=await chatMediaUrl(path);if(kind==='voice'){player.replace({uri:u});player.play();}setUrl(u);}catch(e){toast({kind:'error',title:'Вложение недоступно',body:friendlyError(e)});}finally{setBusy(false);}};
 useEffect(()=>{const sub=AppState.addEventListener('change',state=>{if(state!=='active'){player.pause();setUrl('');}});return()=>sub.remove();},[player]);
 return <View style={{gap:6,minWidth:160}}>{url&&kind==='image'&&<ZoomImage source={{uri:url}} cachePolicy="none" style={{width:200,height:150,borderRadius:10}} contentFit="contain"/>}{url&&kind==='video'&&<View style={{width:230}}><PostVideo uri={url}/></View>}{kind==='voice'&&status.playing?<Btn label="Пауза" secondary run={()=>player.pause()}/>:<Btn label={busy?'Загрузка…':kind==='voice'?'Воспроизвести голосовое':url?'Обновить вложение':'Открыть вложение'} secondary disabled={busy} run={()=>void open()}/>}</View>;
}
