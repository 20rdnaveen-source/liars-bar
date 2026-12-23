/* Auto-rigging for static human GLB models (Three.js r128).
   Builds a simple skeleton (hips, spine, head, two arms) from hand-measured joint positions
   and computes skin weights from the geometry, so the characters can move their arms and head. */
(function () {
'use strict';
const V = THREE.Vector3;
const FILES = ['outlaw1', 'outlaw2', 'outlaw3', 'outlaw4', 'outlaw5', 'outlaw6'].map(n => 'static/models/' + n + '.glb');
const sym = (sh, el, wr, tp) => ({L: {sh, el, wr, tp}, R: {sh: [-sh[0], sh[1]], el: [-el[0], el[1]], wr: [-wr[0], wr[1]], tp: [-tp[0], tp[1]]}});
// Joint positions in model space: height 1.75, feet at y = 0, facing +z. x > 0 is the character's left side.
const JOINTS = [
  Object.assign({hip: .92, neck: 1.40, head: 1.55}, sym([.22, 1.40], [.50, 1.40], [.74, 1.39], [.95, 1.37])),
  Object.assign({hip: .90, neck: 1.40, head: 1.52}, sym([.24, 1.35], [.52, 1.36], [.77, 1.34], [.97, 1.31])),
  Object.assign({hip: .90, neck: 1.40, head: 1.55, roll: 1.35}, sym([.22, 1.33], [.45, 1.13], [.57, 1.00], [.62, .90])),
  {hip: .92, neck: 1.38, head: 1.52, roll: 1.35, L: {sh: [.17, 1.30], el: [.25, 1.05], wr: [.28, .88], tp: [.29, .78]}, R: {sh: [-.17, 1.30], el: [-.27, 1.05], wr: [-.29, .85], tp: [-.29, .76]}},
  {hip: .95, neck: 1.40, head: 1.52, roll: 1.35, L: {sh: [.19, 1.35], el: [.36, 1.33], wr: [.22, 1.52], tp: [.20, 1.58]}, R: {sh: [-.19, 1.33], el: [-.31, 1.10], wr: [-.15, .98], tp: [-.13, .92]}},
  Object.assign({hip: .95, neck: 1.42, head: 1.52, roll: 1.35}, sym([.20, 1.35], [.41, 1.19], [.52, 1.02], [.58, .88]))];
const HAT_Y = [null, 1.60, 1.60, 1.58, 1.58, 1.60];     // models cut by height; model 0 has a separate hat mesh
const prepared = [], state = {started: false, loaded: 0, failed: 0};
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function segDist(px, py, pz, a, b) {            // distance from a point to the segment a-b (z = 0 joints)
  const abx = b[0] - a[0], aby = b[1] - a[1], apx = px - a[0], apy = py - a[1];
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / (abx * abx + aby * aby)));
  const dx = px - (a[0] + abx * t), dy = py - (a[1] + aby * t); return Math.sqrt(dx * dx + dy * dy + pz * pz * .5);
}
function skin(geo, j) {
  const pos = geo.attributes.position, n = pos.count, idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4), sc = new Float32Array(7);
  const L = j.L, R = j.R, K = 8;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ax = Math.abs(x);
    const aUL = Math.exp(-3 * Math.pow(segDist(x, y, z, L.sh, L.el) / .075, 2)), aFL = Math.exp(-3 * Math.pow(segDist(x, y, z, L.el, L.tp) / .062, 2));
    const aUR = Math.exp(-3 * Math.pow(segDist(x, y, z, R.sh, R.el) / .075, 2)), aFR = Math.exp(-3 * Math.pow(segDist(x, y, z, R.el, R.tp) / .07, 2));
    const arm = Math.max(aUL, aFL, aUR, aFR), below = y < j.hip;
    const tS = sstep(j.hip, j.hip + .14, y), wH = sstep(j.neck - .03, j.neck + .07, y);
    const st = Math.max(Math.exp(-3 * Math.pow(Math.max(ax - .02, 0) / .16, 2)), .001);
    sc[0] = below ? 1 : 1 - tS;
    sc[1] = below ? 0 : (1 - wH) * st * tS;
    sc[2] = below ? 0 : wH * Math.exp(-3 * Math.pow(Math.max(ax - .1, 0) / .2, 2)) * (1 - arm);
    sc[3] = K * aUL; sc[4] = K * aFL; sc[5] = K * aUR; sc[6] = K * aFR;
    const hl = Math.hypot(x - (L.wr[0] + L.tp[0]) / 2, y - (L.wr[1] + L.tp[1]) / 2, z), hr = Math.hypot(x - (R.wr[0] + R.tp[0]) / 2, y - (R.wr[1] + R.tp[1]) / 2, z);
    if (hl < .1) { sc.fill(0); sc[4] = 1; } else if (hr < .1) { sc.fill(0); sc[6] = 1; }   // hands move rigidly with their forearm
    let ids = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => sc[b] - sc[a]).slice(0, 4), tot = 0;
    for (const b of ids) tot += sc[b]; if (tot < 1e-6) { ids = [0, 1, 2, 3]; sc[0] = 1; tot = 1; }
    for (let k = 0; k < 4; k++) { idx[i * 4 + k] = ids[k]; wt[i * 4 + k] = sc[ids[k]] / tot; }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
}
function splitHat(geo, test) {            // move triangles whose centroid passes test() into their own geometry
  const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv, ix = geo.index ? geo.index.array : null, n = ix ? ix.length : pos.count;
  const body = [], hat = [];
  for (let t = 0; t < n; t += 3) {
    const a = ix ? ix[t] : t, b = ix ? ix[t + 1] : t + 1, c = ix ? ix[t + 2] : t + 2;
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3, cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    (test(cx, cy, cz) ? hat : body).push(a, b, c);
  }
  if (!hat.length) return {body: geo, hat: null};
  const map = new Map(), P = [], N = [], U = [], I = [];
  for (const v of hat) { let k = map.get(v); if (k === undefined) { k = P.length / 3; map.set(v, k); P.push(pos.getX(v), pos.getY(v), pos.getZ(v)); if (nrm) N.push(nrm.getX(v), nrm.getY(v), nrm.getZ(v)); if (uv) U.push(uv.getX(v), uv.getY(v)); } I.push(k); }
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (nrm) h.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); if (uv) h.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); h.setIndex(I);
  const bg = geo.clone(); bg.setIndex(body.length ? body : [0, 0, 0]);
  return {body: bg, hat: h};
}
function prepare(i, gltf) {
  const scene = gltf.scene; scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene), s = 1.75 / (box.max.y - box.min.y);
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const norm = new THREE.Matrix4().makeTranslation(-cx * s, -box.min.y * s, -cz * s).multiply(new THREE.Matrix4().makeScale(s, s, s));
  const parts = [], hats = [], neckY = JOINTS[i].neck;
  scene.traverse(o => {
    if (!o.isMesh) return;
    let geo = o.geometry.clone(); geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(norm, o.matrixWorld));
    let mat = o.material;
    if (mat.isMeshBasicMaterial) mat = new THREE.MeshStandardMaterial({map: mat.map, roughness: .85, side: mat.side, transparent: mat.transparent, alphaTest: mat.alphaTest});
    if (mat.isMeshStandardMaterial && mat.map && !mat.emissiveMap) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = mat.map; mat.emissiveIntensity = .22; }   // lift very dark clothes
    const hatMat = mat.clone(); hatMat.skinning = false; mat.skinning = true; mat.needsUpdate = true;
    let hatGeo = null;
    if (i === 0 && o.material.name === 'Haut') { hatGeo = geo; geo = null; }
    else if (HAT_Y[i]) { const r = splitHat(geo, (x, y, z) => y > HAT_Y[i] && Math.abs(x) < .36 && Math.abs(z) < .36); geo = r.body; hatGeo = r.hat; }
    if (geo) { skin(geo, JOINTS[i]); parts.push({geo, mat}); }
    if (hatGeo) { hatGeo.translate(0, -neckY, 0); hats.push({geo: hatGeo, mat: hatMat}); }
  });
  prepared[i] = {parts, hats, j: JOINTS[i]};
}
function preload() {
  if (state.started) return; state.started = true;
  const loader = new THREE.GLTFLoader(); let chain = Promise.resolve();
  FILES.forEach((f, i) => { chain = chain.then(() => new Promise(res => loader.load(f, g => { try { prepare(i, g); state.loaded++; } catch (e) { console.error('outlaw prepare failed', i, e); state.failed++; } res(); }, undefined, e => { console.error('outlaw load failed', f, e); state.failed++; res(); }))); });
}
const v3 = a => new V(a[0], a[1], 0);
function instance(i) {
  const m = prepared[i % FILES.length]; if (!m) return null; const j = m.j;
  const root = new THREE.Group(), mk = () => new THREE.Bone();
  const bones = {root: mk(), spine: mk(), head: mk(), uaL: mk(), faL: mk(), uaR: mk(), faR: mk()};
  const hip = new V(0, j.hip, 0), neck = new V(0, j.neck, 0.0);
  bones.root.position.copy(hip); bones.spine.position.set(0, 0, 0); bones.head.position.copy(neck).sub(hip);
  const shL = v3(j.L.sh), elL = v3(j.L.el), shR = v3(j.R.sh), elR = v3(j.R.el);
  bones.uaL.position.copy(shL).sub(hip); bones.faL.position.copy(elL).sub(shL);
  bones.uaR.position.copy(shR).sub(hip); bones.faR.position.copy(elR).sub(shR);
  bones.root.add(bones.spine); bones.spine.add(bones.head, bones.uaL, bones.uaR); bones.uaL.add(bones.faL); bones.uaR.add(bones.faR);
  root.add(bones.root); root.updateMatrixWorld(true);
  const list = [bones.root, bones.spine, bones.head, bones.uaL, bones.faL, bones.uaR, bones.faR], skel = new THREE.Skeleton(list), ident = new THREE.Matrix4();
  for (const p of m.parts) { const sm = new THREE.SkinnedMesh(p.geo, p.mat); sm.frustumCulled = false; sm.castShadow = true; sm.receiveShadow = true; root.add(sm); sm.bind(skel, ident); }
  const hat = new THREE.Group(); hat.userData.home = {parent: bones.head, pos: new V(0, 0, 0)};
  for (const h of m.hats) { const hm = new THREE.Mesh(h.geo, h.mat); hm.castShadow = true; hm.receiveShadow = true; hat.add(hm); }
  bones.head.add(hat);
  const bind = {hip, neck, shL, elL, wrL: v3(j.L.wr), shR, elR, wrR: v3(j.R.wr), head: new V(0, j.head, .02), roll: j.roll || 0};
  return {root, bones, bind, j, hat};
}
window.Outlaws = {preload, instance, ready: () => state.started && state.loaded + state.failed >= FILES.length && state.loaded > 0, status: () => Object.assign({}, state)};
})();
