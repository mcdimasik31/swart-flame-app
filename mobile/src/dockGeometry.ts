export const DOCK_HEIGHT=94;
export const DOCK_SHOULDER_TOP=29;
export const DOCK_OVERLAP=DOCK_SHOULDER_TOP;
export const ORB_SIZE=48;
export const ORB_TOP=3;
export const LABEL_TOP=66;
export function dockCenter(width:number,index:number){
 'worklet';
 return width*(Math.max(0,Math.min(2,index))+.5)/3;
}
export function dockPath(width:number,height:number,center=width/2){
 'worklet';
 const c=center,r=Math.min(55,width/6-3),k=r/55;
 return 'M0 29 H'+(c-r)+' C'+(c-40*k)+' 29 '+(c-36*k)+' 36 '+(c-29*k)+' 45 C'+(c-20*k)+' 57 '+(c-10*k)+' 58 '+c+' 58 C'+(c+10*k)+' 58 '+(c+20*k)+' 57 '+(c+29*k)+' 45 C'+(c+36*k)+' 36 '+(c+40*k)+' 29 '+(c+r)+' 29 H'+width+' V'+height+' H0 Z';
}
export function dockBottomInset(inset:number,android:boolean){return Math.max(inset,android?24:0);}
export function activeDockIndex(selected:string,opened:boolean){return opened?1:selected==='home'?0:selected==='settings'?2:1;}
