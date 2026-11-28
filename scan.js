// 照片 → 人物分析：全在瀏覽器裡跑（MediaPipe），不上傳任何資料
const MPV = '0.10.21';
export const CFG = {
  mp: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MPV}/vision_bundle.mjs`,
  wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MPV}/wasm`,
  pose: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
  face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  seg: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite'
};

let models = null;
export async function loadModels(onStep = () => {}, forceCPU = false) {
  if (models) return models;
  const mp = await import(CFG.mp);
  const fs = await mp.FilesetResolver.forVisionTasks(CFG.wasm);
  const make = async delegate => {
    onStep('載入人體偵測模型');
    const pose = await mp.PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: CFG.pose, delegate }, runningMode: 'IMAGE', numPoses: 1, outputSegmentationMasks: true });
    onStep('載入臉部 478 點模型');
    const face = await mp.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: CFG.face, delegate }, runningMode: 'IMAGE', numFaces: 1 });
    onStep('載入頭髮與衣服分割模型');
    const seg = await mp.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: CFG.seg, delegate }, runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true });
    return { pose, face, seg, delegate };
  };
  if (!forceCPU) { try { models = await make('GPU'); return models; } catch (e) { console.warn('GPU delegate failed, using CPU', e); } }
  models = await make('CPU');
  return models;
}

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ctx2 = c => c.getContext('2d', { willReadFrequently: true });

// classes of selfie_multiclass: 0 背景 1 頭髮 2 身體皮膚 3 臉部皮膚 4 衣服 5 其他（配件）
export async function scanPhoto(source, onStep = () => {}) {
  const t0 = performance.now(); const T = {};
  const m = await loadModels(onStep);
  T.models = performance.now() - t0;
  // 1. 縮到長邊 1600
  const iw = source.naturalWidth || source.videoWidth || source.width, ih = source.naturalHeight || source.videoHeight || source.height;
  const k0 = Math.min(1, 1600 / Math.max(iw, ih));
  const sw = Math.round(iw * k0), sh = Math.round(ih * k0);
  const src = cv(sw, sh); ctx2(src).drawImage(source, 0, 0, sw, sh);
  // 2. 人體偵測（姿勢＋人形遮罩）
  onStep('找出人物與姿勢'); let t = performance.now();
  const pr = m.pose.detect(src);
  if (!pr.landmarks || !pr.landmarks.length) throw new Error('照片裡找不到人，請站在畫面中央、全身或半身入鏡');
  const L = pr.landmarks[0].map(p => ({ x: p.x * sw, y: p.y * sh, v: p.visibility ?? 1 }));
  const pm = pr.segmentationMasks[0]; const pmW = pm.width, pmH = pm.height; const pmA = pm.getAsFloat32Array().slice(); pm.close && pm.close();
  T.pose = performance.now() - t;
  // 3. 人物外框
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let y = 0; y < pmH; y += 2) for (let x = 0; x < pmW; x += 2) if (pmA[y * pmW + x] > 0.5) { const X = x / pmW * sw, Y = y / pmH * sh; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
  for (const p of L) if (p.v > 0.5) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const bh0 = y1 - y0, bw0 = x1 - x0;
  x0 = Math.max(0, x0 - bw0 * 0.1); x1 = Math.min(sw, x1 + bw0 * 0.1); y0 = Math.max(0, y0 - bh0 * 0.04); y1 = Math.min(sh, y1 + bh0 * 0.015);
  const bw = x1 - x0, bh = y1 - y0;
  // 4. 人物裁切畫布（高 1024–1536）
  const H = Math.round(Math.min(1536, Math.max(1024, bh))), sc = H / bh, W = Math.round(Math.min(1400, bw * sc));
  const pc = cv(W, H); const pcx = ctx2(pc); pcx.imageSmoothingQuality = 'high'; pcx.drawImage(src, x0, y0, bw, bh, 0, 0, W, H);
  const toPc = (X, Y) => [(X - x0) * sc, (Y - y0) * sc];
  // 5. 人形 alpha（姿勢遮罩雙線性取樣）
  const alpha = new Float32Array(W * H);
  for (let y = 0; y < H; y++) { const Y = (y / sc + y0) / sh * pmH - 0.5; const yi = Math.max(0, Math.min(pmH - 2, Math.floor(Y))), fy = Math.min(1, Math.max(0, Y - yi));
    for (let x = 0; x < W; x++) { const X = (x / sc + x0) / sw * pmW - 0.5; const xi = Math.max(0, Math.min(pmW - 2, Math.floor(X))), fx = Math.min(1, Math.max(0, X - xi)); const i = yi * pmW + xi;
      alpha[y * W + x] = (pmA[i] * (1 - fx) + pmA[i + 1] * fx) * (1 - fy) + (pmA[i + pmW] * (1 - fx) + pmA[i + pmW + 1] * fx) * fy; } }
  // 6. 多類別分割（直向重疊切塊）
  onStep('分析頭髮、皮膚與衣服'); t = performance.now();
  const cw = Math.round(W / 2), ch = Math.round(H / 2);
  const prob = Array.from({ length: 6 }, () => new Float32Array(cw * ch)), wsum = new Float32Array(cw * ch);
  const S = Math.min(W, H), n = S >= H ? 1 : Math.ceil((H - S) / (S * 0.55)) + 1;
  const tile = cv(256, 256), tx = ctx2(tile);
  for (let i = 0; i < n; i++) {
    const ty = n === 1 ? 0 : Math.round((H - S) * i / (n - 1));
    const sx0 = Math.round((W - S) / 2);
    tx.fillStyle = '#808080'; tx.fillRect(0, 0, 256, 256); tx.drawImage(pc, sx0, ty, S, S, 0, 0, 256, 256);
    const r = m.seg.segment(tile); const masks = r.confidenceMasks.map(mm => mm.getAsFloat32Array().slice()); r.confidenceMasks.forEach(mm => mm.close && mm.close());
    for (let y = 0; y < ch; y++) { const Y = y * 2 - ty; if (Y < 0 || Y >= S) continue; const v = Y / S, wy = 0.15 + 0.85 * (1 - Math.abs(2 * v - 1)); const my = Math.min(255, Math.floor(v * 256));
      for (let x = 0; x < cw; x++) { const X = x * 2 - sx0; if (X < 0 || X >= S) continue; const mx = Math.min(255, Math.floor(X / S * 256)), j = my * 256 + mx, o = y * cw + x;
        for (let c = 0; c < 6; c++) prob[c][o] += masks[c][j] * wy; wsum[o] += wy; } }
  }
  for (let o = 0; o < cw * ch; o++) { const w = wsum[o] || 1; for (let c = 0; c < 6; c++) prob[c][o] /= w; }
  T.seg = performance.now() - t;
  // 7. 臉部 478 點（從頭部裁切）
  onStep('建立臉部 478 點'); t = performance.now();
  let face = null;
  const head = [0, 2, 5, 7, 8, 9, 10].map(i => L[i]);
  const hcx = head.reduce((s, p) => s + p.x, 0) / head.length, hcy = head.reduce((s, p) => s + p.y, 0) / head.length;
  const earD = Math.hypot(L[7].x - L[8].x, L[7].y - L[8].y), eyeD = Math.hypot(L[2].x - L[5].x, L[2].y - L[5].y);
  for (const f of [2.6, 3.6, 1.9]) {
    const size = Math.max(earD * f, eyeD * f * 2.1, 48);
    const hx0 = hcx - size / 2, hy0 = hcy - size * 0.55;
    const hc = cv(512, 512); const hx = ctx2(hc); hx.fillStyle = '#808080'; hx.fillRect(0, 0, 512, 512); hx.drawImage(src, hx0, hy0, size, size, 0, 0, 512, 512);
    const fr = m.face.detect(hc);
    if (fr.faceLandmarks && fr.faceLandmarks.length) {
      face = fr.faceLandmarks[0].map(p => { const [X, Y] = toPc(hx0 + p.x * size, hy0 + p.y * size); return { x: X, y: Y, z: p.z * size * sc }; });
      break;
    }
  }
  T.face = performance.now() - t;
  const pose = L.map(p => { const [X, Y] = toPc(p.x, p.y); return { x: X, y: Y, v: p.v }; });
  T.total = performance.now() - t0;
  return { pc, W, H, alpha, prob, cw, ch, face, pose, T, delegate: m.delegate };
}
