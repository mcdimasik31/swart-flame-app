import React from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,ActivityIndicator} from 'react-native';
import {Check,Gift,CalendarDays,Lock,RefreshCw} from 'lucide-react-native';
import {Profile,VisitMonth} from './account';
import MissionsPanel from './MissionsPanel';
import {font,gold,charcoal} from './theme';
const months=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
export default function BonusScreen({profile,data,busy,error,onLogin,onRefresh}:{profile:Profile|null;data:VisitMonth|null;busy:boolean;error:boolean;onLogin:()=>void;onRefresh:()=>void}){
 const y=Number(data?.month.slice(0,4)),m=Number(data?.month.slice(5,7)),day=Number(data?.today.slice(8,10));
 const offset=data?(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7:0;
 const visited=new Set(data?.visited??[]);
 const missed=data?Array.from({length:Math.max(0,day-1)},(_,i)=>i+1).some(n=>!visited.has(n)):false;
 return <ScrollView contentContainerStyle={s.root}><Text style={s.heading}>Бонусы за вход</Text>
 <View style={s.card}><Gift size={34} color={gold}/><Text style={s.title}>Награда месяца</Text><Text style={s.reward}>{data?.reward??'Награда пока не назначена'}</Text><Text style={s.body}>Заходите каждый день календарного месяца. Пропущенный день лишает награды за этот месяц. Дни учитываются по московскому времени. За каждый подтверждённый день начисляется 20 XP и 10 Искр независимо от месячной награды; баланс обновляется в личном кабинете.</Text></View>
 {!profile?<View style={s.card}><Lock color={gold}/><Text style={s.body}>Войдите в аккаунт, чтобы сохранять ежедневные отметки.</Text><Pressable onPress={onLogin} style={s.button}><Text style={s.buttonText}>Войти в аккаунт</Text></Pressable></View>:<>
 {busy&&<ActivityIndicator color={gold}/>}
 {error&&<Text style={s.body}>Не удалось получить отметки. Проверьте подключение и настройку базы данных.</Text>}
 {data&&<View style={s.card}><View style={{flexDirection:'row',alignItems:'center',gap:10}}><CalendarDays color={gold}/><Text style={s.title}>{months[m-1]} {y}</Text></View><Text style={s.body}>Посещено {visited.size} из {data.days} дней</Text>
 <View style={s.grid}>{['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=><View key={x} style={s.cell}><Text style={s.body}>{x}</Text></View>)}{Array.from({length:offset},(_,i)=><View key={'blank'+i} style={s.cell}/>)}{Array.from({length:data.days},(_,i)=>i+1).map(n=><View key={n} style={s.cell}><View style={[s.day,{backgroundColor:visited.has(n)?gold:n<day?'#412828':'#333',borderColor:n===day?gold:'transparent'}]}><Text style={{color:visited.has(n)?charcoal:n<day?'#F0ABAB':'#FFF',fontFamily:font.semi,fontSize:13}}>{n}</Text>{visited.has(n)&&<Check size={11} color={charcoal}/>}</View></View>)}</View>
 <Text style={[s.body,{color:missed?'#F0ABAB':gold}]}>{data.eligible?'Все дни посещены — право на награду подтверждено.':missed?'Есть пропущенные дни. Награда за этот месяц недоступна.':'Продолжайте заходить каждый день.'}</Text>
 {data.previous.eligible&&<Text style={s.reward}>Прошлый месяц: награда заслужена{data.previous.reward?' — '+data.previous.reward:''}</Text>}
 </View>}
 <Pressable disabled={busy} onPress={onRefresh} style={s.button}><RefreshCw size={18} color={charcoal}/><Text style={s.buttonText}>Обновить календарь</Text></Pressable>
 <MissionsPanel key={profile.id}/>
 </>}
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:16,gap:14,paddingBottom:24},heading:{fontFamily:font.bold,fontSize:26,color:'#FFF'},card:{backgroundColor:'#262626',borderRadius:18,padding:16,gap:12},title:{fontFamily:font.bold,fontSize:18,color:'#FFF'},reward:{fontFamily:font.semi,fontSize:17,color:gold},body:{fontFamily:font.regular,fontSize:13,lineHeight:20,color:'#C4C4C4'},grid:{flexDirection:'row',flexWrap:'wrap'},cell:{width:'14.2857%',padding:2,alignItems:'center',justifyContent:'center',minHeight:36},day:{width:'100%',minHeight:37,borderRadius:8,borderWidth:1,justifyContent:'center',alignItems:'center'},button:{flexDirection:'row',gap:8,backgroundColor:gold,borderRadius:12,padding:13,alignItems:'center',justifyContent:'center'},buttonText:{fontFamily:font.bold,fontSize:14,color:charcoal}});
