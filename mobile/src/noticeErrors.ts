import {ApiError,friendlyError} from './authErrors';
export function isMissingNoticeRpc(e:unknown){return e instanceof ApiError&&(e.code==='PGRST202'||e.code==='42883');}
export function noticeError(e:unknown,prefix:string){
 if(isMissingNoticeRpc(e)||(e instanceof ApiError&&['42703','PGRST204'].includes(e.code)))return prefix+' Серверная функция или поле отсутствует. Выполните миграцию 015 в Supabase. '+friendlyError(e);
 return prefix+' '+friendlyError(e);
}
