import {getCountries,getCountryCallingCode,parsePhoneNumberFromString} from 'libphonenumber-js';
import type {CountryCode} from 'libphonenumber-js';
export type {CountryCode};
export const countryCodes=getCountries();
export const callingCode=(country:CountryCode)=>'+'+getCountryCallingCode(country);
export const digitsOnly=(value:string)=>value.replace(/\D/g,'');
export function countryFlag(country:CountryCode){return String.fromCodePoint(...[...country].map(c=>127397+c.charCodeAt(0)));}
export function phoneFromNational(country:CountryCode,national:string){
 if(!/^\d{1,15}$/.test(national))return null;
 const parsed=parsePhoneNumberFromString(callingCode(country)+national);
 return parsed?.isValid()&&(!parsed.country||parsed.country===country)?parsed.number:null;
}
export function normalizePhone(value:string){
 const p=value.trim().replace(/[\s()-]/g,'');
 if(!/^\+[1-9]\d{7,14}$/.test(p))return null;
 const n=parsePhoneNumberFromString(p);
 return n?.isValid()?n.number:null;
}
export function splitPhone(value:string,fallback:CountryCode='RU'){
 const n=parsePhoneNumberFromString(value);
 if(n&&n.country)return {country:n.country,national:String(n.nationalNumber)};
 const prefix=callingCode(fallback);
 return {country:fallback,national:digitsOnly(value.startsWith(prefix)?value.slice(prefix.length):value).slice(0,15-prefix.length+1)};
}
