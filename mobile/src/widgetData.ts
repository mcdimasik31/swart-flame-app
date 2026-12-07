import {progressRank} from './progression';
export type WidgetRoute='home'|'account'|'sparks'|'bonuses'|'notifications'|'events';
export function widgetRoute(url:string|null):WidgetRoute|null{
 const match=/^swartflame(?:-preview)?:\/\/widget\/(home|account|sparks|bonuses|notifications|events)\/?$/.exec(url??'');
 return match?match[1] as WidgetRoute:null;
}
export function nextWidgetEvent(posts:ReadonlyArray<{event_at:string|null}>,now=Date.now()):number{
 return posts.reduce((best,p)=>{const t=Date.parse(p.event_at??'');return Number.isFinite(t)&&t>now&&(!best||t<best)?t:best;},0);
}
export function widgetDashboard(profile:{display_name:string;role:string;admin_flag?:string},p:{xp:number;balance:number},missions:ReadonlyArray<{period:string;progress:number;target:number}>|null,unread:number|null,posts:ReadonlyArray<{event_at:string|null}>){
 const rank=progressRank(p.xp),daily=missions?.filter(t=>t.period==='daily')??[];
 return {balance:String(p.balance),level:String(rank.level),progress:rank.progress,tasks:missions?daily.filter(t=>t.progress>=t.target).length+'/'+daily.length:'—',
 notices:unread===null?'—':unread>99?'99+':String(unread),eventAt:nextWidgetEvent(posts),name:profile.display_name,role:profile.role==='creator'?'Творитель вселенной':'Гражданин вселенной',flag:profile.role==='creator'&&(profile.admin_flag==='A'||profile.admin_flag==='A+')?profile.admin_flag:''};
}
