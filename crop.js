// 大頭照裁切：人像去背後放進圓框，可拖曳、縮放，確認後輸出小張 JPEG
const $ = s => document.querySelector(s);
export function cropFace(pc, alpha, W, H, face) {
  // 去背：人物以外換成柔和底色
  const src = document.createElement('canvas'); src.width = W; src.height = H; const sx = src.getContext('2d'); sx.drawImage(pc, 0, 0);
  if (alpha) { const id = sx.getImageData(0, 0, W, H), d = id.data, bg = [255, 236, 204]; for (let i = 0; i < W * H; i++) { const a = Math.min(1, Math.max(0, alpha[i])); d[i * 4] = d[i * 4] * a + bg[0] * (1 - a); d[i * 4 + 1] = d[i * 4 + 1] * a + bg[1] * (1 - a); d[i * 4 + 2] = d[i * 4 + 2] * a + bg[2] * (1 - a); } sx.putImageData(id, 0, 0); }
  // 起始位置：臉的中心與大小
  let cx = W / 2, cy = H * 0.3, fw = W * 0.4;
  if (face && face[234] && face[454]) { cx = (face[234].x + face[454].x) / 2; cy = (face[10].y + face[152].y) / 2; fw = Math.hypot(face[234].x - face[454].x, face[234].y - face[454].y); }
  const dlg = $('#crop'), cv = $('#cropCv'), g = cv.getContext('2d'), N = cv.width, zr = $('#cropZoom');
  const s0 = N / (fw * 2.1); let s = s0, ox = cx, oy = cy - fw * 0.08; // s：畫面像素／照片像素；ox,oy：圓心對到的照片座標
  const draw = () => { g.fillStyle = '#ffecd0'; g.fillRect(0, 0, N, N); g.drawImage(src, N / 2 - ox * s, N / 2 - oy * s, W * s, H * s); };
  const clamp = () => { s = Math.min(s0 * 3, Math.max(s0 * 0.4, s)); ox = Math.min(W, Math.max(0, ox)); oy = Math.min(H, Math.max(0, oy)); zr.value = Math.round(Math.log(s / s0) / Math.log(3) * 100); };
  const ptr = new Map(); let pd = 0, ps = 1;
  const k = () => N / cv.getBoundingClientRect().width;
  const down = e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pd = Math.hypot(a[0] - b[0], a[1] - b[1]); ps = s; } };
  const move = e => { const p = ptr.get(e.pointerId); if (!p) return; if (ptr.size === 1) { ox -= (e.clientX - p[0]) * k() / s; oy -= (e.clientY - p[1]) * k() / s; } ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 2) { const [a, b] = [...ptr.values()]; s = ps * Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(1, pd); } clamp(); draw(); };
  const up = e => { ptr.delete(e.pointerId); };
  const wheel = e => { e.preventDefault(); s *= Math.exp(-e.deltaY * 0.0015); clamp(); draw(); };
  const slide = () => { s = s0 * Math.pow(3, zr.value / 100); draw(); };
  const key = e => { const st = 8 / s; if (e.key === 'ArrowLeft') ox += st; else if (e.key === 'ArrowRight') ox -= st; else if (e.key === 'ArrowUp') oy += st; else if (e.key === 'ArrowDown') oy -= st; else return; e.preventDefault(); clamp(); draw(); };
  clamp(); draw(); dlg.hidden = false; $('#cropOk').focus();
  return new Promise(res => {
    const done = v => { dlg.hidden = true; cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); cv.removeEventListener('wheel', wheel); cv.removeEventListener('keydown', key); zr.removeEventListener('input', slide); $('#cropOk').onclick = $('#cropNo').onclick = null; res(v); };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('wheel', wheel, { passive: false }); cv.addEventListener('keydown', key); zr.addEventListener('input', slide);
    $('#cropOk').onclick = () => { const o = document.createElement('canvas'); o.width = o.height = 128; const og = o.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(cv, 0, 0, 128, 128); done(o.toDataURL('image/jpeg', 0.82)); };
    $('#cropNo').onclick = () => done(null);
  });
}
