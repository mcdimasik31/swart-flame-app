import React,{createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import {Animated,AccessibilityInfo,Pressable,StyleSheet,Text,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useReducedMotion} from 'react-native-reanimated';
import {CircleCheck,CircleAlert,TriangleAlert,Mail,Info,X} from 'lucide-react-native';
import {font,gold} from './theme';
export type ToastKind='success'|'error'|'warning'|'mail'|'info';
type Notice={kind:ToastKind;title:string;body?:string};
const palettes={success:{color:'#66D99B',Icon:CircleCheck},error:{color:'#FF7777',Icon:CircleAlert},warning:{color:'#FFB45D',Icon:TriangleAlert},mail:{color:gold,Icon:Mail},info:{color:gold,Icon:Info}};
const Context=createContext<(notice:Notice)=>void>(()=>{});
export const useToast=()=>useContext(Context);
export function ToastProvider({children}:{children:React.ReactNode}){
 const [notice,setNotice]=useState<Notice|null>(null);
 const progress=useRef(new Animated.Value(0)).current;
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null),sequence=useRef(0);
 const reduced=useReducedMotion(),{top}=useSafeAreaInsets();
 const clear=()=>{if(timer.current){clearTimeout(timer.current);timer.current=null;}};
 const dismiss=useCallback(()=>{clear();const run=++sequence.current;progress.stopAnimation();Animated.timing(progress,{toValue:0,duration:reduced?0:180,useNativeDriver:true}).start(({finished})=>{if(finished&&run===sequence.current)setNotice(null);});},[progress,reduced]);
 const show=useCallback((value:Notice)=>{clear();++sequence.current;progress.stopAnimation();progress.setValue(0);setNotice(value);Animated.timing(progress,{toValue:1,duration:reduced?0:220,useNativeDriver:true}).start();AccessibilityInfo.announceForAccessibility([value.title,value.body].filter(Boolean).join('. '));timer.current=setTimeout(dismiss,value.body?6500:4000);},[dismiss,progress,reduced]);
 useEffect(()=>()=>{clear();sequence.current++;progress.stopAnimation();},[progress]);
 const palette=notice?palettes[notice.kind]:null;const Icon=palette?.Icon;
 return <Context.Provider value={show}><View style={{flex:1}}>{children}
 {notice&&palette&&Icon&&<View pointerEvents="box-none" style={[s.overlay,{top:top+10}]}><Animated.View style={[s.toast,{borderLeftColor:palette.color,opacity:progress,transform:[{translateY:progress.interpolate({inputRange:[0,1],outputRange:[-18,0]})}]}]} accessibilityLiveRegion="polite">
 <View style={[s.icon,{backgroundColor:palette.color+'20'}]}><Icon size={24} color={palette.color}/></View><View style={{flex:1,gap:4}}><Text style={[s.title,{color:palette.color}]}>{notice.title}</Text>{!!notice.body&&<Text style={s.body}>{notice.body}</Text>}</View><Pressable accessibilityRole="button" accessibilityLabel="Закрыть уведомление" onPress={dismiss} hitSlop={8} style={{padding:6}}><X size={20} color="#BBB"/></Pressable>
 </Animated.View></View>}</View></Context.Provider>;
}
const s=StyleSheet.create({overlay:{position:'absolute',left:12,right:12,zIndex:100,elevation:30},toast:{borderLeftWidth:4,backgroundColor:'#252525',borderRadius:15,padding:12,flexDirection:'row',alignItems:'center',gap:10,elevation:12},icon:{width:42,height:42,borderRadius:12,alignItems:'center',justifyContent:'center'},title:{fontFamily:font.bold,fontSize:15},body:{fontFamily:font.regular,fontSize:13,lineHeight:19,color:'#EEE'}});
