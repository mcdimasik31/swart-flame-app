export const DOCK_HEIGHT=90;
export const ORB_SIZE=48;
export const ORB_TOP=3;
export const LABEL_TOP=64;
export const DOCK_NOTCH_DEPTH=58;
export function dockPath(width:number,height:number){
 const c=width/2;
 // Black shoulders begin at y=0. Only the central curved notch is transparent.
 // Horizontal tangents on both shoulders and at the bottom of the notch.
 return 'M0 0 H'+(c-55)+' C'+(c-40)+' 0 '+(c-38)+' 24 '+(c-29)+' 43 C'+(c-22)+' 55 '+(c-11)+' '+DOCK_NOTCH_DEPTH+' '+c+' '+DOCK_NOTCH_DEPTH+' C'+(c+11)+' '+DOCK_NOTCH_DEPTH+' '+(c+22)+' 55 '+(c+29)+' 43 C'+(c+38)+' 24 '+(c+40)+' 0 '+(c+55)+' 0 H'+width+' V'+height+' H0 Z';
}
export function dockBottomInset(inset:number,android:boolean){return Math.max(inset,android?24:0);}
