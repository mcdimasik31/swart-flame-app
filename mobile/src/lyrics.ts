export type LyricLine={at:number;text:string};
export function timedLyrics(text:string):LyricLine[]{
 const lines:LyricLine[]=[];
 for(const raw of text.split(/\r?\n/)){
 const match=[...raw.matchAll(/\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g)];
 if(!match.length)continue;
 const value=raw.replace(/\[\d{1,3}:[0-5]\d(?:[.:]\d{1,3})?\]/g,'').trim();
 if(!value)continue;
 for(const m of match)lines.push({at:Number(m[1])*60+Number(m[2])+Number('0.'+(m[3]??'0')),text:value});
 }
 return lines.sort((a,b)=>a.at-b.at).slice(0,1000);
}
export function lyricIndex(lines:LyricLine[],seconds:number){let index=-1;for(let i=0;i<lines.length;i++){if(lines[i].at>seconds)break;index=i;}return index;}
