import React,{useState,useRef} from 'react';
import {View,Text} from 'react-native';
import {AuthorOverride,authorSave,friendlyError,uploadPostImage} from './account';
import {safeHttps} from './catalogSchema';
import {Btn,Card,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import * as DocumentPicker from 'expo-document-picker';
import * as Crypto from 'expo-crypto';
import {File} from 'expo-file-system';
import PhotoPreview from './PhotoPreview';
export default function AuthorAdmin({author,onChange}:{author:AuthorOverride;onChange:()=>void}){
 const [name,setName]=useState(author.name),[bio,setBio]=useState(author.bioRu),[photo,setPhoto]=useState(author.photo),[links,setLinks]=useState(author.links),[busy,setBusy]=useState(false);
 const toast=useToast(),lock=useRef(false);
 const run=async(f:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await f();}catch(e){toast({kind:'error',title:'Операция не выполнена',body:friendlyError(e)});}finally{lock.current=false;setBusy(false);}};
 return <Card><Text style={s.title}>Создатель и контакты</Text><Field label="Имя автора (публичная страница, не аккаунт)" value={name} change={setName} max={120}/><Field label="Биография" value={bio} change={setBio} max={10000} multi/>{photo&&<PhotoPreview uri={photo} title={name}/>}<Btn label="Выбрать фото" disabled={busy} run={()=>void run(async()=>{const r=await DocumentPicker.getDocumentAsync({type:['image/jpeg','image/png','image/webp'],copyToCacheDirectory:true});if(r.canceled)return;const a=r.assets[0],file=new File(a.uri),mime=a.mimeType??file.type;const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as Record<string,string>)[mime];if(!ext||file.size<1||file.size>6*1024*1024)throw Error('JPG, PNG или WebP до 6 МБ');setPhoto(await uploadPostImage(Crypto.randomUUID()+'.'+ext,mime,await file.arrayBuffer()));})}/><Btn label="Убрать фото" secondary disabled={busy} run={()=>setPhoto('')}/>{links.map((l,i)=><View key={i} style={{gap:6}}><Field label="Название ссылки" value={l.label} change={v=>setLinks(a=>a.map((x,j)=>j===i?{...x,label:v}:x))} max={120}/><Field label="HTTPS-ссылка" value={l.url} change={v=>setLinks(a=>a.map((x,j)=>j===i?{...x,url:v}:x))} max={2000}/><Btn label="Удалить ссылку" secondary run={()=>setLinks(a=>a.filter((_,j)=>j!==i))}/></View>)}<Btn label="Добавить контакт" secondary disabled={links.length>=30} run={()=>setLinks(a=>[...a,{label:'',url:''}])}/><Btn label="Сохранить страницу" disabled={busy} run={()=>void run(async()=>{if(!name.trim()||links.some(l=>!l.label.trim()||!safeHttps(l.url))){toast({kind:'warning',title:'Проверьте имя и HTTPS-ссылки'});return;}await authorSave({name,bioRu:bio,photo,links});onChange();toast({kind:'success',title:'Страница сохранена'});})}/></Card>;
}
