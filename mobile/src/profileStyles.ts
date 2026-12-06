import type {ProfileStyle} from './account';
export const emptyStyle:ProfileStyle={frame:'',cover:'',title:''};
export const cosmetics:Record<string,{slot:keyof ProfileStyle;color:string}>={
 frame_ember:{slot:'frame',color:'#F09535'},frame_guardian:{slot:'frame',color:'#A98AF4'},frame_legend:{slot:'frame',color:'#FFC107'},
 cover_flame:{slot:'cover',color:'#382919'},cover_night:{slot:'cover',color:'#1B2235'},title_legend:{slot:'title',color:'#FFC107'}
};
