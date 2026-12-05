import React,{useState} from 'react';
import {ActivityIndicator,Alert,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {ShieldCheck,UserRound,Percent} from 'lucide-react-native';
import {accountConfigured,Profile,register,login,logout,friendlyError} from './account';
import {charcoal,gold,font} from './theme';
export function Badge({profile}:{profile:Profile}){
 const creator=profile.role==='creator';
 return <View style={[styles.badge,{borderColor:creator?gold:'#747474'}]}><ShieldCheck color={gold} size={19}/><Text style={styles.badgeText}>{creator?'Творитель вселенной':'Гражданин вселенной'}</Text></View>;
}
export default function AccountScreen({profile,onProfile,restoring}:{profile:Profile|null;onProfile:(p:Profile|null)=>void;restoring:boolean}){
 const [mode,setMode]=useState<'login'|'register'>('login'),[email,setEmail]=useState(''),[name,setName]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const submit=async()=>{
  if(busy||!accountConfigured)return;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())||password.length<8||(mode==='register'&&!name.trim())){setMessage('Введите корректную почту, пароль от 8 символов и имя при регистрации.');return;}
  setBusy(true);setMessage('');
  try{
   if(mode==='register'){await register(email.trim(),password,name.trim());setMode('login');setMessage('Проверьте почту и подтвердите регистрацию, затем войдите.');}
   else onProfile(await login(email.trim(),password));
  }catch(e){setMessage(friendlyError(e));}
  finally{setPassword('');setBusy(false);}
 };
 return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
 <Text style={styles.heading}>Личный кабинет</Text>
 {restoring?<ActivityIndicator color={gold}/>:profile?<View style={styles.card}>
  <UserRound color={gold} size={36}/><Text style={styles.heading}>{profile.display_name||'Участник вселенной'}</Text><Badge profile={profile}/>
  <View style={styles.badge}><Percent color={gold} size={20}/><Text style={styles.badgeText}>Скидка 10% на товары Swart Flame</Text></View>
  <Text style={styles.muted}>Цена со скидкой подтверждается сервером. Внешние магазины должны поддерживать эту скидку отдельно.</Text>
  <Pressable disabled={busy} style={styles.button} onPress={()=>{setBusy(true);void logout().then(()=>onProfile(null)).catch(()=>Alert.alert('Не удалось завершить выход')).finally(()=>setBusy(false));}}><Text style={styles.buttonText}>Выйти</Text></Pressable>
 </View>:<View style={styles.card}><Text style={styles.heading}>{mode==='login'?'Вход':'Регистрация'}</Text>
 <Text style={styles.muted}>{accountConfigured?'Присоединяйтесь к вселенной Swart Flame.':'Сервис регистрации ещё не подключён. Пока можно пользоваться приложением без аккаунта.'}</Text>
 {mode==='register'&&<TextInput placeholder="Имя" placeholderTextColor="#AAA" value={name} onChangeText={setName} maxLength={60} editable={!busy} style={styles.input}/>}
 <TextInput placeholder="Электронная почта" placeholderTextColor="#AAA" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} value={email} onChangeText={setEmail} editable={!busy} maxLength={254} style={styles.input}/>
 <TextInput placeholder="Пароль" placeholderTextColor="#AAA" secureTextEntry autoCapitalize="none" autoCorrect={false} value={password} onChangeText={setPassword} editable={!busy} maxLength={128} style={styles.input}/>
 {!!message&&<Text style={styles.muted}>{message}</Text>}
 <Pressable disabled={busy||!accountConfigured} onPress={()=>void submit()} style={[styles.button,{opacity:(busy||!accountConfigured)?0.5:1}]}>{busy?<ActivityIndicator color={charcoal}/>:<Text style={styles.buttonText}>{mode==='login'?'Войти':'Зарегистрироваться'}</Text>}</Pressable>
 <Pressable disabled={busy} onPress={()=>{setMode(mode==='login'?'register':'login');setMessage('');setPassword('');}} style={{padding:12}}><Text style={styles.badgeText}>{mode==='login'?'Создать аккаунт':'Уже есть аккаунт? Войти'}</Text></Pressable>
 </View>}</ScrollView>;
}
const styles=StyleSheet.create({content:{padding:16,gap:16},card:{backgroundColor:'#262626',borderRadius:20,padding:18,gap:12},heading:{fontFamily:font.bold,fontSize:23,color:'#FFF'},muted:{fontFamily:font.regular,fontSize:13,lineHeight:20,color:'#C4C4C4'},badge:{flexDirection:'row',alignItems:'center',gap:9,padding:12,borderRadius:12,borderWidth:1,borderColor:'#5B512D',backgroundColor:'#302A1A'},badgeText:{fontFamily:font.semi,fontSize:13,color:gold,flexShrink:1},input:{borderWidth:1,borderColor:'#494949',borderRadius:12,padding:13,color:'#FFF',fontFamily:font.regular,fontSize:14},button:{backgroundColor:gold,borderRadius:12,padding:14,alignItems:'center'},buttonText:{color:charcoal,fontFamily:font.bold,fontSize:14}});
