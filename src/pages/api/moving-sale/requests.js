import { headers, remainingStockIds, sameOrigin, validateRequest, createRequest, allRequests, updateRequest, validId, statuses, deleteRequest } from '../../../lib/moving-sale.js';
import { hasProjectAccess } from '../../../lib/project-access.js';
export const prerender=false;
const reply=(body,status=200)=>Response.json(body,{status,headers});
const recent=new Map();
export async function POST({request,cookies}){
 if(!sameOrigin(request))return reply({error:'판매 페이지에서 신청해주세요.'},403);
 const ip=request.headers.get('x-vercel-forwarded-for')?.split(',')[0]||'local';
 const previous=recent.get(ip);if(previous&&Date.now()-previous.at<60000&&previous.count>=8)return reply({error:'잠시 후 다시 신청해주세요.'},429);
 if(Number(request.headers.get('content-length')||0)>16000)return reply({error:'신청 내용이 너무 깁니다.'},413);
 let input;try{const raw=await request.text();if(raw.length>16000)return reply({error:'신청 내용이 너무 깁니다.'},413);input=JSON.parse(raw)}catch{return reply({error:'신청 내용을 확인해주세요.'},400)}
 let entry;try{entry=validateRequest(input)}catch(e){return reply({error:e.message},400)}
 try{
  const reserved=new Set((await allRequests()).filter(r=>r.status==='confirmed'||r.status==='picked-up').flatMap(r=>r.items.map(i=>i.id)));
  const unavailable=entry.items.map(i=>i.id).filter(id=>reserved.has(id)&&!remainingStockIds.has(id));
  if(unavailable.length)return reply({error:'이미 예약된 상품이 포함되어 있습니다.',reserved:unavailable},409);
 }catch(e){console.error('Sale availability validation failed',e.name);return reply({error:'예약 상태를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.'},503)}
 if(recent.size>10000)recent.clear();recent.set(ip,{at:Date.now(),count:previous&&Date.now()-previous.at<60000?previous.count+1:1});
 try{const id=await createRequest(entry);return reply({ok:true,id},201)}catch(e){console.error('Sale request storage failed',e.name);return reply({error:'신청이 저장되지 않았습니다. 잠시 후 다시 시도해주세요.'},503)}
}
export async function GET({request}){
 if(!hasProjectAccess(request))return reply({error:'관리자 로그인이 필요합니다.'},401);
 try{return reply({requests:await allRequests()})}catch(e){console.error('Sale dashboard storage failed',e.name);return reply({error:'신청 목록을 불러오지 못했습니다.'},503)}
}
export async function PATCH({request}){
 if(!hasProjectAccess(request))return reply({error:'관리자 로그인이 필요합니다.'},401);
 if(!sameOrigin(request))return reply({error:'관리 페이지에서 변경해주세요.'},403);
 let data;try{const raw=await request.text();if(raw.length>512)return reply({error:'잘못된 요청입니다.'},400);data=JSON.parse(raw)}catch{return reply({error:'잘못된 요청입니다.'},400)}
 if(!validId(data.id)||!statuses.includes(data.status))return reply({error:'상태를 확인해주세요.'},400);
 try{if(!await updateRequest(data.id,data.status))return reply({error:'신청을 찾지 못했습니다.'},404);return reply({ok:true})}catch(error){console.error('Sale status update failed',error.name,String(error.message).replace(/vercel_blob_rw_[A-Za-z0-9_]+/g,'[redacted]').slice(0,300));return reply({error:'상태 저장에 실패했습니다. 새로고침 후 다시 시도해주세요.'},409)}
}

export async function DELETE({request}){
 if(!hasProjectAccess(request))return reply({error:'관리자 로그인이 필요합니다.'},401);
 if(!sameOrigin(request))return reply({error:'관리 페이지에서 삭제해주세요.'},403);
 let input;try{const raw=await request.text();if(raw.length>256)return reply({error:'잘못된 요청입니다.'},400);input=JSON.parse(raw)}catch{return reply({error:'잘못된 요청입니다.'},400)}
 if(!validId(input.id))return reply({error:'신청 번호를 확인해주세요.'},400);
 try{await deleteRequest(input.id);return reply({ok:true})}catch{return reply({error:'삭제하지 못했습니다. 다시 시도해주세요.'},503)}
}
