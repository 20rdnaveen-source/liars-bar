/* Liar's Bar 3D saloon (Three.js r128, global THREE). Exposes window.Scene3D. */
(function () {
'use strict';
const PI = Math.PI, TAU = PI * 2, V = THREE.Vector3;
const rnd = (a, b) => a + Math.random() * (b - a), lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const easeIO = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, easeO = t => 1 - Math.pow(1 - t, 3);
const TY = .95, TR = 1.4, SR = 1.88;                    // table height / radius, seat radius
const GLYPH = {King: '\u265A', Queen: '\u265B', Ace: '\u2660', Joker: '\u2605'}, LET = {King: 'K', Queen: 'Q', Ace: 'A', Joker: 'J'};
const PAL = [
  {coat: 0x6b3a20, hat: 0x2a1a10, skin: 0xd9a47a, band: 0xb3261e, hair: 0x2a1a10},
  {coat: 0x2f3e4a, hat: 0x8a6a3a, skin: 0xc48a63, band: 0xc8a04a, hair: 0x4a3a2a},
  {coat: 0x4a2a3a, hat: 0x1a1a1a, skin: 0xe3b48c, band: 0x2f6f4f, hair: 0x1a1a1a},
  {coat: 0x5a5a3a, hat: 0x6b4a2a, skin: 0xb87c58, band: 0xe8e0c8, hair: 0x2a2a2a},
  {coat: 0x3a2a1a, hat: 0xb89a6a, skin: 0xd2996f, band: 0x7a2a8a, hair: 0x6a4a2a},
  {coat: 0x7a2a22, hat: 0x222a33, skin: 0xc9966c, band: 0x3a6fa0, hair: 0x1a1a1a}];
const REST = {r: {n: 'rest', sx: -.95, sz: -.12, ex: -.7, ez: 0}, l: {n: 'rest', sx: -.95, sz: .12, ex: -.7, ez: 0}};
const POSE = {
  play: {n: 'play', sx: -1.3, sz: -.1, ex: -.35, ez: 0},
  point: {n: 'point', sx: -1.45, sz: -.2, ex: -.05, ez: 0},
  aim: {n: 'aim', sx: .2, sz: -.8, ex: 0, ez: -3.0},
  up: {n: 'up', sx: -2.9, sz: 0, ex: -.3, ez: 0},
  guard: {n: 'guard', sx: -1.6, sz: .5, ex: -1.9, ez: 0},
  limp: {n: 'limp', sx: .3, sz: .3, ex: -.2, ez: 0}};

let R, scene, cam, box, canvas, flashEl, W = 0, H = 0, ready = false, active = false, view = 'fp', S = null;
let frozen = false, T = 0, slowUntil = 0, lastNow = 0, shake = 0, charKey = '', round = -1;
const tweens = [], sched = [], chars = new Map(), hats = [], puffs = [], hazes = [], lamps = [];
let pile, pileCards = [], lastPlay = [], sign, fpGun, dust, flashSprite, flashLight, cine = null, orbitYaw = 0, orbitIdle = 0;
const camPos = new V(0, 3, 6), camLook = new V(0, 1, 0), v1 = new V(), v2 = new V(), v3 = new V();

/* ---------------------------------------------------------------- helpers */
const std = (c, r = .8, m = 0, x) => new THREE.MeshStandardMaterial(Object.assign({color: c, roughness: r, metalness: m}, x || {}));
function tex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
function mesh(geo, mat, x, y, z, shadow) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
  if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; } return m;
}
const bx = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const cyl = (r1, r2, h, mat, x, y, z, seg) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg || 12), mat, x, y, z);
const glow = (c1, c2) => tex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
function tween(dur, fn, delay, ease) { tweens.push({s: T + (delay || 0), d: dur, fn, e: ease || easeIO}); }
function at(dt, fn) { sched.push({t: T + dt, fn}); }
function woodTex(base, rep) {
  return tex(512, 512, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      const y0 = i * h / 8; x.fillStyle = `rgba(${rnd(0, 40) | 0},${rnd(0, 20) | 0},0,${rnd(.05, .25)})`; x.fillRect(0, y0, w, h / 8);
      x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, y0, w, 3);
      for (let k = 0; k < 14; k++) { x.strokeStyle = `rgba(0,0,0,${rnd(.04, .14)})`; x.beginPath(); const yy = y0 + rnd(4, h / 8 - 4); x.moveTo(0, yy); x.bezierCurveTo(w * .3, yy + rnd(-4, 4), w * .6, yy + rnd(-4, 4), w, yy + rnd(-3, 3)); x.stroke(); }
    }
  }, rep);
}

/* ------------------------------------------------------------------ cards */
const CW = .17, CH = .25, CT = .004, cardGeo = new THREE.BoxGeometry(CW, CT, CH), faceCache = {};
let backMat, sideMat;
function cardBack() {
  return tex(256, 364, (x, w, h) => {
    x.fillStyle = '#7a1f1a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c8a04a'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20);
    x.strokeStyle = 'rgba(232,200,102,.55)'; x.lineWidth = 2;
    for (let i = -h; i < w + h; i += 22) { x.beginPath(); x.moveTo(i, 20); x.lineTo(i + h, h - 20); x.stroke(); x.beginPath(); x.moveTo(i + h, 20); x.lineTo(i, h - 20); x.stroke(); }
    x.fillStyle = '#7a1f1a'; x.beginPath(); x.ellipse(w / 2, h / 2, 50, 70, 0, 0, TAU); x.fill(); x.strokeStyle = '#c8a04a'; x.lineWidth = 4; x.stroke();
    x.fillStyle = '#e8c866'; x.font = '60px Georgia,serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('\u2660', w / 2, h / 2 + 4);
  });
}
function faceMat(type) {
  if (faceCache[type]) return faceCache[type];
  const t = tex(256, 364, (x, w, h) => {
    x.fillStyle = '#f1e7cf'; x.fillRect(0, 0, w, h); x.strokeStyle = '#8a6d2a'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16); x.lineWidth = 2; x.strokeRect(18, 18, w - 36, h - 36);
    x.fillStyle = type === 'Joker' ? '#6a2a8a' : type === 'Queen' ? '#a3261e' : '#1b1b1b'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 56px Georgia,serif'; x.fillText(LET[type], 46, 66);
    x.save(); x.translate(w - 46, h - 66); x.rotate(PI); x.fillText(LET[type], 0, 0); x.restore();
    x.font = '150px Georgia,serif'; x.fillText(GLYPH[type], w / 2, h / 2 + 6);
    x.font = 'bold 24px Georgia,serif'; x.fillText(type.toUpperCase(), w / 2, h - 52);
  });
  return faceCache[type] = std(0xffffff, .55, 0, {map: t});
}
function makeCard(type) {
  const m = new THREE.Mesh(cardGeo, [sideMat, sideMat, type ? faceMat(type) : backMat, backMat, sideMat, sideMat]);
  m.castShadow = true; m.receiveShadow = true; return m;
}

/* ----------------------------------------------------------------- gun */
function makeGun() {
  const g = new THREE.Group(), steel = std(0x9a9da2, .3, .85), wood = std(0x4a2a14, .7);
  g.add(cyl(.011, .012, .2, steel, 0, -.15, 0, 10));
  const drum = cyl(.034, .034, .07, steel, 0, -.04, 0, 6); g.add(drum); g.userData.drum = drum;
  g.add(bx(.03, .07, .05, steel, 0, .0, 0));
  const grip = bx(.032, .09, .04, wood, 0, .06, -.035); grip.rotation.x = -.25; g.add(grip);
  g.add(bx(.01, .03, .02, steel, 0, .035, .03));
  const mz = new THREE.Object3D(); mz.position.set(0, -.255, 0); g.add(mz); g.userData.muzzle = mz;
  return g;
}

/* ----------------------------------------------------------- characters */
function limb(len, r, mat) { const m = cyl(r, r * .85, len, mat, 0, -len / 2, 0, 8); return m; }
const STYLES = [
  {name: 'duster',  coat: 0x23375a, vest: 0x2b2118, shirt: 0x3a3328, skin: 0xd9a47a, hair: 0x5a4630, hairLen: 0, beard: 2, stache: 1, hat: 0x2b1c12, band: 0x8a6a3a, coatLong: 1, lapel: 1, gloves: 1, holsters: ['r']},
  {name: 'vest',    coat: 0x4a3a2a, vest: 0x4a3a2a, shirt: 0xd8d2c2, skin: 0xc48a63, hair: 0x3a2a1a, hairLen: 1, beard: 1, stache: 1, hat: 0x3a2a1c, band: 0x1a120c, rolled: 1, bandolier: 1, holsters: ['r']},
  {name: 'frock',   coat: 0x16161a, vest: 0x7a1f26, shirt: 0xe8e2d2, skin: 0xe3b48c, hair: 0x3a3a3a, hairLen: 0, beard: 3, stache: 1, hat: 0x141414, band: 0x7a1f26, coatLong: 1, lapel: 1, chain: 1, holsters: ['r', 'l']},
  {name: 'leather', coat: 0x4b3626, vest: 0x4b3626, shirt: 0x8a2a22, skin: 0xd2996f, hair: 0xc8b078, hairLen: 2, beard: 1, stache: 0, hat: 0x7a5a38, band: 0x3a2a1a, coatLong: 1, fur: 1, gloves: 1, holsters: ['r', 'l']},
  {name: 'sash',    coat: 0x1e2330, vest: 0x1e2330, shirt: 0x9a9486, skin: 0xb87c58, hair: 0x141414, hairLen: 2, beard: 0, stache: 0, hat: 0, band: 0x8a2f26, rolled: 1, sash: 0x8a2f26, bandolier: 1, holsters: ['r']},
  {name: 'poncho',  coat: 0x2a2a30, vest: 0x2a2a30, shirt: 0xb8b09a, skin: 0xc9966c, hair: 0x1a1a1a, hairLen: 1, beard: 3, stache: 1, hat: 0x2a2018, band: 0xc8a04a, poncho: 1, gloves: 1, holsters: ['r']}];
let grainT = null, ponchoT = null;
function grain() {
  return grainT || (grainT = tex(128, 128, (x, w, h) => {
    x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = rnd(150, 255) | 0; x.fillStyle = `rgba(${v},${v},${v},${rnd(.1, .5)})`; x.fillRect(rnd(0, w), rnd(0, h), rnd(1, 3), rnd(1, 3)); }
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(60,40,20,${rnd(.05, .18)})`; x.beginPath(); x.ellipse(rnd(0, w), rnd(0, h), rnd(3, 12), rnd(2, 8), rnd(0, PI), 0, TAU); x.fill(); }
  }, [2, 2]));
}
function ponchoTex() {
  return ponchoT || (ponchoT = tex(256, 128, (x, w, h) => {
    x.fillStyle = '#c9b68a'; x.fillRect(0, 0, w, h); const cols = ['#8a2f26', '#e8dcc0', '#2a2018', '#8a2f26'];
    for (let i = 0; i < 8; i++) { x.fillStyle = cols[i % 4]; x.fillRect(0, i * 16 + 3, w, 9); x.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < w; k += 16) x.fillRect(k, i * 16 + 3, 8, 9); }
    for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(30,20,10,${rnd(.03, .12)})`; x.fillRect(rnd(0, w), rnd(0, h), 2, 2); }
  }, [3, 1]));
}
function makeChar(seat, idx, a) {
  const st = STYLES[idx % STYLES.length], M = c => std(c, .88, 0, {map: grain()}), SK = std(st.skin, .7);
  const g = new THREE.Group(), c = {id: seat.id, g, st, fallen: false, spin: 0, laugh: 0, lean: 0, yaw: 0, ph: rnd(0, 6), key: '', arm: {}, stack: -1};
  g.position.set(Math.sin(a) * SR, 0, Math.cos(a) * SR); g.rotation.y = a + PI;
  const wood = std(0x5a3a1e, .8);
  g.add(bx(.5, .06, .5, wood, 0, .5, -.03)); g.add(bx(.5, .62, .05, wood, 0, .82, -.3));
  for (const lx of [-.22, .22]) for (const lz of [-.24, .2]) g.add(cyl(.025, .025, .5, wood, lx, .25, lz, 6));
  const pants = M(0x2a2420), boot = std(0x1a120c, .6);
  for (const s of [-1, 1]) {
    g.add(bx(.15, .15, .42, pants, s * .12, .6, .2)); g.add(bx(.13, .48, .13, pants, s * .12, .32, .4));
    g.add(bx(.145, .1, .27, boot, s * .12, .07, .47)); g.add(bx(.15, .22, .15, boot, s * .12, .2, .4));
    g.add(bx(.04, .03, .06, std(0xaaaaaa, .3, .9), s * .12, .06, .35));
  }
  const body = new THREE.Group(); body.position.y = .6; g.add(body); c.body = body;
  const top = st.rolled ? st.shirt : st.coat;
  const torso = cyl(.2, .25, .62, M(top), 0, .31, 0, 14); body.add(torso); c.torso = torso;
  if (st.vest !== top || st.rolled) { const v = cyl(.208, .258, .42, M(st.vest), 0, .26, 0, 14); v.scale.set(1, 1, 1.03); body.add(v); }
  if (st.lapel) for (const s of [-1, 1]) { const l = bx(.06, .34, .02, M(st.coat), s * .1, .43, .212); l.rotation.z = -s * .3; body.add(l); }
  if (st.fur) body.add(mesh(new THREE.TorusGeometry(.17, .06, 6, 16), std(0xcdbb94, 1), 0, .66, 0)).rotation.x = PI / 2;
  if (st.coatLong) { const sk = mesh(new THREE.CylinderGeometry(.27, .44, .62, 20, 1, true, .4, TAU - .8), new THREE.MeshStandardMaterial({color: st.coat, roughness: .9, map: grain(), side: THREE.DoubleSide}), 0, -.2, -.02); body.add(sk); }
  if (st.poncho) {
    const pm = new THREE.MeshStandardMaterial({map: ponchoTex(), roughness: 1, side: THREE.DoubleSide});
    const pn = mesh(new THREE.CylinderGeometry(.19, .46, .46, 22, 1, true), pm, 0, .5, 0); body.add(pn);
    const pf = mesh(new THREE.CylinderGeometry(.19, .3, .3, 16, 1, true), pm, 0, .6, 0); pf.scale.set(1.5, 1, 1.35); body.add(pf);
  }
  const belt = mesh(new THREE.TorusGeometry(.238, .024, 6, 18), std(0x3a2414, .6), 0, .06, 0); belt.rotation.x = PI / 2; body.add(belt);
  body.add(bx(.06, .045, .02, std(0xc8a04a, .3, .85), 0, .06, .245));
  if (st.sash) { const sh = mesh(new THREE.TorusGeometry(.245, .05, 6, 18), M(st.sash), 0, .16, 0); sh.rotation.x = PI / 2; body.add(sh); body.add(bx(.07, .24, .02, M(st.sash), .1, .0, .25)); }
  if (st.bandolier) {
    const th = .75, d = new V(-Math.sin(th), Math.cos(th), 0), strap = bx(.07, .8, .02, std(0x3a2414, .6), 0, .33, .232); strap.rotation.z = th; body.add(strap);
    for (let i = -4; i <= 4; i++) { const cc = cyl(.011, .011, .055, std(0xc8a04a, .3, .9), d.x * i * .065, .33 + d.y * i * .065, .246, 6); cc.rotation.z = th; body.add(cc); }
  }
  if (st.chain) { body.add(mesh(new THREE.TorusGeometry(.07, .006, 4, 12), std(0xd4b24a, .3, .9), .04, .2, .23, false)); }
  for (const side of st.holsters) {
    const sx = side === 'r' ? -.27 : .27, h = new THREE.Group(); h.position.set(sx, -.07, .03); h.rotation.x = -.15; body.add(h);
    h.add(bx(.075, .22, .06, std(0x4a2a14, .55), 0, -.04, 0)); h.add(bx(.085, .03, .07, std(0x2a160a, .5), 0, .08, 0));
    const hg = makeGun(); hg.scale.setScalar(.9); hg.position.set(0, .02, .005); hg.rotation.x = .1; h.add(hg); if (side === 'r') c.holGun = hg;
    body.add(bx(.02, .1, .02, std(0x2a160a, .6), sx * .9, .02, .02));
  }
  const head = new THREE.Group(); head.position.set(0, .8, 0); body.add(head); c.head = head;
  const skull = mesh(new THREE.SphereGeometry(.16, 18, 14), SK, 0, 0, 0); skull.scale.set(1, 1.1, 1); head.add(skull);
  head.add(mesh(new THREE.ConeGeometry(.026, .07, 6), SK, 0, -.01, .165)).rotation.x = PI / 2;
  const hairM = std(st.hair, .95);
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(.018, 8, 6), std(0x111111, .3), s * .06, .03, .148, false));
    const brow = bx(.075, .016, .022, hairM, s * .06, .074, .148); brow.rotation.z = -s * .15; head.add(brow);
    head.add(bx(.03, .05, .03, SK, s * .16, -.01, .0));
  }
  head.add(mesh(new THREE.SphereGeometry(.17, 16, 10, 0, TAU, 0, PI * .5), hairM, 0, .015, -.005, false));
  if (st.hairLen >= 1) { head.add(bx(.3, .16, .08, hairM, 0, -.03, -.13)); for (const s of [-1, 1]) head.add(bx(.05, .14, .08, hairM, s * .15, -.04, -.04)); }
  if (st.hairLen >= 2) { head.add(bx(.28, .34, .06, hairM, 0, -.2, -.15)); for (const s of [-1, 1]) head.add(bx(.06, .28, .07, hairM, s * .15, -.17, -.03)); }
  const beardM = std(new THREE.Color(st.skin).lerp(new THREE.Color(st.hair), st.beard === 1 ? .35 : 1).getHex(), 1);
  if (st.beard === 1) head.add(mesh(new THREE.SphereGeometry(.125, 12, 8), beardM, 0, -.075, .045, false)).scale.set(1.1, .8, .95);
  if (st.beard === 2) { head.add(mesh(new THREE.SphereGeometry(.13, 12, 8), beardM, 0, -.1, .05, false)).scale.set(1.15, 1, 1); head.add(bx(.1, .09, .06, beardM, 0, -.17, .12)); }
  if (st.beard === 3) head.add(bx(.05, .08, .04, beardM, 0, -.12, .15));
  if (st.stache) head.add(bx(.15, .03, .035, hairM, 0, -.06, .152));
  head.add(bx(.06, .01, .02, std(0x6a2a22, .8), 0, -.095, .152));
  const hat = new THREE.Group(); hat.position.y = .12; head.add(hat); c.hat = hat; hat.userData.home = {parent: head, pos: new V(0, .12, 0)};
  if (st.hat) {
    hat.add(cyl(.31, .31, .02, M(st.hat), 0, 0, 0, 26));
    for (const s of [-1, 1]) { const up = cyl(.08, .08, .02, M(st.hat), s * .3, .03, 0, 8); up.rotation.z = s * .5; hat.add(up); }
    hat.add(cyl(.15, .172, .18, M(st.hat), 0, .09, 0, 18)); hat.add(cyl(.172, .172, .035, M(st.band), 0, .035, 0, 18));
    const pinch = bx(.14, .03, .02, M(st.hat), 0, .185, .13); hat.add(pinch); hat.add(cyl(.12, .12, .012, M(st.hat), 0, .18, 0, 14));
  } else { const hb = mesh(new THREE.TorusGeometry(.165, .02, 6, 18), M(st.band), 0, .06, 0); hb.rotation.x = PI / 2; hat.add(hb); }
  for (const [k, s] of [['r', -1], ['l', 1]]) {
    const sh = new THREE.Group(); sh.position.set(s * .29, .58, 0); body.add(sh);
    sh.add(mesh(new THREE.SphereGeometry(.078, 10, 8), M(top), 0, 0, 0)); sh.add(limb(.3, .062, M(top)));
    const el = new THREE.Group(); el.position.y = -.3; sh.add(el);
    el.add(limb(.27, .052, st.rolled ? SK : M(top)));
    if (st.rolled) { const cuff = mesh(new THREE.TorusGeometry(.056, .016, 5, 10), M(st.shirt), 0, -.02, 0); cuff.rotation.x = PI / 2; el.add(cuff); }
    const hand = mesh(new THREE.SphereGeometry(.054, 10, 8), st.gloves ? std(0x1c1410, .6) : SK, 0, -.3, 0); el.add(hand);
    c.arm[k] = {sh, el, hand, cur: Object.assign({}, REST[k])};
  }
  c.tgt = {r: Object.assign({}, REST.r), l: Object.assign({}, REST.l)};
  c.gun = makeGun(); c.gun.position.set(0, -.33, 0); c.gun.visible = false; c.arm.r.el.add(c.gun);
  c.stackG = new THREE.Group(); g.add(c.stackG);
  c.label = new THREE.Sprite(new THREE.SpriteMaterial({transparent: true, depthTest: false}));
  c.label.position.set(g.position.x, 2.0, g.position.z); c.label.scale.set(.85, .37, 1); c.label.renderOrder = 10;
  scene.add(g); scene.add(c.label);
  return c;
}
function setPose(c, r, l) { c.tgt.r = Object.assign({}, r || REST.r); c.tgt.l = Object.assign({}, l || REST.l); }
function relax(c) { if (c.fallen) return; setPose(c); c.lean = 0; c.yaw = 0; }
function setStack(c, n) {
  if (c.stack === n) return; c.stack = n; while (c.stackG.children.length) c.stackG.remove(c.stackG.children[0]);
  for (let i = 0; i < n; i++) { const m = makeCard(null); m.rotation.set(PI, (i - n / 2) * .06, 0); m.position.set((i - (n - 1) / 2) * .05, TY + .012 + i * .002, .62); c.stackG.add(m); }
}
function labelTex(c, seat, turn) {
  const key = [seat.name, seat.pulls, seat.alive, turn, seat.id === S.you].join('|'); if (c.key === key) return; c.key = key;
  const t = tex(256, 112, (x, w, h) => {
    x.fillStyle = turn ? 'rgba(200,160,74,.92)' : 'rgba(20,12,7,.78)'; x.beginPath(); x.roundRect ? x.roundRect(4, 4, w - 8, h - 8, 14) : x.rect(4, 4, w - 8, h - 8); x.fill();
    x.strokeStyle = '#c8a04a'; x.lineWidth = 3; x.stroke(); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = turn ? '#2a1b12' : seat.alive ? '#f0e7d3' : '#9a8a70'; x.font = 'bold 36px Georgia,serif'; x.fillText(seat.name + (seat.id === S.you ? ' (you)' : ''), w / 2, 36);
    for (let i = 0; i < 6; i++) {
      const cx = 44 + i * 33, cy = 82; x.beginPath(); x.arc(cx, cy, 11, 0, TAU);
      const fatal = !seat.alive && i === seat.pulls - 1; x.fillStyle = fatal ? '#b3261e' : i < seat.pulls ? '#8a6d2a' : '#120b07'; x.fill(); x.strokeStyle = turn ? '#2a1b12' : '#c8a04a'; x.lineWidth = 2; x.stroke();
    }
  });
  if (c.label.material.map) c.label.material.map.dispose(); c.label.material.map = t; c.label.material.needsUpdate = true;
}

/* ------------------------------------------------ model-based characters */
const WRIST = {rest: [.2, 1.0, .38], play: [.1, 1.0, .62], point: [.12, 1.42, .7], up: [.22, 2.0, .05], guard: [.16, 1.5, .3], limp: [.25, .82, .02]};
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), qd = new THREE.Quaternion(), ee = new THREE.Euler(), m4 = new THREE.Matrix4();
function ik2(S, W, l1, l2, pole, out) {                 // returns elbow position; out = {u, f} unit directions
  const d0 = v3.copy(W).sub(S), dist = clamp(d0.length(), .05, l1 + l2 - .005), u = d0.normalize();
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const pp = pole.clone(); pp.addScaledVector(u, -pp.dot(u)); if (pp.lengthSq() < 1e-6) pp.set(0, -1, 0); pp.normalize();
  const E = S.clone().addScaledVector(u, a).addScaledVector(pp, h), Wc = S.clone().addScaledVector(u, dist);
  out.u = E.clone().sub(S).normalize(); out.f = Wc.sub(E).normalize(); return E;
}
function makeModelChar(seat, idx, a) {
  const inst = window.Outlaws && Outlaws.instance(idx); if (!inst) return null;
  const B = inst.bones, bd = inst.bind, g = new THREE.Group();
  const c = {id: seat.id, g, model: true, inst, B, bd, fallen: false, spin: 0, laugh: 0, lean: 0, yaw: 0, ph: rnd(0, 6), key: '', stack: -1, arm: {}, baseLean: .2, sLean: .2, sYaw: 0, hp: 0, hy: 0};
  g.position.set(Math.sin(a) * SR, 0, Math.cos(a) * SR); g.rotation.y = a + PI; g.add(inst.root);
  c.head = new THREE.Object3D(); c.head.position.copy(bd.head).sub(bd.neck); B.head.add(c.head);
  c.hat = inst.hat || new THREE.Object3D(); if (!inst.hat) B.head.add(c.hat);
  for (const [k, fa, wr, el] of [['r', B.faR, bd.wrR, bd.elR], ['l', B.faL, bd.wrL, bd.elL]]) {
    const hand = new THREE.Object3D(); hand.position.copy(wr).sub(el); fa.add(hand); c.arm[k] = {hand};
  }
  c.len = {L: [bd.elL.distanceTo(bd.shL), bd.wrL.distanceTo(bd.elL)], R: [bd.elR.distanceTo(bd.shR), bd.wrR.distanceTo(bd.elR)]};
  c.bindU = {L: bd.elL.clone().sub(bd.shL).normalize(), R: bd.elR.clone().sub(bd.shR).normalize()};
  c.bindF = {L: bd.wrL.clone().sub(bd.elL).normalize(), R: bd.wrR.clone().sub(bd.elR).normalize()};
  c.wt = {L: new V(...WRIST.rest), R: new V(-WRIST.rest[0], WRIST.rest[1], WRIST.rest[2])};
  c.pole = {L: new V(.5, -1, -.3), R: new V(-.5, -1, -.3)};
  c.tgt = {r: Object.assign({}, REST.r), l: Object.assign({}, REST.l)};
  c.gun = makeGun(); c.gun.visible = false; c.gun.position.copy(bd.wrR).sub(bd.elR); B.faR.add(c.gun); c.holGun = null;
  c.stackG = new THREE.Group(); g.add(c.stackG);
  c.label = new THREE.Sprite(new THREE.SpriteMaterial({transparent: true, depthTest: false}));
  c.label.position.set(g.position.x, 2.08, g.position.z); c.label.scale.set(.85, .37, 1); c.label.renderOrder = 10;
  scene.add(g); scene.add(c.label);
  return c;
}
function poseTarget(c, side) {
  const name = (side === 'R' ? c.tgt.r : c.tgt.l).n || 'rest', sg = side === 'R' ? -1 : 1, bd = c.bd;
  if (name === 'aim' && side === 'R') { c.head.getWorldPosition(v1); c.g.worldToLocal(v1); return {w: new V(v1.x - .34, v1.y - .07, v1.z), pole: new V(-1, -.15, 0)}; }
  const w = WRIST[name] || WRIST.rest;
  return {w: new V(w[0] * sg, w[1], w[2]), pole: name === 'up' ? new V(.3 * sg, -.3, -1) : new V(.5 * sg, -1, -.3)};
}
function updateModelChar(c, dt, t) {
  const B = c.B, bd = c.bd, u = Math.min(1, dt * 6), laughing = c.laugh > T;
  const wantLean = c.fallen ? 0 : c.baseLean + c.lean + (laughing ? -.12 : 0);
  c.sLean += (wantLean - c.sLean) * u; c.sYaw += (c.yaw - c.sYaw) * Math.min(1, dt * 4);
  const br = Math.sin(t * 1.6 + c.ph) * .012 + (laughing ? Math.sin(t * 17 + c.ph) * .03 : 0);
  ee.set(c.sLean + br, c.sYaw, 0); B.spine.quaternion.setFromEuler(ee);
  // head look
  let f = null; if (S.phase === 'reveal' && S.result) f = chars.get(S.result.loser); else if (S.phase === 'playing' && S.current != null) f = chars.get(S.current);
  if (f && f !== c && !f.fallen) f.head.getWorldPosition(v1); else v1.set(0, 1.1, 0);
  c.g.worldToLocal(v1);
  let hy = clamp(Math.atan2(v1.x, v1.z) - c.sYaw, -1.0, 1.0) + Math.sin(t * .7 + c.ph) * .05, hp = clamp(Math.atan2(bd.head.y - v1.y, Math.hypot(v1.x, v1.z)), -.4, .45) - c.sLean * .8;
  if (c.fallen) { hy = 0; hp = .5; } else if (laughing) hp -= .3 + Math.sin(t * 17) * .08;
  c.hy += (hy - c.hy) * Math.min(1, dt * 4); c.hp += (hp - c.hp) * Math.min(1, dt * 4);
  ee.set(c.hp, c.hy, 0); B.head.quaternion.setFromEuler(ee);
  // arms: two-bone IK toward the wrist target of the current pose
  const spineQ = B.spine.quaternion, out = {};
  for (const side of ['L', 'R']) {
    const tg = poseTarget(c, side), k = 1 - Math.exp(-dt * 7);
    c.wt[side].lerp(tg.w, k); c.pole[side].lerp(tg.pole, k);
    const sh = side === 'L' ? bd.shL : bd.shR, [l1, l2] = c.len[side];
    const Sa = sh.clone().sub(bd.hip).applyQuaternion(spineQ).add(bd.hip);
    ik2(Sa, c.wt[side], l1, l2, c.pole[side], out);
    const ua = B['ua' + side], fa = B['fa' + side];
    qa.setFromUnitVectors(c.bindU[side], out.u);                         // upper arm, world (group) space
    qb.copy(spineQ).invert().multiply(qa); ua.quaternion.copy(qb);
    qc.setFromUnitVectors(c.bindF[side], out.f);                         // forearm, world space
    if (bd.roll) { qd.setFromAxisAngle(out.f, (side === 'L' ? 1 : -1) * bd.roll); qc.premultiply(qd); }   // turn palms down
    fa.quaternion.copy(qa).invert().multiply(qc);
    if (side === 'R') {                                                  // keep the revolver along the forearm, grip down
      const barrel = out.f, down = new V(0, -1, 0).addScaledVector(barrel, barrel.y).normalize();
      const gy = barrel.clone().negate(), gz = down.clone().negate(), gx = new V().crossVectors(gy, gz).normalize();
      m4.makeBasis(gx, gy, gz); const qg = new THREE.Quaternion().setFromRotationMatrix(m4);
      c.gun.quaternion.copy(qc).invert().multiply(qg);
    }
  }
  if (c.spin) c.gun.userData.drum.rotation.y += dt * c.spin;
}

/* ------------------------------------- Mixamo-rigged characters (seated, real animation) */
const rqA = new THREE.Quaternion(), rqB = new THREE.Quaternion(), rqD = new THREE.Quaternion(), rA = new V(), rB = new V(), rC = new V(), rD = new V(), rE = new V();
function rotBone(bone, q, w) {                       // apply a world-space rotation to a bone, blended by weight w
  const orig = bone.quaternion.clone(); bone.getWorldQuaternion(rqA); bone.parent.getWorldQuaternion(rqB);
  rqA.premultiply(q); const target = rqB.invert().multiply(rqA);
  bone.quaternion.slerpQuaternions(orig, target, w === undefined ? 1 : w); bone.updateMatrixWorld(true);
}
function makeRiggedChar(seat, idx, a) {
  const rig = window.Rigged && Rigged.instance(idx); if (!rig) return null;
  const g = new THREE.Group(), c = {id: seat.id, g, rig, fallen: false, spin: 0, laugh: 0, lean: 0, yaw: 0, ph: rnd(0, 6), key: '', stack: -1, arm: {}, sLean: 0, sYaw: 0, hy: 0, hp: 0, prevR: 'rest', prevL: 'rest', prevLaugh: false, prevLean: false, curCue: null, ik: {w: 0, target: 0, mode: 'play'}};
  g.position.set(Math.sin(a) * SR, 0, Math.cos(a) * SR); g.rotation.y = a + PI;
  const wood = std(0x5a3a1e, .8);
  const LIFT = .2;                                         // seated characters sit higher, on bar stools
  g.add(bx(.5, .06, .5, wood, 0, .5 + LIFT, -.03)); g.add(bx(.5, .62, .05, wood, 0, .82 + LIFT, -.3));
  for (const lx of [-.22, .22]) for (const lz of [-.24, .2]) g.add(cyl(.025, .025, .5 + LIFT, wood, lx, (.5 + LIFT) / 2, lz, 6));
  const rest = cyl(.02, .02, .5, std(0xc8a04a, .3, .8), 0, .2, .4, 8); rest.rotation.z = PI / 2; g.add(rest);   // brass foot rest
  rig.obj.position.y = LIFT; g.add(rig.obj);
  c.head = new THREE.Object3D(); g.add(c.head); c.hat = new THREE.Object3D(); g.add(c.hat);
  c.arm.r = {hand: new THREE.Object3D()}; c.arm.l = {hand: new THREE.Object3D()}; g.add(c.arm.r.hand, c.arm.l.hand);
  c.tgt = {r: Object.assign({}, REST.r), l: Object.assign({}, REST.l)};
  c.gun = makeGun(); c.gun.visible = false; g.add(c.gun); c.holGun = null;
  c.stackG = new THREE.Group(); g.add(c.stackG);
  c.label = new THREE.Sprite(new THREE.SpriteMaterial({transparent: true, depthTest: false}));
  c.label.position.set(g.position.x, 2.2, g.position.z); c.label.scale.set(.85, .37, 1); c.label.renderOrder = 10;
  c.cue = (name, o) => {
    o = o || {}; c.curCue = name; for (const k in rig.ov) if (k !== name) rig.ov[k].target = 0;
    const v = name && rig.ov[name]; if (!v) return; const ac = v.action;
    ac.reset(); ac.paused = false; ac.enabled = true; ac.clampWhenFinished = true; ac.setLoop(o.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    v.target = 1; v.once = !o.loop && !o.hold; v.hold = !!o.hold; ac.play();
  };
  scene.add(g); scene.add(c.label);
  return c;
}
function updateRiggedChar(c, dt, t) {
  const R = c.rig, B = R.B, g = c.g, u = Math.min(1, dt * 6);
  // 1. pose names set by the game flow -> animation cues
  const rn = c.tgt.r.n || 'rest', ln = c.tgt.l.n || 'rest';
  if (rn !== c.prevR || ln !== c.prevL) {
    c.prevR = rn; c.prevL = ln; const n = rn !== 'rest' ? rn : ln, pick = arr => arr[(Math.random() * arr.length) | 0];
    if (n === 'point') c.cue('point'); else if (n === 'guard') c.cue(pick(['hit1', 'hit2', 'hit3', 'hit4'])); else if (n === 'up') c.cue(pick(['cheer', 'victory']), {loop: true});
    else if (n === 'limp') c.cue('die', {hold: true}); else c.cue(null);
    c.ik.target = (rn === 'play' || rn === 'aim') ? 1 : 0; if (c.ik.target) c.ik.mode = rn;
  }
  const laughing = c.laugh > T;
  if (laughing !== c.prevLaugh) { c.prevLaugh = laughing; if (laughing) c.cue('laugh', {loop: true}); else if (c.curCue === 'laugh') c.cue(null); }
  if (c.lean < -.2 && !c.prevLean) { c.prevLean = true; if (!c.fallen) c.cue('disbelief'); } else if (c.lean > -.05) c.prevLean = false;
  // 2. layer weights, then advance the animation
  let sum = 0;
  for (const o of Object.values(R.ov)) { o.w += (o.target - o.w) * Math.min(1, dt * (o.target ? 8 : 5)); o.action.setEffectiveWeight(o.w); sum += o.w; if (o.once && o.target && o.action.time >= o.dur - .08) o.target = 0; }
  R.upperIdle.setEffectiveWeight(clamp(1 - sum, 0, 1)); R.mixer.update(dt); g.updateMatrixWorld(true);
  if (!c.fallen) {
    // 3. lean / yaw on the spine, then head look
    c.sLean += (c.lean - c.sLean) * u; c.sYaw += (c.yaw - c.sYaw) * Math.min(1, dt * 4);
    const ax = rA.set(1, 0, 0).transformDirection(g.matrixWorld).clone(), ay = rB.set(0, 1, 0).transformDirection(g.matrixWorld).clone();
    rqD.setFromAxisAngle(ay, c.sYaw).multiply(new THREE.Quaternion().setFromAxisAngle(ax, c.sLean * .8)); rotBone(B.spine1, rqD);
    let f = null; if (S.phase === 'reveal' && S.result) f = chars.get(S.result.loser); else if (S.phase === 'playing' && S.current != null) f = chars.get(S.current);
    if (f && f !== c && !f.fallen) f.head.getWorldPosition(rC); else rC.set(0, 1.1, 0);
    B.head.getWorldPosition(rD); const fl = g.worldToLocal(rC.clone()), hl = g.worldToLocal(rD.clone());
    const hy = clamp(Math.atan2(fl.x - hl.x, fl.z - hl.z) - c.sYaw, -.9, .9) * .8 + Math.sin(t * .7 + c.ph) * .04, hp = clamp(Math.atan2(hl.y - fl.y, Math.hypot(fl.x - hl.x, fl.z - hl.z)), -.35, .4) * .7;
    c.hy += (hy - c.hy) * Math.min(1, dt * 4); c.hp += (hp - c.hp) * Math.min(1, dt * 4);
    rqD.setFromAxisAngle(ay, c.hy).multiply(new THREE.Quaternion().setFromAxisAngle(ax, c.hp)); rotBone(B.head, rqD);
  }
  // 4. right-arm IK (reach to the pile, or revolver to the temple)
  c.ik.w += (c.ik.target - c.ik.w) * Math.min(1, dt * (c.ik.target ? (c.ik.mode === 'aim' ? 1.3 : 7) : 5));
  B.rArm.getWorldPosition(rA); B.rFore.getWorldPosition(rB); B.rHand.getWorldPosition(rC);
  if (c.ik.w > .01 && !c.fallen) {
    const sh = rA.clone(), el = rB.clone(), wr = rC.clone(), l1 = sh.distanceTo(el), l2 = el.distanceTo(wr), out = {}; let tg, pole, fdir = null;
    if (c.ik.mode === 'aim') {          // elbow out, forearm (= barrel) pointing at the temple
      B.head.getWorldPosition(rD); rE.set(0, 1, 0).transformDirection(B.head.matrixWorld).multiplyScalar(.1); rD.add(rE);
      const hl = g.worldToLocal(rD.clone()), shl = g.worldToLocal(sh.clone()), dl = new V(1, .12, .05).normalize(), tpt = new V(hl.x - .09, hl.y, hl.z);
      const wl = tpt.clone().addScaledVector(dl, -.285), e2 = wl.clone().addScaledVector(dl, -l2), off = e2.clone().sub(shl);
      if (off.length() > l1) { off.setLength(l1); e2.copy(shl).add(off); }
      out.u = g.localToWorld(e2).sub(sh).normalize(); fdir = dl.clone().transformDirection(g.matrixWorld);
    } else { tg = new V(0, TY + .08, 0); pole = new V(-.5, -1, -.3).transformDirection(g.matrixWorld); ik2(sh, tg, l1, l2, pole, out); }
    rotBone(B.rArm, rqD.setFromUnitVectors(el.clone().sub(sh).normalize(), out.u.clone()), c.ik.w);
    B.rFore.getWorldPosition(rB); B.rHand.getWorldPosition(rC);
    const curF = rC.clone().sub(rB).normalize(); let want;
    if (fdir) want = fdir; else { want = tg.clone().sub(rB); if (want.length() > l2) want.setLength(l2); want.normalize(); }
    rotBone(B.rFore, rqD.setFromUnitVectors(curF, want), c.ik.w);
  }
  // 5. proxies the rest of the game reads (head, hand), and the revolver in the hand
  B.head.getWorldPosition(rD); rE.set(0, 1, 0).transformDirection(B.head.matrixWorld).multiplyScalar(.09); c.head.position.copy(g.worldToLocal(rD.add(rE)));
  B.rFore.getWorldPosition(rB); B.rHand.getWorldPosition(rC); c.arm.r.hand.position.copy(g.worldToLocal(rC.clone())); B.lHand.getWorldPosition(rD); c.arm.l.hand.position.copy(g.worldToLocal(rD.clone()));
  if (c.gun.visible) {
    const barrel = rC.clone().sub(rB).normalize(), down = new V(0, -1, 0).addScaledVector(barrel, barrel.y).normalize();
    const gy = barrel.clone().negate(), gz = down.clone().negate(), gx = new V().crossVectors(gy, gz).normalize();
    m4.makeBasis(gx, gy, gz); rqA.setFromRotationMatrix(m4); g.getWorldQuaternion(rqB); c.gun.quaternion.copy(rqB.invert().multiply(rqA));
    c.gun.position.copy(g.worldToLocal(rC.clone().addScaledVector(barrel, .03)));
  }
  if (c.spin) c.gun.userData.drum.rotation.y += dt * c.spin;
}

/* ------------------------------------------------------------- the room */
function build() {
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x0d0805); scene.fog = new THREE.FogExp2(0x1a0f08, .04);
  cam = new THREE.PerspectiveCamera(62, 1, .05, 60); scene.add(cam);
  backMat = std(0xffffff, .6, 0, {map: cardBack()}); sideMat = std(0xe9dcc0, .8);
  scene.add(new THREE.HemisphereLight(0xb08a62, 0x2a1a10, .7));
  const fill = new THREE.PointLight(0xffd9a8, .55, 10, 1.5); fill.position.set(0, 2.6, 0); scene.add(fill);
  const spot = new THREE.SpotLight(0xffd9a0, 1.9, 16, .75, .55, 1); spot.position.set(0, 4.3, 0); spot.target.position.set(0, TY, 0);
  spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -.0006; scene.add(spot, spot.target);
  const floor = mesh(new THREE.PlaneGeometry(26, 26), std(0xffffff, .9, 0, {map: woodTex('#5a3a22', [7, 7])}), 0, 0, 0); floor.rotation.x = -PI / 2; floor.castShadow = false; scene.add(floor);
  const wallMat = std(0xffffff, .95, 0, {map: woodTex('#4a2f1c', [5, 2])});
  const walls = [[0, -9, 0], [0, 9, PI], [-9, 0, PI / 2], [9, 0, -PI / 2]];
  for (const [x, z, ry] of walls) { const w = mesh(new THREE.PlaneGeometry(18, 5.2), wallMat, x, 2.6, z, false); w.rotation.y = ry; w.receiveShadow = true; scene.add(w); }
  const ceil = mesh(new THREE.PlaneGeometry(18, 18), std(0x2a1a10, .95), 0, 5.2, 0, false); ceil.rotation.x = PI / 2; scene.add(ceil);
  const beam = std(0x2a1709, .9);
  for (let i = -3; i <= 3; i++) scene.add(bx(.25, .3, 18, beam, i * 2.6, 5, 0));
  // table
  const felt = tex(512, 512, (x, w, h) => {
    x.fillStyle = '#1d4a38'; x.fillRect(0, 0, w, h); for (let i = 0; i < 7000; i++) { x.fillStyle = `rgba(255,255,255,${rnd(0, .04)})`; x.fillRect(rnd(0, w), rnd(0, h), 1.5, 1.5); }
    x.strokeStyle = '#c8a04a'; x.lineWidth = 4; x.beginPath(); x.arc(w / 2, h / 2, w * .44, 0, TAU); x.stroke(); x.lineWidth = 1.5; x.beginPath(); x.arc(w / 2, h / 2, w * .41, 0, TAU); x.stroke();
    x.fillStyle = 'rgba(200,160,74,.35)'; x.font = '70px Georgia'; x.textAlign = 'center'; x.fillText('\u2660 \u2665 \u2666 \u2663', w / 2, h / 2 + 24);
  });
  scene.add(cyl(TR, TR, .06, std(0xffffff, .95, 0, {map: felt}), 0, TY - .03, 0, 48));
  const rim = mesh(new THREE.TorusGeometry(TR, .06, 10, 56), std(0x4a2a14, .55), 0, TY, 0); rim.rotation.x = PI / 2; scene.add(rim);
  scene.add(cyl(.12, .2, .9, std(0x3a2210, .7), 0, .45, 0, 12), cyl(.7, .75, .08, std(0x3a2210, .7), 0, .05, 0, 24));
  // hanging lamp
  const lampMat = std(0xffe0a0, .4, 0, {emissive: 0xffb050, emissiveIntensity: 1.2});
  scene.add(cyl(.01, .01, 1.4, std(0x111111), 0, 4.5, 0, 4), cyl(.08, .42, .3, std(0x2a2a2a, .5, .7), 0, 3.75, 0, 16), mesh(new THREE.SphereGeometry(.14, 12, 10), lampMat, 0, 3.62, 0, false));
  // bar counter + bottles
  scene.add(bx(7, 1.1, .9, std(0x3a2210, .6), 0, .55, -8.2), bx(7.2, .08, 1.0, std(0x5a3a1e, .5), 0, 1.12, -8.2), bx(7, 3, .2, std(0x2a1709, .9), 0, 2.2, -8.9));
  const cols = [0x8a5a1a, 0x2a6a3a, 0x6a2a1a, 0xc8a04a, 0x3a5a7a];
  for (const sy of [1.7, 2.4]) {
    scene.add(bx(6.6, .05, .3, std(0x5a3a1e), 0, sy, -8.7));
    for (let i = 0; i < 22; i++) { const m = cyl(.05, .06, .3, std(cols[i % 5], .25, .1, {transparent: true, opacity: .85}), -3.1 + i * .29, sy + .17, -8.7, 8); scene.add(m); scene.add(cyl(.02, .03, .1, std(cols[i % 5], .3), m.position.x, sy + .37, -8.7, 6)); }
  }
  // barrels, crates, window, posters, doors
  for (const [x, z] of [[-6, -6.5], [-5.2, -7.2], [6.5, -6], [7.4, 4]]) { scene.add(cyl(.45, .45, .9, std(0x5a3a1e, .8), x, .45, z, 14)); for (const hy of [.2, .7]) { const r = mesh(new THREE.TorusGeometry(.46, .02, 5, 16), std(0x222222, .5, .8), x, hy, z); r.rotation.x = PI / 2; scene.add(r); } }
  for (const [x, z, s] of [[-7.5, 5, .8], [-7.4, 6, .6], [6.2, 6.5, .7]]) scene.add(bx(s, s, s, std(0x7a5a32, .85), x, s / 2, z));
  const win = tex(256, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9fc2e8'); g.addColorStop(1, '#f2d39b'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#2a1709'; x.fillRect(w / 2 - 4, 0, 8, h); x.fillRect(0, h / 2 - 4, w, 8); });
  const wn = mesh(new THREE.PlaneGeometry(2.2, 2), new THREE.MeshBasicMaterial({map: win}), 8.95, 2.6, -3, false); wn.rotation.y = -PI / 2; scene.add(wn);
  const posterT = tex(256, 340, (x, w, h) => { x.fillStyle = '#d8c394'; x.fillRect(0, 0, w, h); x.strokeStyle = '#3a2a1a'; x.lineWidth = 6; x.strokeRect(10, 10, w - 20, h - 20); x.fillStyle = '#3a2a1a'; x.textAlign = 'center'; x.font = 'bold 54px Georgia'; x.fillText('WANTED', w / 2, 80); x.font = '20px Georgia'; x.fillText('FOR LYING AT CARDS', w / 2, 112); x.font = '110px Georgia'; x.fillText('\u2639', w / 2, 230); x.font = 'bold 36px Georgia'; x.fillText('$500', w / 2, 300); });
  for (const [x, y, z, ry] of [[-8.93, 2.6, 2, PI / 2], [-8.93, 2.5, -2.5, PI / 2], [3.5, 2.6, 8.93, PI]]) { const p = mesh(new THREE.PlaneGeometry(.9, 1.2), new THREE.MeshStandardMaterial({map: posterT, roughness: 1}), x, y, z, false); p.rotation.y = ry; scene.add(p); }
  const doorM = std(0x6a4524, .8);
  for (const s of [-1, 1]) { const d = bx(.55, 1.3, .05, doorM, s * .3, 1.15, 8.9); scene.add(d); }
  // wall lamps with flicker
  for (const [x, z] of [[-8.6, -4], [-8.6, 4], [8.6, 3], [3, -8.6], [-3, -8.6]]) {
    scene.add(mesh(new THREE.SphereGeometry(.12, 10, 8), lampMat, x, 3.2, z, false));
    const pl = new THREE.PointLight(0xff9a40, .9, 9, 2); pl.position.set(x * .97, 3.1, z * .97); pl.userData.base = .9; pl.userData.ph = rnd(0, 6); scene.add(pl); lamps.push(pl);
  }
  // dust + haze
  const dg = new THREE.BufferGeometry(), N = 450, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = rnd(-7, 7); pos[i * 3 + 1] = rnd(.2, 4.8); pos[i * 3 + 2] = rnd(-7, 7); }
  dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dust = new THREE.Points(dg, new THREE.PointsMaterial({size: .05, map: glow('rgba(255,230,180,1)', 'rgba(255,230,180,0)'), transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending})); scene.add(dust);
  const hz = new THREE.SpriteMaterial({map: glow('rgba(170,150,130,.55)', 'rgba(170,150,130,0)'), transparent: true, opacity: .16, depthWrite: false});
  for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(hz); s.scale.set(7, 3, 1); s.position.set(rnd(-4, 4), rnd(3.2, 4.4), rnd(-4, 4)); s.userData.v = rnd(.05, .15) * (Math.random() < .5 ? -1 : 1); hazes.push(s); scene.add(s); }
  // sign, pile, flash, smoke, fp gun
  sign = new THREE.Sprite(new THREE.SpriteMaterial({transparent: true})); sign.position.set(0, 3.05, 0); sign.scale.set(1.3, .49, 1); scene.add(sign);
  pile = new THREE.Group(); scene.add(pile);
  flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({map: glow('rgba(255,245,200,1)', 'rgba(255,120,20,0)'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending})); scene.add(flashSprite);
  flashLight = new THREE.PointLight(0xffb060, 0, 7, 2); scene.add(flashLight);
  const sm = new THREE.SpriteMaterial({map: glow('rgba(205,200,190,.7)', 'rgba(205,200,190,0)'), transparent: true, depthWrite: false});
  for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(sm.clone()); s.visible = false; scene.add(s); puffs.push({s, v: new V(), age: 9, life: 1}); }
  const camLight = new THREE.DirectionalLight(0xffe8cc, .45); camLight.position.set(0, 1, 2); camLight.target.position.set(0, 0, -1); cam.add(camLight, camLight.target);
  fpGun = makeGun(); fpGun.scale.setScalar(1.6); fpGun.visible = false; cam.add(fpGun);
}
function setSign(text) {
  const t = tex(512, 192, (x, w, h) => {
    x.fillStyle = '#2a1a0e'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c8a04a'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20);
    x.fillStyle = '#c8a04a'; x.font = 'italic 26px Georgia'; x.textAlign = 'center'; x.fillText('Table card', w / 2, 46);
    x.fillStyle = '#e8c866'; x.font = 'bold 84px Georgia,serif'; x.textBaseline = 'middle'; x.fillText(text.toUpperCase(), w / 2, h / 2 + 22);
  });
  if (sign.material.map) sign.material.map.dispose(); sign.material.map = t; sign.material.needsUpdate = true;
  tween(.55, p => { const k = lerp(2.6, 1, p); sign.scale.set(1.3 * k, .49 * k, 1); sign.material.opacity = Math.min(1, p * 2); }, 0, easeO);
}

/* ------------------------------------------------------------ game flow */
function buildChars() {
  for (const c of chars.values()) { scene.remove(c.g); scene.remove(c.label); }
  chars.clear(); hats.splice(0).forEach(h => scene.remove(h.m));
  const n = S.seats.length, me = Math.max(0, S.seats.findIndex(s => s.id === S.you));
  const useRig = window.Rigged && Rigged.ready(), useModels = window.Outlaws && Outlaws.ready();
  S.seats.forEach((seat, i) => chars.set(seat.id, (useRig && makeRiggedChar(seat, i, ((i - me) / n) * TAU)) || (useModels && makeModelChar(seat, i, ((i - me) / n) * TAU)) || makeChar(seat, i, ((i - me) / n) * TAU)));
}
function clearPile(animated) {
  const old = pileCards.splice(0); lastPlay = []; extras.splice(0).forEach(e => scene.remove(e));
  old.forEach(m => { if (animated) tween(.4, p => m.scale.setScalar(1 - p), 0, easeIO); at(animated ? .45 : 0, () => pile.remove(m)); });
}
function pileTarget() { return new V(rnd(-.1, .1), TY + .014 + pileCards.length * .0046, rnd(-.1, .1)); }
function playCards(by, count) {
  const c = chars.get(by); if (!c) return; lastPlay = [];
  c.tgt.r = Object.assign({}, POSE.play); at(.6, () => relax(c));
  c.arm.r.hand.getWorldPosition(v1);
  for (let i = 0; i < count; i++) {
    const m = makeCard(null), s = v1.clone(), e = pileTarget(), ry = rnd(-.5, .5); m.rotation.set(PI, ry, 0); m.position.copy(s); pile.add(m);
    pileCards.push(m); lastPlay.push(m);
    tween(.5, p => { m.position.lerpVectors(s, e, p); m.position.y += Math.sin(p * PI) * .3; m.rotation.y = ry + (1 - p) * rnd(-.2, .2); }, i * .12 + .1, easeO);
  }
}
function headWorld(c, out) { c.head.getWorldPosition(out); return out; }
const extras = [];      // verdict sprites and lights of the current reveal
function mark(x, good) {
  const t = tex(256, 96, (cx, w, h) => {
    cx.fillStyle = good ? '#0f3a1b' : '#4a1210'; cx.fillRect(0, 0, w, h); cx.strokeStyle = good ? '#6fe08a' : '#ff5a4d'; cx.lineWidth = 7; cx.strokeRect(4, 4, w - 8, h - 8);
    cx.fillStyle = good ? '#8bf5a3' : '#ff7a6d'; cx.font = 'bold 52px Georgia,serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(good ? '\u2714 TRUE' : '\u2718 LIE', w / 2, h / 2 + 3);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthTest: false})); sp.position.set(x, TY + .45, 0); sp.scale.set(.01, .004, 1); sp.renderOrder = 11; scene.add(sp);
  const li = new THREE.PointLight(good ? 0x3fe070 : 0xff3a2a, 0, 2.4, 2); li.position.set(x, TY + .35, 0); scene.add(li);
  extras.push(sp, li); tween(.6, p => { sp.scale.set(.46 * p, .17 * p, 1); li.intensity = 2.6 * p; }, 0, easeO);
}
function reveal(r) {
  const caller = chars.get(r.caller), acc = chars.get(r.accused), L = chars.get(r.loser); if (!caller || !acc || !L) return;
  const n = r.cards.length, tl = window.RevealTL(n), ang = view === 'ov' ? orbitYaw : 0;
  // 1. the accusation
  acc.head.getWorldPosition(v1); caller.g.worldToLocal(v1); caller.tgt.r = Object.assign({}, POSE.point); caller.yaw = clamp(Math.atan2(v1.x, v1.z) * .7, -1, 1);
  shake = Math.max(shake, .45); at(tl.end - .8, () => relax(caller));
  // 2. the played cards come to the middle of the table, big, and turn over one by one: green = truth, red = lie
  while (lastPlay.length < n) { const m = makeCard(null); m.rotation.set(PI, 0, 0); m.position.copy(pileTarget()); pile.add(m); pileCards.push(m); lastPlay.push(m); }
  at(.7, () => { cine = {pos: new V(Math.sin(ang) * 1.25, TY + 1.75, Math.cos(ang) * 1.25), look: new V(0, TY + .1, 0), slow: true, fov: 52}; });
  r.cards.forEach((type, i) => {
    const m = lastPlay[lastPlay.length - n + i], good = type === S.table || type === 'Joker';
    const fm = faceMat(type).clone(); fm.emissive = new THREE.Color(good ? 0x1f7a2a : 0x9a1b14); fm.emissiveMap = fm.map; fm.emissiveIntensity = .6; m.material[2] = fm;
    const s0 = m.position.clone(), ry = m.rotation.y, x = (i - (n - 1) / 2) * .52, e = new V(x, TY + .06, 0), f0 = tl.flipStart + i * tl.gap;
    tween(.9, p => { m.position.lerpVectors(s0, e, p); m.position.y += Math.sin(p * PI) * .12; m.rotation.y = ry * (1 - p); m.scale.setScalar(1 + 1.3 * p); }, .9 + i * .12, easeIO);
    tween(tl.dur, p => { m.position.y = e.y + Math.sin(p * PI) * .42; m.rotation.x = PI * (1 - p); }, f0, easeIO);
    at(f0 + tl.dur * .85, () => mark(x, good));
  });
  // 3. only after the verdict does the loser pick up the revolver: slow build-up, spinning cylinder, heartbeat, then the shot
  const fpMe = r.loser === S.you && view === 'fp';
  at(tl.gun - .5, () => { cine = null; });
  at(tl.gun, () => {
    if (fpMe) {
      fpGun.visible = true; fpGun.rotation.set(-PI / 2, 0, 0); fpGun.position.set(.3, -.5, -.5);
      tween(1.9, p => { fpGun.position.set(lerp(.3, .03, p), lerp(-.5, -.07, p), lerp(-.5, -.46, p)); fpGun.rotation.set(-PI / 2, 0, lerp(.5, 0, p)); }, 0, easeIO);
    } else {
      L.gun.visible = true; if (L.holGun) L.holGun.visible = false; L.tgt.r = Object.assign({}, POSE.aim); L.lean = .1;
      headWorld(L, v1); v2.set(v1.x, 0, v1.z).normalize(); v3.set(-v2.z, 0, v2.x);
      cine = {pos: new V().copy(v1).addScaledVector(v2, -1.15).addScaledVector(v3, .35).setY(v1.y + .15), look: new V(v1.x, v1.y - .02, v1.z), slow: true};
      const base = cine.pos.clone(), dirIn = cine.look.clone().sub(base).normalize(), c0 = cine;
      tween(tl.fire - tl.gun, p => { if (cine === c0) cine.pos.copy(base).addScaledVector(dirIn, .55 * p); }, 0, easeIO);   // slow creep toward the face
    }
  });
  at(tl.spin, () => { L.spin = 26; tween(tl.fire - tl.spin - .5, p => { L.spin = 26 * (1 - p * .97); }, 0, easeIO); });
  at(tl.fire - .4, () => { L.spin = 0; });
  at(tl.fire, () => fire(r, L, fpMe));
  at(tl.fire + 3.2, () => { cine = null; fpGun.visible = false; L.gun.visible = false; if (L.holGun && !L.fallen) L.holGun.visible = true; relax(L); });
}
function flashAt(p, k) { flashSprite.position.copy(p); flashSprite.scale.setScalar(1.3 * k); flashSprite.material.opacity = 1; flashLight.position.copy(p); flashLight.intensity = 14 * k; }
function smoke(p, n) {
  for (let i = 0; i < n; i++) { const q = puffs[i % puffs.length]; q.s.visible = true; q.s.position.copy(p); q.s.scale.setScalar(.12); q.s.material.opacity = .7; q.v.set(rnd(-.4, .4), rnd(.2, .7), rnd(-.4, .4)); q.age = 0; q.life = rnd(1.4, 2.4); }
}
function fire(r, L, fpMe) {
  const mz = (fpMe ? fpGun : L.gun).userData.muzzle; mz.getWorldPosition(v1);
  for (const c of chars.values()) if (c !== L && !c.fallen) { c.lean = -.18; setPose(c, POSE.guard, POSE.guard); at(r.died ? 1.1 : .5, () => relax(c)); }
  if (r.died) {
    flashAt(v1, 1); smoke(v1, 14); shake = 1; slowUntil = performance.now() + 750; if (fpMe) { flashEl.style.opacity = 1; }
    L.fallen = true; L.label.position.y = 1.1; setPose(L, POSE.limp, POSE.limp);
    tween(.9, p => { L.g.rotation.x = -1.4 * p; L.g.position.y = .15 * Math.sin(p * PI) * 0 + (-.0 * p); }, .05, easeIO);
    const h = L.hat; scene.attach(h); hats.push({m: h, v: new V(rnd(-1.4, 1.4), 3.4, rnd(-1.4, 1.4)), w: new V(rnd(-6, 6), rnd(-8, 8), rnd(-6, 6))});
  } else {
    shake = .18; flashAt(v1, .12); L.lean = -.25; L.laugh = 0; at(.9, () => { L.lean = 0; });
  }
  // the other party of the accusation reacts
  const other = chars.get(r.loser === r.caller ? r.accused : r.caller);
  if (other && !other.fallen && other !== L) other.laugh = T + 2.2 + (r.died ? 0 : 0);
  S._lastShot = r; for (const c of chars.values()) c.key = '';
  refreshLabels(true);
}
function celebrate(wid) {
  const w = chars.get(wid); if (!w) return;
  setPose(w, POSE.up, POSE.up); w.laugh = T + 4;
  const h = w.hat; scene.attach(h); const s = h.position.clone(), e = new V(s.x, 2.6, s.z);
  tween(.7, p => { h.position.lerpVectors(s, e, p); h.rotation.y += .2; }, .2, easeO);
  tween(.6, p => { h.position.lerpVectors(e, s.clone().setY(s.y + .2), p); }, .95, easeIO);
  at(1.7, () => { const home = h.userData.home; (home ? home.parent : w.head).add(h); h.position.copy(home ? home.pos : new V(0, .12, 0)); h.rotation.set(0, 0, 0); });
}
function refreshLabels(force) {
  if (!S) return;
  for (const seat of S.seats) {
    const c = chars.get(seat.id); if (!c) continue;
    const hide = S.phase === 'reveal' && S.result && S.result.loser === seat.id && !force && !c.fallen && S.result.died;
    const sh = hide ? Object.assign({}, seat, {alive: true, pulls: seat.pulls - 1}) : seat;
    labelTex(c, sh, S.phase === 'playing' && S.current === seat.id && seat.alive);
  }
}
function sync(prev, cur) {
  if (!ready) return; S = cur; if (cur.phase === 'lobby') return;
  const key = cur.seats.map(s => s.id + ':' + s.name).join('|') + '#' + cur.you + (window.Rigged && Rigged.ready() ? 'r' : window.Outlaws && Outlaws.ready() ? 'm' : 'p');
  if (key !== charKey || cur.round < round) { buildChars(); charKey = key; clearPile(false); round = 0; }
  if (cur.round !== round) { if (round > 0) clearPile(true); round = cur.round; if (cur.table) setSign(cur.table + 's'); for (const c of chars.values()) relax(c); }
  const same = prev && prev.round === cur.round;
  if (same && prev.phase === 'playing' && cur.phase === 'playing' && cur.seq !== prev.seq && cur.last_play) playCards(cur.last_play.by, cur.last_play.count);
  if (prev && cur.phase === 'reveal' && prev.phase !== 'reveal' && cur.result) reveal(cur.result);
  if (prev && cur.phase === 'over' && prev.phase !== 'over') celebrate(cur.winner);
  for (const seat of cur.seats) {
    const c = chars.get(seat.id); if (!c) continue;
    setStack(c, seat.alive ? seat.cards : 0);
    const pending = cur.phase === 'reveal' && cur.result && cur.result.loser === seat.id && cur.result.died;
    if (!seat.alive && !c.fallen && !pending) { c.fallen = true; c.g.rotation.x = -1.4; c.label.position.y = 1.1; setPose(c, POSE.limp, POSE.limp); c.hat.visible = false; }
  }
  refreshLabels(false);
}

/* ----------------------------------------------------------- frame loop */
function updateChar(c, dt, t) {
  if (c.rig) return updateRiggedChar(c, dt, t);
  if (c.model) return updateModelChar(c, dt, t);
  for (const k of ['r', 'l']) {
    const a = c.arm[k], g = c.tgt[k], u = Math.min(1, dt * 7);
    for (const p of ['sx', 'sz', 'ex', 'ez']) a.cur[p] += (g[p] - a.cur[p]) * u;
    a.sh.rotation.set(a.cur.sx, 0, a.cur.sz); a.el.rotation.set(a.cur.ex, 0, a.cur.ez);
  }
  if (c.spin) c.gun.userData.drum.rotation.y += dt * c.spin;
  if (c.fallen) { c.head.rotation.x += (.5 - c.head.rotation.x) * Math.min(1, dt * 4); return; }
  const br = Math.sin(t * 1.6 + c.ph);
  c.torso.scale.set(1 + br * .012, 1 + br * .015, 1 + br * .012);
  const laughing = c.laugh > T;
  c.body.position.y = .6 + (laughing ? Math.abs(Math.sin(t * 17 + c.ph)) * .025 : 0);
  c.body.rotation.x += (c.lean + (laughing ? -.12 : 0) - c.body.rotation.x) * Math.min(1, dt * 6);
  c.body.rotation.y += (c.yaw - c.body.rotation.y) * Math.min(1, dt * 4);
  let f = null; if (S.phase === 'reveal' && S.result) f = chars.get(S.result.loser); else if (S.phase === 'playing' && S.current != null) f = chars.get(S.current);
  if (f && f !== c && !f.fallen) f.head.getWorldPosition(v1); else v1.set(0, 1.05, 0);
  c.g.worldToLocal(v1);
  const yaw = clamp(Math.atan2(v1.x, v1.z) - c.body.rotation.y, -1.1, 1.1), pitch = clamp(Math.atan2(1.4 - v1.y, Math.hypot(v1.x, v1.z)), -.45, .5);
  const sway = Math.sin(t * .7 + c.ph) * .05, u = Math.min(1, dt * 4);
  c.head.rotation.y += (yaw + sway - c.head.rotation.y) * u;
  c.head.rotation.x += (pitch + (laughing ? -.3 + Math.sin(t * 17) * .08 : 0) - c.head.rotation.x) * u;
}
function camUpdate(real, now) {
  const me = chars.get(S.you); let mode = view; if (mode === 'fp' && (!me || me.fallen)) mode = 'ov';
  let fov = mode === 'fp' ? 62 : 52;
  if (me) { me.head.visible = mode !== 'fp' || !!cine; me.hat.visible = me.head.visible && !hats.some(h => h.m === me.hat) && !me.fallen; }
  if (mode === 'fp') {
    me.head.getWorldPosition(v1); v2.set(v1.x, 0, v1.z).normalize(); v1.addScaledVector(v2, (me.model || me.rig) ? -.12 : .08); v1.y += .03;
    v1.x += Math.sin(now * .0006) * .01; v1.y += Math.sin(now * .0011) * .006;
    v3.set(0, 1.0, 0);
    let f = null; if (S.phase === 'playing' && S.current != null && S.current !== S.you) f = chars.get(S.current);
    if (S.phase === 'reveal' && S.result && S.result.loser !== S.you) f = chars.get(S.result.loser);
    if (f) { f.head.getWorldPosition(v2); v3.lerp(v2, .5); }
    camPos.lerp(v1, 1 - Math.exp(-real * 4)); camLook.lerp(v3, 1 - Math.exp(-real * 3));
  } else {
    orbitIdle += real; if (orbitIdle > 3) orbitYaw += real * .06;
    v1.set(Math.sin(orbitYaw) * 7.4, 5.2, Math.cos(orbitYaw) * 7.4); v3.set(0, 1.1, 0);
    camPos.lerp(v1, 1 - Math.exp(-real * 2.5)); camLook.lerp(v3, 1 - Math.exp(-real * 2.5));
  }
  if (cine) { camPos.lerp(cine.pos, 1 - Math.exp(-real * (cine.slow ? 1.7 : 5))); camLook.lerp(cine.look, 1 - Math.exp(-real * (cine.slow ? 2.4 : 7))); fov = cine.fov || 40; }
  sign.visible = !cine; for (const c of chars.values()) c.label.visible = !cine;
  cam.fov += (fov - cam.fov) * Math.min(1, real * 4); cam.updateProjectionMatrix();
  cam.position.copy(camPos); cam.lookAt(camLook);
  if (shake > .002) { cam.position.x += rnd(-1, 1) * shake * .09; cam.position.y += rnd(-1, 1) * shake * .09; cam.rotation.z += rnd(-1, 1) * shake * .03; shake *= Math.pow(.06, real); }
}
let swapCheck = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (S && S.phase !== 'lobby' && ++swapCheck % 20 === 0) {
    if (window.Rigged && Rigged.status().failed && window.Outlaws && !Outlaws.status().started) Outlaws.preload();
    const want = window.Rigged && Rigged.ready() ? 'r' : window.Outlaws && Outlaws.ready() ? 'm' : 'p';
    if (!charKey.endsWith(want)) sync(null, S);
  }
  if (!active || !ready || !S || !box.clientWidth) return;
  if (box.clientWidth !== W || box.clientHeight !== H) resize();
  const real = Math.min(.05, (now - lastNow) / 1000 || .016); lastNow = now;
  const dt = frozen ? 0 : real * (now < slowUntil ? .28 : 1); T += dt;
  for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; if (T < w.s) continue; const p = clamp((T - w.s) / w.d, 0, 1); w.fn(w.e(p)); if (p >= 1) tweens.splice(i, 1); }
  for (const s of sched.slice()) if (T >= s.t) { sched.splice(sched.indexOf(s), 1); s.fn(); }
  const t = now / 1000; for (const c of chars.values()) updateChar(c, dt, t);
  { const me0 = chars.get(S.you); if (me0 && me0.spin && fpGun.visible) fpGun.userData.drum.rotation.y += dt * me0.spin; }
  for (const h of hats) { if (h.v.lengthSq() === 0) continue; h.m.position.addScaledVector(h.v, dt); h.v.y -= 9 * dt; h.m.rotation.x += h.w.x * dt; h.m.rotation.y += h.w.y * dt; h.m.rotation.z += h.w.z * dt; if (h.m.position.y < .05) { h.m.position.y = .05; h.v.set(0, 0, 0); h.m.rotation.x = 0; h.m.rotation.z = 0; } }
  for (const q of puffs) { if (!q.s.visible) continue; q.age += dt; const k = q.age / q.life; if (k >= 1) { q.s.visible = false; continue; } q.s.position.addScaledVector(q.v, dt); q.s.scale.setScalar(.12 + k * 1.1); q.s.material.opacity = .7 * (1 - k); }
  flashSprite.material.opacity = Math.max(0, flashSprite.material.opacity - real * 5); flashLight.intensity = Math.max(0, flashLight.intensity - real * 60);
  const fo = parseFloat(flashEl.style.opacity || 0); if (fo > 0) flashEl.style.opacity = Math.max(0, fo - real * 1.6);
  for (const l of lamps) l.intensity = l.userData.base * (.88 + .12 * Math.sin(t * 7 + l.userData.ph) * Math.sin(t * 3.1 + l.userData.ph));
  const p = dust.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * .03; if (y > 4.9) y = .2; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t * .3 + i) * dt * .02); } p.needsUpdate = true;
  for (const h of hazes) { h.position.x += h.userData.v * dt; if (Math.abs(h.position.x) > 6) h.userData.v *= -1; }
  camUpdate(real, now);
  R.render(scene, cam);
}
function resize() {
  W = box.clientWidth; H = box.clientHeight; R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
}

/* ------------------------------------------------------------------ API */
window.Scene3D = {
  supported() { try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); } catch (e) { return false; } },
  init(el) {
    if (ready) return true; box = el;
    try {
      canvas = document.createElement('canvas'); canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
      R = new THREE.WebGLRenderer({canvas, antialias: true}); R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
      R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .95;
      box.prepend(canvas); build(); if (window.Rigged) Rigged.preload(); else if (window.Outlaws) Outlaws.preload();
      flashEl = document.createElement('div'); flashEl.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(circle,#fff 0,#ffd9a0 40%,#b3261e 100%);z-index:1'; box.appendChild(flashEl);
      let dragging = false, lx = 0;
      canvas.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; orbitIdle = 0; });
      addEventListener('pointerup', () => dragging = false);
      canvas.addEventListener('pointermove', e => { if (dragging && view === 'ov') { orbitYaw -= (e.clientX - lx) * .008; lx = e.clientX; orbitIdle = 0; } });
      ready = true; requestAnimationFrame(frame); return true;
    } catch (e) { console.error('3D init failed', e); ready = false; return false; }
  },
  sync, setActive(a) { active = !!a; if (a) { W = H = 0; } },
  setView(v) { view = v; if (v === 'ov') orbitYaw = 0; }, getView: () => view, isReady: () => ready,
  _dbg: {freeze(b) { frozen = !!b; }, setCine(p, l) { cine = p ? {pos: new V(...p), look: new V(...l)} : null; }, snapCine() { if (cine) { camPos.copy(cine.pos); camLook.copy(cine.look); } }, chars, get T() { return T; }, get scene() { return scene; }, get cam() { return cam; }, POSE, SR, TY, get S() { return S; }, reveal, fire, playCards}
};
})();
