// 入場：收下角色參數、個人檔案與使用者確認過的圓形大頭照（128px），回傳來賓編號與控制金鑰
import { put } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
import { getRoom, json, hex, sha } from './_lib.js';

const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

export async function POST(request) {
  const room = getRoom(request.url);
  const raw = await request.text(); if (raw.length > 48000) return json({ error: '資料太大' }, 413);
  let b; try { b = JSON.parse(raw); } catch (e) { return json({ error: '資料格式不正確' }, 400); }
  const name = clean(b.name, 20); if (!name) return json({ error: '請輸入暱稱或工號' }, 400);
  let pref = parseInt(b.table ?? -1, 10); if (!(pref >= -1 && pref < 64)) pref = -1;
  const spec = b.spec; if (!spec || spec.v !== 2 || !Array.isArray(spec.skin)) return json({ error: '人偶資料格式不正確' }, 400);
  const p = b.profile || {};
  const profile = { job: clean(p.job, 30), intro: clean(p.intro, 60), tags: (Array.isArray(p.tags) ? p.tags : []).slice(0, 6).map(t => clean(t, 12)).filter(Boolean), look: clean(p.look, 12) };
  const face = typeof b.face === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{200,30000}$/.test(b.face) ? b.face : null;
  const id = randomUUID().replace(/-/g, '').slice(0, 10), key = randomUUID().replace(/-/g, ''), t = Date.now();
  const opt = { access: 'public', addRandomSuffix: false, cacheControlMaxAge: 31536000 };
  try {
    await put(`v2/${room}/k/${id}_${sha(key)}`, '1', { ...opt, contentType: 'text/plain' });
    await put(`v2/${room}/g/${t.toString(36)}_${id}_${pref}_${hex(name)}.json`, JSON.stringify({ name, profile, spec, face }), { ...opt, contentType: 'application/json' });
  } catch (e) { return json({ error: '上傳失敗，請再試一次', detail: String(e && e.message || e) }, 502); }
  return json({ id, key, t, name, pref });
}
