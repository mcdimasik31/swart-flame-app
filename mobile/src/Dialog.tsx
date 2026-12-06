import React,{createContext,useCallback,useContext,useRef,useState} from 'react';
import {Modal,Pressable,Text,View,ScrollView,StyleSheet} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {CircleAlert,Info} from 'lucide-react-native';
import {font,gold,charcoal} from './theme';
type Option={text?:string;style?:'default'|'cancel'|'destructive';onPress?:()=>void};
type Dialog=(title:string,body?:string,buttons?:Option[])=>void;
const Context=createContext<Dialog>(()=>{});
export const useDialog=()=>useContext(Context);
export function DialogProvider({children}:{children:React.ReactNode}){
 const [dialog,setDialog]=useState<{title:string;body:string;buttons:Option[]}|null>(null);const active=useRef(false),insets=useSafeAreaInsets();
 const show=useCallback<Dialog>((title,body='',buttons=[{text:'Понятно'}])=>{if(active.current)return;active.current=true;setDialog({title,body,buttons});},[]);
 const close=(option?:Option)=>{if(!active.current)return;active.current=false;setDialog(null);option?.onPress?.();};
 const cancel=()=>close(dialog?.buttons.find(x=>x.style==='cancel'));
 return <Context.Provider value={show}>{children}<Modal visible={!!dialog} transparent animationType="fade" onRequestClose={cancel}><View style={[s.overlay,{paddingTop:insets.top+20,paddingBottom:insets.bottom+20}]}><View accessibilityViewIsModal style={s.card}>{dialog&&<>{dialog.buttons.some(x=>x.style==='destructive')?<CircleAlert color="#FF7777" size={30}/>:<Info color={gold} size={30}/>}<Text style={s.title}>{dialog.title}</Text><ScrollView style={{flexShrink:1}} contentContainerStyle={{gap:12}}><Text style={s.body}>{dialog.body}</Text>{dialog.buttons.map((option,i)=><Pressable key={i} accessibilityRole="button" onPress={()=>close(option)} style={({pressed})=>[s.button,{backgroundColor:option.style==='cancel'?'#383838':option.style==='destructive'?'#6D2929':gold,opacity:pressed?0.75:1}]}><Text style={[s.label,{color:option.style==='cancel'||option.style==='destructive'?'#FFF':charcoal}]}>{option.text??'Понятно'}</Text></Pressable>)}</ScrollView></>}</View></View></Modal></Context.Provider>;
}
const s=StyleSheet.create({overlay:{flex:1,backgroundColor:'#000B',justifyContent:'center',alignItems:'center',paddingHorizontal:20},card:{width:'100%',maxWidth:420,maxHeight:'100%',flexShrink:1,padding:20,borderRadius:22,borderWidth:1,borderColor:'#514727',backgroundColor:'#232323',gap:12},title:{fontFamily:font.bold,fontSize:21,color:'#FFF'},body:{fontFamily:font.regular,fontSize:14,lineHeight:22,color:'#DDD'},button:{minHeight:48,padding:12,borderRadius:12,alignItems:'center',justifyContent:'center'},label:{fontFamily:font.semi,fontSize:14,textAlign:'center'}});
