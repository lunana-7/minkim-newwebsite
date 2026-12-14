import { allRequests, remainingStockIds } from '../../../lib/moving-sale.js';

export const prerender = false;

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const reply = (body, status = 200) => Response.json(body, { status, headers });

export async function GET() {
  try {
    const reserved = new Set(), sold = new Set();
    for (const request of await allRequests({fresh:false})) {
      if (request.status !== 'confirmed' && request.status !== 'picked-up') continue;
      for (const item of request.items) {
        if (remainingStockIds.has(item.id)) continue;
        reserved.add(item.id);
        if (request.status === 'picked-up') sold.add(item.id);
      }
    }
    return reply({ reserved: [...reserved], sold: [...sold], available: [...remainingStockIds] });
  } catch (error) {
    console.error('Sale availability lookup failed', error.name);
    return reply({ error: '예약 상태를 불러오지 못했습니다.' }, 503);
  }
}
