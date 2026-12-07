import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {AdminMember,studioUsersWithFlags,studioMember,studioMemberSave,friendlyError} from './account';
import {Btn,Card,Field,styles as s} from './CommerceUI';
import {useToast} from './Toast';
import {useDialog} from './Dialog';
import RestrictionPanel from './RestrictionPanel';
const avatars=[['flame','Пламя'],['shield','Щит'],['star','Звезда'],['crown','Корона'],['book','Книга'],['music','Музыка']] as const;
export default function MemberStudio({onChange}:{onChange:()=>void}){
 const toast=useToast(),dialog=useDialog(),lock=useRef(false);
 const [query,setQuery]=useState(''),[rows,setRows]=useState<Awaited<ReturnType<typeof studioUsersWithFlags>>>([]),[busy,setBusy]=useState(false);
 const [member,setMember]=useState<AdminMember|null>(null),[name,setName]=useState(''),[role,setRole]=useState<AdminMember['role']>('citizen'),[avatar,setAvatar]=useState<AdminMember['avatar']>('flame'),[xp,setXp]=useState(''),[balance,setBalance]=useState(''),[reason,setReason]=useState('');
 const pending=useRef<{signature:string;id:string}|null>(null);
 const run=async(action:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await action();}catch(e){toast({kind:'error',title:'Операция не выполнена',body:friendlyError(e)});}finally{lock.current=false;setBusy(false);}};
 const load=async()=>setRows(await studioUsersWithFlags(query));
 const fill=(m:AdminMember)=>{setMember(m);setName(m.display_name);setRole(m.role);setAvatar(m.avatar);setXp(String(m.xp));setBalance(String(m.balance));setReason('');pending.current=null;};
 useEffect(()=>{void run(load);},[]);
 const save=()=>{if(!member?.can_edit||busy)return;
  if(!name.trim()||reason.trim().length<3||!(/^\d{1,10}$/).test(xp)||!(/^\d{1,10}$/).test(balance)||Number(xp)>1e9||Number(balance)>1e9){toast({kind:'warning',title:'Проверьте имя, XP, Искры и причину изменения'});return;}
  const next={display_name:name.trim(),role,avatar,xp:Number(xp),balance:Number(balance)};
  dialog('Сохранить изменения?',name+'\nРоль: '+(role==='creator'?'Творитель':'Гражданин')+'\nXP: '+member.xp+' → '+xp+'\nИскры: '+member.balance+' → '+balance,[{text:'Отмена',style:'cancel'},{text:'Сохранить',onPress:()=>void run(async()=>{
   const signature=JSON.stringify([member.id,next,reason]);if(pending.current?.signature!==signature)pending.current={signature,id:Crypto.randomUUID()};
   fill(await studioMemberSave(member,next,reason,pending.current.id));await load();onChange();toast({kind:'success',title:'Участник обновлён'});
  })}]);
 };
 return <View style={{gap:12}}><Card><Text style={s.title}>Участники вселенной</Text><Field label="Имя или UUID" value={query} change={setQuery} max={100}/><Btn label="Найти" disabled={busy} run={()=>void run(load)}/><Text style={s.muted}>A — Админ: управляет гражданами. A+ — Супер Админ: управляет всеми, включая себя. Роли назначает только A+.</Text></Card>
 {member&&<Card><Text style={s.title}>{member.display_name}{member.admin_flag?' · '+member.admin_flag:member.is_owner?' · Владелец':''}</Text><Text selectable style={s.muted}>{member.id}</Text><Text style={s.body}>{member.verified?'Почта подтверждена':'Почта не подтверждена'} · {member.xp} XP · {member.balance} Искр</Text>
 {member.can_edit?<><Text style={s.muted}>Имя закреплено при регистрации: {name}</Text>{member.can_assign_role&&<><Text style={s.muted}>Роль</Text><View style={s.row}><Btn label="Гражданин" secondary={role!=='citizen'} run={()=>setRole('citizen')}/><Btn label="A · Админ" secondary={role!=='creator'} run={()=>setRole('creator')}/></View></>}
 <Text style={s.muted}>Аватар</Text><View style={s.row}>{avatars.map(([id,label])=><Btn key={id} label={label} secondary={avatar!==id} run={()=>setAvatar(id)}/>)}</View>
 <Field label="Общее количество XP" value={xp} change={setXp} numeric max={10}/><Field label="Текущий баланс Искр" value={balance} change={setBalance} numeric max={10}/><Field label="Причина изменения (обязательно)" value={reason} change={setReason} max={500} multi/><Text style={s.muted}>Коррекция записывается в журнал. История заработанных наград сохраняется.</Text><Btn label="Сохранить изменения" disabled={busy} run={save}/></>:<Text style={s.muted}>У вас нет полномочий менять этот аккаунт.</Text>}
 <Btn label="Обновить данные" secondary disabled={busy} run={()=>void run(async()=>fill(await studioMember(member.id)))}/><Btn label="Закрыть карточку" secondary disabled={busy} run={()=>setMember(null)}/></Card>}{member?.can_edit&&!member.is_owner&&<RestrictionPanel key={member.id} id={member.id}/>}
 {rows.map(u=><Card key={u.id}><Text style={s.title}>{u.display_name}</Text><Text style={s.muted}>{u.admin_flag==='A+'?'A+ · Супер Админ':u.admin_flag==='A'?'A · Админ':'Гражданин'} · посещений: {u.visits} · {new Date(u.created_at).toLocaleDateString('ru-RU')}</Text><Btn label="Управлять участником" disabled={busy} run={()=>void run(async()=>fill(await studioMember(u.id)))}/></Card>)}
 {!rows.length&&!busy&&<Text style={s.muted}>Участники не найдены.</Text>}</View>;
}
