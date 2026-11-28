import * as THREE from 'three';
export const $ = s => document.querySelector(s);
let eventTitle = '2027 春酒', ledSub = '歡迎蒞臨';
export let clothMesh = null;
// ---------- 會場配置 ----------
const COLS = [-8.4, -3.6, 3.6, 8.4], ROWS = [-6.6, -1.2, 4.2], TABLES = [];
ROWS.forEach(z => COLS.forEach(x => TABLES.push({ x, z })));
const SEATS = 10, CHAIR_R = 1.42, SPAWN = new THREE.Vector3(0, 0, 13.4);
const seatPos = (t, s) => { const T = TABLES[t], a = s / SEATS * Math.PI * 2 + Math.PI / SEATS; return { x: T.x + Math.sin(a) * CHAIR_R, z: T.z + Math.cos(a) * CHAIR_R, ry: Math.atan2(-Math.sin(a), -Math.cos(a)) }; };

// ---------- renderer ----------
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x160504); scene.fog = new THREE.Fog(0x160504, 28, 62);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.05, 140);
scene.add(new THREE.HemisphereLight(0xffe6c2, 0x3b1410, 1.0));
const key = new THREE.DirectionalLight(0xffe0b0, 1.7); key.position.set(-9, 17, 11); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -16, right: 16, top: 18, bottom: -18, near: 1, far: 60 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; scene.add(key);
for (const x of [-5, 5]) { const sp = new THREE.SpotLight(0xffd59a, 60, 30, 0.42, 0.6, 1.4); sp.position.set(x, 6.6, -6); sp.target.position.set(0, 2.5, -15); scene.add(sp, sp.target); }
for (const [x, z] of [[-6, -4], [6, -4], [-6, 4], [6, 4]]) { const pl = new THREE.PointLight(0xffc77a, 14, 14, 1.6); pl.position.set(x, 5.4, z); scene.add(pl); }

function ctex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...o });
const GOLD = std(0xd6a64f, { metalness: 0.85, roughness: 0.35 });
const SERIF = '"Noto Serif TC","Songti TC","PMingLiU",serif';

// ---------- 宴會廳 ----------
{
  const carpet = ctex(256, 256, (g, w, h) => { g.fillStyle = '#5c1512'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(214,166,79,.45)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w, h / 2); g.lineTo(w / 2, h); g.lineTo(0, h / 2); g.closePath(); g.stroke(); g.fillStyle = 'rgba(214,166,79,.35)'; g.beginPath(); g.arc(w / 2, h / 2, 18, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.15)'; for (let i = 0; i < 400; i++) g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }, [10, 11]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 38), std(0xffffff, { map: carpet, roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const runner = ctex(64, 512, (g, w, h) => { g.fillStyle = '#b01f1c'; g.fillRect(0, 0, w, h); g.fillStyle = '#e1b45e'; g.fillRect(0, 0, 5, h); g.fillRect(w - 5, 0, 5, h); g.fillStyle = 'rgba(255,220,150,.18)'; for (let y = 0; y < h; y += 32) g.fillRect(12, y, w - 24, 2); }, [1, 4]);
  const aisle = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 27), std(0xffffff, { map: runner, roughness: 0.9 })); aisle.rotation.x = -Math.PI / 2; aisle.position.set(0, 0.012, 1.5); aisle.receiveShadow = true; scene.add(aisle);
  const damask = ctex(256, 256, (g, w, h) => { g.fillStyle = '#3d0f0c'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(214,166,79,.22)'; g.lineWidth = 2; for (let i = 0; i < 2; i++) { g.beginPath(); g.ellipse(w * (i ? 0 : 0.5), h * (i ? 0 : 0.5), 46, 70, 0, 0, 7); g.stroke(); g.beginPath(); g.ellipse(w * (i ? 1 : 0.5), h * (i ? 1 : 0.5), 20, 34, 0, 0, 7); g.stroke(); } }, [8, 2]);
  const wallM = std(0xffffff, { map: damask, roughness: 0.9 });
  for (const [x, z, ry, w] of [[0, -17, 0, 34], [0, 19, Math.PI, 34], [-17, 1, Math.PI / 2, 38], [17, 1, -Math.PI / 2, 38]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 8), wallM); m.position.set(x, 4, z); m.rotation.y = ry; scene.add(m); const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.08), GOLD); trim.position.set(x, 1.1, z); trim.rotation.y = ry; scene.add(trim); }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(34, 38), std(0x1e0806)); ceil.rotation.x = Math.PI / 2; ceil.position.y = 8; scene.add(ceil);
  // 舞台
  const stage = new THREE.Mesh(new THREE.BoxGeometry(15, 0.8, 4.2), std(0x6e1714)); stage.position.set(0, 0.4, -14.6); stage.receiveShadow = stage.castShadow = true; scene.add(stage);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(15.1, 0.1, 0.1), GOLD); lip.position.set(0, 0.8, -12.48); scene.add(lip);
  for (const x of [-7.8, 7.8]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 7, 16), std(0x9b1d18, { roughness: 0.5 })); p.position.set(x, 3.5, -13); p.castShadow = true; scene.add(p); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.3, 16), GOLD); cap.position.set(x, 6.9, -13); scene.add(cap); }
}
// 舞台大螢幕
const ledCanvas = document.createElement('canvas'); ledCanvas.width = 1600; ledCanvas.height = 600;
const ledTex = new THREE.CanvasTexture(ledCanvas); ledTex.colorSpace = THREE.SRGBColorSpace;

function drawLed() {
  const g = ledCanvas.getContext('2d'), w = 1600, h = 600;
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#b3201b'); gr.addColorStop(1, '#5d0d0b'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e8c27a'; g.lineWidth = 10; g.strokeRect(24, 24, w - 48, h - 48); g.lineWidth = 3; g.strokeRect(46, 46, w - 92, h - 92);
  g.fillStyle = 'rgba(255,215,140,.10)'; for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 30 + Math.random() * 80, 0, 7); g.fill(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe2a0'; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 18;
  g.font = `900 190px ${SERIF}`; g.fillText(eventTitle, w / 2, h * 0.44);
  g.font = `600 70px ${SERIF}`; g.fillStyle = '#fff4dc'; g.fillText(ledSub, w / 2, h * 0.78); g.shadowBlur = 0;
  ledTex.needsUpdate = true;
}
const led = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 4.7), new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false }));
led.position.set(0, 3.7, -16.85); scene.add(led);
{ const fr = new THREE.Mesh(new THREE.BoxGeometry(12.9, 5.1, 0.2), GOLD); fr.position.set(0, 3.7, -16.98); scene.add(fr); }
// 入口拱門
{
  const red = std(0xa31d18, { roughness: 0.5 });
  for (const x of [-2.1, 2.1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4, 0.5), red); p.position.set(x, 2, 15.2); p.castShadow = true; scene.add(p); const b = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.62), GOLD); b.position.set(x, 0.1, 15.2); scene.add(b); }
  const sign = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.9, 0.3), [red, red, red, red, new THREE.MeshBasicMaterial({ map: ctex(1024, 170, (g, w, h) => { g.fillStyle = '#a31d18'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8c27a'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#ffe2a0'; g.font = `900 110px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('歡 迎 入 席', w / 2, h / 2 + 6); }), toneMapped: false }), red]);
  sign.position.set(0, 4.3, 15.2); sign.rotation.y = Math.PI; scene.add(sign);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.MeshBasicMaterial({ color: 0xffcf7a, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.02, SPAWN.z); scene.add(glow);
}
// 圓桌、椅套、桌號
{
  const n = TABLES.length;
  const cloth = clothMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.98, 1.06, 0.76, 40), std(0xf6f0e4, { roughness: 0.85 }), n);
  const runnerM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.62, 0.62, 0.012, 40), std(0xb3201b), n);
  const vase = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.11, 0.32, 16), GOLD, n);
  const flower = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 2), std(0xd9364a, { roughness: 0.6, emissive: 0x3a0508 }), n);
  const m = new THREE.Matrix4();
  TABLES.forEach((T, i) => { m.makeTranslation(T.x, 0.38, T.z); cloth.setMatrixAt(i, m); m.makeTranslation(T.x, 0.766, T.z); runnerM.setMatrixAt(i, m); m.makeTranslation(T.x, 0.92, T.z); vase.setMatrixAt(i, m); m.makeTranslation(T.x, 1.17, T.z); flower.setMatrixAt(i, m); });
  cloth.castShadow = cloth.receiveShadow = true; flower.castShadow = true; scene.add(cloth, runnerM, vase, flower);
  const cover = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.48, 0.46), std(0xf3ede2, { roughness: 0.9 }), n * SEATS);
  const back = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.62, 0.09), std(0xf3ede2, { roughness: 0.9 }), n * SEATS);
  const sash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.48, 0.12, 0.11), std(0xb3201b, { roughness: 0.6 }), n * SEATS);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), off = new THREE.Vector3();
  let k = 0;
  TABLES.forEach((T, t) => { for (let s = 0; s < SEATS; s++) { const S = seatPos(t, s); e.set(0, S.ry, 0); q.setFromEuler(e);
    p.set(S.x, 0.24, S.z); m.compose(p, q, one); cover.setMatrixAt(k, m);
    off.set(0, 0, -0.2).applyQuaternion(q); p.set(S.x + off.x, 0.79, S.z + off.z); m.compose(p, q, one); back.setMatrixAt(k, m);
    p.set(S.x + off.x, 0.86, S.z + off.z); m.compose(p, q, one); sash.setMatrixAt(k, m); k++; } });
  for (const im of [cover, back, sash]) { im.castShadow = im.receiveShadow = true; scene.add(im); }
  TABLES.forEach((T, i) => { const sp = T.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctex(256, 128, (g, w, h) => { g.fillStyle = 'rgba(42,12,10,.9)'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 26); g.fill(); g.strokeStyle = '#e8c27a'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#ffe2a0'; g.font = `900 70px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`第 ${i + 1} 桌`, w / 2, h / 2 + 4); }), toneMapped: false, depthWrite: false })); sp.scale.set(0.8, 0.4, 1); sp.position.set(T.x, 2.05, T.z); scene.add(sp); });
}
// 燈籠與水晶燈
{
  const pts = []; for (let z = -11; z <= 12; z += 3.4) for (const x of [-1.9, 1.9, -6, 6, -11, 11]) pts.push([x, z]);
  const lan = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 20, 14), std(0xd42a1f, { emissive: 0xa0160c, emissiveIntensity: 1.6, roughness: 0.5 }), pts.length);
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.07, 12), GOLD, pts.length * 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 0.82, 1), p = new THREE.Vector3();
  pts.forEach(([x, z], i) => { const y = 6.0 + Math.sin(x * 3 + z) * 0.25; p.set(x, y, z); m.compose(p, q, sc); lan.setMatrixAt(i, m); m.makeTranslation(x, y + 0.29, z); caps.setMatrixAt(i * 2, m); m.makeTranslation(x, y - 0.29, z); caps.setMatrixAt(i * 2 + 1, m); });
  scene.add(lan, caps);
  for (const [x, z] of [[-6, -4], [6, -4], [-6, 4], [6, 4], [0, 0], [0, 9]]) { const g = new THREE.Group(); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = 0.55 + (i % 2) * 0.25; const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), new THREE.MeshBasicMaterial({ color: 0xfff1d0, toneMapped: false })); c.position.set(Math.cos(a) * r, -(i % 3) * 0.18, Math.sin(a) * r); g.add(c); } const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.03, 8, 40), GOLD); ring.rotation.x = Math.PI / 2; g.add(ring); g.position.set(x, 7.1, z); scene.add(g); }
}

// ---------- 入場特效 ----------
const fxRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
fxRing.rotation.x = Math.PI / 2; fxRing.visible = false; scene.add(fxRing);
const PN = 260, pGeo = new THREE.BufferGeometry(), pPos = new Float32Array(PN * 3), pVel = new Float32Array(PN * 3); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const parts = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0xffd98a, size: 0.07, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); parts.frustumCulled = false; scene.add(parts);
let pLife = 0;
function burst(at) { for (let i = 0; i < PN; i++) { const a = Math.random() * Math.PI * 2, r = 0.2 + Math.random() * 0.5; pPos[i * 3] = at.x + Math.cos(a) * r; pPos[i * 3 + 1] = Math.random() * 1.8; pPos[i * 3 + 2] = at.z + Math.sin(a) * r; pVel[i * 3] = Math.cos(a) * (0.3 + Math.random()); pVel[i * 3 + 1] = 0.6 + Math.random() * 1.6; pVel[i * 3 + 2] = Math.sin(a) * (0.3 + Math.random()); } pLife = 1.8; }
// 舞台階梯與站位
{
  const stepM = std(0x7c1a16);
  for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.4 * (i + 1), 0.45), stepM); s.position.set(0, 0.2 * (i + 1), -11.6 - i * 0.45); s.receiveShadow = true; scene.add(s); }
}
export const STAGE = { y: 0.8, front: -12.5, slots: [] };
for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) STAGE.slots.push({ x: (c - 4) * 1.35 + (r % 2) * 0.6, z: -13.3 - r * 0.85 });
export function setLed(title, sub) { if (title != null) eventTitle = title; if (sub != null) ledSub = sub; drawLed(); }
export function updateFx(dt) { if (pLife > 0) { pLife -= dt; for (let i = 0; i < PN; i++) { pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt; pVel[i * 3 + 1] -= 0.5 * dt; } pGeo.attributes.position.needsUpdate = true; parts.material.opacity = Math.max(0, Math.min(1, pLife)); } }
export { renderer, scene, camera, TABLES, SEATS, CHAIR_R, SPAWN, seatPos, std, GOLD, ctex, SERIF, drawLed, fxRing, burst, COLS, ROWS };
