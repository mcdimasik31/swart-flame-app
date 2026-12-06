export const DOCK_HEIGHT=94;
export const DOCK_SHOULDER_TOP=29;
// Let the screen extend behind the transparent upper part of the dock.
export const DOCK_OVERLAP=DOCK_SHOULDER_TOP;
export const ORB_SIZE=48;
export const ORB_TOP=3;
export const LABEL_TOP=66;
export function dockPath(width:number,height:number){
 const c=width/2;
 // Reference: circle centre above the shoulder; tangent transitions, full gap below circle.
 return 'M0 29 H'+(c-55)+' C'+(c-40)+' 29 '+(c-36)+' 36 '+(c-29)+' 45 C'+(c-20)+' 57 '+(c-10)+' 58 '+c+' 58 C'+(c+10)+' 58 '+(c+20)+' 57 '+(c+29)+' 45 C'+(c+36)+' 36 '+(c+40)+' 29 '+(c+55)+' 29 H'+width+' V'+height+' H0 Z';
}
export function dockBottomInset(inset:number,android:boolean){return Math.max(inset,android?24:0);}
