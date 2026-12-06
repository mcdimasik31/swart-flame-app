export type MusicCollection={name:string;tracks:string[]};
export function cleanCollections(raw:unknown):MusicCollection[]{
 if(!Array.isArray(raw))return [];
 const names=new Set<string>(),out:MusicCollection[]=[];
 for(const item of raw.slice(0,30)){
  if(!item||typeof item.name!=='string'||!Array.isArray(item.tracks))continue;
  const name=item.name.trim().slice(0,40),key=name.toLowerCase();
  if(!name||names.has(key))continue;
  names.add(key);out.push({name,tracks:[...new Set<string>(item.tracks.filter((x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=200))].slice(0,2000)});
 }
 return out;
}
export function orderedTracks<T extends {id:string}>(tracks:T[],ids:string[]|null):T[]{
 if(ids===null)return tracks;
 const byId=new Map(tracks.map(t=>[t.id,t]));
 return [...new Set(ids)].flatMap(id=>{const t=byId.get(id);return t?[t]:[];});
}
export function toggleTrack(ids:string[],id:string){return ids.includes(id)?ids.filter(x=>x!==id):[...ids,id].slice(0,2000);}
