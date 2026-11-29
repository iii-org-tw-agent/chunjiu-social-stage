// 離開會場：驗證金鑰後刪除這位來賓的角色、大頭照、座位與金鑰
import { del, list } from '@vercel/blob';
import { getRoom, json, sha, listAll } from './_lib.js';

export async function POST(request) {
  const room = getRoom(request.url);
  const b = await request.json().catch(() => ({}));
  const id = String(b.id || ''), key = String(b.key || '');
  if (!/^[0-9a-z]{6,16}$/.test(id) || !key) return json({ error: '參數不正確' }, 400);
  try {
    const ks = await list({ prefix: `v2/${room}/k/${id}_`, limit: 5 });
    if (!ks.blobs.some(x => x.pathname.endsWith('_' + sha(key)))) return json({ error: '不能刪除別人的角色' }, 403);
    const gs = (await listAll(`v2/${room}/g/`)).filter(x => x.pathname.split('/').pop().split('_')[1] === id);
    const ms = await list({ prefix: `v2/${room}/m/${id}/`, limit: 100 });
    const urls = [...gs, ...ms.blobs, ...ks.blobs].map(x => x.url);
    if (urls.length) await del(urls);
    return json({ ok: true });
  } catch (e) { return json({ error: '刪除失敗，請再試一次', detail: String(e && e.message || e) }, 502); }
}
