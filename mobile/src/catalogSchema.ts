import {z} from 'zod';
export function safeHttps(value:string):boolean {
 try { const u=new URL(value);return u.protocol==='https:' && !!u.hostname && !u.username && !u.password; } catch{return false;}
}
const link=z.string().max(4096).refine(v=>v===''||safeHttps(v));
const entry=z.object({id:z.string().trim().min(1).max(160),titleRu:z.string().default(''),
 bodyRu:z.string().default(''),image:link.default(''),date:z.string().default(''),
 read:link.default(''),buy:link.default(''),audio:link.default(''),productId:z.string().trim().max(160).default('')}).refine(v=>!!v.titleRu.trim());
const entries=z.array(entry).max(2000).refine(a=>new Set(a.map(x=>x.id)).size===a.length);
export const schema=z.object({schemaVersion:z.literal(1),news:entries,promotions:entries.default([]),events:entries.default([]),results:entries.default([]),books:entries,tracks:entries,merch:entries.default([]),treasure:entries.default([]),tournament:entries.default([]),game:entries.default([]),
 author:z.object({name:z.string().trim().min(1),bioRu:z.string().default(''),photo:link.default(''),
 links:z.array(z.object({label:z.string().trim().min(1),url:link.refine(v=>v!=='')})).max(100)})});
export type Catalog=z.infer<typeof schema>;
export type Entry=z.infer<typeof entry>;
export const MAX_CATALOG_BYTES=2*1024*1024;
export function parseCatalog(text:string):Catalog{
 if(text.length>MAX_CATALOG_BYTES||new TextEncoder().encode(text).length>MAX_CATALOG_BYTES)throw new Error('Catalog too large');
 return schema.parse(JSON.parse(text));
}
