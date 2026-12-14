import { createHash } from 'node:crypto';
import { get, head, list, put, del, BlobNotFoundError } from '@vercel/blob';
import catalog from '../data/moving-sale/catalog.json' with { type: 'json' };
export const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow',Vary:'Cookie'};
// Multiple units remain available despite existing reservations.
export const remainingStockIds=new Set(['15']);
export const statuses=['new','contacted','confirmed','picked-up','cancelled'];
export const products=new Map(catalog.map(p=>[p.id,p]));
export const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
export const sameOrigin=request=>request.headers.get('origin')===new URL(request.url).origin;
const path=id=>`moving-sale/requests/${id}.json`;
export function validateRequest(input){
 if(!input||typeof input!=='object')throw Error('신청 내용을 확인해주세요.');
 const str=(key,max)=>{if(input[key]!=null&&typeof input[key]!=='string')throw Error('입력 형식을 확인해주세요.');const v=(input[key]||'').trim();if(v.length>max)throw Error('입력 내용이 너무 깁니다.');return v};
 const name=str('name',80);
 if(!name)throw Error('이름을 입력해주세요.');
 if(input.website)throw Error('신청 내용을 확인해주세요.');
 if(!validId(input.requestId)||!Array.isArray(input.items)||!input.items.length||input.items.length>122||input.items.some(id=>!products.has(id))||new Set(input.items).size!==input.items.length)throw Error('찜한 상품을 확인해주세요.');
 return {id:input.requestId,name,items:input.items.map(id=>products.get(id)),pickup:'2026-12-13T15:00:00-06:00/2026-12-13T16:00:00-06:00',status:'new',createdAt:new Date().toISOString()};
}
const digest=entry=>createHash('sha256').update(JSON.stringify([entry.name,entry.items.map(x=>x.id)])).digest('hex');
export async function readRequest(id){try{const result=await get(path(id),{access:'private',useCache:false});if(!result||result.statusCode!==200)return null;return {entry:await new Response(result.stream).json(),etag:result.blob.etag}}catch(e){if(e instanceof BlobNotFoundError)return null;throw e}}
export async function createRequest(entry){
 try{await put(path(entry.id),JSON.stringify(entry),{access:'private',addRandomSuffix:false,contentType:'application/json',cacheControlMaxAge:0});}
 catch(error){const existing=await readRequest(entry.id);if(!existing||digest(existing.entry)!==digest(entry))throw error;}
 clearRequestCache();
 return entry.id;
}
let requestCache = null, requestCacheUntil = 0, requestRead = null;
function clearRequestCache(){requestCache=null;requestCacheUntil=0}
export async function allRequests({fresh=true}={}){
 if(fresh)return loadAllRequests();
 if(requestCache&&Date.now()<requestCacheUntil)return requestCache;
 if(requestRead)return requestRead;
 requestRead=loadAllRequests().then(entries=>{requestCache=entries;requestCacheUntil=Date.now()+60000;return entries}).finally(()=>{requestRead=null});
 return requestRead;
}
async function loadAllRequests(){
 const blobs=[];let cursor;
 do{const page=await list({prefix:'moving-sale/requests/',limit:1000,cursor});blobs.push(...page.blobs);cursor=page.hasMore?page.cursor:undefined}while(cursor);
 const results=[];
 for(let i=0;i<blobs.length;i+=12){const batch=await Promise.all(blobs.slice(i,i+12).map(async b=>{const id=b.pathname.split('/').pop().replace('.json','');return (await readRequest(id))?.entry}));results.push(...batch.filter(Boolean))}
 return results.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
export async function updateRequest(id,status){
 let metadata;
 try{metadata=await head(path(id))}catch(error){if(error instanceof BlobNotFoundError)return false;throw error}
 const found=await readRequest(id);if(!found)return false;
 // Use the storage API's ETag for writes, not the delivery response's ETag.
 // Reading metadata first keeps intervening changes protected by ifMatch.
 if(!metadata.etag)throw Error('Missing storage version');
 await put(path(id),JSON.stringify({...found.entry,status,updatedAt:new Date().toISOString()}),{access:'private',addRandomSuffix:false,allowOverwrite:true,contentType:'application/json',ifMatch:metadata.etag,cacheControlMaxAge:0});
 clearRequestCache();return true;
}

export async function deleteRequest(id){await del(path(id));clearRequestCache();}
