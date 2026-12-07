import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {ShieldCheck,UserRound,Percent,Mail,Lock,Eye,EyeOff,LogOut,Flame,Shield,Star,Crown,BookOpen,Music,CalendarDays,Settings} from 'lucide-react-native';
import {accountConfigured,Profile,register,login,logout,friendlyError,resendConfirmation,readProfileDetails,setAvatar,ProfileDetails} from './account';
import {ApiError} from './authErrors';
import ProgressPanel from './ProgressPanel';
import ProfilePhoto from './ProfilePhoto';
import {myStyle} from './account';
import {cosmetics,emptyStyle} from './profileStyles';
import RecoveryForm from './RecoveryForm';
import {useToast} from './Toast';
import {charcoal,gold,font} from './theme';
export function Badge({profile}:{profile:Profile}){
 const creator=profile.role==='creator';
 return <View style={[s.badge,{borderColor:creator?gold:'#747474'}]}><ShieldCheck color={gold} size={19}/><Text style={s.badgeText}>{creator?'Творитель вселенной':'Гражданин вселенной'}</Text>{creator&&profile.admin_flag&&<View style={{backgroundColor:gold,borderRadius:8,paddingHorizontal:9,paddingVertical:4}}><Text style={{color:charcoal,fontWeight:'bold'}}>{profile.admin_flag}</Text></View>}</View>;
}
export default function AccountScreen({profile,onProfile,restoring,onStudio,onSettings}:{profile:Profile|null;onProfile:(p:Profile|null)=>void;restoring:boolean;onStudio:()=>void;onSettings:()=>void}){
 const [mode,setMode]=useState<'login'|'register'>('login'),[email,setEmail]=useState(''),[name,setName]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[pending,setPending]=useState(false),[showPassword,setShowPassword]=useState(false),[remaining,setRemaining]=useState(0);
 const [recovering,setRecovering]=useState(false),[appearance,setAppearance]=useState(false);
 const [profileStyle,setProfileStyle]=useState(emptyStyle);
 useEffect(()=>{let alive=true;setProfileStyle(emptyStyle);if(profile)void myStyle().then(v=>{if(alive)setProfileStyle(v);}).catch(()=>{});return()=>{alive=false;};},[profile?.id]);
 const [details,setDetails]=useState<ProfileDetails|null>(null),[avatarBusy,setAvatarBusy]=useState(false);
 useEffect(()=>{let active=true;setDetails(null);if(profile)void readProfileDetails().then(v=>{if(active)setDetails(v);}).catch(()=>{});return()=>{active=false;};},[profile?.id]);
 const avatars={flame:Flame,shield:Shield,star:Star,crown:Crown,book:BookOpen,music:Music};
 const Avatar=avatars[details?.avatar??'flame'];
 const lastSent=useRef(0),working=useRef(false),toast=useToast();
 useEffect(()=>{const t=setInterval(()=>setRemaining(Math.max(0,Math.ceil((lastSent.current-Date.now())/1000))),1000);return()=>clearInterval(t);},[]);
 const validEmail=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
 const fail=(e:unknown)=>{const body=friendlyError(e);setMessage(body);if(e instanceof ApiError&&e.code==='email_not_confirmed'){setPending(true);toast({kind:'mail',title:'Подтвердите аккаунт',body:'Откройте письмо подтверждения или запросите его повторно.'});}else toast({kind:'error',title:e instanceof ApiError&&e.code==='invalid_credentials'?'Неверная почта или пароль':'Не удалось выполнить запрос',body});};
 const cooldown=()=>{lastSent.current=Date.now()+60000;setRemaining(60);};
 const submit=async()=>{
  if(working.current||!accountConfigured)return;
  if(!validEmail||password.length<8||(mode==='register'&&!name.trim())){const body='Укажите корректную почту, пароль от 8 символов'+(mode==='register'?' и имя.':'.');setMessage(body);toast({kind:'warning',title:'Проверьте поля',body});return;}
  working.current=true;setBusy(true);setMessage('');
  try{
   if(mode==='register'){await register(email.trim(),password,name.trim());setPassword('');setShowPassword(false);setMode('login');setPending(true);cooldown();toast({kind:'mail',title:'Подтвердите аккаунт',body:'Проверьте почту: письмо подтверждения запрошено.'});}
   else{const p=await login(email.trim(),password);setPassword('');setPending(false);onProfile(p);toast({kind:'success',title:'Вы успешно вошли',body:'Добро пожаловать во вселенную Swart Flame!'});}
  }catch(e){fail(e);}finally{working.current=false;setBusy(false);}
 };
 const resend=async()=>{if(working.current||remaining||!validEmail||!accountConfigured)return;working.current=true;setBusy(true);setMessage('');try{await resendConfirmation(email.trim());cooldown();toast({kind:'mail',title:'Проверьте почту',body:'Если аккаунт ожидает подтверждения, письмо будет отправлено.'});}catch(e){fail(e);}finally{working.current=false;setBusy(false);}};
 return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
 <Text style={s.heading}>Личный кабинет</Text>
 {restoring?<ActivityIndicator color={gold}/>:profile?<View style={s.card}>
 <View style={{gap:12,borderRadius:18,padding:12,backgroundColor:cosmetics[profileStyle.cover]?.color??'#262626'}}><ProfilePhoto compact={!appearance} key={profile.id} uid={profile.id} frameColor={cosmetics[profileStyle.frame]?.color} fallback={<Avatar color={gold} size={36}/>}/><Text style={[s.heading,{textAlign:'center'}]}>{profile.display_name||'Участник вселенной'}</Text>{profileStyle.title==='title_legend'&&<Text style={[s.badgeText,{textAlign:'center'}]}>✦ Легенда пламени ✦</Text>}<Badge profile={profile}/></View>
 <Pressable onPress={()=>setAppearance(v=>!v)} accessibilityRole="button" accessibilityState={{expanded:appearance}} style={s.secondary}><Text style={s.badgeText}>{appearance?'Скрыть оформление':'Изменить фото и аватар'}</Text></Pressable>{details&&<>{appearance&&<View style={{flexDirection:'row',gap:8,flexWrap:'wrap',justifyContent:'center'}}>{(Object.keys(avatars) as ProfileDetails['avatar'][]).map(a=>{const Icon=avatars[a];return <Pressable key={a} accessibilityLabel={'Аватар '+({flame:'Пламя',shield:'Щит',star:'Звезда',crown:'Корона',book:'Книга',music:'Музыка'}[a])} accessibilityState={{selected:details.avatar===a}} disabled={avatarBusy} onPress={()=>{setAvatarBusy(true);void setAvatar(a).then(()=>{setDetails(d=>d?{...d,avatar:a}:d);toast({kind:'success',title:'Аватар сохранён'});}).catch(e=>toast({kind:'error',title:'Не удалось сохранить аватар',body:friendlyError(e)})).finally(()=>setAvatarBusy(false));}} style={{padding:11,borderRadius:12,backgroundColor:details.avatar===a?gold:'#333'}}><Icon color={details.avatar===a?charcoal:gold} size={21}/></Pressable>;})}</View>}<View style={s.badge}><CalendarDays color={gold} size={20}/><View style={{flex:1,gap:5}}><Text style={s.badgeText}>В вселенной с {new Date(details.created_at).toLocaleDateString('ru-RU')}</Text><Text style={s.muted}>Дней посещения: {details.visits} · {details.email_verified?'Почта подтверждена':'Почта не подтверждена'}</Text></View></View></>}
 <ProgressPanel key={profile.id} profile={profile} onProfile={onProfile} profileStyle={profileStyle} onStyle={setProfileStyle}/>
 {profile.role==='creator'&&<Pressable onPress={onStudio} style={s.button}><Text style={s.buttonText}>Студия творителя</Text></Pressable>}
 <Pressable onPress={onSettings} style={s.secondary}><Settings color={gold} size={19}/><Text style={s.badgeText}>Настройки оформления</Text></Pressable>
 <View style={s.badge}><Percent color={gold} size={20}/><Text style={s.badgeText}>Скидка 10% на товары Swart Flame</Text></View>
 <Text style={s.muted}>Цена со скидкой подтверждается сервером. Внешние магазины должны поддерживать эту скидку отдельно.</Text>
 <Pressable disabled={busy} style={s.secondary} onPress={()=>{if(working.current)return;working.current=true;setBusy(true);void logout().then(()=>{onProfile(null);setMode('login');setPassword('');setMessage('');toast({kind:'info',title:'Вы вышли из аккаунта'});}).catch(fail).finally(()=>{working.current=false;setBusy(false);});}}><LogOut color={gold} size={19}/><Text style={s.badgeText}>Выйти</Text></Pressable>
 </View>:recovering?<RecoveryForm initialEmail={email} onBack={()=>setRecovering(false)} onDone={e=>{setEmail(e);setPassword('');setMode('login');setRecovering(false);}}/>:<View style={s.card}>
 <Text style={s.heading}>{mode==='login'?'Вход':'Регистрация'}</Text>
 <Text style={s.muted}>{accountConfigured?'Присоединяйтесь к вселенной Swart Flame.':'Сервис регистрации ещё не подключён.'}</Text>
 {mode==='register'&&<Text style={s.badgeText}>Имя после регистрации изменить нельзя.</Text>}{mode==='register'&&<View style={s.field}><UserRound color={gold} size={20}/><TextInput accessibilityLabel="Имя" placeholder="Имя" placeholderTextColor="#AAA" value={name} onChangeText={setName} maxLength={60} editable={!busy} style={s.input}/></View>}
 <View style={s.field}><Mail color={gold} size={20}/><TextInput accessibilityLabel="Электронная почта" placeholder="Электронная почта" placeholderTextColor="#AAA" keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} value={email} onChangeText={v=>{setEmail(v);setPending(false);}} editable={!busy} maxLength={254} style={s.input}/></View>
 <View style={s.field}><Lock color={gold} size={20}/><TextInput accessibilityLabel="Пароль" placeholder="Пароль" placeholderTextColor="#AAA" secureTextEntry={!showPassword} autoComplete={mode==='login'?'current-password':'new-password'} autoCapitalize="none" autoCorrect={false} value={password} onChangeText={setPassword} editable={!busy} maxLength={128} style={s.input}/><Pressable accessibilityLabel={showPassword?'Скрыть пароль':'Показать пароль'} onPress={()=>setShowPassword(v=>!v)} hitSlop={8} style={{padding:6}}>{showPassword?<EyeOff size={20} color="#BBB"/>:<Eye size={20} color="#BBB"/>}</Pressable></View>
 {!!message&&<Text style={s.muted}>{message}</Text>}
 {pending&&<View style={s.pending}><Mail color={gold} size={22}/><View style={{flex:1,gap:5}}><Text style={s.badgeText}>Подтвердите электронную почту</Text><Text style={s.muted}>Проверьте входящие и папку «Спам».</Text><Pressable disabled={busy||remaining>0} onPress={()=>void resend()}><Text style={[s.badgeText,{opacity:remaining>0?0.6:1}]}>{remaining>0?'Повторная отправка через '+remaining+' с':'Отправить письмо повторно'}</Text></Pressable></View></View>}
 <Pressable disabled={busy||!accountConfigured} onPress={()=>void submit()} style={[s.button,{opacity:(busy||!accountConfigured)?0.5:1}]}>{busy?<ActivityIndicator color={charcoal}/>:<Text style={s.buttonText}>{mode==='login'?'Войти':'Зарегистрироваться'}</Text>}</Pressable>
 {mode==='login'&&<Pressable disabled={busy} onPress={()=>{setPassword('');setRecovering(true);}} style={{padding:10,alignItems:'center'}}><Text style={s.badgeText}>Забыли пароль?</Text></Pressable>}
 <Pressable disabled={busy} onPress={()=>{setMode(mode==='login'?'register':'login');setMessage('');setPassword('');setShowPassword(false);}} style={{padding:12,alignItems:'center'}}><Text style={s.badgeText}>{mode==='login'?'Создать аккаунт':'Уже есть аккаунт? Войти'}</Text></Pressable>
 </View>}</ScrollView>;
}
const s=StyleSheet.create({content:{padding:16,gap:16,paddingBottom:24},card:{backgroundColor:'#262626',borderRadius:20,padding:14,gap:10},heading:{fontFamily:font.bold,fontSize:23,color:'#FFF'},muted:{fontFamily:font.regular,fontSize:13,lineHeight:20,color:'#C4C4C4'},avatar:{alignSelf:'center',width:74,height:74,borderRadius:37,backgroundColor:'#302A1A',alignItems:'center',justifyContent:'center'},badge:{flexDirection:'row',alignItems:'center',gap:9,padding:12,borderRadius:12,borderWidth:1,borderColor:'#5B512D',backgroundColor:'#302A1A'},badgeText:{fontFamily:font.semi,fontSize:13,color:gold,flexShrink:1},field:{flexDirection:'row',alignItems:'center',gap:10,borderWidth:1,borderColor:'#494949',borderRadius:12,paddingHorizontal:12,minHeight:52,backgroundColor:'#222'},input:{flex:1,minWidth:0,paddingVertical:13,color:'#FFF',fontFamily:font.regular,fontSize:14},button:{backgroundColor:gold,borderRadius:12,padding:14,alignItems:'center',minHeight:48},buttonText:{color:charcoal,fontFamily:font.bold,fontSize:14},pending:{flexDirection:'row',gap:10,padding:12,backgroundColor:'#302A1A',borderRadius:12},secondary:{flexDirection:'row',gap:8,alignItems:'center',justifyContent:'center',padding:14,borderRadius:12,backgroundColor:'#181818'}});
