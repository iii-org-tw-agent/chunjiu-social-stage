// 卡通人偶：依特徵參數畫出臉、做出 Q 版身體，並綁好骨架
import * as THREE from 'three';
import { HAIR_GRID } from './extract.js';

const R = 0.27, YE = -0.2 * R, RC = 1.25 * R, FACE_N = 512;
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const lin = c => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
const ss = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let GRAD = null;
function grad() { if (GRAD) return GRAD; GRAD = new THREE.DataTexture(new Uint8Array([188, 180, 190, 255, 230, 226, 230, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat); GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter; GRAD.needsUpdate = true; return GRAD; }
const DEF_FACE = { oval: [[0, 1.05], [-0.33, 1.01], [-0.6, 0.9], [-0.8, 0.72], [-0.93, 0.5], [-0.99, 0.25], [-1, 0], [-0.99, -0.22], [-0.96, -0.45], [-0.9, -0.68], [-0.82, -0.88], [-0.72, -1.05], [-0.6, -1.2], [-0.47, -1.31], [-0.34, -1.39], [-0.22, -1.44], [-0.11, -1.47], [-0.05, -1.48], [0, -1.48]],
  eye: [[-0.66, 0.02], [-0.63, -0.03], [-0.58, -0.06], [-0.52, -0.08], [-0.46, -0.08], [-0.4, -0.07], [-0.34, -0.05], [-0.3, -0.03], [-0.27, 0], [-0.3, 0.04], [-0.35, 0.07], [-0.41, 0.09], [-0.47, 0.1], [-0.53, 0.09], [-0.59, 0.07], [-0.63, 0.05]],
  brow: [[-0.78, 0.22], [-0.68, 0.26], [-0.56, 0.28], [-0.43, 0.27], [-0.3, 0.25], [-0.75, 0.3], [-0.64, 0.35], [-0.5, 0.37], [-0.38, 0.35], [-0.27, 0.31]],
  lipsO: [[-0.36, -0.88], [-0.31, -0.93], [-0.22, -0.98], [-0.12, -1.01], [-0.06, -1.02], [0, -1.02], [0.06, -1.02], [0.12, -1.01], [0.22, -0.98], [0.31, -0.93], [0.36, -0.88], [0.27, -0.84], [0.17, -0.81], [0.09, -0.8], [0.04, -0.81], [0, -0.81], [-0.04, -0.81], [-0.09, -0.8], [-0.17, -0.81], [-0.27, -0.84]],
  lipsI: [[-0.32, -0.88], [-0.25, -0.9], [-0.16, -0.91], [-0.08, -0.92], [-0.04, -0.92], [0, -0.92], [0.04, -0.92], [0.08, -0.92], [0.16, -0.91], [0.25, -0.9], [0.32, -0.88], [0.25, -0.88], [0.16, -0.88], [0.08, -0.88], [0.04, -0.88], [0, -0.88], [-0.04, -0.88], [-0.08, -0.88], [-0.16, -0.88], [-0.25, -0.88]],
  nose: { w: 0.24, y: -0.55, tip: -0.52, sub: -0.6, bridge: 0.1 }, eyeOpen: 0.35 };

// ---------- 臉部幾何換算 ----------
function faceFrame(spec) {
  const f = spec.face || DEF_FACE;
  const hw = y => { const o = f.oval; for (let i = 0; i < o.length - 1; i++) { const a = o[i], b = o[i + 1]; if ((a[1] - y) * (b[1] - y) <= 0) { const t = (y - a[1]) / ((b[1] - a[1]) || 1e-6); return Math.abs(a[0] + (b[0] - a[0]) * t); } } return y > o[0][1] ? 0.4 : 0.05; };
  const kx = 0.97 * R / Math.max(0.6, hw(0)), chin = f.oval[18][1];
  const sLow = cl(1 + (Math.abs(chin) / 1.45 - 1) * 1.6, 0.85, 1.25), ky = 0.9 * R / 1.45;
  const H = (x, y) => [x * kx, YE + y * ky * (y < 0 ? 0.72 : 0.85)];
  const es = cl(1 + ((f.eyeOpen || 0.33) / 0.33 - 1) * 0.3, 0.9, 1.12), erx = 0.15 * R * es, ery = 0.2 * R * es;
  let ecx = 0, ecy = 0; for (const p of f.eye) { ecx += p[0]; ecy += p[1]; } ecx = -cl(Math.abs(ecx / f.eye.length), 0.44, 0.56); ecy /= f.eye.length;
  const tilt = cl((f.eye[0][1] - f.eye[8][1]) / Math.max(0.1, f.eye[8][0] - f.eye[0][0]), -0.25, 0.25) * 0.6;
  return { f, kx, ky, sLow, hw, H, erx, ery, ecx, ecy, tilt };
}

// ---------- 畫臉（2D 卡通） ----------
function drawFace(spec, closed) {
  const { f, H } = faceFrame(spec);
  const cv = document.createElement('canvas'); cv.width = cv.height = FACE_N; const g = cv.getContext('2d');
  const P = (x, y) => { const [hx, hy] = H(x, y); return [(hx / (2 * RC) + 0.5) * FACE_N, (0.5 - hy / (2 * RC)) * FACE_N]; };
  const skin = mix(spec.skin, [255, 232, 214], 0.22), dark = mix(skin, [90, 40, 30], 0.35), line = [52, 30, 24];
  g.fillStyle = css(skin); g.fillRect(0, 0, FACE_N, FACE_N);
  const smooth = (pts, close) => { g.beginPath(); const n = pts.length; if (close) { const m0 = [(pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2]; g.moveTo(m0[0], m0[1]); for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); } g.closePath(); } else { g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < n - 1; i++) { const p = pts[i], q = pts[i + 1]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); } g.lineTo(pts[n - 1][0], pts[n - 1][1]); } };
  // 腮紅
  for (const sx of [-1, 1]) { const [cx, cy] = P(0.6 * sx, -0.42); const rg = g.createRadialGradient(cx, cy, 0, cx, cy, FACE_N * 0.075); rg.addColorStop(0, 'rgba(255,128,140,.5)'); rg.addColorStop(1, 'rgba(255,128,140,0)'); g.fillStyle = rg; g.beginPath(); g.ellipse(cx, cy, FACE_N * 0.085, FACE_N * 0.055, 0, 0, 7); g.fill(); }
  // 鬍子
  if (spec.beard) {
    const hair = spec.hair, o = f.oval;
    if (spec.beard === 2) { const pts = []; for (let i = 9; i <= 18; i++) pts.push(P(o[i][0] * 0.98, o[i][1])); for (let i = 17; i >= 9; i--) pts.push(P(-o[i][0] * 0.98, o[i][1])); const mouth = f.lipsO; pts.push(P(-0.62, (mouth[10][1] + 0.12))); pts.push(P(0, f.nose.sub - 0.06)); pts.push(P(0.62 * -1, mouth[0][1] + 0.12)); g.fillStyle = css(hair, 0.9); smooth(pts, true); g.fill(); }
    else { g.fillStyle = css(mix(skin, hair, 0.5), 0.45); for (let k = 0; k < 420; k++) { const x = (Math.random() - 0.5) * 1.2, y = f.lipsO[5][1] - 0.05 - Math.random() * 0.45; if (Math.abs(x) > Math.abs(f.oval[14][0]) + 0.2 * (y - f.oval[14][1])) continue; const [px, py] = P(x, y); g.fillRect(px, py, 2, 2); } }
  }
  const fr = faceFrame(spec), S = FACE_N / (2 * RC), rx = fr.erx * S, ry = fr.ery * S;
  const lipSat = !!spec.lip && (spec.lip[0] - spec.lip[1]) - (spec.skin[0] - spec.skin[1]) > 28, lash = spec.lash ?? lipSat;
  // 嘴：小小的微笑
  const lipC = spec.lip ? mix(spec.lip, [235, 96, 110], 0.5) : [214, 96, 104];
  const [mx, my] = P(0, (f.lipsO[5][1] + f.lipsO[15][1]) / 2), mw = cl((f.lipsO[10][0] - f.lipsO[0][0]) * fr.kx * S * 0.3, 15, 28);
  const openH = Math.abs(f.lipsI[5][1] - f.lipsI[15][1]);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (openH > 0.035) { g.beginPath(); g.moveTo(mx - mw, my - 3); g.quadraticCurveTo(mx, my + mw * 1.5, mx + mw, my - 3); g.quadraticCurveTo(mx, my + 2, mx - mw, my - 3); g.closePath(); g.fillStyle = css([168, 58, 70]); g.fill(); g.save(); g.clip(); g.fillStyle = css([255, 150, 150]); g.beginPath(); g.ellipse(mx, my + mw * 0.75, mw * 0.55, mw * 0.3, 0, 0, 7); g.fill(); g.restore(); g.strokeStyle = css(mix(lipC, line, 0.5)); g.lineWidth = 3; g.stroke(); }
  else { g.strokeStyle = css(lipSat ? mix(lipC, line, 0.15) : mix(lipC, line, 0.5)); g.lineWidth = lipSat ? 6 : 4.5; g.beginPath(); g.moveTo(mx - mw, my - 3); g.quadraticCurveTo(mx, my + mw * 0.75, mx + mw, my - 3); g.stroke(); }
  // 鼻子：一小撇
  { const [nx, ny] = P(0, f.nose.sub + 0.08); g.strokeStyle = css(dark, 0.5); g.lineWidth = 3; g.beginPath(); g.moveTo(nx - 4, ny); g.quadraticCurveTo(nx, ny + 4, nx + 4, ny); g.stroke(); }
  // 眼睛：大大的圓眼＋高光
  const irisC0 = spec.iris || [50, 36, 30], irisC = lum(irisC0) < 70 ? [120, 74, 48] : mix(irisC0, [255, 255, 255], 0.12);
  for (const sx of [-1, 1]) {
    const [pcx, pcy] = P(fr.ecx * sx, fr.ecy);
    g.save(); g.translate(pcx, pcy); g.rotate(fr.tilt * sx);
    if (closed) { g.strokeStyle = css(line); g.lineWidth = rx * 0.3; g.beginPath(); g.ellipse(0, -ry * 0.15, rx, ry * 0.45, 0, Math.PI * 0.1, Math.PI * 0.9); g.stroke(); g.restore(); continue; }
    const lg = g.createLinearGradient(0, -ry, 0, ry); lg.addColorStop(0, css([40, 26, 26])); lg.addColorStop(0.45, css(mix(irisC, [30, 18, 16], 0.55))); lg.addColorStop(1, css(mix(irisC, [255, 235, 210], 0.2)));
    g.fillStyle = lg; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(20,12,12,.5)'; g.beginPath(); g.ellipse(0, -ry * 0.08, rx * 0.5, ry * 0.5, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-rx * 0.34, -ry * 0.4, rx * 0.36, 0, 7); g.fill(); g.globalAlpha = 0.9; g.beginPath(); g.arc(rx * 0.36, ry * 0.42, rx * 0.17, 0, 7); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = css(line); g.lineWidth = rx * 0.26; g.beginPath(); g.ellipse(0, 0, rx * 1.05, ry * 1.03, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    if (lash) { const o = sx; g.lineWidth = rx * 0.2; for (const [a0, len] of [[1.13, 0.5], [1.24, 0.42]]) { const an = o > 0 ? Math.PI * a0 : Math.PI * (3 - a0); const c0 = Math.cos(an), s0 = Math.sin(an); g.beginPath(); g.moveTo(c0 * rx * 1.05, s0 * ry * 1.03); g.lineTo(c0 * rx * (1.05 + len) , s0 * ry * 1.03 - ry * len * 0.5); g.stroke(); } }
    g.restore();
  }
  // 眉毛：柔一點的弧線
  const browC = spec.brow ? mix(spec.brow, line, 0.2) : mix(spec.hair, line, 0.3);
  { let th = 0; for (let i = 0; i < 5; i++) th += f.brow[5 + i][1] - f.brow[i][1]; th /= 5; const eyeTop = P(0, fr.ecy)[1] - ry * 1.32;
    for (const sx of [-1, 1]) { const mid = [0, 1, 2, 3, 4].map(i => P((f.brow[i][0] + f.brow[5 + i][0]) / 2 * sx * (fr.ecx / -0.5), (f.brow[i][1] + f.brow[5 + i][1]) / 2)); const low = Math.max(...mid.map(p => p[1])), dy = Math.min(0, eyeTop - low); g.strokeStyle = css(browC, 0.92); g.lineWidth = cl(th * 75, 4.5, 9); smooth(mid.map(p => [p[0], p[1] + dy]), false); g.stroke(); } }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return { tex, canvas: cv };
}

// ---------- 頭髮遮罩 ----------
function hairMask(spec) {
  const G = HAIR_GRID, hs = spec.hairStyle; if (!hs || !hs.mask) return null;
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', m = new Uint8Array(G.w * G.h);
  for (let k = 0; k < hs.mask.length; k++) { const v = A.indexOf(hs.mask[k]); for (let b = 0; b < 6; b++) { const idx = k * 6 + b; if (idx < m.length) m[idx] = (v >> (5 - b)) & 1; } }
  const f = new Float32Array(m.length); for (let j = 0; j < G.h; j++) for (let i = 0; i < G.w; i++) f[j * G.w + i] = (m[j * G.w + i] + m[j * G.w + (G.w - 1 - i)]) / 2;
  for (let pass = 0; pass < 2; pass++) { const t = f.slice(); for (let j = 0; j < G.h; j++) for (let i = 0; i < G.w; i++) { let s2 = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= G.w || b >= G.h) continue; s2 += t[b * G.w + a]; n++; } f[j * G.w + i] = s2 / n; } }
  return (x, y) => { const fx = (x - G.x0) / (G.x1 - G.x0) * G.w - 0.5, fy = (G.y1 - y) / (G.y1 - G.y0) * G.h - 0.5; const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j; const at = (a, b) => (a < 0 || b < 0 || a >= G.w || b >= G.h) ? 0 : f[b * G.w + a]; return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - ty) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * ty; };
}
const hairCol = spec => lum(spec.hair) < 50 ? mix(spec.hair, [34, 34, 50], 0.6) : spec.hair;
function strandTex(spec, w, h, ring) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); const base = hairCol(spec);
  g.fillStyle = css(base); g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * 0.9; i++) { const x = Math.random() * w; g.strokeStyle = css(mix(base, [0, 0, 0], 0.35), 0.35); g.lineWidth = 1 + Math.random() * 1.5; g.beginPath(); g.moveTo(x, h * Math.random() * 0.2); g.lineTo(x + (Math.random() - 0.5) * 6, h); g.stroke(); }
  if (ring) { g.strokeStyle = css(mix(base, [255, 245, 230], 0.3), 0.55); g.lineWidth = h * 0.025; for (let i = 0; i < 26; i++) { const x = w * (0.08 + i / 26 * 0.84) + Math.random() * 4; const y = h * ring + Math.sin(i * 1.7) * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.012, y + h * 0.05); g.stroke(); } }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

// ---------- Blender 做的一體成形身體 ----------
let BODY = null;
export async function preloadCartoon(url = new URL('./body.cjb', import.meta.url).href) {
  if (BODY !== null) return BODY;
  try {
    const res = await fetch(url); if (!res.ok) throw new Error('body ' + res.status);
    const b = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), dv = new DataView(b.buffer);
    if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'CJB2') throw new Error('bad body');
    const nv = dv.getUint32(4, true), ni = dv.getUint32(8, true), mn = [0, 1, 2].map(k => dv.getFloat32(12 + k * 4, true)), mx = [0, 1, 2].map(k => dv.getFloat32(24 + k * 4, true));
    let o = 36; const rv = () => { let n = 0, sh = 0, c; do { c = b[o++]; n += (c & 127) * 2 ** sh; sh += 7; } while (c & 128); return n; };
    const pos = new Float32Array(nv * 3); for (let k = 0; k < 3; k++) { let prev = 0; for (let i = 0; i < nv; i++) { const z = rv(); prev += (z & 1) ? -((z + 1) / 2) : z / 2; pos[i * 3 + k] = mn[k] + prev / 2047 * (mx[k] - mn[k]); } }
    const index = new Uint16Array(ni); let hw = 0; for (let i = 0; i < ni; i++) { const z = rv(); index[i] = z === 0 ? hw++ : hw - z; }
    BODY = { pos, index };
  } catch (e) { console.warn('body mesh unavailable, using capsules', e); BODY = false; }
  return BODY;
}
function bodyPart(c) {
  const gi = new THREE.BufferGeometry(); gi.setAttribute('position', new THREE.BufferAttribute(BODY.pos.slice(), 3)); gi.setIndex(new THREE.BufferAttribute(BODY.index, 1)); gi.computeVertexNormals();
  const g = gi.toNonIndexed(), p = g.attributes.position.array, n = p.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), cols = new Float32Array(n * 3);
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
  const set = (i, b1, b2, t) => { si[i * 4] = b1; si[i * 4 + 1] = b2; sw[i * 4] = 1 - t; sw[i * 4 + 1] = t; };
  const region = (x, y) => { const ax = Math.abs(x); return (y > 0.815 && ax < 0.08) ? 'neck' : (ax > 0.157 && y > 0.32) ? 'arm' : (ax < 0.156 && y < 0.445 && !(ax < 0.03 && y > 0.385)) ? 'leg' : 'torso'; };
  for (let i = 0; i < n; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], ax = Math.abs(x), L = x >= 0, r = region(x, y);
    if (r === 'neck') set(i, 1, 2, ss(0.815, 0.86, y));
    else if (r === 'arm') { const ua = L ? 3 : 5, fa = L ? 4 : 6; if (y > 0.62) set(i, ua, 1, ss(0.205, 0.165, ax) * ss(0.73, 0.8, y)); else set(i, ua, fa, ss(0.6, 0.54, y)); }
    else if (r === 'leg') { const tb = L ? 7 : 9, sb = L ? 8 : 10; if (y > 0.39) set(i, tb, 0, ss(0.39, 0.45, y)); else set(i, tb, sb, ss(0.27, 0.21, y)); }
    else set(i, 0, 1, ss(0.55, 0.63, y));
  }
  for (let t = 0; t < n; t += 3) {
    const x = (p[t * 3] + p[t * 3 + 3] + p[t * 3 + 6]) / 3, y = (p[t * 3 + 1] + p[t * 3 + 4] + p[t * 3 + 7]) / 3, r = region(x, y); let col;
    if (r === 'neck') col = c.S;
    else if (r === 'arm') col = y < 0.428 ? c.S : y < 0.57 ? (c.sleeve === 'long' ? c.T : c.S) : (c.sleeve === 'none' ? c.S : c.T);
    else if (r === 'leg') col = y < 0.085 ? c.SH : y < 0.24 ? (c.type === 'pants' ? c.B : c.L) : (c.type === 'skirt' ? c.L : c.B);
    else col = y < 0.5 ? c.B : c.T;
    for (let k = 0; k < 3; k++) { cols[(t + k) * 3] = col.r; cols[(t + k) * 3 + 1] = col.g; cols[(t + k) * 3 + 2] = col.b; }
  }
  if (c.glam) for (let i = 0; i < n; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], ax = Math.abs(x), r = region(x, y); if (r !== 'torso' && !(r === 'leg' && y > 0.36)) continue;
    const k = 1 - 0.2 * Math.exp(-(((y - 0.6) / 0.06) ** 2)) + 0.08 * Math.exp(-(((y - 0.46) / 0.06) ** 2)), fade = r === 'torso' ? 1 - Math.pow(Math.min(1, ax / 0.157), 6) : 1;
    p[i * 3] = x * (1 + (k - 1) * fade); p[i * 3 + 2] = z * (1 + (k - 1) * 0.8) + (r === 'torso' && z > 0 ? 0.03 * Math.exp(-(((y - 0.7) / 0.045) ** 2)) * Math.exp(-(((ax - 0.06) / 0.05) ** 2)) : 0);
  }
  if (c.glam) g.computeVertexNormals();
  return { geo: g, mat: 0, si, sw, cols };
}
let FRONT = null;
function frontZ(x, y) {
  if (!FRONT) { FRONT = new Float32Array(81 * 81).fill(-1); const p = BODY.pos; for (let i = 0; i < p.length; i += 3) { const gx = Math.round((p[i] + 0.16) / 0.004), gy = Math.round((p[i + 1] - 0.55) / 0.004); if (gx < 0 || gy < 0 || gx > 80 || gy > 80 || p[i + 2] < 0) continue; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const a = gx + dx, b = gy + dy; if (a < 0 || b < 0 || a > 80 || b > 80) continue; FRONT[b * 81 + a] = Math.max(FRONT[b * 81 + a], p[i + 2]); } } }
  const gx = cl(Math.round((x + 0.16) / 0.004), 0, 80), gy = cl(Math.round((y - 0.55) / 0.004), 0, 80); return FRONT[gy * 81 + gx];
}
function vPatch(w0, w1, y0, y1, off, edge) { // V 領：內搭襯衫（edge=0）或領片（edge=寬度）
  const NU = 10, NV = 8, pos = [], idx = [];
  for (let j = 0; j <= NV; j++) { const v = j / NV, y = y0 + (y1 - y0) * v, e = (y - y0) * 0.62; for (let i = 0; i <= NU; i++) { const u = i / NU; let x; if (!edge) x = (u * 2 - 1) * e; else { const side = u < 0.5 ? -1 : 1, uu = (u < 0.5 ? u : 1 - u) * 2; x = side * (e + edge * (1 - uu)); } pos.push(x, y, Math.max(0.05, frontZ(x, y)) + off); } }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i; if (edge && i === NU / 2 - 0.5) continue; idx.push(a, a + 1, a + NU + 1, a + 1, a + NU + 2, a + NU + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// ---------- 幾何合併（剛性綁骨） ----------
function P_(geo, bone, color, mat = 0, idx = null) { return { geo, bone, color, mat, idx }; }
function merge(parts) {
  parts.sort((a, b) => a.mat - b.mat);
  let nv = 0, ni = 0; for (const p of parts) { nv += p.geo.attributes.position.count; ni += (p.idx || p.geo.index.array).length; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), ind = new Uint32Array(ni);
  const geo = new THREE.BufferGeometry(); let vo = 0, io = 0, gStart = 0, gMat = parts.length ? parts[0].mat : 0; const cc = new THREE.Color();
  for (const p of parts) {
    if (p.mat !== gMat) { geo.addGroup(gStart, io - gStart, gMat); gStart = io; gMat = p.mat; }
    const g = p.geo, n = g.attributes.position.count, A = g.attributes;
    pos.set(A.position.array, vo * 3); nor.set(A.normal.array, vo * 3); if (A.uv) uv.set(A.uv.array, vo * 2);
    if (p.si) { si.set(p.si, vo * 4); sw.set(p.sw, vo * 4); col.set(p.cols, vo * 3); }
    else for (let i = 0; i < n; i++) { const c = typeof p.color === 'function' ? p.color(A.position.getX(i), A.position.getY(i), A.position.getZ(i)) : p.color; cc.copy(c); col[(vo + i) * 3] = cc.r; col[(vo + i) * 3 + 1] = cc.g; col[(vo + i) * 3 + 2] = cc.b; si[(vo + i) * 4] = p.bone; sw[(vo + i) * 4] = 1; }
    const src = p.idx || g.index.array; for (let k = 0; k < src.length; k++) ind[io + k] = src[k] + vo; io += src.length; vo += n;
  }
  geo.addGroup(gStart, io - gStart, gMat);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setIndex(new THREE.BufferAttribute(ind, 1));
  return geo;
}
const cap = (r, len, x, y, z, sx = 1, sz = 1, seg = 16, hs = 1) => { const g = new THREE.CapsuleGeometry(r, len, seg > 24 ? 12 : 6, seg, hs); g.scale(sx, 1, sz); g.translate(x, y, z); return g; };
const sph = (r, x, y, z, sx = 1, sy = 1, sz = 1, w = 20, h = 14) => { const g = new THREE.SphereGeometry(r, w, h); g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
function outlineMat(extra = {}) {
  const m = new THREE.MeshBasicMaterial({ color: 0x5a3830, side: THREE.BackSide, ...extra });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * 0.005;'); };
  return m;
}

export function buildCartoon(spec, opt = {}) {
  const t0 = performance.now(); const fr = faceFrame(spec), { f } = fr;
  const skin = mix(spec.skin, [255, 232, 214], 0.22), C = spec.cloth || {}, sh = cl((spec.body && spec.body.shoulder) || 1, 0.85, 1.2);
  const soft = c => lum(c) < 55 ? mix(c, [78, 80, 102], 0.3) : c;
  const top = soft(C.top || [70, 80, 100]), bottom = soft(C.bottom || [50, 50, 60]), legsC = C.legs && C.legs !== C.bottom ? soft(C.legs) : bottom, shoe = soft(C.shoe || [40, 34, 30]);
  // 骨架位置（綁定姿勢，腳底 y=0）
  const useBody = !!BODY, hipY = 0.45, chestY = 0.62, neckY = 0.84, headC = neckY + 0.8 * R, tw = 0.15 * 1.1 * sh, shX = useBody ? 0.19 : tw + 0.03, shY = useBody ? 0.772 : 0.77, legX = useBody ? 0.08 : 0.082, elX = useBody ? 0.022 : 0.012;
  const J = [[0, hipY, 0], [0, chestY, 0], [0, neckY, 0], [shX, shY, 0], [shX + elX, 0.57, 0], [-shX, shY, 0], [-shX - elX, 0.57, 0], [legX, 0.43, 0], [legX, 0.24, 0], [-legX, 0.43, 0], [-legX, 0.24, 0]];
  const PAR = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9];
  const bones = J.map(() => new THREE.Bone());
  J.forEach((p, i) => { if (PAR[i] < 0) bones[i].position.set(...p); else { const q = J[PAR[i]]; bones[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); bones[PAR[i]].add(bones[i]); } });
  const tall = cl((spec.body && spec.body.tall) || 1, 0.8, 1.35);
  const parts = [], S = lin(skin), T = lin(top), B = lin(bottom), L = lin(legsC), SH = lin(shoe);
  if (useBody) { parts.push(bodyPart({ S, T, B, L, SH, glam: !!(spec.body && spec.body.glam), sleeve: C.sleeve || 'long', type: C.bottomType || 'pants', inner: C.inner ? lin(mix(C.inner, [255, 255, 255], 0.05)) : null, LAP: lin(mix(top, [0, 0, 0], 0.4)) })); if (C.inner) { parts.push(P_(vPatch(0, 0, 0.67, 0.815, 0.01, 0), 1, lin(mix(C.inner, [255, 255, 255], 0.05)))); for (const yb of [0.6, 0.54]) parts.push(P_(sph(0.011, 0, yb, Math.max(0.05, frontZ(0, yb)) + 0.004), 1, lin(mix(top, [230, 210, 160], 0.5)))); } }
  else {
  // 軀幹（V 領內搭）
  const inner = C.inner ? lin(mix(C.inner, [255, 255, 255], 0.05)) : null, vTop = 0.835, vBot = 0.665;
  const LAP = lin(mix(top, [0, 0, 0], 0.4));
  parts.push(P_(cap(0.15, 0.11, 0, 0.63, 0, 1.1 * sh, 0.74, 64, 16), 1, inner ? (x, y, z) => { if (z > 0.02 && y > vBot) { const e = (y - vBot) * 0.62; if (Math.abs(x) < e) return inner; if (Math.abs(x) < e + 0.02) return LAP; } return T; } : T));
  if (inner) for (const yb of [0.6, 0.53]) parts.push(P_(sph(0.012, 0, yb, 0.112), 1, lin(mix(top, [230, 210, 160], 0.5))));
  parts.push(P_(sph(0.15, 0, 0.47, 0, 1.08 * sh, 0.55, 0.74), 0, C.bottomType === 'skirt' ? B : B));
  parts.push(P_(cap(0.045, 0.05, 0, neckY - 0.005, 0), 2, S));
  // 手臂
  const upC = C.sleeve === 'none' ? S : T, foC = C.sleeve === 'long' ? T : S;
  for (const [sd, b1, b2] of [[1, 3, 4], [-1, 5, 6]]) {
    const x = sd * shX; parts.push(P_(cap(0.048, 0.11, x, shY - 0.1, 0), b1, upC)); parts.push(P_(sph(0.05, x, shY, 0), b1, T));
    parts.push(P_(cap(0.042, 0.09, x + sd * 0.012, shY - 0.29, 0), b2, foC)); parts.push(P_(sph(0.052, x + sd * 0.012, shY - 0.39, 0.005, 1, 1.05, 0.9), b2, S));
  }
  // 腿與鞋
  const thighC = C.bottomType === 'pants' ? B : C.bottomType === 'shorts' ? B : L;
  for (const [sd, b1, b2] of [[1, 7, 8], [-1, 9, 10]]) {
    const x = sd * legX; parts.push(P_(cap(0.062, 0.1, x, 0.335, 0), b1, thighC));
    parts.push(P_(cap(0.052, 0.1, x, 0.15, 0), b2, C.bottomType === 'pants' ? B : L));
    parts.push(P_(sph(0.06, x, 0.035, 0.03, 1, 0.62, 1.55), b2, SH));
  }
  }
  if (C.bottomType === 'skirt') { const len = 0.12 + 0.2 * cl(C.skirtLen || 0.5, 0.3, 1.6), slim = C.slim ? 0.6 : 1; const pts = [new THREE.Vector2(0.15 * sh * (C.slim ? 0.9 : 1), 0.53), new THREE.Vector2(0.17 * sh, 0.47), new THREE.Vector2(0.17 + (0.03 + len * 0.25) * slim, 0.52 - len)]; const g = new THREE.LatheGeometry(pts.reverse(), 28); parts.push(P_(g, 0, B)); }
  // 頭
  const hg = new THREE.SphereGeometry(R, 56, 40), hp = hg.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
    if (y < YE) { const ring = Math.sqrt(Math.max(1e-6, R * R - y * y)); const tt = (YE - y) / (R + YE), yn = -tt * Math.abs(f.oval[18][1]); const tgt = fr.hw(yn) * fr.kx * 1.02; let k = cl(tgt / ring, 0.6, 1.2); const w = ss(YE, YE - 0.25 * R, y); k = 1 + (k - 1) * w * 0.5; k *= 1 + 0.07 * Math.exp(-((tt - 0.5) ** 2) / 0.05); x *= k; z *= 1 + (k - 1) * 0.5; y = YE + (y - YE) * 0.94; }
    hp.setXYZ(i, x, y + headC, z); hg.attributes.uv.setXY(i, x / (2 * RC) + 0.5, y / (2 * RC) + 0.5);
  }
  hg.computeVertexNormals();
  const front = [], back = [], hi = hg.index.array; for (let k = 0; k < hi.length; k += 3) { const zc = (hp.getZ(hi[k]) + hp.getZ(hi[k + 1]) + hp.getZ(hi[k + 2])) / 3; (zc > -0.02 * R ? front : back).push(hi[k], hi[k + 1], hi[k + 2]); }
  parts.push(P_(hg, 2, S, 1, front), P_(hg, 2, S, 0, back));
  const hsE = spec.hairStyle || {}; if (hsE.len === 'short' || hsE.len === 'bald' || !hsE.len) for (const sd of [-1, 1]) parts.push(P_(sph(0.05, sd * (fr.kx * fr.hw(-0.2) + 0.012), headC + YE - 0.05 * R, -0.01, 0.55, 1, 0.8), 2, S));
  // 頭髮
  const hs = spec.hairStyle || { len: 'short', bangs: 0.5, vol: 1.08 }, mask = hairMask(spec), bald = hs.len === 'bald';
  let hairShell = null, curtain = null;
  if (!bald) {
    const vol = cl(1 + ((hs.vol || 1.08) - 1) * 0.6, 1, 1.12), RS = R * 1.06;
    const g = new THREE.SphereGeometry(RS, 48, 32), gp = g.attributes.position;
    for (let i = 0; i < gp.count; i++) { let x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i); const up = ss(-0.6 * RS, 0.3 * RS, y); x *= 1 + (vol - 1) * up; z *= 1 + (vol - 1) * 0.6 * up; y *= 1.04; gp.setXYZ(i, x, y + headC, z); }
    g.computeVertexNormals();
    const backCut = hs.len === 'short' ? -0.3 * R : -1.05 * R;
    const AW = 320, AH = 220, ac = document.createElement('canvas'); ac.width = AW; ac.height = AH; const ag = ac.getContext('2d'), id = ag.createImageData(AW, AH);
    for (let j = 0; j < AH; j++) for (let i = 0; i < AW; i++) {
      const phi = (i + 0.5) / AW * Math.PI * 2, th = (1 - (j + 0.5) / AH) * Math.PI; const dx = -Math.cos(phi) * Math.sin(th), dy = Math.cos(th), dz = Math.sin(phi) * Math.sin(th);
      const x = dx * RS * vol, y = dy * RS * 1.04, z = dz * RS; let a;
      const yn = (y - YE) / (fr.ky * 1.3) + 0.0, xn = x / fr.kx;
      const fa = (mask ? mask(xn, yn) : (y > R * (0.36 - 0.2 * (hs.bangs ?? 0.4)) + 0.025 * R * Math.cos(xn * 7) - (hs.part ? 0.5 * R * Math.exp(-((xn - 0.35) ** 2) / 0.02) * -1 : 0) ? 1 : 0)) * (hs.len === 'short' ? 1 : ss(YE - 0.45 * R, YE - 0.15 * R, y)), ba = y > backCut ? 1 : 0, topA = y > 0.62 * R ? 1 : 0;
      const wF = ss(-0.15 * R, 0.25 * R, z); a = Math.max(topA, fa * wF + ba * (1 - wF));
      const v = a > 0.5 ? 255 : 0, o = ((AH - 1 - j) * AW + i) * 4; id.data[o] = id.data[o + 1] = id.data[o + 2] = v; id.data[o + 3] = 255;
    }
    ag.putImageData(id, 0, 0); const alphaTex = new THREE.CanvasTexture(ac);
    hairShell = { alphaTex, colorTex: strandTex(spec, 256, 128, 0.2) };
    parts.push(P_(g, 2, lin(hairCol(spec)), 2));
    if (hs.len !== 'short') {
      const chinH = -0.97 * R * fr.sLow, shH = shY - headC + 0.02, b = hs.bottom ?? -2.4, cy = hs.chin ?? -1.45, sy = hs.shoulder ?? -2.4;
      const yb = cl(chinH + (b - cy) / Math.min(-0.3, sy - cy) * (shH - chinH), -0.52, -0.12);
      const h = YE - yb, cg = new THREE.CylinderGeometry(R * 1.02 * Math.min(vol, 1.1), R * 0.9, h, 36, 6, true, Math.PI * 0.42, Math.PI * 1.16);
      cg.scale(1, 1, 0.85); cg.translate(0, headC + YE - h / 2, -0.01); cg.computeVertexNormals();
      const lockBot = hs.len === 'long' ? shY - 0.07 : headC - 0.97 * R * fr.sLow - 0.03, lockTop = headC + YE - 0.05 * R, ll = Math.max(0.05, lockTop - lockBot);
      for (const sd of [-1, 1]) { const lg = new THREE.CapsuleGeometry(0.062, ll, 4, 14); lg.scale(0.8, 1, 0.5); lg.rotateZ(sd * 0.03); lg.translate(sd * R * 0.84, (lockTop + lockBot) / 2, 0.03); parts.push(P_(lg, 2, lin(hairCol(spec)))); }
      const cc = document.createElement('canvas'); cc.width = 128; cc.height = 128; const c2 = cc.getContext('2d'); c2.fillStyle = '#fff'; c2.fillRect(0, 0, 128, 116); c2.beginPath(); c2.moveTo(0, 116); for (let x = 0; x <= 128; x += 8) c2.lineTo(x + 4, 127), c2.lineTo(x + 8, 116); c2.fill();
      curtain = { alphaTex: new THREE.CanvasTexture(cc), colorTex: strandTex(spec, 128, 128, 0) };
      parts.push(P_(cg, 2, lin(hairCol(spec)), 3));
    }
  }
  if (!bald) { const HC = lin(hairCol(spec));
    if (hs.bun) parts.push(P_(sph(R * 0.36, 0, headC + R * 0.98, -R * 0.3), 2, HC));
    if (hs.twin) for (const sd of [-1, 1]) parts.push(P_(sph(R * 0.3, sd * R * 0.72, headC + R * 0.82, -R * 0.1), 2, HC));
    if (hs.pony) { const pg = new THREE.CapsuleGeometry(R * 0.2, R * 1.2, 4, 12); pg.rotateX(0.5); pg.translate(0, headC + R * 0.05, -R * 1.15); parts.push(P_(pg, 2, HC), P_(sph(R * 0.26, 0, headC + R * 0.62, -R * 0.82), 2, HC)); }
    if (hs.flower) { const FC = lin(hs.flower), a0 = [R * 0.78, headC + R * 0.62, R * 0.42]; for (let k = 0; k < 5; k++) { const an = k / 5 * Math.PI * 2; parts.push(P_(sph(R * 0.11, a0[0] + Math.cos(an) * R * 0.11, a0[1] + Math.sin(an) * R * 0.11, a0[2]), 2, FC)); } parts.push(P_(sph(R * 0.08, a0[0], a0[1], a0[2] + R * 0.06), 2, lin([255, 220, 90]))); }
  }
  // 眼鏡
  if (spec.glasses) {
    const gc = lin(spec.glasses.color || [30, 26, 24]); let cx = 0, cy = 0; for (const p of f.eye) { cx += p[0]; cy += p[1]; } cx /= f.eye.length; cy /= f.eye.length;
    const ew = Math.abs(f.eye[0][0] - f.eye[8][0]) * 1.32;
    for (const sd of [-1, 1]) {
      const [hx, hy] = fr.H(fr.ecx, fr.ecy); const X = sd * Math.abs(hx), Y = hy + headC, rw = fr.erx * 1.5, rh = fr.ery * 1.22, Z = Math.sqrt(Math.max(0, R * R - X * X - (Y - headC) * (Y - headC))) + 0.016;
      const pts = []; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; const c = Math.cos(a), s = Math.sin(a); pts.push(new THREE.Vector3(X + Math.sign(c) * Math.pow(Math.abs(c), 0.6) * rw, Y + Math.sign(s) * Math.pow(Math.abs(s), 0.6) * rh, Z)); }
      parts.push(P_(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 48, 0.0055, 6, true), 2, gc));
      const temple = new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(X + sd * rw, Y, Z - 0.01), new THREE.Vector3(sd * (R * 0.98), Y, -0.04)), 4, 0.005, 5, false); parts.push(P_(temple, 2, gc));
      if (sd === 1) { const br = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-X + rw * 0.95, Y + rh * 0.2, Z), new THREE.Vector3(0, Y + rh * 0.45, Z + 0.01), new THREE.Vector3(X - rw * 0.95, Y + rh * 0.2, Z)), 8, 0.0045, 5, false); parts.push(P_(br, 2, gc)); }
    }
  }
  // 材質
  const geo = merge(parts);
  const faceOpen = drawFace(spec, false), faceClosed = drawFace(spec, true);
  const toon = o => { const m = new THREE.MeshToonMaterial({ gradientMap: grad(), ...o }); m.toneMapped = false; m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.28;'); }; return m; };
  const mats = [toon({ vertexColors: true }), toon({ map: faceOpen.tex }),
    hairShell ? toon({ map: hairShell.colorTex, alphaMap: hairShell.alphaTex, alphaTest: 0.5, side: THREE.DoubleSide }) : toon({ vertexColors: true }),
    curtain ? toon({ map: curtain.colorTex, alphaMap: curtain.alphaTex, alphaTest: 0.5, side: THREE.DoubleSide }) : toon({ vertexColors: true })];
  const omats = [outlineMat(), outlineMat(), hairShell ? outlineMat({ alphaMap: hairShell.alphaTex, alphaTest: 0.5 }) : outlineMat(), curtain ? outlineMat({ alphaMap: curtain.alphaTex, alphaTest: 0.5 }) : outlineMat()];
  const mesh = new THREE.SkinnedMesh(geo, mats), outline = new THREE.SkinnedMesh(geo, omats);
  const group = new THREE.Group(); group.add(bones[0], mesh, outline); group.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(bones); mesh.bind(skel); outline.bind(skel); mesh.frustumCulled = outline.frustumCulled = false; mesh.castShadow = true;
  // 動作
  if (tall !== 1) { bones[0].scale.setScalar(tall); bones[0].position.y = hipY * tall; bones[2].scale.setScalar(cl((spec.body && spec.body.head) || 1, 0.6, 1.2)); }
  const Bn = bones, base = Bn.map(b => b.position.clone());
  let blinkT = 2 + Math.random() * 3, blinking = 0;
  function anim(mode, a = 0, b = null) {
    for (let i = 0; i < Bn.length; i++) { Bn[i].rotation.set(0, 0, 0); Bn[i].position.copy(base[i]); }
    Bn[3].rotation.z = 0.1; Bn[5].rotation.z = -0.1; Bn[3].rotation.x = Bn[5].rotation.x = -0.06; Bn[4].rotation.x = -0.2; Bn[6].rotation.x = -0.2;
    if (mode === 'walk') {
      const s1 = Math.sin(a), c1 = Math.cos(a);
      Bn[7].rotation.x = -0.55 * s1; Bn[9].rotation.x = 0.55 * s1; Bn[8].rotation.x = Math.max(0, c1) * 0.8; Bn[10].rotation.x = Math.max(0, -c1) * 0.8;
      Bn[3].rotation.x = 0.5 * s1; Bn[5].rotation.x = -0.5 * s1; Bn[4].rotation.x = -0.35; Bn[6].rotation.x = -0.35;
      Bn[0].position.y = base[0].y + Math.abs(c1) * 0.022; Bn[0].rotation.y = 0.08 * s1; Bn[1].rotation.y = -0.12 * s1; Bn[2].rotation.y = 0.05 * s1;
    } else if (mode === 'sit') {
      Bn[7].rotation.x = Bn[9].rotation.x = -1.5 * a; Bn[8].rotation.x = Bn[10].rotation.x = 1.45 * a; Bn[7].rotation.z = 0.06 * a; Bn[9].rotation.z = -0.06 * a;
      Bn[3].rotation.x = Bn[5].rotation.x = -0.55 * a; Bn[4].rotation.x = Bn[6].rotation.x = -0.75 * a;
      if (b != null) { Bn[2].rotation.x = 0.08 * Math.sin(b * 5.5) - 0.04; Bn[2].rotation.z = 0.07 * Math.sin(b * 2.1); const gst = Math.max(0, Math.sin(b * 1.7)); Bn[5].rotation.x -= gst * 0.5; Bn[6].rotation.x -= gst * 0.7; Bn[5].rotation.z = -0.12 - gst * 0.2; }
    } else if (mode === 'dance') {
      const s1 = Math.sin(a), s2 = Math.sin(a * 2);
      Bn[0].position.y = base[0].y + Math.abs(s1) * 0.03; Bn[0].rotation.z = 0.12 * s1; Bn[1].rotation.z = -0.18 * s1; Bn[2].rotation.z = 0.1 * s1;
      Bn[7].rotation.x = -Math.max(0, s1) * 0.5; Bn[8].rotation.x = Math.max(0, s1) * 0.8; Bn[9].rotation.x = -Math.max(0, -s1) * 0.5; Bn[10].rotation.x = Math.max(0, -s1) * 0.8;
      Bn[3].rotation.z = 1.9 + 0.5 * s2; Bn[5].rotation.z = -1.9 + 0.5 * s2; Bn[4].rotation.z = 0.6; Bn[6].rotation.z = -0.6;
    } else if (mode === 'wave') {
      Bn[5].rotation.z = -2.7; Bn[6].rotation.z = -0.3 + 0.5 * Math.sin(a * 8); Bn[2].rotation.z = 0.08;
    } else if (mode === 'cheer') {
      Bn[3].rotation.z = 2.6 + 0.15 * Math.sin(a * 9); Bn[5].rotation.z = -2.6 - 0.15 * Math.sin(a * 9); Bn[0].position.y = base[0].y + Math.abs(Math.sin(a * 4.5)) * 0.04;
    } else if (mode === 'clap') {
      const c = (Math.sin(a * 10) + 1) / 2; Bn[3].rotation.x = Bn[5].rotation.x = -1.0; Bn[3].rotation.z = -0.25 - c * 0.25; Bn[5].rotation.z = 0.25 + c * 0.25; Bn[4].rotation.x = Bn[6].rotation.x = -0.6;
    }
  }
  function update(dt) { if (!opt.blink) return; blinkT -= dt; if (blinkT <= 0 && !blinking) { blinking = 0.13; mats[1].map = faceClosed.tex; } if (blinking) { blinking -= dt; if (blinking <= 0) { blinking = 0; blinkT = 2 + Math.random() * 4; mats[1].map = faceOpen.tex; } } }
  anim('stand');
  const height = (headC + R * 1.15) * tall;
  group.userData = { height, hip: hipY * tall, legs: true, arms: true, stride: 0.42 * tall, anim, update, outline, faceCanvas: faceOpen.canvas, ms: performance.now() - t0 };
  return group;
}
