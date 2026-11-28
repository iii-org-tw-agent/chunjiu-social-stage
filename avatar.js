// 動漫 3D 人偶：以 CC0 的 VRoid 範例角色為底，依照片特徵換髮色、膚色、衣服顏色、眼鏡
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const BASES = {}; // id -> { scene, bones{}, blink, mouth, joy, eyes, headY, hipY, height, skinAvg, cache }
export const MODELS = { f1: '女生・長髮', f2: '女生・短髮', m1: '男生' };
const HB = ['hips', 'spine', 'chest', 'neck', 'head', 'leftUpperArm', 'leftLowerArm', 'rightUpperArm', 'rightLowerArm', 'leftUpperLeg', 'leftLowerLeg', 'rightUpperLeg', 'rightLowerLeg', 'leftHand', 'rightHand'];

function mergeHair(scene) {
  const groups = new Map();
  scene.traverse(o => { if (!o.isSkinnedMesh || o.morphTargetInfluences?.length) return; const ms = [].concat(o.material); if (!/HAIR/.test(ms[0].name)) return; const k = ms.map(m => m.uuid).join('|') + '|' + o.skeleton.uuid; (groups.get(k) || groups.set(k, []).get(k)).push(o); });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const gs = list.map(o => { const g = o.geometry.clone(); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(n)) g.deleteAttribute(n); g.clearGroups(); return g; });
    const mg = mergeGeometries(gs, false); if (!mg) continue;
    const first = list[0], mats = [].concat(first.material); if (mats.length > 1) mats.forEach((_, i) => mg.addGroup(0, mg.index.count, i));
    const m = new THREE.SkinnedMesh(mg, mats.length > 1 ? mats : mats[0]); m.name = first.name + '_merged'; first.parent.add(m); m.bind(first.skeleton, first.bindMatrix);
    for (const o of list) o.parent.remove(o);
  }
}
function texCanvas(tex, n) { const im = tex.image, cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, n, n); return [cv, g]; }
function likeTex(cv, src) { const t = new THREE.CanvasTexture(cv); t.flipY = src.flipY; t.colorSpace = src.colorSpace; t.wrapS = src.wrapS; t.wrapT = src.wrapT; t.anisotropy = 4; return t; }

async function loadBase(id, url) {
  const L = new GLTFLoader(); L.register(p => new VRMLoaderPlugin(p));
  const gltf = await L.loadAsync(url), vrm = gltf.userData.vrm;
  VRMUtils.removeUnnecessaryVertices(vrm.scene); try { VRMUtils.combineSkeletons(vrm.scene); } catch (e) { console.warn(e); }
  VRMUtils.rotateVRM0(vrm); vrm.scene.updateMatrixWorld(true);
  try { mergeHair(vrm.scene); } catch (e) { console.warn('hair merge skipped', e); }
  const bones = {}; for (const b of HB) { const n = vrm.humanoid.getRawBoneNode(b); if (n) bones[b] = n.name; }
  const wy = b => vrm.humanoid.getRawBoneNode(b).getWorldPosition(new THREE.Vector3());
  const expr = name => { const e = vrm.expressionManager.getExpression(name); if (!e) return []; return (e._binds || e.binds || []).filter(b => b.primitives).flatMap(b => b.primitives.map(p => ({ mesh: p.name, index: b.index, w: b.weight }))); };
  const head = wy('head'), le = vrm.humanoid.getRawBoneNode('leftEye'), re = vrm.humanoid.getRawBoneNode('rightEye');
  const eyes = le && re ? [le, re].map(e => e.getWorldPosition(new THREE.Vector3()).sub(head)) : null;
  let height = 0; new THREE.Box3().setFromObject(vrm.scene).getSize(new THREE.Vector3()).y; height = new THREE.Box3().setFromObject(vrm.scene).max.y;
  vrm.scene.traverse(o => { o.frustumCulled = false; });
  BASES[id] = { id, scene: vrm.scene, bones, blink: expr('blink'), mouth: expr('aa'), joy: expr('happy'), eyes, hipY: wy('hips').y, kneeY: wy('leftLowerLeg').y, height, cache: new Map(), skinAvg: null };
}
export async function loadAvatars(base = new URL('./models/', import.meta.url).href, ids = ['f1', 'f2', 'm1', 'h1'], onProgress) {
  let n = 0; await Promise.all(ids.filter(i => !BASES[i]).map(i => loadBase(i, base + i + '.vrm').then(() => onProgress && onProgress(++n, ids.length))));
}

// 灰階化的頭髮貼圖（每個底模一份），之後只要換材質顏色
function grayTex(B, mat) {
  const k = 'gray:' + mat.map.uuid; if (B.cache.has(k)) return B.cache.get(k);
  const [cv, g] = texCanvas(mat.map, 512), id = g.getImageData(0, 0, 512, 512), d = id.data; let s = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40) { s += lum([d[i], d[i + 1], d[i + 2]]); n++; }
  const avg = s / Math.max(1, n) || 60;
  for (let i = 0; i < d.length; i += 4) { const v = cl(lum([d[i], d[i + 1], d[i + 2]]) / avg * 150, 40, 255); d[i] = d[i + 1] = d[i + 2] = v; }
  g.putImageData(id, 0, 0); const t = likeTex(cv, mat.map); B.cache.set(k, t); return t;
}
// 衣服換色：mode 'dark' 只換深色布料（保留白襯衫），'mul' 整件乘上顏色
function clothTex(B, mat, col, mode) {
  const q = col.map(v => v >> 4 << 4), k = mode + ':' + mat.map.uuid + ':' + q.join(','); if (B.cache.has(k)) return B.cache.get(k);
  const [cv, g] = texCanvas(mat.map, 512), id = g.getImageData(0, 0, 512, 512), d = id.data;
  if (mode === 'mul') { for (let i = 0; i < d.length; i += 4) { const l = lum([d[i], d[i + 1], d[i + 2]]), sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); const w = cl((l - 60) / 60, 0, 1); for (let c = 0; c < 3; c++) { const tint = (l / 235) * q[c] * (1 + sat / 400); d[i + c] = cl(d[i + c] * (1 - w) + tint * w, 0, 255); } } }
  else {
    let s = 0, n = 0; for (let i = 0; i < d.length; i += 4) { const l = lum([d[i], d[i + 1], d[i + 2]]); if (d[i + 3] > 40 && l < 120) { s += l; n++; } }
    const avg = s / Math.max(1, n) || 40, tl = lum(q), boost = tl < 45 ? [1.25, 1.25, 1.45] : [1, 1, 1];
    for (let i = 0; i < d.length; i += 4) { const l = lum([d[i], d[i + 1], d[i + 2]]); if (l >= 150) continue; const f = cl(l / avg, 0.55, 1.7) * 0.92, w = cl((150 - l) / 40, 0, 1); for (let c = 0; c < 3; c++) d[i + c] = cl(d[i + c] * (1 - w) + (q[c] + 10) * boost[c] * f * w, 0, 255); }
  }
  g.putImageData(id, 0, 0); const t = likeTex(cv, mat.map); B.cache.set(k, t); return t;
}
function skinAvg(B, mat) {
  if (B.skinAvg) return B.skinAvg; const [, g] = texCanvas(mat.map, 64), d = g.getImageData(20, 20, 24, 24).data; const a = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) a[c] += d[i + c]; return (B.skinAvg = a.map(v => v / (d.length / 4)));
}
const setMap = (m, t) => { m.map = t; if ('shadeMultiplyTexture' in m) m.shadeMultiplyTexture = t; if (m.uniforms) { if (m.uniforms.map) m.uniforms.map.value = t; if (m.uniforms.shadeMultiplyTexture) m.uniforms.shadeMultiplyTexture.value = t; } };
const setCol = (m, r, g, b, shade = 0.78) => { m.color.setRGB(r, g, b, THREE.SRGBColorSpace); if (m.shadeColorFactor) m.shadeColorFactor.setRGB(r * shade, g * shade, b * shade * 1.04, THREE.SRGBColorSpace); };

export function pickModel(spec) { if (spec.model && BASES[spec.model]) return spec.model; const len = spec.hairStyle && spec.hairStyle.len; return len === 'long' || len === 'medium' ? 'f1' : spec.beard ? 'm1' : 'f2'; }

export function buildAvatar(spec, opt = {}) {
  const t0 = performance.now(), B = BASES[pickModel(spec)] || Object.values(BASES)[0], C = spec.cloth || {};
  const inner = skClone(B.scene), group = new THREE.Group(); group.add(inner);
  const own = [], look = spec.look3d || {};
  inner.traverse(o => {
    if (!o.isMesh) return; o.frustumCulled = false;
    const arr = Array.isArray(o.material), ms = [].concat(o.material).map(m => {
      const n = m.name, outline = /Outline/.test(n); if (outline) return m; let c = null;
      if (/HAIR/.test(n) && spec.hair) { c = m.clone(); setMap(c, grayTex(B, m)); const h = spec.hair, k = lum(h) < 40 ? 1.25 : 1; setCol(c, cl(h[0] * k / 150, 0.1, 1.7), cl(h[1] * k / 150, 0.1, 1.7), cl((h[2] * k + (lum(h) < 40 ? 8 : 0)) / 150, 0.1, 1.7), 0.72); }
      else if (/_SKIN/.test(n) && spec.skin && !look.keepSkin) { const a = skinAvg(B, m), r = spec.skin.map((v, i) => cl(v / a[i], 0.7, 1.06)); c = m.clone(); setCol(c, r[0], r[1], r[2], 0.9); }
      else if (/Tops/.test(n) && (look.tint || C.top)) { c = m.clone(); setMap(c, clothTex(B, m, look.tint || C.top, look.tint ? 'mul' : 'dark')); }
      else if (/Bottoms/.test(n) && C.bottom) { c = m.clone(); setMap(c, clothTex(B, m, C.bottom, 'dark')); }
      else if (/Shoes/.test(n) && look.tint) { c = m.clone(); setMap(c, clothTex(B, m, look.tint, 'mul')); }
      else if (/EyeIris/.test(n) && look.iris) { c = m.clone(); setCol(c, look.iris[0] / 150, look.iris[1] / 150, look.iris[2] / 150, 1); }
      if (c) { own.push(c); return c; } return m;
    });
    o.material = arr ? ms : ms[0];
  });
  const bone = {}; for (const [k, name] of Object.entries(B.bones)) bone[k] = inner.getObjectByName(name);
  const sc = cl((spec.body && spec.body.tall) || 1, 0.85, 1.15) * 0.84; group.scale.setScalar(sc);
    // 眼鏡
  if (spec.glasses && B.eyes && bone.head) {
    const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...(spec.glasses.color || [30, 26, 24]).map(v => v / 255), THREE.SRGBColorSpace) }); own.push(gm);
    const [a, b] = B.eyes, dz = a.z > 0 ? 1 : -1, r = Math.abs(a.x - b.x) * 0.42, hd = bone.head, inv = hd.getWorldQuaternion(new THREE.Quaternion()).invert(), toL = v => v.clone().applyQuaternion(inv);
    for (const e of [a, b]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.09, 6, 28), gm); t.scale.y = 0.8; t.position.copy(toL(new THREE.Vector3(e.x, e.y, e.z + dz * 0.055))); hd.add(t); }
    const br = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.07, r * 0.07, Math.abs(a.x - b.x) - 2 * r, 5), gm); br.rotation.z = Math.PI / 2; br.position.copy(toL(new THREE.Vector3(0, a.y + r * 0.2, a.z + dz * 0.055))); hd.add(br);
  }
  const morph = list => list.map(b => { const m = inner.getObjectByName(b.mesh); return m && m.morphTargetInfluences ? [m, b.index, b.w ?? 1] : null; }).filter(Boolean);
  const blink = morph(B.blink), mouth = morph(B.mouth), joy = morph(B.joy); const setM = (l, v) => { for (const [m, i, w] of l) m.morphTargetInfluences[i] = v * w; };
  setM(joy, look.smile ?? 0.25);
  const rest = {}; for (const k in bone) if (bone[k]) rest[k] = bone[k].position.clone();
  const R = (k, x = 0, y = 0, z = 0) => { const b = bone[k]; if (b) b.rotation.set(x, y, z); };
  // 模型原生面向 -Z：腿往前擺是 +x、膝蓋彎是 -x；左臂沿 -X，放下是 +z
  function anim(mode, a = 0, b = null) {
    for (const k in bone) if (bone[k]) { bone[k].rotation.set(0, 0, 0); bone[k].position.copy(rest[k]); }
    let lz = 1.25, rz = -1.25, lx = 0.05, rx = 0.05, le = -0.25, re = 0.25, talk = 0;
    if (mode === 'walk') {
      const s = Math.sin(a), c = Math.cos(a);
      R('leftUpperLeg', 0.5 * s); R('rightUpperLeg', -0.5 * s); R('leftLowerLeg', -Math.max(0, c) * 0.75); R('rightLowerLeg', -Math.max(0, -c) * 0.75);
      lx = -0.45 * s; rx = 0.45 * s; le = -0.4; re = 0.4; bone.hips.position.y = rest.hips.y + Math.abs(c) * 0.02; R('spine', 0.04, -0.08 * s, 0); R('chest', 0, 0.06 * s, 0);
    } else if (mode === 'sit') {
      R('leftUpperLeg', 1.5 * a, 0, -0.05 * a); R('rightUpperLeg', 1.5 * a, 0, 0.05 * a); R('leftLowerLeg', -1.45 * a); R('rightLowerLeg', -1.45 * a);
      lx = 0.5 * a; rx = 0.5 * a; le = -0.25 - 0.75 * a; re = 0.25 + 0.75 * a; lz = 1.25 - 0.1 * a; rz = -1.25 + 0.1 * a;
      if (b != null) { talk = 0.25 + 0.25 * Math.sin(b * 11) + 0.15 * Math.sin(b * 17.3); R('head', 0.05 * Math.sin(b * 5.5), 0, 0.06 * Math.sin(b * 2.1)); const g = Math.max(0, Math.sin(b * 1.7)); rx += g * 0.45; re += g * 0.7; }
    } else if (mode === 'dance') {
      const s = Math.sin(a), s2 = Math.sin(a * 2); bone.hips.position.y = rest.hips.y + Math.abs(s) * 0.03; R('hips', 0, 0, 0.08 * s); R('spine', 0, 0, -0.12 * s); R('head', 0, 0, 0.08 * s);
      R('leftUpperLeg', Math.max(0, s) * 0.45); R('leftLowerLeg', -Math.max(0, s) * 0.7); R('rightUpperLeg', Math.max(0, -s) * 0.45); R('rightLowerLeg', -Math.max(0, -s) * 0.7);
      lz = -0.75 + 0.4 * s2; rz = 0.75 + 0.4 * s2; le = -0.5; re = 0.5; lx = rx = 0; talk = 0.2;
    } else if (mode === 'wave') { rz = 1.05; rx = 0; re = 0.9 + 0.45 * Math.sin(a * 8); R('head', 0, 0, -0.07); talk = 0.3; }
    else if (mode === 'cheer') { lz = -1.1 - 0.12 * Math.sin(a * 9); rz = 1.1 + 0.12 * Math.sin(a * 9); lx = rx = 0; le = re = 0; bone.hips.position.y = rest.hips.y + Math.abs(Math.sin(a * 4.5)) * 0.04; talk = 0.5; }
    else if (mode === 'clap') { const c = (Math.sin(a * 10) + 1) / 2; lz = 1.0; rz = -1.0; lx = rx = 0.9; le = -1.0 - c * 0.3; re = 1.0 + c * 0.3; }
    else if (mode === 'host') { lz = 1.2; rz = -1.2; lx = rx = 0.25; le = -1.5; re = 1.5; R('spine', 0, 0.05 * Math.sin(a * 0.8), 0); R('head', 0, 0.12 * Math.sin(a * 0.5), 0.03 * Math.sin(a * 0.9)); }
    else { R('spine', 0.01 * Math.sin(a * 1.6), 0, 0); }
    R('leftUpperArm', lx, 0, lz); R('rightUpperArm', rx, 0, rz); R('leftLowerArm', 0, le, 0); R('rightLowerArm', 0, re, 0);
    setM(mouth, talk);
  }
  let blinkT = 1 + Math.random() * 4, blinking = 0;
  function update(dt) { if (!opt.blink) return; blinkT -= dt; if (blinkT <= 0 && !blinking) { blinking = 0.12; setM(blink, 1); } if (blinking) { blinking -= dt; if (blinking <= 0) { blinking = 0; blinkT = 2 + Math.random() * 4; setM(blink, 0); } } }
  anim('stand');
  group.userData = { vrm: true, height: (B.height + 0.03) * sc, hip: (B.hipY - 0.1) * sc, legs: true, arms: true, stride: 0.62 * sc, anim, update, outline: null, ms: performance.now() - t0, dispose() { for (const m of own) m.dispose(); } };
  return group;
}
