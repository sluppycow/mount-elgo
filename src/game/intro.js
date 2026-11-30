// Morning intro: drive the ranger truck up the last stretch of road while D. Marsh talks on the walkie-talkie.
// Uses the same hand model as the viewmodel (the solved flashlight fist, re-used to hold the wheel and the walkie).
import * as THREE from 'three';
import { ROAD, ROAD_H, LOT, height } from '../geo.js';
import { buildHand, poseHand, aimForearm, skinMaterials } from '../hands.js';
import { buildWalkie, GAUGE } from '../truck.js';
import { TER } from '../terrain.js';
import { roadProfile } from './vehicle.js';
import { roadAt as roadAtL } from '../terrain.js';
import { solveWalkie } from '../grip.js';
import { fabricMaps, texOf } from '../procedural.js';
import { addSleeve } from './sleeve.js';
let _grip = null; function walkieGrip(h) { return _grip || (_grip = solveWalkie(h)); }

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// copy the solved torch-hand pose (root + every bone) onto a freshly built hand
function cloneHeldHand(vm) {
  const src = vm.torchHand; const h = buildHand('R');
  const a = [], b = []; src.traverse(o => a.push(o)); h.traverse(o => b.push(o));
  for (let i = 0; i < Math.min(a.length, b.length); i++) { b[i].position.copy(a[i].position); b[i].quaternion.copy(a[i].quaternion); b[i].scale.copy(a[i].scale); }
  h.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
  return h;
}
// back-of-hand direction in the torch frame (wrist bone offset from the barrel axis)
function backDir(vm) {
  const t = vm.torch; t.updateWorldMatrix(true, true); let bone = null; vm.torchHand.traverse(o => { if (!bone && o.isBone && /hand|wrist|palm/i.test(o.name)) bone = o; });
  const p = new THREE.Vector3(); if (bone) { bone.getWorldPosition(p); t.worldToLocal(p); } else p.set(0, 1, 0);
  p.z = 0; if (p.lengthSq() < 1e-8) p.set(0, 1, 0); return p.normalize();
}
function rig(vm, item) { const g = new THREE.Group(); g.add(cloneHeldHand(vm)); if (item) g.add(item); return g; }
// orient a torch-frame rig: its +z axis -> axis, its back-of-hand -> back
function orient(g, axis, back, bd) {
  const z = axis.clone().normalize(); const y = back.clone().sub(z.clone().multiplyScalar(back.dot(z))).normalize(); const x = new THREE.Vector3().crossVectors(y, z);
  const m = new THREE.Matrix4().makeBasis(x, y, z); const q = new THREE.Quaternion().setFromRotationMatrix(m);
  // bd is the back direction in rig-local XY; rotate about z so local bd maps to local +y first
  const roll = Math.atan2(bd.x, bd.y); const qr = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), roll);
  g.quaternion.copy(q).multiply(qr);
}

export class Intro {
  constructor(game, data) {
    this.g = game; this.d = data; this.t = 0; this.done = false; this.cues = new Set();
    const scene = game.scene, vm = game.vm;
    // ----- v8 path: the graded main-road centreline (MyChief routes, Catmull-Rom every 2 m), corner speeds from curvature,
    // arriving at the lot on the arrive_lot cue. The truck is the one persistent USFS pickup (game.vehicle). -----
    const arrive = (data.cue_markers.find(c => c.id === 'arrive_lot') || { time_s: 74.43 }).time_s; this.T = arrive;
    const veh = this.veh = game.vehicle; const RD = this.road = TER.roads.main; this.prof = roadProfile(RD, RD.L - 9, arrive); this.L = this.prof.sEnd;
    veh.setInside(true); veh.engine = true; veh.lights = false;
    const TK = { group: veh.interior, R: veh.R }; const T = this.truck = TK.group; this.R = TK.R;
    const wheel = this.wheel = TK.R.wheel; const Rw = TK.R.wheelR;
    // right hand: the solved power-grip fist (made for a 25 mm tube) closed round the 27 mm leather rim at 2 o'clock
    const bd = backDir(vm);
    const rh = this.rh = rig(vm); const th = Math.PI / 5; const rp = V(Math.cos(th) * Rw, Math.sin(th) * Rw, 0);
    rh.position.copy(rp); wheel.add(rh); orient(rh, V(-Math.sin(th), Math.cos(th), 0), V(Math.cos(th) * 0.35, Math.sin(th) * 0.35, 1).normalize(), bd);
    rh.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); this.rhHand = rh.children[0];
    // v7 arms: ranger-jacket sleeves (canvas twill, cuff, folds) on BOTH arms, forearm + upper arm to the shoulder (built below)
    skinMaterials().skin.color.setRGB(0.42, 0.29, 0.22); // low golden-hour sun straight through the windshield: keep the skin from clipping to white (restored in finish)
    // left hand + radio: solved grip (palm on the back, fingers round the side onto the front edge, thumb on the PTT)
    const hand = buildHand('R'); const sol = walkieGrip(hand); poseHand(hand, sol.pose); hand.position.copy(sol.p); hand.quaternion.copy(sol.q);
    hand.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.receiveShadow = true; o.castShadow = true; } });
    const wt = this.walkie = buildWalkie([-sol.report.ptt[0], sol.report.ptt[1], sol.report.ptt[2]], 1); wt.scale.x = -1; // counter-mirror: printing reads correctly
    const lh = this.lh = new THREE.Group(); lh.add(hand); lh.add(wt); lh.scale.x = -1; // mirrored: right-hand solve -> left hand
    this.lhGroup = new THREE.Group(); this.lhGroup.add(lh); game.camera.add(this.lhGroup); this.gripReport = sol.report;
    // radio upright in front of the chest, speaker toward the face, antenna leaning away
    { const up = V(0.38, 0.8, -0.42).normalize(), front = V(0.3, 0.35, 0.87); front.addScaledVector(up, -front.dot(up)).normalize(); const xr = new THREE.Vector3().crossVectors(front, up);
      // walkie frame (rig-local, mirrored): x -> -xr (mirror), y -> front, z -> up
      lh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xr.clone().negate(), front, up)); lh.scale.x = -1;
      // with scale.x = -1 the rotation above applies to (-x, y, z): flip the x column back so the radio's front faces the eye
      lh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xr, front, up)); }
    this.lhBase = V(-0.15, -0.2, -0.36); this.lhGroup.position.copy(this.lhBase);
    this.handL = hand;
    this.sleeves = [addSleeve(this.rhHand, { z0: 0.03, len: 0.27, upperParent: game.camera }), addSleeve(hand, { z0: 0.03, len: 0.27, upperParent: game.camera })];
    this.shoulders = [V(0.21, -0.3, 0.14), V(-0.21, -0.3, 0.14)];
    this.camRig = V(-0.38, 1.74, 0.12); this.yaw = 0; this.pitch = -0.16;
    this.lines = data.lines.slice(); this.sfxOn = false;
  }
  start() {
    const g = this.g; g.camera.position.set(0, 0, 0); g.camera.rotation.set(0, 0, 0); this.truck.add(g.camera); { const k = THREE.MathUtils.smoothstep(-this.pitch, 0.45, 1.1); g.camera.position.set(this.camRig.x, this.camRig.y - 0.1 * k, this.camRig.z - 0.3 * k); } /* lean forward to look down into the footwell */
    g.audio.loop('truck', 'truck-drive-loop', 0.8, 'sfx'); g.audio.birds(true); this.place(this.sAt(0), 0);
  }
  sAt(t) { return this.prof.sAt(t); }
  place(s, dt) {
    // dead-centre on the graded centreline; all four tyres sampled on the road surface (pitch/roll from the wheels, filtered: no shake)
    const v = this.veh; v.placeOnRoad(this.road, s, 1, dt);
    // steering angle from the path curvature over the wheelbase (Ackermann)
    const k = (() => { const a = this.road, s0 = Math.max(0, s - 4), s1 = Math.min(a.L, s + 4); const p0 = roadAtL(a, s0), p1 = roadAtL(a, s1); let d = Math.atan2(p1.tx, p1.tz) - Math.atan2(p0.tx, p0.tz); d = Math.atan2(Math.sin(d), Math.cos(d)); return d / Math.max(1, s1 - s0); })();
    const want = Math.atan(3.2 * k); v.steer += (want - v.steer) * Math.min(1, (dt || 1) * 4); v.wheelSpin += (this.speed || 0) * (dt || 0) / 0.39; v.animParts(dt || 0);
    this.wheel.rotation.z = v.steer * 2.6;
  }
  say(line) {
    // no spoken audio: radio beep + typed text only (Aidyn's rule)
    const g = this.g; const me = line.speaker === 'PLAYER';
    g.radioSay(line.text, { speaker: me ? 'YOU' : 'DISPATCH \u2014 D. MARSH', player: me, dur: line.duration_s });
    if (!me) this.ledT = line.duration_s; this.speaking = me ? line.duration_s : 0;
  }
  update(dt, inp) {
    if (this.done) return; this.t += dt; const t = this.t, g = this.g;
    for (const l of this.lines) if (!l.said && t >= l.start_s) { l.said = true; this.say(l); }
    for (const c of this.d.cue_markers) if (!this.cues.has(c.id) && t >= c.time_s) { this.cues.add(c.id); this.cue(c); }
    const s = this.sAt(Math.min(t, this.T)); this.speed = dt > 0 ? Math.abs(s - (this.lastS ?? s)) / dt : 0; this.lastS = s; this.place(s, dt);
    // look around a little from the seat
    this.yaw = THREE.MathUtils.clamp(this.yaw - inp.look.x, -1.3, 1.3); this.pitch = THREE.MathUtils.clamp(this.pitch - inp.look.y, -1.15, 0.45);
    { const k = THREE.MathUtils.smoothstep(-this.pitch, 0.45, 1.1); g.camera.position.set(this.camRig.x, this.camRig.y - 0.1 * k, this.camRig.z - 0.3 * k); } /* lean forward to look down into the footwell */ g.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    // walkie comes up to the mouth when the player talks, rests on the knee otherwise
    const up = this.speaking > 0 ? 1 : 0; this.speaking -= dt; this.wk = (this.wk || 0) + (up - (this.wk || 0)) * Math.min(1, dt * 3);
    // keep the wheel hand's forearm running back to the driver's right elbow while the wheel turns
    if (this.rhHand) { g.camera.updateMatrixWorld(); const elR = g.camera.localToWorld(V(0.5, -0.5, 0.3)); aimForearm(this.rhHand, elR);
      const elL = g.camera.localToWorld(V(-0.42, -0.55, 0.25));
    }
    this.lhGroup.position.set(this.lhBase.x + this.wk * 0.05, this.lhBase.y + this.wk * 0.09, this.lhBase.z + this.wk * 0.06);
    g.camera.updateMatrixWorld(true); for (let k = 0; k < 2; k++) this.sleeves[k].update(g.camera.localToWorld(this.shoulders[k].clone()));
    this.ledT = (this.ledT || 0) - dt; const W = this.walkie.userData; const rx = this.ledT > 0, tx = up > 0;
    W.led.material.color.set(tx ? 0xff3010 : rx ? 0x30ff50 : 0x0a140a); W.ledGlow.material.color.set(tx ? 0xff4020 : 0x40ff60); W.ledGlow.material.opacity = tx || rx ? 0.8 : 0;
    // gauges: speed / revs from the path speed
    const R = this.R; const vms = this.speed || 0; const mph = vms * 2.237; const rpm = this.done ? 0 : (this.engineOff ? 0 : 750 + mph * 55);
    if (R.legs) { const acc = dt > 0 ? (vms - (this.prevV ?? vms)) / dt : 0; this.prevV = vms; R.legs.update(dt, { accel: acc, steer: this.wheel.rotation.z }); }
    R.speedo.rotation.z = GAUGE.rot(mph / 100, 130); R.tach.rotation.z = GAUGE.rot(rpm / 7000, 130);
    R.fuel.rotation.z = GAUGE.rot(0.62, 60); R.temp.rotation.z = GAUGE.rot(0.48, 60); R.oil.rotation.z = GAUGE.rot(rpm > 0 ? 0.55 : 0, 60); R.batt.rotation.z = GAUGE.rot(rpm > 0 ? 0.6 : 0.45, 60);
    // skip: hold E / USE
    if (inp.held.has('use') || inp.held.has('skip')) { const nw = performance.now() / 1000; this.skip0 = this.skip0 || nw; this.skipT = nw - this.skip0; /* wall-clock, so slow phones skip just as fast */ if (this.skipT > 1.2 && !this.skipping) { this.skipping = true; g.fadeTo(1, 0.8); setTimeout(() => this.finish(), 900); } } else { this.skipT = 0; this.skip0 = 0; }
  }
  cue(c) {
    const g = this.g; const a = g.audio;
    if (c.id === 'arrive_lot') { a.stopLoop('truck', 1.2); a.loop('truckIdle', 'truck-idle-loop', 0.8, 'sfx'); }
    if (c.id === 'engine_off') { this.engineOff = true; a.stopLoop('truckIdle', 0.4); a.play('truck-engine-off', { vol: 0.9 }); }
    if (c.id === 'door_open') a.play('truck-door-open', { vol: 0.9 });
    if (c.id === 'door_close') a.play('truck-door-close', { vol: 0.9 });
    if (c.id === 'fade_black') { g.fadeTo(1, c.fade_duration_s || 2); setTimeout(() => this.finish(), (c.fade_duration_s || 2) * 1000 + 300); }
  }
  finish() {
    skinMaterials().skin.color.setRGB(0.64, 0.43, 0.32); for (const sl of this.sleeves || []) { if (sl.upper) sl.upper.removeFromParent(); if (sl.elbow) sl.elbow.removeFromParent(); }
    if (this.done) return; this.done = true; const g = this.g; const a = g.audio;
    a.stopLoop('truck', 0.3); a.stopLoop('truckIdle', 0.3); a.birds(false); g.subtitle(null);
    for (const l of this.lines) l.said = true;
    this.truck.remove(g.camera); g.camera.remove(this.lhGroup); g.scene.add(g.camera);
    if (this.rh) this.rh.removeFromParent(); const v = this.veh; if (this.skipping || this.t < this.T) this.place(this.L, 0); v.engine = false; v.v = 0; v.setInside(false); v.save(); // parked at the lot, exactly where it stopped
    g.onIntroDone && g.onIntroDone();
  }
}
