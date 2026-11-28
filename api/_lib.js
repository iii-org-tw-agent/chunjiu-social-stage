import { list } from '@vercel/blob';
import { createHash } from 'node:crypto';

export const getRoom = url => { const r = (new URL(url).searchParams.get('room') || 'main').toLowerCase(); return /^[a-z0-9-]{1,24}$/.test(r) ? r : 'main'; };
export const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
export const hex = s => Buffer.from(s, 'utf8').toString('hex');
export const unhex = h => { try { return Buffer.from(h, 'hex').toString('utf8'); } catch (e) { return ''; } };
export const sha = s => createHash('sha256').update(String(s)).digest('hex').slice(0, 20);
export async function listAll(prefix) {
  const out = []; let cursor;
  for (let i = 0; i < 20; i++) { const r = await list({ prefix, limit: 1000, cursor }); out.push(...r.blobs); if (!r.hasMore || !r.cursor) break; cursor = r.cursor; }
  return out;
}
