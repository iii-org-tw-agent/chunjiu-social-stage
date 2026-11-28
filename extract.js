// 從照片抓出卡通化需要的特徵（只輸出參數，不含照片）
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const EYE_R = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], EYE_L = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const BROW_R = [46, 53, 52, 65, 55, 70, 63, 105, 66, 107], BROW_L = [276, 283, 282, 295, 285, 300, 293, 334, 296, 336];
const LIP_O = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const LIP_I = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
const lipMirror = i => i <= 10 ? 10 - i : 30 - i;
export const HAIR_GRID = { w: 64, h: 84, x0: -2.4, x1: 2.4, y0: -3.6, y1: 1.9 };

const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function median(cols) {
  if (!cols.length) return null; const ch = [0, 1, 2].map(k => cols.map(c => c[k]).sort((a, b) => a - b));
  return ch.map(a => Math.round(a[a.length >> 1]));
}
function inPoly(x, y, P) { let o = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) o = !o; } return o; }

export function extractAvatar(s, A) {
  const { W, H, cw, cls, col } = s.cw ? { ...s, cls: A.cls, col: A.col } : s;
  const img = s.pc.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const alpha = A.alpha, P = s.pose, F = s.face;
  const rgb = (x, y) => { x = Math.max(0, Math.min(W - 1, x | 0)); y = Math.max(0, Math.min(H - 1, y | 0)); const i = (y * W + x) * 4; return [img[i], img[i + 1], img[i + 2]]; };
  const clsAt = (x, y) => { x = Math.max(0, Math.min(W - 1, x)); y = Math.max(0, Math.min(H - 1, y)); return cls[((y / 2) | 0) * cw + ((x / 2) | 0)] ?? 0; };
  const aAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : alpha[(y | 0) * W + (x | 0)];
  const vis = i => P[i] && (P[i].v ?? 1) > 0.5 && P[i].y < H * 0.99 && P[i].y > 0;
  const sampleSeg = (a, b, n, want) => { const out = []; for (let k = 0; k <= n; k++) { const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n; for (let dx = -6; dx <= 6; dx += 3) { const c = clsAt(x + dx, y); if (want(c) && aAt(x + dx, y) > 0.6) out.push(rgb(x + dx, y)); } } return out; };
  const fracSeg = (a, b, n, c0) => { let hit = 0, tot = 0; for (let k = 0; k <= n; k++) { const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n; if (aAt(x, y) < 0.5) continue; tot++; if (clsAt(x, y) === c0) hit++; } return tot ? hit / tot : 0; };

  const spec = { v: 2, skin: (col[3] || [224, 182, 150]).map(Math.round), hair: (col[1] || [40, 32, 28]).map(Math.round) };
  // ---------- 臉 ----------
  let norm = null;
  if (F) {
    const ctr = idx => { let x = 0, y = 0; for (const i of idx) { x += F[i].x; y += F[i].y; } return { x: x / idx.length, y: y / idx.length }; };
    const eR = ctr(EYE_R), eL = ctr(EYE_L), c = { x: (eR.x + eL.x) / 2, y: (eR.y + eL.y) / 2 };
    const th = Math.atan2(eL.y - eR.y, eL.x - eR.x), u = Math.hypot(F[234].x - F[454].x, F[234].y - F[454].y) / 2;
    const cs = Math.cos(-th), sn = Math.sin(-th);
    const to = p => { const dx = p.x - c.x, dy = p.y - c.y; return [(dx * cs - dy * sn) / u, -(dx * sn + dy * cs) / u]; };
    const from = (x, y) => { const dx = x * u, dy = -y * u; const c2 = Math.cos(th), s2 = Math.sin(th); return { x: c.x + dx * c2 - dy * s2, y: c.y + dx * s2 + dy * c2 }; };
    norm = { to, from, u };
    const Fn = F.map(to);
    const mid = (Fn[1][0] + Fn[0][0] + Fn[17][0] + Fn[152][0] + Fn[168][0]) / 5;
    const g = i => [Fn[i][0] - mid, Fn[i][1]];
    const pair = (a, b) => { const A1 = g(a), B1 = g(b); return [(A1[0] - B1[0]) / 2, (A1[1] + B1[1]) / 2]; }; // 左側（x<0）
    const r2 = v => Math.round(v * 1000) / 1000, R2 = p => [r2(p[0]), r2(p[1])];
    const oval = []; for (let k = 0; k <= 18; k++) { const a = OVAL[k], b = OVAL[(36 - k) % 36]; const p = pair(b, a); oval.push(R2([k === 0 || k === 18 ? 0 : -Math.abs(p[0]), p[1]])); }
    const eye = EYE_R.map((a, i) => R2(pair(a, EYE_L[i]))), brow = BROW_R.map((a, i) => R2(pair(a, BROW_L[i])));
    const lipsSym = L => L.map((a, i) => { const b = L[lipMirror(i)]; const A1 = g(a), B1 = g(b); const y = (A1[1] + B1[1]) / 2; const x = (A1[0] - B1[0]) / 2; return R2([i === 5 || i === 15 ? 0 : x, y]); });
    // 嘴巴左右：前 11 點從左角到右角，x 要隨位置正負
    const lipsO = lipsSym(LIP_O), lipsI = lipsSym(LIP_I);
    const nose = { w: r2((g(327)[0] - g(98)[0]) / 2), y: r2((g(98)[1] + g(327)[1]) / 2), tip: r2(g(1)[1]), sub: r2(g(2)[1]), bridge: r2(g(168)[1]) };
    const eyeW = Math.hypot(eye[0][0] - eye[8][0], eye[0][1] - eye[8][1]), eyeH = Math.abs(((eye[12][1] + eye[13][1]) / 2) - ((eye[4][1] + eye[5][1]) / 2));
    spec.face = { oval, eye, brow, lipsO, lipsI, nose, eyeOpen: r2(eyeH / Math.max(0.01, eyeW)) };
    // 嘴唇、眉毛、眼睛顏色
    const polyPx = (idx, filt) => { const pts = idx.map(i => [F[i].x, F[i].y]); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const out = []; const st = Math.max(1, (x1 - x0) / 24); for (let y = y0; y <= y1; y += st) for (let x = x0; x <= x1; x += st) if (inPoly(x, y, pts)) { const c = rgb(x, y); if (!filt || filt(c)) out.push(c); } return out; };
    const lipPx = polyPx(LIP_O).filter((c, i, a) => true); const lipIn = new Set(); void lipIn;
    const lipC = median(polyPx(LIP_O)); if (lipC) spec.lip = lipC;
    const browAll = [...polyPx(BROW_R), ...polyPx(BROW_L)].sort((a, b) => lum(a) - lum(b)); const bc = median(browAll.slice(0, Math.max(1, browAll.length >> 1))); if (bc) spec.brow = bc;
    const irisPx = []; for (const ci of [468, 473]) if (F[ci]) { const rr = Math.max(2, Math.hypot(F[ci].x - F[ci + 1].x, F[ci].y - F[ci + 1].y) * 0.7); for (let dy = -rr; dy <= rr; dy += 1) for (let dx = -rr; dx <= rr; dx += 1) if (dx * dx + dy * dy <= rr * rr) irisPx.push(rgb(F[ci].x + dx, F[ci].y + dy)); }
    if (irisPx.length) spec.iris = median(irisPx);
    spec.irisR = F[468] ? r2(Math.hypot(F[468].x - F[469].x, F[468].y - F[469].y) / u) : 0.09;
    // 眼鏡：眼睛下緣與鼻樑處的邊緣強度
    const gradAt = (x, y) => { const a = lum(rgb(x - 1, y)), b = lum(rgb(x + 1, y)), c2 = lum(rgb(x, y - 1)), d = lum(rgb(x, y + 1)); return Math.hypot(b - a, d - c2); };
    const bandMean = (fn, n = 40) => { let sum = 0; for (let k = 0; k < n; k++) { const p = fn(k / (n - 1)); let best = 0; for (let t = -3; t <= 3; t++) best = Math.max(best, gradAt(p.x, p.y + t * u * 0.012)); sum += best; } return sum / n; };
    const under = side => k => { const e = side ? eL : eR; const p = to(e); return from(p[0] + (k - 0.5) * 0.55, p[1] - 0.28); };
    const bridge = k => from((k - 0.5) * 0.28, 0.06);
    const cheek = k => from(-0.6 + k * 0.15, -0.55);
    const gU = (bandMean(under(0)) + bandMean(under(1))) / 2, gB = bandMean(bridge), gC = bandMean(cheek) + 2;
    if (gU > gC * 2.6 && gB > gC * 2.2) { const fr = []; for (let k = 0; k < 30; k++) { const p = under(0)(k / 29); fr.push(rgb(p.x, p.y)); } fr.sort((a, b) => lum(a) - lum(b)); spec.glasses = { color: median(fr.slice(0, 8)) }; }
    // 鬍子：下巴與人中比臉頰暗很多
    const skinL = lum(spec.skin); const chinPx = polyPx([57, 43, 106, 182, 83, 18, 313, 406, 335, 273, 287, 422, 430, 434, 135, 210, 202, 212]);
    const lipUp = polyPx([92, 165, 167, 164, 393, 391, 322, 410, 287, 0, 37, 39, 40, 185, 61]);
    const chinL = chinPx.length ? lum(median(chinPx)) : skinL, upL = lipUp.length ? lum(median(lipUp)) : skinL;
    spec.beard = chinL < skinL * 0.62 ? 2 : (chinL < skinL * 0.78 && upL < skinL * 0.8 ? 1 : 0);
  }
  // ---------- 髮型 ----------
  if (norm) {
    const G = HAIR_GRID, m = new Uint8Array(G.w * G.h);
    for (let j = 0; j < G.h; j++) for (let i = 0; i < G.w; i++) {
      const x = G.x0 + (i + 0.5) / G.w * (G.x1 - G.x0), y = G.y1 - (j + 0.5) / G.h * (G.y1 - G.y0);
      const p = norm.from(x, y); let c = 0;
      for (const [ox, oy] of [[0, 0], [0.35, 0.35], [-0.35, 0.35], [0.35, -0.35], [-0.35, -0.35]]) { const q = { x: p.x + ox * norm.u * 0.06, y: p.y + oy * norm.u * 0.06 }; if (aAt(q.x, q.y) > 0.5 && clsAt(q.x | 0, q.y | 0) === 1) c++; }
      m[j * G.w + i] = c >= 3 ? 1 : 0;
    }
    // 平滑
    const m2 = new Uint8Array(m.length); for (let j = 0; j < G.h; j++) for (let i = 0; i < G.w; i++) { let n = 0, t = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= G.w || b >= G.h) continue; t++; n += m[b * G.w + a]; } m2[j * G.w + i] = n * 2 > t ? 1 : 0; }
    let bits = ''; for (let k = 0; k < m2.length; k += 6) { let v = 0; for (let b = 0; b < 6; b++) v = v * 2 + (m2[k + b] || 0); bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[v]; }
    const cellY = j => G.y1 - (j + 0.5) / G.h * (G.y1 - G.y0), cellX = i => G.x0 + (i + 0.5) / G.w * (G.x1 - G.x0);
    let bottom = 2, area = 0, bangs = 0, bangsN = 0, wMax = 0, top = -9;
    for (let j = 0; j < G.h; j++) for (let i = 0; i < G.w; i++) { if (!m2[j * G.w + i]) { const x = cellX(i), y = cellY(j); if (Math.abs(x) < 0.45 && y > 0.42 && y < 0.95) bangsN++; continue; } const x = cellX(i), y = cellY(j); area++; if (Math.abs(x) < 2.3) bottom = Math.min(bottom, y); top = Math.max(top, y); if (Math.abs(x) < 0.45 && y > 0.42 && y < 0.95) { bangs++; bangsN++; } if (y > 0.5 && y < 1.4) wMax = Math.max(wMax, Math.abs(x)); }
    const chinY = spec.face ? spec.face.oval[18][1] : -1.45;
    const shY = vis(11) && vis(12) ? norm.to({ x: (P[11].x + P[12].x) / 2, y: (P[11].y + P[12].y) / 2 })[1] : chinY - 0.9;
    const reachesBottom = (() => { for (let i = 0; i < G.w; i++) if (m2[(G.h - 1) * G.w + i]) return true; return false; })();
    const len = area < 30 ? 'bald' : bottom > chinY + 0.35 ? 'short' : bottom > shY + 0.15 ? 'medium' : 'long';
    spec.hairStyle = { len, bottom: +(reachesBottom ? Math.min(bottom, shY - 1.6) : bottom).toFixed(2), chin: +chinY.toFixed(2), shoulder: +shY.toFixed(2), bangs: +(bangsN ? bangs / bangsN : 0).toFixed(2), vol: +Math.min(1.2, Math.max(1, 1 + (wMax / 1.05 - 1) * 0.5)).toFixed(2), top: +top.toFixed(2), mask: bits };
  }
  // ---------- 衣服 ----------
  const cloth = {}; const isCloth = c => c === 4 || c === 5;
  if (vis(11) && vis(12)) {
    const sL = P[11], sR = P[12], hL = vis(23) ? P[23] : { x: sL.x, y: sL.y + (sL.y - (F ? F[152].y : sL.y - 100)) * 2.2 }, hR = vis(24) ? P[24] : { x: sR.x, y: hL.y };
    const tor = []; const tor2 = [];
    for (let k = 0; k < 400; k++) { const a = (k % 20 + 0.5) / 20, b = ((k / 20 | 0) + 0.5) / 20; const top = { x: sR.x + (sL.x - sR.x) * a, y: sR.y + (sL.y - sR.y) * a }, bot = { x: hR.x + (hL.x - hR.x) * a, y: hR.y + (hL.y - hR.y) * a }; const x = top.x + (bot.x - top.x) * b, y = top.y + (bot.y - top.y) * b; if (aAt(x, y) < 0.7) continue; const c = clsAt(x | 0, y | 0); const central = Math.abs(a - 0.5) < 0.13 && b < 0.3; if (central && (isCloth(c) || c === 2)) tor2.push(rgb(x, y)); else if (isCloth(c) && Math.abs(a - 0.5) > 0.2) tor.push(rgb(x, y)); }
    cloth.top = median(tor) || [60, 70, 90];
    tor2.length = 0; for (let k = 0; k < 144; k++) { const a = 0.38 + (k % 12) / 11 * 0.24, b = -0.02 + ((k / 12) | 0) / 11 * 0.3; const top = { x: sR.x + (sL.x - sR.x) * a, y: sR.y + (sL.y - sR.y) * a }, bot = { x: hR.x + (hL.x - hR.x) * a, y: hR.y + (hL.y - hR.y) * a }; const x = top.x + (bot.x - top.x) * b, y = top.y + (bot.y - top.y) * b; if (aAt(x, y) < 0.7) continue; const c = clsAt(x | 0, y | 0); if (isCloth(c)) tor2.push(rgb(x, y)); }
    const tl = lum(cloth.top), bright = tor2.filter(c => Math.abs(lum(c) - tl) > 70); const inner = bright.length >= 6 && bright.length > tor2.length * 0.1 ? median(bright) : null; if (inner && dist3(inner, cloth.top) > 70) cloth.inner = inner;
    const fore = (vis(13) && vis(15) ? fracSeg(P[13], P[15], 12, 2) : 0) + (vis(14) && vis(16) ? fracSeg(P[14], P[16], 12, 2) : 0);
    const upper = (vis(11) && vis(13) ? fracSeg(P[11], P[13], 12, 2) : 0) + (vis(12) && vis(14) ? fracSeg(P[12], P[14], 12, 2) : 0);
    cloth.sleeve = upper > 0.9 ? 'none' : fore > 0.9 ? 'short' : 'long';
    if (vis(25) && vis(26) && vis(23) && vis(24)) {
      const kL = P[25], kR = P[26], hipC = { x: (hL.x + hR.x) / 2, y: (hL.y + hR.y) / 2 };
      const thigh = [...sampleSeg(hL, kL, 10, isCloth), ...sampleSeg(hR, kR, 10, isCloth)];
      cloth.bottom = median(thigh) || cloth.top;
      const kneeMid = { x: (kL.x + kR.x) / 2, y: (kL.y + kR.y) / 2 }; const gap = aAt(kneeMid.x, kneeMid.y) < 0.5;
      const shinSkin = (vis(27) ? fracSeg(kL, P[27], 10, 2) : 0) + (vis(28) ? fracSeg(kR, P[28], 10, 2) : 0);
      let hem = 1; if (!gap) { for (let t = 0; t <= 1; t += 0.02) { const y = hipC.y + (((vis(27) ? P[27].y : kneeMid.y * 1.4)) - hipC.y) * t; if (aAt(hipC.x, y) < 0.5 || !isCloth(clsAt(hipC.x | 0, y | 0))) { hem = t; break; } } }
      cloth.bottomType = !gap ? 'skirt' : shinSkin > 0.9 ? 'shorts' : 'pants';
      if (cloth.bottomType === 'skirt') cloth.skirtLen = +Math.max(0.3, Math.min(1, hem)).toFixed(2);
      cloth.legs = shinSkin > 0.9 ? spec.skin : (median([...sampleSeg(kL, vis(27) ? P[27] : kL, 8, c => c !== 0), ...sampleSeg(kR, vis(28) ? P[28] : kR, 8, c => c !== 0)]) || cloth.bottom);
      if (vis(27) && vis(28)) { const sh = []; for (const i of [27, 28, 29, 30, 31, 32]) if (P[i]) for (let dx = -8; dx <= 8; dx += 4) for (let dy = -6; dy <= 10; dy += 4) { const x = P[i].x + dx, y = P[i].y + dy; if (aAt(x, y) > 0.6 && clsAt(x | 0, y | 0) !== 2) sh.push(rgb(x, y)); } cloth.shoe = median(sh); }
    }
  }
  cloth.top = cloth.top || [60, 70, 90]; cloth.bottom = cloth.bottom || cloth.top.map(v => Math.round(v * 0.6)); cloth.bottomType = cloth.bottomType || 'pants'; cloth.legs = cloth.legs || cloth.bottom; cloth.shoe = cloth.shoe || [40, 34, 30]; cloth.sleeve = cloth.sleeve || 'long';
  spec.cloth = cloth;
  // ---------- 體型 ----------
  if (vis(11) && vis(12) && norm) { const sw = Math.hypot(P[11].x - P[12].x, P[11].y - P[12].y) / norm.u / 2; spec.body = { shoulder: +Math.min(1.2, Math.max(0.85, sw / 1.85)).toFixed(2) }; }
  else spec.body = { shoulder: 1 };
  return spec;
}
