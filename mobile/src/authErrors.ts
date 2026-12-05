// Do not expose raw server responses, tokens, emails or passwords in the UI.
export class ApiError extends Error {
 readonly status:number;readonly code:string;readonly operation:string;
 constructor(status:number,code:string='',operation:string=''){super('API '+status);this.status=status;this.code=code;this.operation=operation;}
}
export class ConnectionError extends Error {
 readonly reason:'timeout'|'network';
 constructor(reason:'timeout'|'network'){super(reason);this.reason=reason;}
}
export function parseApiError(status:number,raw:unknown,operation:string){
 let code='';
 if(raw&&typeof raw==='object'){
  const r=raw as Record<string,unknown>;
  const v=r.error_code??r.code??r.error;
  if(typeof v==='string'&&/^[a-zA-Z0-9_]{1,60}$/.test(v))code=v;
  const message=String(r.msg??r.message??r.error_description??'');
  if(/error sending (confirmation |verification )?email|smtp/i.test(message))code='email_send_failed';
  if(/database error saving new user/i.test(message))code='database_error';
 }
 return new ApiError(status,code,operation);
}
export function friendlyError(e:unknown):string{
 if(e instanceof ConnectionError)return e.reason==='timeout'?'Сервер не ответил вовремя. Проверьте сеть и повторите позже. (Тайм-аут)':'Нет соединения с сервером Swart Flame. Проверьте интернет или доступность Supabase с телефона.';
 if(e instanceof ApiError){
  const suffix=' (HTTP '+e.status+(e.code?' · '+e.code:'')+')';
  const messages:Record<string,string>={email_send_failed:'Сервер не смог отправить письмо подтверждения. Проверьте настройки SMTP и Resend.',email_not_confirmed:'Сначала подтвердите электронную почту по письму.',invalid_credentials:'Неверная почта или пароль.',over_email_send_rate_limit:'Превышен лимит отправки писем. Попробуйте позже.',over_sms_send_rate_limit:'Превышен лимит SMS. Попробуйте позже.',over_request_rate_limit:'Слишком много запросов. Попробуйте позже.',signup_disabled:'Регистрация отключена на сервере.',email_provider_disabled:'Вход по электронной почте отключён.',phone_provider_disabled:'SMS-подтверждение пока не подключено.',sms_send_failed:'Не удалось отправить SMS. Проверьте SMS-провайдера.',weak_password:'Пароль не соответствует требованиям безопасности.',email_address_invalid:'Проверьте адрес электронной почты.',email_address_not_authorized:'Этот адрес не разрешён для тестовой отправки писем.',user_already_exists:'Аккаунт уже существует. Попробуйте войти.',email_exists:'Аккаунт уже существует. Попробуйте войти.',phone_exists:'Номер уже используется.',otp_expired:'Код истёк или неверен. Запросите новый.',database_error:'Сервер не смог создать профиль. Проверьте таблицы и триггер регистрации.'};
  if(messages[e.code])return messages[e.code]+suffix;
  if(e.status===429)return 'Слишком много попыток. Попробуйте позже.'+suffix;
  if(e.status===401)return 'Сервер отклонил авторизацию. Проверьте данные для входа или публичный ключ проекта.'+suffix;
  if(e.status===403)return 'Доступ запрещён сервером.'+suffix;
  if(e.status>=500)return (e.operation==='signup'?'Сервер не завершил регистрацию. Проверьте журналы Auth и SMTP в Supabase.':'Внутренняя ошибка сервера.')+suffix;
  return 'Сервер отклонил запрос. Проверьте введённые данные.'+suffix;
 }
 return 'Не удалось обработать ответ сервера. Повторите попытку.';
}
