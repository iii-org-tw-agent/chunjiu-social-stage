// 編輯個人資料：驗證金鑰後改寫暱稱與個人檔案（角色配色與大頭照沿用）
import { put, del, list } from '@vercel/blob';
import { getRoom, json, hex, sha, listAll } from './_lib.js';

const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

export async function POST(request) {
  const room = getRoom(request.url);
  const b = await request.json().catch(() => ({}));
  const id = String(b.id || ''), key = String(b.key || '');
  if (!/^[0-9a-z]{6,16}$/.test(id) || !key) return json({ error: '參數不正確' }, 400);
  const name = clean(b.name, 20); if (!name) return json({ error: '請輸入暱稱或工號' }, 400);
  const p = b.profile || {};
  const profile = { job: clean(p.job, 30), intro: clean(p.intro, 60), tags: (Array.isArray(p.tags) ? p.tags : []).slice(0, 6).map(t => clean(t, 12)).filter(Boolean), look: clean(p.look, 12) };
  try {
    const ks = await list({ prefix: `v2/${room}/k/${id}_`, limit: 5 });
    if (!ks.blobs.some(x => x.pathname.endsWith('_' + sha(key)))) return json({ error: '不能修改別人的資料' }, 403);
    const mine = (await listAll(`v2/${room}/g/`)).filter(x => x.pathname.split('/').pop().split('_')[1] === id);
    if (!mine.length) return json({ error: '找不到這個角色，可能已經離場' }, 404);
    mine.sort((a, c) => a.pathname < c.pathname ? -1 : 1); const cur = mine[mine.length - 1];
    const m = cur.pathname.split('/').pop().match(/^([0-9a-z]+)_([0-9a-z]+)_(-?\d+)_/);
    const old = await (await fetch(cur.url)).json();
    const rev = Date.now(); const out = await put(`v2/${room}/g/${m[1]}_${id}_${m[3]}_${hex(name)}_r${rev.toString(36)}.json`, JSON.stringify({ ...old, name, profile }), { access: 'public', addRandomSuffix: false, cacheControlMaxAge: 31536000, contentType: 'application/json' });
    await del(mine.map(x => x.url));
    return json({ ok: true, name, profile, url: out.url, rev });
  } catch (e) { return json({ error: '儲存失敗，請再試一次', detail: String(e && e.message || e) }, 502); }
}
