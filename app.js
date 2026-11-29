import * as THREE from 'three';
import { scanPhoto, loadModels } from './scan.js';
import { analyze } from './figure.js';
import { extractAvatar } from './extract.js';
import { loadAvatars, buildAvatar } from './avatar.js';
import { NPCS, STAFF, npcAt } from './npc.js';
import { cropFace } from './crop.js';
import { $, renderer, scene, camera, TABLES, SEATS, CHAIR_R, SPAWN, seatPos, std, GOLD, setLed, fxRing, burst, updateFx, clothMesh, STAGE } from './hall.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const qs = new URLSearchParams(location.search);
const ROOM = (qs.get('room') || 'main').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'main';
const KIOSK = qs.has('kiosk'), SCREEN = location.hash === '#screen' || qs.has('screen');
const TITLE = (qs.get('title') || '2027 春酒').slice(0, 14);
const api = p => `/api/${p}${p.includes('?') ? '&' : '?'}room=${ROOM}`;
const LS = { get(k) { try { return JSON.parse(localStorage.getItem(`cj2.${ROOM}.${k}`)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(`cj2.${ROOM}.${k}`, JSON.stringify(v)); } catch (e) {} } };
let mine = LS.get('mine') || [];
let me = KIOSK ? null : (mine.length ? mine[mine.length - 1].id : null);
let clockOff = 0;
if (SCREEN) document.body.classList.add('screen');
if (me) document.body.classList.add('joined');
$('#title').textContent = TITLE; document.title = `${TITLE}・社交舞台`; setLed(TITLE);
$('#qrUrl').textContent = location.origin + location.pathname + (ROOM !== 'main' ? `?room=${ROOM}` : '');

// ---------- 名單與座位（每台裝置用同一套規則算出一樣的座位） ----------
const roster = new Map(); let moves = {}; const localMoves = {};
let pos = new Map(), myTable = -1;
const effMove = id => { const a = moves[id], b = localMoves[id]; return b && (!a || b.t > a.t) ? b : a; };
function resolve() {
  const ev = [];
  for (const r of roster.values()) { if (r.staff) continue; ev.push({ t: r.t, id: r.id, join: true, table: r.pref }); const m = effMove(r.id); if (m) ev.push({ t: m.t, id: r.id, table: m.table, stage: m.stage }); }
  ev.sort((a, b) => a.t - b.t || (a.join === b.join ? (a.id < b.id ? -1 : 1) : a.join ? -1 : 1));
  const occ = TABLES.map(() => new Array(SEATS).fill(null)), stageOcc = new Array(STAGE.slots.length).fill(null), out = new Map();
  const free = t => occ[t].indexOf(null);
  for (const e of ev) {
    if (e.join) {
      let t = e.table, s = t >= 0 && t < TABLES.length ? free(t) : -1;
      if (s < 0) for (let k = 0; k < TABLES.length; k++) { const ss = free(k); if (ss >= 0) { t = k; s = ss; break; } }
      if (s < 0) continue; occ[t][s] = e.id; out.set(e.id, { table: t, seat: s, stage: -1 }); continue;
    }
    const p = out.get(e.id); if (!p) continue;
    if (e.table >= 0 && e.table < TABLES.length && e.table !== p.table) { const s = free(e.table); if (s >= 0) { occ[p.table][p.seat] = null; occ[e.table][s] = e.id; p.table = e.table; p.seat = s; } }
    if (p.stage >= 0) { stageOcc[p.stage] = null; p.stage = -1; }
    if (e.stage) { const k = stageOcc.indexOf(null); if (k >= 0) { stageOcc[k] = e.id; p.stage = k; } }
  }
  return out;
}
const tableCount = t => { let n = 0; for (const p of pos.values()) if (p.table === t) n++; return n; };
const namesAt = t => [...pos].filter(([, p]) => p.table === t).map(([id]) => roster.get(id)?.name).filter(Boolean);

// ---------- 走道路網 ----------
const LANES = [-9.3, -3.9, 1.5, 6.9], AISLES = [-11.6, -6, 0, 6, 11.6];
const STAIR_LOW = V(0, 0, -10.9), STAIR_TOP = V(0, STAGE.y, -12.75);
function approach(t, s) { const T = TABLES[t], S = seatPos(t, s), dx = S.x - T.x, dz = S.z - T.z, d = Math.hypot(dx, dz); return V(T.x + dx / d * 2.25, 0, T.z + dz / d * 2.25); }
const laneOf = (t, s) => TABLES[t].z + (seatPos(t, s).z >= TABLES[t].z ? 2.7 : -2.7);
function exitOf(g) {
  const L = g.loc, P = g.root.position;
  if (L.type === 'table') { const A = approach(L.table, L.seat), lz = laneOf(L.table, L.seat); return { pts: [A, V(A.x, 0, lz)], x: A.x, z: lz }; }
  if (L.type === 'stage' || P.z < -12.2) return { pts: [STAIR_TOP.clone(), STAIR_LOW.clone(), V(0, 0, LANES[0])], x: 0, z: LANES[0] };
  if (L.type === 'spawn') return { pts: [], x: 0, z: SPAWN.z };
  let lz = LANES[0]; for (const z of LANES) if (Math.abs(z - P.z) < Math.abs(lz - P.z)) lz = z;
  if (P.z > LANES[3] + 1) lz = P.z;
  return { pts: [V(P.x, 0, lz)], x: P.x, z: lz };
}
function entryOf(tg) {
  if (tg.stage >= 0) { const sl = STAGE.slots[tg.stage]; return { pts: [STAIR_LOW.clone(), STAIR_TOP.clone(), V(sl.x, STAGE.y, sl.z)], x: 0, z: LANES[0] }; }
  const A = approach(tg.table, tg.seat), S = seatPos(tg.table, tg.seat);
  return { pts: [A, V(S.x, 0, S.z)], x: A.x, z: laneOf(tg.table, tg.seat) };
}
function planPath(g, tg) {
  const ex = exitOf(g), en = entryOf(tg), mid = [];
  if (Math.abs(ex.z - en.z) < 0.01) mid.push(V(en.x, 0, en.z));
  else { let ax = 0, b = 1e9; for (const x of AISLES) { const c = Math.abs(ex.x - x) + Math.abs(en.x - x); if (c < b) { b = c; ax = x; } } mid.push(V(ax, 0, ex.z), V(ax, 0, en.z), V(en.x, 0, en.z)); }
  const out = []; for (const p of [...ex.pts, ...mid, ...en.pts]) { const q = out.length ? out[out.length - 1] : g.root.position; if (Math.hypot(q.x - p.x, q.z - p.z) < 0.05 && out.length) continue; out.push(p); }
  return out;
}

// ---------- 來賓人偶 ----------
const guests = new Map(), proxies = [], labelsEl = $('#labels');
const proxyGeo = new THREE.CylinderGeometry(0.32, 0.32, 1, 8);
function cloudMesh() { const g = new THREE.Group(), m = std(0xffffff, { emissive: 0xffe9c0, emissiveIntensity: 0.25, roughness: 1 }); for (const [x, y, z, r] of [[0, 0, 0, 0.32], [0.3, -0.04, 0.05, 0.24], [-0.3, -0.03, -0.02, 0.26], [0.1, -0.05, 0.28, 0.2], [-0.12, -0.05, -0.27, 0.22]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m); s.position.set(x, y, z); s.scale.y = 0.55; g.add(s); } const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 8, 40), GOLD); rim.rotation.x = Math.PI / 2; rim.position.y = -0.06; g.add(rim); g.position.y = -0.33; return g; }
function buildFig(spec) { return buildAvatar(spec, { blink: true }); }
function dispose(o) { if (o.userData && o.userData.vrm) return o.userData.dispose(); let vr = false; o.traverse(c => { if (c.userData && c.userData.vrm) { vr = true; c.userData.dispose(); } }); if (vr) return; o.traverse(c => { if (c.geometry && c.geometry !== proxyGeo) c.geometry.dispose(); if (c.material) { c.material.map && c.material.map.dispose(); c.material.emissiveMap && c.material.emissiveMap !== c.material.map && c.material.emissiveMap.dispose(); c.material.dispose(); } }); }
function setFig(g, fig) {
  if (g.fig) { g.root.remove(g.fig); dispose(g.fig); }
  g.fig = fig; g.fs = fig.scale.x; g.root.add(fig); const u = fig.userData;
  g.anim = u.anim; g.legs = u.legs; g.h = u.height; g.hip = u.hip; g.seatY = g.legs ? 0.55 - g.hip : 0.58; g.lift = g.legs ? 0 : 0.35; g.stride = u.stride || 0.68; g.upd = u.update; g.outline = u.outline;
  if (!g.legs && !g.cloud) { g.cloud = cloudMesh(); g.root.add(g.cloud); }
  g.hit.scale.y = g.h; g.hit.position.y = g.h / 2;
}
function makeGuest(id, spec, spawn) { const quality = 'full';
  const r = roster.get(id); const root = new THREE.Group(); scene.add(root);
  const hit = new THREE.Mesh(proxyGeo, new THREE.MeshBasicMaterial()); hit.visible = false; root.add(hit);
  const tag = document.createElement('div'); tag.className = 'tag' + (id === me ? ' me' : '') + (r && r.npc ? ' npc' : ''); labelsEl.appendChild(tag);
  const bub = document.createElement('div'); bub.className = 'bubble'; bub.style.display = 'none'; labelsEl.appendChild(bub);
  let pic = null; if (r && r.face) { pic = document.createElement('div'); pic.className = 'pic' + (id === me ? ' me' : ''); pic.style.backgroundImage = `url(${r.face})`; labelsEl.appendChild(pic); }
  const g = { id, r, root, hit, tag, bub, pic, bubT: 0, quality, state: 'idle', t: 0, phase: Math.random() * 6, talk: 0, turn: 0, turnCur: 0, loc: { type: 'spawn' }, target: null, path: [], seg: 0 };
  hit.userData.g = g; proxies.push(hit); setFig(g, buildFig(spec)); guests.set(id, g);
  const p = pos.get(id);
  if (spawn) { root.position.set(SPAWN.x, g.lift, SPAWN.z); g.state = 'spawn'; const wait = Math.max(0, spawnFree - performance.now() / 1000); g.t = -wait; spawnFree = performance.now() / 1000 + wait + 4.2; root.visible = wait === 0; if (p) g.target = { ...p }; }
  else if (r && r.staff) { const a = r.staff.at; root.position.set(a.x, a.y, a.z); root.rotation.y = a.ry; g.state = 'staff'; g.loc = { type: 'staff' }; g.say = 4 + Math.random() * 10; }
  else if (p) placeAt(g, p); else root.position.set(SPAWN.x, g.lift, SPAWN.z);
  updateTag(g); return g;
}
let spawnFree = 0;
function placeAt(g, p) {
  const R = g.root; g.target = { ...p };
  if (p.stage >= 0) { const sl = STAGE.slots[p.stage]; R.position.set(sl.x, STAGE.y + g.lift, sl.z); R.rotation.y = 0; g.loc = { type: 'stage', slot: p.stage }; g.state = 'dance'; if (g.cloud) g.cloud.visible = true; return; }
  const S = g.seatS = seatPos(p.table, p.seat), bk = g.legs ? 0.09 : 0;
  R.position.set(S.x - Math.sin(S.ry) * bk, g.seatY, S.z - Math.cos(S.ry) * bk); R.rotation.y = S.ry;
  g.loc = { type: 'table', table: p.table, seat: p.seat }; g.state = 'seated'; g.anim('sit', g.legs ? 1 : 0); if (g.cloud) g.cloud.visible = false;
}
function removeGuest(id) {
  const g = guests.get(id); roster.delete(id); if (!g) return;
  scene.remove(g.root); dispose(g.root); g.tag.remove(); g.bub.remove(); g.pic && g.pic.remove(); proxies.splice(proxies.indexOf(g.hit), 1); guests.delete(id);
  if (focus === g) { focus = null; camMode = 'overview'; }
}
function updateTag(g) {
  const p = pos.get(g.id), name = roster.get(g.id)?.name || '來賓';
  const where = (roster.get(g.id)?.npc ? 'NPC ' : '') + (!p ? '' : p.stage >= 0 ? '舞台' : `第 ${p.table + 1} 桌`);
  const key = name + where; if (g.tagKey === key) return; g.tagKey = key;
  g.tag.textContent = ''; const b = document.createElement('b'); b.textContent = name; g.tag.append(b, document.createTextNode(where ? ' ' + where : ''));
}
const same = (a, b) => a && b && a.table === b.table && a.seat === b.seat && a.stage === b.stage;
function retarget(g, p) {
  if (!p || same(g.target, p)) return; g.target = { ...p };
  if (g.state === 'spawn' || g.state === 'spin') return;
  if (g.state === 'seated' || g.state === 'sit') { g.state = 'standup'; g.t = 0; return; }
  startWalk(g);
}
function startWalk(g) {
  g.path = planPath(g, g.target); g.seg = 0; g.segFrom = V(g.root.position.x, g.loc.type === 'stage' ? STAGE.y : (g.root.position.z < -12.2 ? STAGE.y : 0), g.root.position.z);
  g.gy = g.segFrom.y; g.segLen = g.path.length ? Math.hypot(g.path[0].x - g.segFrom.x, g.path[0].z - g.segFrom.z) : 0;
  g.loc = { type: 'free' }; g.state = 'walk'; g.t = 0; if (g.cloud) g.cloud.visible = true;
}
function arrive(g) {
  const tg = g.target; g.t = 0; g.y0 = g.root.position.y; g.ry0 = g.root.rotation.y; g.anim('stand');
  if (tg.stage >= 0) { g.loc = { type: 'stage', slot: tg.stage }; g.state = 'dance'; }
  else { g.loc = { type: 'table', table: tg.table, seat: tg.seat }; g.seatS = seatPos(tg.table, tg.seat); g.state = 'sit'; }
}
// 遠的人用輕量版，同桌與自己用完整版

const raf = () => new Promise(r => requestAnimationFrame(r));
const loadQ = [], loading = new Set(), failed = new Map(); let active = 0;
function pump() {
  while (active < 3 && loadQ.length) {
    const [id, spawn] = loadQ.shift(); const r = roster.get(id); if (!r || guests.has(id) || !r.url) { loading.delete(id); continue; }
    active++;
    (async () => {
      try { const d = await (await fetch(r.url)).json(); r.profile = d.profile || {}; r.face = typeof d.face === 'string' && d.face.startsWith('data:image/jpeg;base64,') ? d.face : null; await raf(); if (roster.has(id) && !guests.has(id)) { const g = makeGuest(id, d.spec, spawn); if (spawn) onArrival(g); } }
      catch (e) { console.warn('load guest', id, e); failed.set(id, Date.now()); }
      finally { active--; loading.delete(id); pump(); }
    })();
  }
}

// ---------- 同步 ----------
let firstPoll = true; const known = new Set();
function sync() {
  pos = resolve(); const mp = me && pos.get(me); const prevTable = myTable; myTable = mp ? mp.table : -1;
  if (myTable !== prevTable && myTable >= 0 && npcAt(myTable) && roster.has(me)) say('', true);
  for (const [id, p] of pos) {
    const g = guests.get(id);
    if (g) { retarget(g, p); updateTag(g); }
    else if (roster.get(id)?.npc) makeGuest(id, roster.get(id).spec, false);
    else if (!loading.has(id) && !(failed.get(id) > Date.now() - 15000) && roster.get(id)?.url) { loading.add(id); loadQ.push([id, !known.has(id)]); }
  }
  pump(); ui();
}
async function poll() {
  try {
    const res = await fetch(api('state')); const j = await res.json(); if (!res.ok) throw new Error(j.error || res.status);
    moves = j.moves || {}; const ids = new Set(j.guests.map(r => r.id));
    for (const r of j.guests) { if (left.has(r.id)) continue; const o = roster.get(r.id); if (o && (o.rev || 0) > (r.rev || 0)) continue;
      roster.set(r.id, { ...o, ...r, local: false });
      if (o && o.url && o.url !== r.url && guests.has(r.id)) fetch(r.url).then(x => x.json()).then(d => { const c = roster.get(r.id); if (c) { c.profile = d.profile || {}; sync(); } }).catch(() => {}); }
    for (const [id, r] of [...roster]) if (!r.npc && !ids.has(id) && !(r.local && Date.now() - r.t0 < 60000)) removeGuest(id);
    llmOn = !!j.llm;
    for (const id in localMoves) if (moves[id] && moves[id].t >= localMoves[id].t) delete localMoves[id];
    if (firstPoll) { ids.forEach(id => known.add(id)); firstPoll = false; if (me && !ids.has(me)) { me = null; document.body.classList.remove('joined'); } }
    sync(); onMsgs(j.msgs || [], firstMsgs); firstMsgs = false; netErr = 0;
  } catch (e) { if (++netErr === 3) toast('連不上會場伺服器，稍後會自動重試'); console.warn('poll', e); }
  setTimeout(poll, document.hidden ? 8000 : 2500);
}
let netErr = 0;

// ---------- 介面 ----------
let toastT = null; function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3200); }
const tableSel = $('#table');
function ui() {
  const n = [...roster.values()].filter(r => !r.npc).length; $('#count').textContent = (n ? `社交舞台・${n} 人在場` : '社交舞台・等待第一位來賓') + (ROOM !== 'main' ? `・${ROOM}` : '');
  document.body.classList.toggle('joined', !!me && roster.has(me));
  const cur = tableSel.value; tableSel.innerHTML = ''; tableSel.add(new Option('自動安排', '-1'));
  TABLES.forEach((_, i) => { const left = SEATS - tableCount(i); const o = new Option(`第 ${i + 1} 桌（${left ? `剩 ${left} 位` : '已滿'}）`, String(i)); o.disabled = !left; tableSel.add(o); });
  tableSel.value = [...tableSel.options].some(o => o.value === cur && !o.disabled) ? cur : '-1';
  const mp = me && pos.get(me), onStage = !!(mp && mp.stage >= 0);
  $('#stageBtn').textContent = onStage ? '回座' : '上台'; $('#stageBtn').setAttribute('aria-pressed', String(onStage));
}
let sheetFace = null;
function sheet(title, text, go, fn) {
  const sp = $('#sheetPic'); sp.hidden = !sheetFace; if (sheetFace) sp.style.backgroundImage = `url(${sheetFace})`; sheetFace = null;
  $('#sheetTitle').textContent = title; $('#sheetText').textContent = text; const b = $('#sheetGo');
  if (go) { b.style.display = ''; b.textContent = go; b.disabled = !fn; b.onclick = () => { hideSheet(); fn && fn(); }; } else b.style.display = 'none';
  $('#sheet').style.display = 'block';
}
const hideSheet = () => { $('#sheet').style.display = 'none'; };
$('#sheetX').onclick = hideSheet;
function tableCard(t) {
  const names = namesAt(t), left = SEATS - names.length, mine = myTable === t;
  const text = names.length ? `${names.length}/${SEATS} 人：${names.slice(0, 10).join('、')}` : '這桌還沒有人，來當第一位吧';
  if (!me || !roster.has(me)) return sheet(`第 ${t + 1} 桌`, text, left ? '拍照入場坐這桌' : '這桌已滿', left ? () => { tableSel.value = String(t); document.body.classList.remove('browse'); $('#name').focus(); } : null);
  if (mine) return sheet(`第 ${t + 1} 桌`, text, '你就坐在這桌', null);
  sheet(`第 ${t + 1} 桌`, text, left ? '走過去坐' : '這桌已滿', left ? () => moveMe(t, false) : null);
}
function guestCard(g) {
  const p = pos.get(g.id), name = roster.get(g.id)?.name || '來賓';
  const where = !p ? '' : p.stage >= 0 ? '正在舞台上跳舞' : `坐在第 ${p.table + 1} 桌`;
  sheetFace = roster.get(g.id)?.face || null;
  if (g.id === me) return sheet(`${name}（你）`, [roster.get(g.id)?.profile?.job, where].filter(Boolean).join('・'), '鏡頭跟著我', () => { camMode = 'me'; modeT = 0; });
  const pf = roster.get(g.id)?.profile || {}; const isNpc = roster.get(g.id)?.npc; const info = (isNpc ? (llmOn ? 'NPC・AI 對話中\n' : 'NPC・同桌就能跟他聊天\n') : '') + [pf.job, where].filter(Boolean).join('・') + (pf.intro ? `\n「${pf.intro}」` : '') + (pf.tags && pf.tags.length ? `\n#${pf.tags.join(' #')}` : '') + (pf.look ? `\n想認識：${pf.look}` : '');
  sheet(name, info, p && p.stage < 0 && p.table !== myTable && me && roster.has(me) ? '去他那桌坐' : '看他', () => { if (p && p.stage < 0 && p.table !== myTable && me && roster.has(me)) moveMe(p.table, false); else { focus = g; camMode = 'table'; modeT = 0; } });
}
async function moveMe(table, stage) {
  const m = mine.find(x => x.id === me), cur = pos.get(me); if (!m || !cur) return;
  if (table < 0) table = cur.table;
  if (table !== cur.table && tableCount(table) >= SEATS) return toast(`第 ${table + 1} 桌已滿`);
  localMoves[me] = { t: Date.now() + clockOff, table, stage: stage ? 1 : 0 }; sync(); camMode = 'me'; modeT = 0;
  try {
    const res = await fetch(api('move'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: me, key: m.key, table, stage: stage ? 1 : 0 }) });
    const j = await res.json(); if (!res.ok) throw new Error(j.error || res.status);
    clockOff = j.t - Date.now(); if (localMoves[me]) localMoves[me].t = j.t;
  } catch (e) { delete localMoves[me]; sync(); toast('移動沒有成功：' + e.message); }
}
$('#meBtn').onclick = () => { camMode = 'me'; modeT = 0; userYaw = 0; };
// ---------- 我的資料：編輯、離開並刪除 ----------
const myCred = () => mine.find(m => m.id === me);
let leaveArmed = 0;
$('#setBtn').onclick = () => { const r = me && roster.get(me); if (!r) return; const p = r.profile || {}; $('#eName').value = r.name || ''; $('#eJob').value = p.job || ''; $('#eIntro').value = p.intro || ''; $('#eTags').value = (p.tags || []).join(', '); $('#eLook').value = p.look || '交朋友'; $('#eErr').textContent = ''; leaveArmed = 0; $('#eLeave').textContent = '離開會場並刪除角色'; $('#mePanel').hidden = false; $('#eName').focus(); };
$('#eClose').onclick = () => { $('#mePanel').hidden = true; $('#setBtn').focus(); };
$('#mePanel').addEventListener('keydown', e => { if (e.key === 'Escape') $('#eClose').click(); });
$('#meForm').addEventListener('submit', async e => {
  e.preventDefault(); const c = myCred(); if (!c) return; const name = $('#eName').value.trim(); if (!name) { $('#eErr').textContent = '請輸入暱稱或工號'; return; }
  const profile = { job: $('#eJob').value.trim().slice(0, 30), intro: $('#eIntro').value.trim().slice(0, 60), tags: $('#eTags').value.split(/[,，、#\s]+/).map(t => t.trim()).filter(Boolean).slice(0, 6), look: $('#eLook').value };
  $('#eSave').disabled = true; $('#eErr').textContent = '';
  try { const res = await fetch(api('profile'), { method: 'POST', body: JSON.stringify({ id: c.id, key: c.key, name, profile }), headers: { 'content-type': 'application/json' } }); const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error(j.error || `儲存失敗（${res.status}）`);
    const r = roster.get(c.id); if (r) { r.name = j.name; r.profile = j.profile; r.url = j.url; r.rev = j.rev; } c.name = j.name; LS.set('mine', mine); $('#mePanel').hidden = true; sync(); toast('資料已更新'); }
  catch (err) { $('#eErr').textContent = (err && err.message) || String(err); }
  finally { $('#eSave').disabled = false; }
});
$('#eLeave').onclick = async () => {
  const c = myCred(); if (!c) return;
  if (Date.now() - leaveArmed > 6000) { leaveArmed = Date.now(); $('#eLeave').textContent = '再按一次，確定刪除'; return; }
  $('#eLeave').disabled = true; $('#eErr').textContent = '';
  try { const res = await fetch(api('leave'), { method: 'POST', body: JSON.stringify({ id: c.id, key: c.key }), headers: { 'content-type': 'application/json' } }); const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error(j.error || `刪除失敗（${res.status}）`);
    mine.splice(mine.indexOf(c), 1); LS.set('mine', mine); left.add(c.id); roster.delete(c.id); if (guests.has(c.id)) removeGuest(c.id); me = null; myTable = -1; document.body.classList.remove('joined'); camMode = 'overview'; $('#mePanel').hidden = true; pos = resolve(); sync(); toast('已離開會場，角色已刪除'); }
  catch (err) { $('#eErr').textContent = (err && err.message) || String(err); }
  finally { $('#eLeave').disabled = false; leaveArmed = 0; $('#eLeave').textContent = '離開會場並刪除角色'; }
};
const left = new Set();
$('#viewBtn').onclick = () => { camMode = 'overview'; focus = null; };
$('#tableBtn').onclick = () => { camMode = 'overview'; focus = null; toast('點一張圓桌，你的人偶就會走過去'); tablePick = performance.now(); };
$('#stageBtn').onclick = () => { const p = pos.get(me); if (p) moveMe(p.table, p.stage < 0); };
$('#browseBtn').onclick = () => document.body.classList.add('browse');
$('#fab').onclick = () => document.body.classList.remove('browse');
let tablePick = 0;

// ---------- 聊天 ----------
let llmOn = false, firstMsgs = true; const seenMsg = new Map(), logEl = $('#log');
function addLog(name, text, npc) { const li = document.createElement('li'); const b = document.createElement('b'); b.textContent = name + (npc ? '（NPC）' : '') + '：'; li.append(b, document.createTextNode(text)); logEl.appendChild(li); while (logEl.children.length > 5) logEl.firstChild.remove(); }
function showMsg(m, silent) {
  const r = roster.get(m.from), g = guests.get(m.from), name = r?.name || '來賓';
  if (!silent && g) { g.bub.textContent = m.text; g.bubT = performance.now() + 7000; g.talk = Math.max(g.talk, 3.5); }
  if (myTable >= 0 && m.table === myTable) addLog(name, m.text, r?.npc);
}
function onMsgs(list, first) { const recent = []; for (const m of list) { const k = m.from + '|' + m.text, last = seenMsg.get(k); if (last && Math.abs(last - m.t) < 90000) continue; seenMsg.set(k, m.t); if (first) { if (m.table === myTable) recent.push(m); } else showMsg(m); } recent.slice(-4).forEach(m => showMsg(m, true)); }
async function say(text, greet) {
  const m = mine.find(x => x.id === me); if (!m || myTable < 0) return;
  if (text) { const msg = { t: Date.now() + clockOff, from: me, table: myTable, text }; seenMsg.set(me + '|' + text, msg.t); showMsg(msg); }
  try { const res = await fetch(api('say'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: me, key: m.key, table: myTable, text, greet: !!greet, name: roster.get(me)?.name, profile: roster.get(me)?.profile }) }); const j = await res.json(); if (!res.ok) throw new Error(j.error || res.status); if (j.npc) setTimeout(poll1, 900); }
  catch (e) { if (text) toast('訊息沒送出：' + e.message); }
}
async function poll1() { try { const j = await (await fetch(api('state') + '&_=' + Date.now())).json(); moves = j.moves || moves; onMsgs(j.msgs || [], false); } catch (e) {} }
$('#chat').addEventListener('submit', e => { e.preventDefault(); const t = $('#msg').value.trim(); if (!t) return; $('#msg').value = ''; say(t.slice(0, 60)); });

// ---------- 拍照入場 ----------
const stepsEl = $('#steps'), errEl = $('#err'), mstat = $('#mstat');
const STEPS = [['models', '載入 AI 模型'], ['pose', '找出人物與姿勢'], ['seg', '分析頭髮、皮膚、衣服'], ['face', '找出臉的位置'], ['build', '確認大頭照、換上角色配色'], ['up', '送進會場']];
const STEP_MSG = { '找出人物與姿勢': 'pose', '分析頭髮、皮膚與衣服': 'seg', '建立臉部 478 點': 'face' };
function renderSteps(st) { stepsEl.innerHTML = ''; for (const [k, label] of STEPS) { if (k === 'models' && st.models == null) continue; const li = document.createElement('li'); const v = st[k]; li.className = v == null ? '' : v === 'on' ? 'on' : 'ok'; const a = document.createElement('span'); a.textContent = (v === 'on' ? '▸ ' : v == null ? '　' : '✓ ') + label; const b = document.createElement('span'); b.textContent = typeof v === 'number' ? (v / 1000).toFixed(2) + ' 秒' : v === 'on' ? '進行中' : ''; li.append(a, b); stepsEl.appendChild(li); } }
let modelsReady = false, busy = false;
function readProfile() { return { job: $('#job').value.trim().slice(0, 30), intro: $('#intro').value.trim().slice(0, 60), tags: $('#tags').value.split(/[,，、#\s]+/).map(t => t.trim()).filter(Boolean).slice(0, 6), look: $('#look').value }; }
async function join(file) {
  const name = $('#name').value.trim();
  if (!name) { errEl.textContent = '請先輸入暱稱或工號'; $('#name').focus(); return; }
  if (busy) return; busy = true; errEl.textContent = ''; $('#shootBtn').classList.add('dis'); $('#pickBtn').classList.add('dis');
  const st = {}; if (!modelsReady) st.models = 'on'; renderSteps(st); const t0 = performance.now();
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    let cur = 'pose';
    const s = await scanPhoto(bmp, m => { const k = STEP_MSG[m]; if (!k) return; if (st.models === 'on') st.models = performance.now() - t0; if (st[cur] === 'on') st[cur] = 0; cur = k; st[k] = 'on'; renderSteps(st); });
    modelsReady = true; if (st.models != null) st.models = s.T.models; st.pose = s.T.pose; st.seg = s.T.seg; st.face = s.T.face; st.build = 'on'; renderSteps(st);
    if (!s.pose || (s.pose[11].v ?? 1) < 0.5 || (s.pose[12].v ?? 1) < 0.5) throw new Error('照片裡找不到完整的上半身，請拍半身或全身照');
    await raf(); const tb = performance.now(); const A = analyze(s);
    const spec = extractAvatar(s, A), profile = readProfile(); delete spec.face; if (spec.hairStyle) delete spec.hairStyle.mask; if ($('#model').value) spec.model = $('#model').value;
    const face = await cropFace(s.pc, A.alpha || s.alpha, s.W, s.H, s.face); if (!face) { stepsEl.innerHTML = ''; return; }
    st.build = performance.now() - tb; st.up = 'on'; renderSteps(st);
    const pref = parseInt(tableSel.value, 10), tu = performance.now();
    const res = await fetch(api('join'), { method: 'POST', body: JSON.stringify({ name, table: pref, spec, profile, face }), headers: { 'content-type': 'application/json' } });
    const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error(j.error || `上傳失敗（${res.status}）`);
    st.up = performance.now() - tu; renderSteps(st); clockOff = j.t - Date.now();
    mine.push({ id: j.id, key: j.key, name }); LS.set('mine', mine);
    if (!KIOSK) me = j.id;
    roster.set(j.id, { id: j.id, t: j.t, pref, name, profile, face, local: true, t0: Date.now() }); known.add(j.id);
    pos = resolve(); myTable = me ? pos.get(me)?.table ?? -1 : -1;
    const g = makeGuest(j.id, spec, true); onArrival(g, true); if (!KIOSK && npcAt(myTable)) setTimeout(() => say('', true), 6000);
    $('#name').value = ''; sync();
    toast(`${name}，歡迎入場！`);
  } catch (e) { console.error(e); errEl.textContent = (e && e.message) || String(e); }
  finally { busy = false; $('#shootBtn').classList.remove('dis'); $('#pickBtn').classList.remove('dis'); }
}
$('#shoot').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) join(f); });
$('#pick').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) join(f); });
for (const l of [$('#shootBtn'), $('#pickBtn')]) l.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); l.click(); } });
function onArrival(g, mineNow) {
  const name = roster.get(g.id)?.name || '來賓'; setLed(null, `歡迎 ${name} 入場`);
  if (mineNow || SCREEN) { if (camMode !== 'arrive' || !focus || focus.state === 'seated' || mineNow) { focus = g; camMode = 'arrive'; modeT = 0; } else arriveQ.push(g); }
  else toast(`${name} 入場了`);
}
const arriveQ = [];

// ---------- 點選與鏡頭操作 ----------
const canvas = renderer.domElement, ptrs = new Map(); let down = null, pinch0 = 0, zoom0 = 1, userYaw = 0, zoom = 1;
const stageHit = new THREE.Mesh(new THREE.BoxGeometry(15, 1, 4.6), new THREE.MeshBasicMaterial()); stageHit.position.set(0, 0.4, -14.5); stageHit.visible = false; scene.add(stageHit);
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 1) down = { x: e.clientX, y: e.clientY, t: performance.now(), mv: 0 }; else { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = zoom; down = null; } });
canvas.addEventListener('pointermove', e => { const p = ptrs.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (ptrs.size >= 2) { const [a, b] = [...ptrs.values()]; zoom = Math.min(2.2, Math.max(0.45, zoom0 * pinch0 / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)))); }
  else { userYaw -= dx * 0.006; if (down) down.mv += Math.abs(dx) + Math.abs(dy); } });
const up = e => { if (down && ptrs.size === 1 && down.mv < 10 && performance.now() - down.t < 600) tap(e.clientX, e.clientY); ptrs.delete(e.pointerId); if (!ptrs.size) down = null; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); down = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.min(2.2, Math.max(0.45, zoom * Math.exp(e.deltaY * 0.001))); }, { passive: false });
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function tap(x, y) {
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects([...proxies, clothMesh, stageHit], false); if (!hits.length) return hideSheet();
  const h = hits[0];
  if (h.object.userData.g) return guestCard(h.object.userData.g);
  if (h.object === clothMesh) { if (performance.now() - tablePick < 15000 && me && myTable !== h.instanceId && tableCount(h.instanceId) < SEATS) { tablePick = 0; return moveMe(h.instanceId, false); } return tableCard(h.instanceId); }
  if (h.object === stageHit) { const p = me && pos.get(me); if (p) sheet('舞台', p.stage >= 0 ? '你正在台上跳舞' : '上台跟大家一起跳舞', p.stage >= 0 ? '回座位' : '上台跳舞', () => moveMe(p.table, p.stage < 0)); else sheet('舞台', '拍照入場後就能上台跳舞', null); }
}

// ---------- 動畫 ----------
function step(g, dt) {
  g.t += dt; const R = g.root; if (g.upd) g.upd(dt);
  switch (g.state) {
    case 'spawn': {
      if (g.t < 0) { R.visible = false; break; }
      if (!R.visible || !g.clip) { R.visible = true; g.clip = { constant: 0 }; burst(SPAWN); g.anim('stand'); }
      const k = Math.min(1, g.t / 1.6); g.clip.constant = R.position.y + k * (g.h + 0.1) + 0.02; g.fig.scale.setScalar(g.fs * (0.02 + 0.98 * (1 - Math.pow(1 - k, 3))));
      fxRing.visible = true; fxRing.position.set(R.position.x, g.clip.constant, R.position.z); fxRing.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.35);
      if (k >= 1) { g.state = 'spin'; g.t = 0; fxRing.visible = false; g.fig.scale.setScalar(g.fs); g.clip = null; }
      break;
    }
    case 'spin': { const k = Math.min(1, g.t / 2.4); R.rotation.y = (1 - Math.cos(k * Math.PI)) * Math.PI; g.anim('wave', g.t); if (k >= 1) { R.rotation.y = 0; g.anim('stand'); if (g.target) startWalk(g); else g.state = 'idle'; } break; }
    case 'standup': {
      const k = Math.min(1, g.t / 0.8), e = k * k * (3 - 2 * k), S = g.seatS, bk = g.legs ? 0.09 * (1 - e) : 0;
      R.position.set(S.x - Math.sin(S.ry) * bk, g.seatY + (g.lift - g.seatY) * e, S.z - Math.cos(S.ry) * bk); R.rotation.y = S.ry + g.turnCur * (1 - e);
      g.anim('sit', g.legs ? 1 - e : 0); if (g.cloud) g.cloud.visible = e > 0.5; if (k >= 1) { g.turnCur = 0; startWalk(g); } break;
    }
    case 'walk': {
      const tgt = g.path[g.seg]; if (!tgt) { arrive(g); break; }
      const dx = tgt.x - R.position.x, dz = tgt.z - R.position.z, d = Math.hypot(dx, dz), spd = 1.15, sp = spd * dt;
      if (d > 0.03) { let dr = Math.atan2(dx, dz) - R.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); R.rotation.y += dr * Math.min(1, dt * 8); }
      if (d <= sp) { R.position.x = tgt.x; R.position.z = tgt.z; g.gy = tgt.y; g.segFrom = tgt; g.seg++; const n = g.path[g.seg]; g.segLen = n ? Math.hypot(n.x - tgt.x, n.z - tgt.z) : 0; }
      else { R.position.x += dx / d * sp; R.position.z += dz / d * sp; g.gy = tgt.y + (g.segFrom.y - tgt.y) * Math.min(1, d / Math.max(0.01, g.segLen)); }
      g.phase += dt * Math.PI * spd / g.stride; g.anim('walk', g.phase);
      R.position.y = g.gy + g.lift + (g.legs ? 0 : Math.sin(g.phase * 0.3) * 0.05);
      if (g.seg >= g.path.length) arrive(g);
      break;
    }
    case 'sit': {
      const k = Math.min(1, g.t / 1.3), S = g.seatS, tk = Math.min(1, k * 2), et = tk * tk * (3 - 2 * tk);
      let dr = S.ry - g.ry0; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); R.rotation.y = g.ry0 + dr * et;
      const ks = Math.max(0, (k - 0.35) / 0.65), es = ks * ks * (3 - 2 * ks); R.position.y = g.y0 + (g.seatY - g.y0) * es; g.anim('sit', g.legs ? es : 0);
      if (g.legs) { const bk = 0.09 * es; R.position.x = S.x - Math.sin(S.ry) * bk; R.position.z = S.z - Math.cos(S.ry) * bk; }
      if (g.cloud && es > 0.6) g.cloud.visible = false;
      if (k >= 1) { g.state = 'seated'; g.t = 0; } break;
    }
    case 'seated': {
      g.talk -= dt;
      if (g.talk <= -1 && Math.random() < dt * 0.07) { g.talk = 2.5 + Math.random() * 3.5; g.turn = (Math.random() < 0.5 ? -1 : 1) * (0.22 + Math.random() * 0.25); }
      const want = g.talk > 0 ? g.turn : 0; g.turnCur += (want - g.turnCur) * Math.min(1, dt * 2.5);
      R.rotation.y = g.seatS.ry + g.turnCur; g.anim('sit', g.legs ? 1 : 0, g.talk > 0 ? g.t : null); break;
    }
    case 'staff': { g.say -= dt; if (g.say <= 0) { const L = g.r.staff.lines; g.bub.textContent = L[Math.floor(Math.random() * L.length)]; g.bubT = performance.now() + 5000; g.say = 14 + Math.random() * 16; g.wave = 2.4; } if (g.wave > 0) { g.wave -= dt; g.anim('wave', g.t); } else { g.anim('host', g.t); } R.rotation.y = g.r.staff.at.ry + Math.sin(g.t * 0.6 + g.phase) * 0.12; break; }
    case 'dance': { g.phase += dt * 4.2; g.anim('dance', g.phase); R.rotation.y = Math.sin(g.phase * 0.5) * 0.25; R.position.y = STAGE.y + g.lift; break; }
    default: break;
  }
}
const clock = new THREE.Clock(), camPos = V(0, 10, 24), camLook = V(0, 1, 0), wantPos = V(0, 0, 0), wantLook = V(0, 0, 0), tmp = V(0, 0, 0);
let camMode = me ? 'me' : 'overview', focus = null, modeT = 0, orbit = 0, snap = false;
function follow(g) { const P = g.root.position, a = g.root.rotation.y + userYaw; wantPos.set(P.x - Math.sin(a) * 3.4 * zoom, P.y + 2.3 * zoom, P.z - Math.cos(a) * 3.4 * zoom); wantLook.set(P.x + Math.sin(g.root.rotation.y) * 1.2, P.y + 0.9, P.z + Math.cos(g.root.rotation.y) * 1.2); }
function seatView(g) { const T = TABLES[g.loc.table], S = g.seatS; const a = Math.atan2(S.x - T.x, S.z - T.z) + userYaw, r = CHAIR_R + 1.7 * zoom; wantPos.set(T.x + Math.sin(a) * r, 0.75 + 2.3 * zoom, T.z + Math.cos(a) * r); wantLook.set(T.x - Math.sin(a) * 0.55, 0.55, T.z - Math.cos(a) * 0.55); }
function stageView(g) { const P = g.root.position; wantPos.set(P.x + Math.sin(userYaw) * 5 * zoom, 2.4, P.z + Math.cos(userYaw) * 5 * zoom); wantLook.set(P.x, STAGE.y + 1.0, P.z); }
function frameCam(dt) {
  modeT += dt; const f = focus && guests.has(focus.id) ? focus : null;
  if (camMode === 'arrive' && f) {
    if (f.state === 'spawn' || f.state === 'spin') { wantPos.set(0.5 + Math.sin(modeT * 0.3) * 0.3, 1.7, SPAWN.z + 4.2); wantLook.set(0, 1.0, SPAWN.z); }
    else if (f.state === 'walk' || f.state === 'standup') follow(f);
    else { const nx = arriveQ.shift(); if (nx && guests.has(nx.id)) { focus = nx; modeT = 0; } else { camMode = f.id === me ? 'me' : 'table'; modeT = 0; } }
  }
  if (camMode === 'me') { const g = guests.get(me); if (!g) camMode = 'overview'; else if (g.state === 'walk' || g.state === 'standup' || g.state === 'spawn' || g.state === 'spin' || g.state === 'idle') follow(g); else if (g.loc.type === 'stage') stageView(g); else seatView(g); }
  if (camMode === 'table') { if (!f || !f.seatS || f.loc.type !== 'table') { if (f && f.loc.type === 'stage') stageView(f); else camMode = 'overview'; } else { const T = TABLES[f.loc.table], S = f.seatS; tmp.set(S.x - T.x, 0, S.z - T.z).normalize(); wantPos.set(T.x - tmp.x * 0.55 + tmp.z * 0.25, 1.62, T.z - tmp.z * 0.55 - tmp.x * 0.25); wantLook.set(S.x, f.legs ? 1.05 : 1.1, S.z); } if (SCREEN && modeT > 6) { camMode = 'overview'; modeT = 0; } }
  if (camMode === 'arrive' && !f) camMode = 'overview';
  if (camMode === 'overview') { orbit += dt * 0.035; const a = orbit + userYaw, r = 18 * zoom; wantPos.set(Math.sin(a) * r, 4 + 6.5 * zoom, Math.cos(a) * r + 1); wantLook.set(0, 0.9, -0.5); }
  TABLES.forEach((T, i) => { T.sprite.visible = !((camMode === 'table' && f && f.loc.table === i) || (camMode === 'me' && myTable === i && guests.get(me)?.state === 'seated')); });
  const k = snap ? 1 : 1 - Math.exp(-dt * (camMode === 'overview' ? 1.4 : 2.8)); snap = false; camPos.lerp(wantPos, k); camLook.lerp(wantLook, k);
  camera.position.copy(camPos); camera.lookAt(camLook);
}
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  for (const g of guests.values()) step(g, dt);
  updateFx(dt); frameCam(dt);
  for (const g of guests.values()) {
    const P = g.root.position; tmp.set(P.x, P.y + g.h + 0.22, P.z); const dist = camera.position.distanceTo(tmp); tmp.project(camera);
    const show = g.root.visible && tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1 && (g === focus || g.id === me || dist < 8) && dist > 2.4 && g.state !== 'spawn';
    if (g.outline) g.outline.visible = dist < 16; g.tag.style.display = show ? '' : 'none';
    const bs = g.bubT > performance.now() && g.root.visible && tmp.z < 1 && Math.abs(tmp.x) < 1.15 && Math.abs(tmp.y) < 1.15 && dist < 22; g.bub.style.display = bs ? '' : 'none'; if (bs) g.bub.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * innerWidth}px,${(-tmp.y * 0.5 + 0.5) * innerHeight - (g.pic ? 82 : 24)}px) translate(-50%,-100%)`; if (g.pic) { const ps = show && dist < 20; g.pic.style.display = ps ? '' : 'none'; if (ps) g.pic.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * innerWidth}px,${(-tmp.y * 0.5 + 0.5) * innerHeight - 30}px) translate(-50%,-100%)`; } if (show) g.tag.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * innerWidth}px,${(-tmp.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-100%)`;
  }
  renderer.render(scene, camera); requestAnimationFrame(frame);
}
function fit() { const asp = innerWidth / innerHeight; camera.aspect = asp; camera.fov = asp < 1 ? Math.min(78, 2 * Math.atan(Math.tan(21 * Math.PI / 180) / asp) * 180 / Math.PI) : 42; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); }
addEventListener('resize', fit); fit();

NPCS.forEach((n, k) => { roster.set(n.id, { id: n.id, t: 1 + k, pref: n.table, name: n.name, profile: { job: n.job, intro: n.intro, tags: n.tags, look: n.look }, npc: true, spec: n.spec }); known.add(n.id); });
STAFF.forEach(n => { roster.set(n.id, { id: n.id, t: 0, name: n.name, profile: { job: n.job, intro: n.intro, tags: n.tags }, npc: true, staff: n, spec: n.spec }); known.add(n.id); });
mstat.textContent = '載入角色模型…'; await loadAvatars(undefined, undefined, (a, b) => { mstat.textContent = `載入角色模型 ${a}/${b}…`; });
STAFF.forEach(n => makeGuest(n.id, n.spec, false));
ui(); requestAnimationFrame(frame); poll();
if (!SCREEN) loadModels(m => { mstat.textContent = m; }).then(r => { modelsReady = true; mstat.textContent = `AI 模型就緒（${r && r.delegate === 'CPU' ? 'CPU' : 'GPU 加速'}），可以拍照了`; }).catch(e => { mstat.textContent = 'AI 模型載入失敗：' + (e && e.message || e); });
window.__cj = { guests, roster, pos: () => pos, me: () => me, moveMe, setCam: m => { camMode = m; modeT = 0; }, camMode: () => camMode, snap: () => { snap = true; }, focus: id => { focus = guests.get(id); camMode = 'table'; modeT = 0; } };
