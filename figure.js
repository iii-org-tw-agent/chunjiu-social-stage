// 掃描結果 → 3D 人偶（正面＝照片本身，厚度＝人形膨脹＋臉部 478 點的真實深度）
import * as THREE from 'three';
const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

function boxBlur(src, w, h, r, out) { // 可分離方框模糊（積分）
  const tmp = new Float32Array(w * h); out = out || new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let acc = 0; const o = y * w; for (let x = -r; x <= r; x++) acc += src[o + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { tmp[o + x] = acc / (2 * r + 1); acc += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = acc / (2 * r + 1); acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
  return out;
}
function guided(I, p, w, h, r, eps) { // 引導濾波：讓人形邊緣貼齊照片的真實輪廓
  const n = w * h, Ip = new Float32Array(n), II = new Float32Array(n);
  for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
  const mI = boxBlur(I, w, h, r), mp = boxBlur(p, w, h, r), mIp = boxBlur(Ip, w, h, r), mII = boxBlur(II, w, h, r);
  const a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = mII[i] - mI[i] * mI[i], c = mIp[i] - mI[i] * mp[i]; a[i] = c / (v + eps); b[i] = mp[i] - a[i] * mI[i]; }
  const ma = boxBlur(a, w, h, r), mb = boxBlur(b, w, h, r), q = new Float32Array(n);
  for (let i = 0; i < n; i++) q[i] = ma[i] * I[i] + mb[i];
  return q;
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function analyze(s) {
  const { pc, W, H, alpha: aPose, prob, cw, ch } = s;
  const px = pc.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const P = (c, x, y) => { const X = Math.min(cw - 1.001, Math.max(0, x / 2 - 0.25)), Y = Math.min(ch - 1.001, Math.max(0, y / 2 - 0.25)); const xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, a = prob[c], i = yi * cw + xi; return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fy) + (a[i + cw] * (1 - fx) + a[i + cw + 1] * fx) * fy; };
  // 1. 人形 alpha：分割＋姿勢遮罩，再用照片做引導濾波
  const I = new Float32Array(W * H), a0 = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; I[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.55 + px[i * 4 + 2] * 0.15) / 255; a0[i] = Math.max(1 - P(0, x, y), aPose[i] * 0.97); }
  const g = guided(I, a0, W, H, Math.max(3, Math.round(W * 0.02)), 0.0015);
  const alpha = new Float32Array(W * H); for (let i = 0; i < W * H; i++) alpha[i] = sstep(0.38, 0.62, g[i]);
  // 2. 類別（半解析度 argmax）與代表色
  const cls = new Uint8Array(cw * ch); const acc = Array.from({ length: 6 }, () => [0, 0, 0, 0]);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const o = y * cw + x; let b = 0, bv = -1; for (let c = 0; c < 6; c++) if (prob[c][o] > bv) { bv = prob[c][o]; b = c; } const X = Math.min(W - 1, x * 2), Y = Math.min(H - 1, y * 2), i = Y * W + X; if (alpha[i] < 0.5) b = 0; cls[o] = b;
    if (b && bv > 0.6 && alpha[i] > 0.9) { const A = acc[b]; A[0] += px[i * 4]; A[1] += px[i * 4 + 1]; A[2] += px[i * 4 + 2]; A[3]++; } }
  const col = acc.map(A => A[3] ? [A[0] / A[3], A[1] / A[3], A[2] / A[3]] : null);
  if (!col[1]) col[1] = [40, 32, 28]; if (!col[3]) col[3] = col[2] || [220, 180, 150]; if (!col[2]) col[2] = col[3]; if (!col[4]) col[4] = [70, 70, 80]; if (!col[5]) col[5] = col[4];
  return { alpha, cls, col };
}

function makeTextures(s) {
  const { W, H, cw, ch, alpha, cls, col } = s; const px = s.pc.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const fd = { data: new Uint8ClampedArray(W * H * 4) };
  const lum = new Float32Array(W * H); for (let i = 0; i < W * H; i++) lum[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.55 + px[i * 4 + 2] * 0.15;
  const bl = boxBlur(lum, W, H, 2), amt = 0.55;
  // 邊緣去背景色：輪廓附近改用內側顏色，避免側面出現背景色的亮邊
  const wIn = new Float32Array(W * H), cr = new Float32Array(W * H), cg = new Float32Array(W * H), cb = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) { const w = alpha[i] > 0.97 ? 1 : 0; wIn[i] = w; cr[i] = px[i * 4] * w; cg[i] = px[i * 4 + 1] * w; cb[i] = px[i * 4 + 2] * w; }
  const rr = Math.max(3, Math.round(W * 0.012)), bw = boxBlur(wIn, W, H, rr), br = boxBlur(cr, W, H, rr), bgc = boxBlur(cg, W, H, rr), bb = boxBlur(cb, W, H, rr);
  const fc = col[4] || [60, 60, 60];
  for (let i = 0; i < W * H; i++) if (alpha[i] <= 0.97) { if (bw[i] > 0.02) { px[i * 4] = br[i] / bw[i]; px[i * 4 + 1] = bgc[i] / bw[i]; px[i * 4 + 2] = bb[i] / bw[i]; } else { px[i * 4] = fc[0]; px[i * 4 + 1] = fc[1]; px[i * 4 + 2] = fc[2]; } lum[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.55 + px[i * 4 + 2] * 0.15; }
  for (let i = 0; i < W * H; i++) { const dl = (lum[i] - bl[i]) * amt; fd.data[i * 4] = px[i * 4] + dl; fd.data[i * 4 + 1] = px[i * 4 + 1] + dl; fd.data[i * 4 + 2] = px[i * 4 + 2] + dl; fd.data[i * 4 + 3] = Math.round(alpha[i] * 255); }

  // 背面：頭髮區（頭部所在列的頭髮∪臉的寬度）→ 髮色；其他 → 同類別的模糊照片色
  const span = new Array(ch).fill(null); let hairBottom = 0, faceTop = ch;
  for (let y = 0; y < ch; y++) { let a = 1e9, b = -1, hn = 0; for (let x = 0; x < cw; x++) { const c = cls[y * cw + x]; if (c === 1 || c === 3) { a = Math.min(a, x); b = Math.max(b, x); } if (c === 1) hn++; if (c === 3) faceTop = Math.min(faceTop, y); } if (b >= 0) span[y] = [a, b]; if (hn > 2) hairBottom = y; }
  const blurs = {};
  for (const c of [2, 3, 4, 5]) { const ch4 = [0, 1, 2, 3].map(() => new Float32Array(cw * ch));
    const mc = col[c] || [128, 128, 128];
    for (let o = 0; o < cw * ch; o++) if (cls[o] === c) { const y = (o / cw | 0) * 2, x = (o % cw) * 2, i = Math.min(H - 1, y) * W + Math.min(W - 1, x); const dr = px[i * 4] - mc[0], dg = px[i * 4 + 1] - mc[1], db = px[i * 4 + 2] - mc[2], w = Math.exp(-(dr * dr + dg * dg + db * db) / 9000); ch4[0][o] = px[i * 4] * w; ch4[1][o] = px[i * 4 + 1] * w; ch4[2][o] = px[i * 4 + 2] * w; ch4[3][o] = w; }
    const r = Math.max(2, Math.round(cw * 0.05)); blurs[c] = ch4.map(a => boxBlur(boxBlur(a, cw, ch, r), cw, ch, r)); }
  const bd = { data: new Float32Array(cw * ch * 4) };
  const hc = col[1], pz = s.pose || []; const torsoY0 = pz[11] ? Math.min(pz[11].y, pz[12].y) : H * 0.2, torsoY1 = pz[23] ? Math.max(pz[23].y, pz[24].y) + H * 0.03 : H * 0.55;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const o = y * cw + x, i = Math.min(H - 1, y * 2) * W + Math.min(W - 1, x * 2); let r, g, b, c = cls[o];
    const sp = span[y]; const inHair = y <= hairBottom && sp && x >= sp[0] - 1 && x <= sp[1] + 1 && y >= faceTop - ch * 0.08;
    if (c === 2 && y * 2 > torsoY0 && y * 2 < torsoY1) c = 4;
    if (c === 1 || c === 3 || inHair) { const n = (Math.sin(x * 2.3 + Math.sin(y * 0.15) * 2) * 0.5 + 0.5) * 0.18 + 0.86; r = hc[0] * n; g = hc[1] * n; b = hc[2] * n; }
    else { const B = blurs[c] || blurs[4]; const w = B[3][o]; if (w > 0.01) { r = B[0][o] / w; g = B[1][o] / w; b = B[2][o] / w; } else { const cc = col[c] || col[4]; r = cc[0]; g = cc[1]; b = cc[2]; } }
    const k = 0.8; bd.data[o * 4] = r * k; bd.data[o * 4 + 1] = g * k; bd.data[o * 4 + 2] = b * k; bd.data[o * 4 + 3] = Math.round(alpha[i] * 255); }
  const backD = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) { const Y = Math.min(ch - 1.001, Math.max(0, y / 2 - 0.25)), yi = Y | 0, fy = Y - yi;
    for (let x = 0; x < W; x++) { const X = Math.min(cw - 1.001, Math.max(0, x / 2 - 0.25)), xi = X | 0, fx2 = X - xi, i = y * W + x, o = (yi * cw + xi) * 4, o2 = o + cw * 4;
      for (let k = 0; k < 3; k++) backD[i * 4 + k] = (bd.data[o + k] * (1 - fx2) + bd.data[o + 4 + k] * fx2) * (1 - fy) + (bd.data[o2 + k] * (1 - fx2) + bd.data[o2 + 4 + k] * fx2) * fy;
      backD[i * 4 + 3] = Math.round(alpha[i] * 255); } }
  return { front: fd.data, back: backD, hairBottom: hairBottom * 2 };
}

export function buildFigure(s, opt = {}) {
  const t0 = performance.now();
  const { W, H, face, pose, alpha } = s;
  const figH = opt.height || 1.65, cell = Math.max(3, Math.round(H / (opt.rows || 256)));
  const gw = Math.floor(W / cell) + 1, gh = Math.floor(H / cell) + 1, N = gw * gh;
  const aG = new Float32Array(N), m = new Uint8Array(N);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const v = alpha[Math.min(H - 1, y * cell) * W + Math.min(W - 1, x * cell)]; aG[y * gw + x] = v; m[y * gw + x] = v > 0.5 ? 1 : 0; }
  // 距離轉換（倒角近似歐氏距離）
  const d = new Float32Array(N); const BIG = 1e6;
  for (let i = 0; i < N; i++) d[i] = m[i] ? BIG : 0;
  const D1 = 1, D2 = Math.SQRT2;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = y * gw + x; if (!d[i]) continue; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + D1); else v = Math.min(v, D1); if (y > 0) { v = Math.min(v, d[i - gw] + D1); if (x > 0) v = Math.min(v, d[i - gw - 1] + D2); if (x < gw - 1) v = Math.min(v, d[i - gw + 1] + D2); } else v = Math.min(v, D1); d[i] = v; }
  for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) { const i = y * gw + x; if (!d[i]) continue; let v = d[i];
    if (x < gw - 1) v = Math.min(v, d[i + 1] + D1); else v = Math.min(v, D1); if (y < gh - 1) { v = Math.min(v, d[i + gw] + D1); if (x < gw - 1) v = Math.min(v, d[i + gw + 1] + D2); if (x > 0) v = Math.min(v, d[i + gw - 1] + D2); } else v = Math.min(v, D1); d[i] = v; }
  // 局部半徑（最大值濾波）→ 圓形截面
  const rw = Math.max(4, Math.round(gw * 0.09)), Rt = new Float32Array(N), R = new Float32Array(N);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let v = 0; for (let k = -rw; k <= rw; k++) { const xx = x + k; if (xx >= 0 && xx < gw) v = Math.max(v, d[y * gw + xx]); } Rt[y * gw + x] = v; }
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let v = 0; for (let k = -rw; k <= rw; k++) { const yy = y + k; if (yy >= 0 && yy < gh) v = Math.max(v, Rt[yy * gw + x]); } R[y * gw + x] = Math.max(1, v); }
  let z = new Float32Array(N);
  for (let i = 0; i < N; i++) if (m[i]) { const r = R[i], t = Math.min(1, d[i] / r); z[i] = r * (1 - (1 - t) * (1 - t)) * (0.8 + 0.2 * Math.sqrt(t)); }
  for (let pass = 0; pass < 2; pass++) { const zz = new Float32Array(N); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = y * gw + x; if (!m[i]) continue; let s2 = 0, c2 = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const j = yy * gw + xx; s2 += z[j]; c2++; } zz[i] = s2 / c2; } z = zz; }
  const zBack = z.slice();
  // 臉部：用 478 點的真實深度取代膨脹值
  if (face) {
    const F = new Float32Array(N), cov = new Float32Array(N);
    const poly = FACE_OVAL.map(k => [face[k].x / cell, face[k].y / cell]);
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9; for (const [x, y] of poly) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
    const inPoly = (x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const LX = new Float32Array(468), LY = new Float32Array(468), LZ = new Float32Array(468);
    for (let k = 0; k < 468; k++) { LX[k] = face[k].x / cell; LY[k] = face[k].y / cell; LZ[k] = -face[k].z / cell; }
    for (let y = Math.max(0, Math.floor(by0)); y <= Math.min(gh - 1, Math.ceil(by1)); y++) for (let x = Math.max(0, Math.floor(bx0)); x <= Math.min(gw - 1, Math.ceil(bx1)); x++) {
      if (!inPoly(x, y)) continue; let sw = 0, sz = 0;
      for (let k = 0; k < 468; k++) { const dx = x - LX[k], dy = y - LY[k], d2 = dx * dx + dy * dy, w = 1 / (d2 * d2 + 0.02); sw += w; sz += w * LZ[k]; }
      const i = y * gw + x; F[i] = sz / sw; cov[i] = 1;
    }
    let Fe = 0, Ze = 0, ne = 0;
    for (const k of FACE_OVAL) { const p = face[k]; const x = Math.round(p.x / cell), y = Math.round(p.y / cell); if (x < 0 || y < 0 || x >= gw || y >= gh) continue; Fe += -p.z / cell; Ze += z[y * gw + x]; ne++; }
    if (ne) { Fe /= ne; Ze /= ne;
      let wv = cov; for (let k = 0; k < 2; k++) wv = boxBlur(wv, gw, gh, 1);
      for (let i = 0; i < N; i++) if (cov[i] && m[i]) { const w = Math.min(1, wv[i] * 1.6), zf = Ze + (F[i] - Fe) * 0.95; z[i] = z[i] * (1 - w) + Math.max(zf, z[i] * 0.6) * w; } }
  }
  // 頂點與三角形（正面＋背面，在輪廓處相接）
  const S = opt.mpp || figH / H, zS = opt.depth || 1.0;
  // 輪廓吸附：外側頂點移到 alpha=0.5 的等值線上、z=0，正反兩面在輪廓密合
  const inside = i => aG[i] >= 0.5, use = new Uint8Array(N);
  for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) { const a = y * gw + x, q = [a, a + 1, a + gw, a + gw + 1]; if (q.some(inside)) q.forEach(i => use[i] = 1); }
  let footY = 1e9; for (let y = gh - 1; y >= 0 && footY === 1e9; y--) for (let x = 0; x < gw; x++) if (m[y * gw + x]) { footY = (H - Math.min(H, y * cell)) * S; break; }
  const idxMap = new Int32Array(N).fill(-1); const posF = [], posB = [], uv = [], vX = [], vY = [];
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = y * gw + x; if (!use[i]) continue;
    let X = Math.min(W, x * cell), Y = Math.min(H, y * cell), zf = z[i], zb = zBack[i];
    if (!inside(i)) { let sx = 0, sy = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const j = yy * gw + xx; if (!inside(j)) continue;
        const t = Math.min(1, Math.max(0, (0.5 - aG[i]) / Math.max(1e-4, aG[j] - aG[i]))); sx += X + (Math.min(W, xx * cell) - X) * t; sy += Y + (Math.min(H, yy * cell) - Y) * t; n++; }
      if (n) { X = sx / n; Y = sy / n; } zf = 0; zb = 0; }
    idxMap[i] = posF.length / 3; posF.push((X - W / 2) * S, (H - Y) * S - footY, zf * cell * S * zS); posB.push((X - W / 2) * S, (H - Y) * S - footY, -zb * cell * S * zS * 0.9); uv.push(X / W, 1 - Y / H); vX.push(X); vY.push(Y); }
  const nv = posF.length / 3;
  const idxF = [], idxB = [];
  for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) { const q0 = y * gw + x; if (![q0, q0 + 1, q0 + gw, q0 + gw + 1].some(inside)) continue; const a = idxMap[q0], b = idxMap[q0 + 1], c = idxMap[q0 + gw], dd = idxMap[q0 + gw + 1]; if (a < 0 || b < 0 || c < 0 || dd < 0) continue; idxF.push(a, c, b, b, c, dd); idxB.push(a, b, c, b, dd, c); }
  const mk = (pos, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  const tex = makeTextures(s);
  const toTex = d => { const f = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) f.set(d.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    const t = new THREE.DataTexture(f, W, H, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const half = d => { const w2 = W >> 1, h2 = H >> 1, o = new Uint8ClampedArray(w2 * h2 * 4); for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { const i = ((y * 2) * W + x * 2) * 4, j = (y * w2 + x) * 4; for (let k = 0; k < 4; k++) o[j + k] = (d[i + k] + d[i + 4 + k] + d[i + W * 4 + k] + d[i + W * 4 + 4 + k]) >> 2; } return { d: o, w: w2, h: h2 }; };
  const toTexD = ({ d, w, h }) => { const f = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) f.set(d.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    const t = new THREE.DataTexture(f, w, h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const tf = opt.halfTex ? toTexD(half(tex.front)) : toTex(tex.front), tb = opt.halfTex ? toTexD(half(tex.back)) : toTex(tex.back);
  const mat = (map, back) => new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.5, color: 0xffffff, polygonOffset: !!back, polygonOffsetFactor: back ? 1 : 0, polygonOffsetUnits: back ? 2 : 0 });
  const group = new THREE.Group();
  const rig = makeRig(s, S, footY, vX, vY);
  const geoF = mk(posF, idxF), geoB = mk(posB, idxB);
  let fm, bm;
  if (rig) {
    for (const g of [geoF, geoB]) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(rig.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(rig.sw, 4)); }
    fm = new THREE.SkinnedMesh(geoF, mat(tf)); bm = new THREE.SkinnedMesh(geoB, mat(tb, true));
    group.add(rig.root, fm, bm); group.updateMatrixWorld(true); fm.bind(rig.skeleton); bm.bind(rig.skeleton);
    fm.frustumCulled = bm.frustumCulled = false;
  } else { fm = new THREE.Mesh(geoF, mat(tf)); bm = new THREE.Mesh(geoB, mat(tb, true)); group.add(fm, bm); }
  fm.castShadow = bm.castShadow = true;
  const hipY = rig ? rig.hipY : figH * 0.5;
  group.userData = { height: (H * S) - footY, hip: hipY, legs: !!(rig && rig.legs), arms: !!(rig && rig.arms), width: W * S, ms: performance.now() - t0, verts: nv * 2, col: s.col,
    anim: rig ? rig.anim : () => {} };
  return group;
}

// ---------- 自動綁骨架：用照片的 33 個人體關節點 ----------
function makeRig(s, S, footY, vX, vY) {
  const P = s.pose, W = s.W, H = s.H; if (!P || P.length < 33) return null;
  const vis = i => (P[i].v ?? 1) > 0.5 && P[i].y < H * 1.02 && P[i].y > -H * 0.02;
  const loc = p => new THREE.Vector3((p.x - W / 2) * S, (H - p.y) * S - footY, 0);
  const midp = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  if (!vis(11) || !vis(12)) return null;
  const legs = [23, 24, 25, 26, 27, 28].every(vis);
  const sh = midp(P[11], P[12]), hp = vis(23) && vis(24) ? midp(P[23], P[24]) : { x: sh.x, y: Math.min(H, sh.y + (H - sh.y) * 0.9) };
  const shW = Math.hypot(P[11].x - P[12].x, P[11].y - P[12].y);
  const side = (w, s0) => (P[w].x - sh.x) * (P[s0].x - sh.x);
  const crossed = side(15, 11) < 0 || side(16, 12) < 0 || (Math.hypot(P[15].x - P[16].x, P[15].y - P[16].y) < shW * 0.55 && P[15].y < hp.y);
  const arms = [13, 14, 15, 16].every(vis) && !crossed;
  // 骨頭：0 root(骨盆) 1 胸 2 頸 3-5 左臂 6-8 右臂 9-11 左腿 12-14 右腿
  const J = { hip: hp, chest: sh, mid: midp(hp, sh), neck: { x: sh.x, y: sh.y - (sh.y - P[0].y) * 0.35 }, head: P[0],
    sL: P[11], eL: P[13], wL: P[15], sR: P[12], eR: P[14], wR: P[16], hL: P[23], kL: P[25], aL: P[27], tL: P[31], hR: P[24], kR: P[26], aR: P[28], tR: P[32] };
  const defs = [[null, 'hip'], [0, 'chest'], [1, 'neck'], [1, 'sL'], [3, 'eL'], [4, 'wL'], [1, 'sR'], [6, 'eR'], [7, 'wR'], [0, 'hL'], [9, 'kL'], [10, 'aL'], [0, 'hR'], [12, 'kR'], [13, 'aR']];
  const bones = defs.map(() => new THREE.Bone()), wpos = defs.map(([, j]) => loc(J[j]));
  defs.forEach(([par, ], i) => { const b = bones[i]; if (par === null) b.position.copy(wpos[i]); else { b.position.copy(wpos[i]).sub(wpos[par]); bones[par].add(b); } });
  bones[0].updateMatrixWorld(true); const skeleton = new THREE.Skeleton(bones);
  // 權重：頂點到各骨段的距離（照片座標）
  const seg = [[0, 'hip', 'mid', shW * 0.55], [1, 'mid', 'chest', shW * 0.55], [2, 'neck', 'head', shW * 0.5], [3, 'sL', 'eL', shW * 0.2], [4, 'eL', 'wL', shW * 0.17], [5, 'wL', 'wL', shW * 0.16], [6, 'sR', 'eR', shW * 0.2], [7, 'eR', 'wR', shW * 0.17], [8, 'wR', 'wR', shW * 0.16]];
  if (legs) seg.push([9, 'hL', 'kL', shW * 0.24], [10, 'kL', 'aL', shW * 0.2], [11, 'aL', 'tL', shW * 0.18], [12, 'hR', 'kR', shW * 0.24], [13, 'kR', 'aR', shW * 0.2], [14, 'aR', 'tR', shW * 0.18]);
  const dseg = (x, y, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy; let t = l2 ? ((x - a.x) * dx + (y - a.y) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - a.x - dx * t, y - a.y - dy * t); };
  const n = vX.length, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), crotch = hp.y + shW * 0.12;
  for (let v = 0; v < n; v++) {
    const x = vX[v], y = vY[v], ws = [];
    for (const [bi, a, b, r] of seg) {
      let d = dseg(x, y, J[a], J[b]);
      if (bi >= 9 && y < hp.y - shW * 0.05) d += (hp.y - y) * 3;              // 腰以上不受腿影響
      if (bi === 0 && legs && y > crotch) d += (y - crotch) * 2.5;          // 胯下以下屬於腿
      if (!arms && bi >= 3 && bi <= 8) continue;                           // 手不動時併入軀幹
      ws.push([bi, Math.exp(-(d / r) * (d / r))]);
    }
    if (y < J.neck.y) ws.push([2, 1.5]);
    ws.sort((p, q) => q[1] - p[1]); const top = ws.slice(0, 4); let sum = top.reduce((a, b) => a + b[1], 0);
    if (sum < 1e-6) { top.length = 0; top.push([0, 1]); sum = 1; }
    for (let k = 0; k < 4; k++) { si[v * 4 + k] = top[k] ? top[k][0] : 0; sw[v * 4 + k] = top[k] ? top[k][1] / sum : 0; }
  }
  const hipY = wpos[0].y;
  // 動作：stand / walk(phase) / sit(k: 0~1)
  const B = bones;
  function anim(mode, a = 0, b = null) {
    for (const b of B) b.rotation.set(0, 0, 0);
    B[0].position.y = hipY; B[0].rotation.set(0, 0, 0);
    if (mode === 'walk') {
      const sL = Math.sin(a), sR = Math.sin(a + Math.PI);
      if (legs) { B[9].rotation.x = -0.42 * sL; B[12].rotation.x = -0.42 * sR; B[10].rotation.x = Math.max(0, Math.cos(a)) * 0.65; B[13].rotation.x = Math.max(0, Math.cos(a + Math.PI)) * 0.65; B[11].rotation.x = -0.15 * sL; B[14].rotation.x = -0.15 * sR;
        B[0].position.y = hipY + Math.abs(Math.cos(a)) * 0.025; B[0].rotation.y = 0.06 * sL; B[1].rotation.y = -0.09 * sL; }
      if (arms) { B[3].rotation.x = 0.32 * sL; B[6].rotation.x = 0.32 * sR; B[4].rotation.x = -0.18 - 0.12 * Math.max(0, -sL); B[7].rotation.x = -0.18 - 0.12 * Math.max(0, -sR); }
    } else if (mode === 'sit') {
      if (legs) { B[9].rotation.x = B[12].rotation.x = -1.5 * a; B[10].rotation.x = B[13].rotation.x = 1.5 * a; B[1].rotation.x = -0.05 * a; }
      if (arms) { B[3].rotation.x = B[6].rotation.x = -0.45 * a; B[4].rotation.x = B[7].rotation.x = -1.0 * a; }
      if (b != null) { B[2].rotation.x = 0.07 * Math.sin(b * 5.5) - 0.03; B[2].rotation.z = 0.05 * Math.sin(b * 2.1); B[1].rotation.x += 0.04 * Math.sin(b * 2.7); }
    } else if (mode === 'dance') {
      const s1 = Math.sin(a), s2 = Math.sin(a * 2);
      B[0].position.y = hipY + Math.abs(s1) * 0.035; B[0].rotation.z = 0.1 * s1; B[1].rotation.z = -0.16 * s1; B[2].rotation.z = 0.08 * s1;
      if (legs) { B[9].rotation.x = -Math.max(0, s1) * 0.35; B[10].rotation.x = Math.max(0, s1) * 0.6; B[12].rotation.x = -Math.max(0, -s1) * 0.35; B[13].rotation.x = Math.max(0, -s1) * 0.6; }
      if (arms) { B[3].rotation.z = 1.1 + 0.45 * s2; B[6].rotation.z = -1.1 + 0.45 * s2; B[4].rotation.z = 0.5; B[7].rotation.z = -0.5; }
    } else if (mode === 'wave') {
      if (arms) { B[6].rotation.z = -2.6; B[7].rotation.z = -0.4 + 0.45 * Math.sin(a * 7); } else { B[2].rotation.x = 0.1 * Math.sin(a * 5); }
    }
  }
  return { root: bones[0], skeleton, si, sw, legs, arms, hipY, anim };
}
