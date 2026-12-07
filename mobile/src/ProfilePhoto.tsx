import React,{useEffect,useRef,useState} from 'react';
import {View,Text} from 'react-native';
import {ZoomImage} from './ZoomImage';
import * as DocumentPicker from 'expo-document-picker';
import {File} from 'expo-file-system';
import {Camera} from 'lucide-react-native';
import {profilePhoto,uploadProfilePhoto,removeProfilePhoto,friendlyError} from './account';
import {Btn,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {useDialog} from './Dialog';
import {gold} from './theme';
export default function ProfilePhoto({uid,fallback,frameColor,compact=false}:{uid:string;fallback:React.ReactNode;frameColor?:string;compact?:boolean}){
 const toast=useToast(),dialog=useDialog(),[url,setUrl]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);const lock=useRef(false),alive=useRef(true);
 const load=async()=>{const v=await profilePhoto(uid);if(alive.current)setUrl(v);};
 const run=async(action:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError(false);try{await action();}catch(e){if(alive.current)setError(true);toast({kind:'error',title:'Не удалось изменить фото',body:friendlyError(e)});}finally{lock.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;void load().catch(()=>{if(alive.current)setError(true);});return()=>{alive.current=false;};},[]);
 return <View style={{gap:10}}><View style={{alignSelf:'center',padding:frameColor?4:0,borderRadius:52,borderWidth:frameColor?3:0,borderColor:frameColor??'transparent',backgroundColor:frameColor?'#24201A':'transparent'}}><View style={{alignSelf:'center',height:86,width:86,borderRadius:43,backgroundColor:'#302A1A',overflow:'hidden',alignItems:'center',justifyContent:'center'}}>{url?<ZoomImage key={url} source={{uri:url}} cachePolicy="memory" contentFit="cover" style={{width:86,height:86}} onError={()=>setUrl(null)}/>:fallback}</View></View>
 {!compact&&<><View style={[s.row,{justifyContent:'center'}]}><Camera color={gold} size={19}/><Btn label={busy?'Обработка…':'Выбрать фото'} secondary disabled={busy} run={()=>void run(async()=>{const r=await DocumentPicker.getDocumentAsync({type:['image/jpeg','image/png','image/webp'],copyToCacheDirectory:true});if(r.canceled)return;const a=r.assets[0],file=new File(a.uri);try{if(file.size<12||file.size>2097152)throw Error('Файл должен быть не более 2 МБ');await uploadProfilePhoto(uid,a.mimeType??file.type,await file.arrayBuffer());await load();toast({kind:'success',title:'Фото сохранено'});}finally{try{file.delete();}catch{}}})}/>{url&&<Btn label="Удалить фото" secondary disabled={busy} run={()=>dialog('Удалить фото профиля?','Вернётся выбранный значок.',[{text:'Отмена',style:'cancel'},{text:'Удалить',style:'destructive',onPress:()=>void run(async()=>{await removeProfilePhoto(uid);setUrl(null);})}])}/>}</View><Text style={s.muted}>JPG, PNG или WebP до 2 МБ. Фото видно только вам.</Text>{error&&<Text style={s.muted}>Проверьте соединение и миграцию 012.</Text>}</>}</View>;
}
