// 聊天：真人訊息存進會場；同桌若有 NPC，NPC 會回話
// NPC 預設用腳本；設定環境變數 LLM_BASE_URL（Ollama / vLLM 的 OpenAI 相容網址，如 http://主機:11434/v1）、LLM_MODEL、LLM_API_KEY（選填）後改由大模型回話
import { put, list } from '@vercel/blob';
import { getRoom, json, sha, hex, unhex, listAll } from './_lib.js';
import { npcAt, greeting, scriptedReply, NPCS } from '../npc.js';

const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const bucketOf = t => Math.floor(t / 60000).toString(36);
export const parseMsg = p => { const m = p.split('/').pop().match(/^([0-9a-z]+)_([0-9a-z-]+)_(-?\d+)_([0-9a-f]*)\.c$/); return m ? { t: parseInt(m[1], 36), from: m[2], table: +m[3], text: unhex(m[4]) } : null; };

async function llmReply(npc, history) {
  const base = process.env.LLM_BASE_URL; if (!base) return null;
  try {
    const r = await fetch(base.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'content-type': 'application/json', ...(process.env.LLM_API_KEY ? { authorization: 'Bearer ' + process.env.LLM_API_KEY } : {}) },
      body: JSON.stringify({ model: process.env.LLM_MODEL || 'qwen3:8b', temperature: 0.8, max_tokens: 200, messages: [
        { role: 'system', content: npc.persona + '你在一個 3D 社交會場的圓桌上跟同桌的人聊天。用台灣繁體中文口語回覆，一次最多 40 個字，自然地接話或反問，不要列點。' }, ...history] }) });
    const j = await r.json(); const t = String(j.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/\s+/g, ' ').trim();
    return t ? t.slice(0, 70) : null;
  } catch (e) { return null; }
}

export async function POST(request) {
  const room = getRoom(request.url), b = await request.json().catch(() => ({}));
  const id = String(b.id || ''), key = String(b.key || ''), table = parseInt(b.table ?? -1, 10), text = clean(b.text, 60), name = clean(b.name, 20) || '朋友';
  if (!/^[0-9a-z]{6,16}$/.test(id) || !key || !(table >= -1 && table < 64) || (!text && !b.greet)) return json({ error: '參數不正確' }, 400);
  try {
    const ks = await list({ prefix: `v2/${room}/k/${id}_`, limit: 5 });
    if (!ks.blobs.some(x => x.pathname.endsWith('_' + sha(key)))) return json({ error: '請先入場' }, 403);
    const post = (from, txt, t) => put(`v2/${room}/c/${bucketOf(t)}/${t.toString(36)}_${from}_${table}_${hex(txt)}.c`, '1', { access: 'public', addRandomSuffix: false, contentType: 'text/plain' });
    const t = Date.now(); if (text) await post(id, text, t);
    const npc = npcAt(table); let reply = null, by = 'script';
    if (npc) {
      if (b.greet) reply = greeting(npc, name, b.profile || {});
      else {
        const [a1, a2] = await Promise.all([listAll(`v2/${room}/c/${bucketOf(t - 60000)}/`), listAll(`v2/${room}/c/${bucketOf(t)}/`)]);
        const hist = [...a1, ...a2].map(x => parseMsg(x.pathname)).filter(m => m && m.table === table).sort((x, y) => x.t - y.t).slice(-8)
          .map(m => m.from === npc.id ? { role: 'assistant', content: m.text } : { role: 'user', content: (m.from === id ? name : '同桌朋友') + '：' + m.text });
        if (!hist.length || hist[hist.length - 1].content.indexOf(text) < 0) hist.push({ role: 'user', content: name + '：' + text });
        reply = await llmReply(npc, hist); if (reply) by = 'llm'; else reply = scriptedReply(npc, text, name);
      }
      await post(npc.id, reply, Date.now() + 1);
    }
    return json({ ok: true, t, npc: npc ? { id: npc.id, by } : null });
  } catch (e) { return json({ error: '訊息送不出去', detail: String(e && e.message || e) }, 502); }
}
