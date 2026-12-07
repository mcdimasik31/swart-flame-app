import {z} from 'zod';
import {authorized} from './account';
const rpc=(name:string,data:Record<string,unknown>={})=>authorized('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(data)});
const result=z.object({ok:z.boolean(),message:z.string(),xp:z.number().optional(),sparks:z.number().optional()});
const puzzle=z.object({id:z.string(),title:z.string(),question:z.string(),xp:z.number(),sparks:z.number(),solved:z.boolean()});
const state=z.object({chest:z.number(),collection:z.number(),collection_claimed:z.boolean(),title:z.string(),titles:z.array(z.string()),puzzles:z.array(puzzle)});
export type EvolutionState=z.infer<typeof state>;
export async function evolutionState(){return state.parse(await rpc('sf_evo_state'));}
export async function evolutionReward(action:'chest'|'code'|'collection'|'title',value=''){return result.parse(await rpc('sf_evo_reward',{p_action:action,p_value:value}));}
export async function solvePuzzle(id:string,answer:string){return result.parse(await rpc('sf_evo_solve',{p_id:id,p_answer:answer}));}
export async function chat(other:string){return z.array(z.object({id:z.string(),sender:z.string(),body:z.string(),created_at:z.string(),read_at:z.string().nullable(),edited_at:z.string().nullable(),media_kind:z.enum(['image','video','voice']).nullable(),media_path:z.string().nullable()})).parse(await rpc('sf_chat_v3',{p_other:other}));}
export async function sendMessage(other:string,id:string,body:string){await rpc('sf_evo_send',{p_other:other,p_id:id,p_body:body});}
export async function reportMessage(id:string){await rpc('sf_evo_report',{p_id:id});}
export async function clansList(){return z.array(z.object({id:z.string(),name:z.string(),description:z.string(),mine:z.boolean(),own:z.boolean(),members:z.number()})).parse(await rpc('sf_evo_clans_list'));}
export async function clanAction(action:'create'|'join'|'leave',id:string|null=null,name='',description=''){await rpc('sf_evo_clan_action',{p_action:action,p_id:id,p_name:name,p_description:description});}
export async function evolutionAdminState(){return z.object({can_manage_rewards:z.boolean(),codes:z.array(z.object({code:z.string(),xp:z.number(),sparks:z.number(),active:z.boolean(),expires_at:z.string(),max_uses:z.number(),used:z.number()})),puzzles:z.array(puzzle.omit({solved:true}).extend({active:z.boolean()})),reports:z.array(z.object({id:z.string(),body:z.string(),sender:z.string(),created_at:z.string()}))}).parse(await rpc('sf_evo_admin_state'));}
export async function evolutionAdmin(action:string,data:Record<string,unknown>){await rpc('sf_evo_admin',{p_action:action,p_data:data});}

export async function inbox(){return z.array(z.object({id:z.string(),name:z.string(),body:z.string(),created_at:z.string(),unread:z.number()})).parse(await rpc('sf_evo_inbox'));}
export async function friendProfile(id:string){return z.object({name:z.string(),xp:z.number().nullable(),title:z.string(),clan:z.string()}).parse(await rpc('sf_friend_profile',{p_other:id}));}
export async function clanChat(id:string){return z.array(z.object({id:z.string(),sender:z.string(),name:z.string(),body:z.string(),created_at:z.string()})).parse(await rpc('sf_clan_chat',{p_clan:id}));}
export async function clanSend(clan:string,id:string,body:string){await rpc('sf_clan_send',{p_clan:clan,p_id:id,p_body:body});}

export async function shareProgressGet(){return z.boolean().parse(await rpc('sf_social_progress_get'));}
export async function shareProgressSet(enabled:boolean){await rpc('sf_social_progress_set',{p_enabled:enabled});}

export async function clanReport(id:string){await rpc('sf_clan_report',{p_id:id});}
export async function clanReports(){return z.array(z.object({id:z.string(),body:z.string(),sender:z.string(),clan:z.string(),created_at:z.string()})).parse(await rpc('sf_clan_reports_admin'));}
export async function clanModerate(id:string,hide:boolean){await rpc('sf_clan_moderate',{p_id:id,p_hide:hide});}

export async function sendMedia(other:string,id:string,body:string){await rpc('sf_chat_send_media',{p_other:other,p_id:id,p_body:body});}
export async function editMessage(id:string,body:string,remove=false){await rpc('sf_chat_edit',{p_id:id,p_body:body,p_delete:remove});}
