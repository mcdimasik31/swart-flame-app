export type RecentNotice={id:string;kind:string;created_at:string};
export type NoticeSnapshot={count:number;recent:RecentNotice[]};
// A first load establishes a silent baseline; older unread items never replay.
export function newNotices(previous:NoticeSnapshot|null,next:NoticeSnapshot):RecentNotice[]{
 if(!previous)return [];
 const known=new Set(previous.recent.map(n=>n.id));
 const cutoff=previous.recent.length?Math.max(...previous.recent.map(n=>Date.parse(n.created_at))):-Infinity;
 return next.recent.filter(n=>!known.has(n.id)&&Date.parse(n.created_at)>=cutoff);
}
export const soundFile='notification_swart_flame.wav';
export const channelId=(kind:string)=>'sf_v2_'+kind;
