// 會場狀態：所有來賓（人偶檔網址）與每人最新的移動意圖
import { getRoom, json, unhex, listAll } from './_lib.js';
import { parseMsg } from './say.js';

export async function GET(request) {
  const room = getRoom(request.url);
  try {
    const now = Date.now(), bk = t => Math.floor(t / 60000).toString(36);
    const [gb, mb, c1, c2] = await Promise.all([listAll(`v2/${room}/g/`), listAll(`v2/${room}/m/`), listAll(`v2/${room}/c/${bk(now - 60000)}/`), listAll(`v2/${room}/c/${bk(now)}/`)]);
    const msgs = [...c1, ...c2].map(x => parseMsg(x.pathname)).filter(Boolean).sort((a, b) => a.t - b.t).slice(-150);
    const G = new Map();
    for (const b of gb) {
      const m = b.pathname.split('/').pop().match(/^([0-9a-z]+)_([0-9a-z]+)_(-?\d+)_([0-9a-f]*)(?:_r([0-9a-z]+))?\.json$/); if (!m) continue;
      const [, t36, id, pref, nh, rv] = m, rev = rv ? parseInt(rv, 36) : 0, o = G.get(id); if (o && o.rev > rev) continue;
      G.set(id, { id, t: parseInt(t36, 36), pref: +pref, name: unhex(nh), url: b.url, rev });
    }
    const moves = {};
    for (const b of mb) {
      const seg = b.pathname.split('/'), id = seg[seg.length - 2];
      const m = seg[seg.length - 1].match(/^([0-9a-z]+)_(-?\d+)_([01])\.mv$/); if (!m) continue;
      const t = parseInt(m[1], 36); if (!moves[id] || moves[id].t < t) moves[id] = { t, table: +m[2], stage: +m[3] };
    }
    const guests = [...G.values()].sort((a, b) => a.t - b.t);
    return json({ now: Date.now(), room, guests, moves, msgs, llm: !!process.env.LLM_BASE_URL }, 200, { 'cache-control': 'public, max-age=0, s-maxage=2, stale-while-revalidate=8' });
  } catch (e) {
    return json({ error: '會場資料暫時讀不到', detail: String(e && e.message || e) }, 503);
  }
}
