/* Mixamo-rigged characters with real skeletal animation (Three.js r128).
   Loads 4 rigged GLB characters + animation clips; clips are split into a lower-body part (always the seated idle)
   and upper-body parts that can be layered on top (pointing, laughing, flinching...). */
(function () {
'use strict';
const CHARS = ['mixamo_outlaw1', 'mixamo_outlaw2', 'mixamo_outlaw3', 'mixamo_outlaw6'].map(n => 'static/rigged/' + n + '.glb');
const ANIMS = ['Sitting_Idle', 'Sitting_Laughing', 'Sitting_Disbelief', 'Cheering_While_Sitting', 'Sitting_Victory', 'Falling_Back_Death', 'Hit_Reaction', 'Hit_Reaction__1_', 'Hit_Reaction__2_', 'Hit_On_Side_Of_Head', 'Pointing'];
const KEY = {idle: 'Sitting_Idle', laugh: 'Sitting_Laughing', disbelief: 'Sitting_Disbelief', cheer: 'Cheering_While_Sitting', victory: 'Sitting_Victory', die: 'Falling_Back_Death', hit1: 'Hit_Reaction', hit2: 'Hit_Reaction__1_', hit3: 'Hit_Reaction__2_', hit4: 'Hit_On_Side_Of_Head', point: 'Pointing'};
const UPPER = /^mixamorig(Spine|Spine1|Spine2|Neck|Head|HeadTop_End|LeftShoulder|LeftArm|LeftForeArm|LeftHand|RightShoulder|RightArm|RightForeArm|RightHand)/;
const state = {started: false, chars: [], clips: {}, loaded: 0, failed: 0, total: CHARS.length + ANIMS.length};
function sub(clip, keep, name) { return new THREE.AnimationClip(name, clip.duration, clip.tracks.filter(t => keep(t.name)).map(t => t.clone())); }
function preload() {
  if (state.started) return; state.started = true;
  const loader = new THREE.GLTFLoader(); let chain = Promise.resolve();
  const done = ok => { ok ? state.loaded++ : state.failed++; };
  ANIMS.forEach(a => { chain = chain.then(() => new Promise(res => loader.load('static/anims/' + a + '.glb', g => { try { state.clips[a] = g.animations[0]; done(true); } catch (e) { done(false); } res(); }, undefined, () => { done(false); res(); }))); });
  CHARS.forEach((f, i) => { chain = chain.then(() => new Promise(res => loader.load(f, g => { try { prep(g.scene); state.chars[i] = g.scene; done(true); } catch (e) { console.error(e); done(false); } res(); }, undefined, e => { console.error('rigged load failed', f, e); done(false); res(); }))); });
}
function prep(scene) {
  scene.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true;
    const m = o.material;
    if (m && m.isMeshStandardMaterial) { m.metalness = 0; m.roughness = .85; if (m.map) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = .22; } }
  });
}
function ready() { return state.started && state.loaded === state.total && state.chars.filter(Boolean).length === CHARS.length; }
function instance(i) {
  const src = state.chars[i % CHARS.length]; if (!src) return null;
  const obj = THREE.SkeletonUtils.clone(src); obj.scale.setScalar(100);          // the converted models are 1/100 scale
  if (i >= CHARS.length) {                                                          // reused model: give it its own tint so it isn't an exact clone
    const tint = [0xc4d2ff, 0xffd0a8][(i - CHARS.length) % 2];
    obj.traverse(o => { if (o.isMesh && o.material) { o.material = o.material.clone(); if (o.material.color) o.material.color.setHex(tint); if (o.material.emissive) o.material.emissive.setHex(tint); } });
  }
  const bone = n => obj.getObjectByName('mixamorig' + n);
  const B = {hips: bone('Hips'), spine1: bone('Spine1'), head: bone('Head'), rArm: bone('RightArm'), rFore: bone('RightForeArm'), rHand: bone('RightHand'), lHand: bone('LeftHand')};
  const mixer = new THREE.AnimationMixer(obj), idle = state.clips[KEY.idle];
  const lower = mixer.clipAction(sub(idle, n => !UPPER.test(n), 'lowerIdle')), upperIdle = mixer.clipAction(sub(idle, n => UPPER.test(n), 'upperIdle'));
  lower.play(); upperIdle.play(); const off = Math.random() * idle.duration; lower.time = off; upperIdle.time = off;
  const ov = {};
  for (const k of Object.keys(KEY)) { if (k === 'idle') continue; const clip = sub(state.clips[KEY[k]], n => UPPER.test(n), k); const a = mixer.clipAction(clip); a.setEffectiveWeight(0); a.play(); a.paused = true; ov[k] = {name: k, action: a, w: 0, target: 0, once: false, hold: false, dur: clip.duration}; }
  return {obj, B, mixer, upperIdle, ov};
}
window.Rigged = {preload, instance, ready, status: () => ({started: state.started, loaded: state.loaded, failed: state.failed, total: state.total, chars: state.chars.filter(Boolean).length})};
})();
