// Moscow is UTC+3. Keep publication and event dates independent.
export function parsePostDate(value:string):string|null{
 const [date='',time='',...extra]=value.split('|').map(v=>v.trim());
 if(!date&&!time&&!extra.length)return null;
 const match=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(date);
 const clock=/^(\d{2}):(\d{2})$/.exec(time);
 if(!match||!clock||extra.length)throw Error('Введите дату ДД.ММ.ГГГГ и время ЧЧ:ММ.');
 const [,dd,mm,yyyy]=match,[,hh,min]=clock;
 const iso=yyyy+'-'+mm+'-'+dd+'T'+hh+':'+min+':00';
 const result=new Date(iso+'+03:00');
 if(!Number.isFinite(result.getTime())||new Date(result.getTime()+3*3600000).toISOString().slice(0,19)!==iso)throw Error('Укажите существующую дату и время.');
 return result.toISOString();
}
export function formatPostDate(value:string|null):string{
 if(!value)return '';
 const local=new Date(Date.parse(value)+3*3600000).toISOString();
 return local.slice(8,10)+'.'+local.slice(5,7)+'.'+local.slice(0,4)+'|'+local.slice(11,16);
}
export function dateDigits(value:string):string{
 const v=value.replace(/\D/g,'').slice(0,8);
 return [v.slice(0,2),v.slice(2,4),v.slice(4,8)].filter(Boolean).join('.');
}
export function timeDigits(value:string):string{
 const v=value.replace(/\D/g,'').slice(0,4);
 return [v.slice(0,2),v.slice(2,4)].filter(Boolean).join(':');
}
