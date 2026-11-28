// 移動：換桌／上台／回座。只保留每位來賓最新的一筆意圖
import { put, del, list } from '@vercel/blob';
import { getRoom, json, sha } from './_lib.js';

export async function POST(request) {
  const room = getRoom(request.url);
  const b = await request.json().catch(() => ({}));
  const id = String(b.id || ''), key = String(b.key || ''), table = parseInt(b.table ?? -1, 10), stage = b.stage ? 1 : 0;
  if (!/^[0-9a-z]{6,16}$/.test(id) || !key || !(table >= -1 && table < 64)) return json({ error: '參數不正確' }, 400);
  try {
    const ks = await list({ prefix: `v2/${room}/k/${id}_`, limit: 5 });
    if (!ks.blobs.some(x => x.pathname.endsWith('_' + sha(key)))) return json({ error: '不能操作別人的人偶' }, 403);
    const old = await list({ prefix: `v2/${room}/m/${id}/`, limit: 100 });
    const t = Date.now();
    await put(`v2/${room}/m/${id}/${t.toString(36)}_${table}_${stage}.mv`, '1', { access: 'public', addRandomSuffix: false, contentType: 'text/plain' });
    if (old.blobs.length) await del(old.blobs.map(x => x.url));
    return json({ ok: true, t });
  } catch (e) { return json({ error: '移動失敗', detail: String(e && e.message || e) }, 502); }
}
