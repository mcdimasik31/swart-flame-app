import React,{useMemo,useState} from 'react';
import {FlatList,Modal,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {ChevronDown,X,Search} from 'lucide-react-native';
import {callingCode,countryCodes,countryFlag,digitsOnly,splitPhone} from './phone';
import type {CountryCode} from './phone';
import {font,gold,charcoal} from './theme';

const common:Partial<Record<CountryCode,string>>={RU:'Россия',BY:'Беларусь',KZ:'Казахстан',UA:'Украина',AM:'Армения',AZ:'Азербайджан',GE:'Грузия',UZ:'Узбекистан',KG:'Кыргызстан',TJ:'Таджикистан',MD:'Молдова',EE:'Эстония',LV:'Латвия',LT:'Литва',DE:'Германия',US:'США',GB:'Великобритания',TR:'Турция',IL:'Израиль',FR:'Франция',PL:'Польша'};
const countryName=(c:CountryCode)=>{if(common[c])return common[c]!;try{return new Intl.DisplayNames(['ru'],{type:'region'}).of(c)??c;}catch{return c;}};
const countries=countryCodes.map(country=>({country,name:countryName(country),code:callingCode(country),flag:countryFlag(country)})).sort((a,b)=>a.country==='RU'?-1:b.country==='RU'?1:a.name.localeCompare(b.name,'ru'));
export default function PhoneField({value,onChange,disabled=false}:{value:string;onChange:(value:string)=>void;disabled?:boolean}){
 const [chosen,setChosen]=useState<CountryCode>(()=>splitPhone(value).country);
 const [open,setOpen]=useState(false),[search,setSearch]=useState('');
 const prefix=callingCode(chosen);
 const parsed=splitPhone(value,chosen);
 const inferred=value.startsWith(prefix)?chosen:parsed.country;
 const code=callingCode(inferred);
 const national=value.startsWith(code)?digitsOnly(value.slice(code.length)):parsed.national;
 const rows=useMemo(()=>{const q=search.trim().toLowerCase();return countries.filter(c=>!q||c.name.toLowerCase().includes(q)||c.country.toLowerCase().includes(q)||c.code.includes(q));},[search]);
 const choose=(country:CountryCode)=>{setChosen(country);onChange(callingCode(country));setOpen(false);setSearch('');};
 return <View style={{gap:6}}>
  <Text style={styles.caption}>Номер телефона</Text>
  <View style={styles.field}>
   <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={'Выбрать страну: '+countryName(inferred)} onPress={()=>setOpen(true)} style={styles.prefix}>
    <Text style={styles.flag}>{countryFlag(inferred)}</Text><Text style={styles.code}>{code}</Text><ChevronDown size={16} color={gold}/>
   </Pressable>
   <TextInput accessibilityLabel="Номер без кода страны" placeholder="Номер телефона" placeholderTextColor="#AAA" keyboardType="number-pad" value={national} onChangeText={v=>onChange(code+digitsOnly(v).slice(0,15-(code.length-1)))} maxLength={15-(code.length-1)} editable={!disabled} style={styles.input}/>
  </View>
  <Text style={styles.caption}>{countryName(inferred)} · вводите только цифры после кода</Text>
  <Modal visible={open} animationType="slide" transparent onRequestClose={()=>setOpen(false)}>
   <View style={styles.overlay}><SafeAreaView edges={['bottom','left','right']} style={styles.sheet}>
    <View style={styles.header}><Text style={styles.heading}>Выберите страну</Text><Pressable accessibilityLabel="Закрыть" onPress={()=>setOpen(false)} style={{padding:8}}><X size={25} color={gold}/></Pressable></View>
    <View style={[styles.field,{marginBottom:8}]}><Search color={gold} size={19}/><TextInput value={search} onChangeText={setSearch} placeholder="Страна или код" placeholderTextColor="#AAA" style={styles.input}/></View>
    <FlatList data={rows} keyExtractor={r=>r.country} keyboardShouldPersistTaps="handled" initialNumToRender={16} renderItem={({item})=><Pressable accessibilityRole="button" onPress={()=>choose(item.country)} style={styles.row}><Text style={styles.flag}>{item.flag}</Text><Text style={styles.country}>{item.name}</Text><Text style={styles.code}>{item.code}</Text></Pressable>}/>
   </SafeAreaView></View>
  </Modal>
 </View>;
}
const styles=StyleSheet.create({caption:{fontFamily:font.regular,fontSize:12,color:'#BDBDBD'},field:{flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:'#494949',borderRadius:12,paddingHorizontal:10,minHeight:52,backgroundColor:'#262626'},prefix:{flexDirection:'row',alignItems:'center',gap:6,paddingRight:10,borderRightWidth:1,borderRightColor:'#494949',minHeight:36},flag:{fontSize:21,color:'#FFF'},code:{fontFamily:font.semi,fontSize:15,color:gold},input:{flex:1,minWidth:0,padding:12,color:'#FFF',fontFamily:font.regular,fontSize:15},overlay:{flex:1,justifyContent:'flex-end',backgroundColor:'#0009'},sheet:{height:'78%',backgroundColor:charcoal,borderTopLeftRadius:22,borderTopRightRadius:22,padding:16},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:8},heading:{fontFamily:font.bold,fontSize:20,color:'#FFF'},row:{flexDirection:'row',alignItems:'center',gap:12,minHeight:48,paddingHorizontal:8,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:'#424242'},country:{flex:1,fontFamily:font.regular,fontSize:15,color:'#FFF'}});
