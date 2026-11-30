// v8 USFS crew-cab pickup: CC0 exterior (tevy.dev "Crew-Cab Pickup", white) in Forest Service livery + the detailed
// procedural cab interior (truck.js) for first person. One persistent truck: it stays exactly where it was parked
// (position + heading, settled on the road/terrain with all four wheels), saved on the device, and only moves when
// the player drives it or a cutscene drives it along the graded road centreline.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildTruck, GAUGE } from '../truck.js';
import { groundY, terrainHeight, roadAt, TER, nearestRoad } from '../terrain.js';
import { buildHand, aimForearm, skinMaterials } from '../hands.js';
import { addSleeve } from './sleeve.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const TRUCK = { wb: 3.2, track: 1.6, wheelR: 0.39, zF: -1.73, zR: 1.47, half: { x: 1.02, z: 2.72 }, mid: -0.13, maxSteer: 0.62, eye: V(-0.38, 1.74, 0.12), intOff: V(0, -0.18, -0.04) };
const SAVE = 'elgo.truck';
function canvasTex(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// generic forest-service door shield (not the official insignia): shield, pine, lettering, unit number
function shieldTex(right) { return canvasTex(512, 256, (c, w, h) => {
  c.clearRect(0, 0, w, h); const cx = 120, cy = 128; c.save(); c.translate(cx, cy);
  c.beginPath(); c.moveTo(-70, -95); c.lineTo(70, -95); c.lineTo(70, 10); c.quadraticCurveTo(66, 70, 0, 105); c.quadraticCurveTo(-66, 70, -70, 10); c.closePath();
  c.fillStyle = '#e9e2c6'; c.fill(); c.lineWidth = 9; c.strokeStyle = '#1f4a2c'; c.stroke(); c.lineWidth = 3; c.strokeStyle = '#c9a646'; c.stroke();
  c.fillStyle = '#1f4a2c'; c.beginPath(); c.moveTo(0, -78); for (let k = 0; k < 5; k++) { const y = -60 + k * 22, s = 14 + k * 9; c.lineTo(s, y + 10); c.lineTo(s * 0.45, y + 6); } c.lineTo(5, 60); c.lineTo(-5, 60); for (let k = 4; k >= 0; k--) { const y = -60 + k * 22, s = 14 + k * 9; c.lineTo(-s * 0.45, y + 6); c.lineTo(-s, y + 10); } c.closePath(); c.fill();
  c.fillRect(-6, 58, 12, 22); c.restore();
  c.fillStyle = '#1f4a2c'; c.font = 'bold 50px Arial, Helvetica, sans-serif'; c.textBaseline = 'middle'; c.fillText('FOREST', 215, 92); c.fillText('SERVICE', 215, 146);
  c.font = 'bold 22px Arial, Helvetica, sans-serif'; c.fillStyle = '#2b2b2b'; c.fillText('ELGO RANGER DISTRICT', 217, 196); c.fillText('UNIT  E-4', 217, 224); }); }
function stripeTex() { return canvasTex(1024, 32, (c, w, h) => { c.fillStyle = '#1e5a34'; c.fillRect(0, 4, w, 18); c.fillStyle = '#c9a646'; c.fillRect(0, 24, w, 4); }); }

export class Vehicle {
  constructor(scene, audio) {
    this.scene = scene; this.audio = audio; this.group = new THREE.Group(); this.group.name = 'usfs-truck'; scene.add(this.group);
    this.x = 7.5; this.z = 26; this.yaw = Math.PI; this.y = 0; this.pitch = 0; this.roll = 0; this.v = 0; this.steer = 0; this.wheelSpin = 0; this.engine = false; this.inside = false; this.lights = false;
    this.wheelY = [0, 0, 0, 0]; this.settled = false; this.colliders = [];
  }
  async load() {
    const gl = await new GLTFLoader().loadAsync('assets/models/v8/truck_usfs.glb');
    const ext = this.ext = new THREE.Group(); const m = gl.scene; m.rotation.y = Math.PI; ext.add(m); this.group.add(ext);
    const paint = new THREE.MeshStandardMaterial({ color: 0xf1f0ea, roughness: 0.32, metalness: 0.05, envMapIntensity: 1.1 });
    this.wheels = {}; this.bodyMeshes = [];
    m.traverse(o => { if (/^wheel_(FL|FR|RL|RR)$/.test(o.name)) this.wheels[o.name.slice(6)] = o; if (o.name === 'steering_wheel') this.steerNode = o;
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; const n = o.material.name || '';
        if (/^paint/.test(n)) o.material = paint; else if (n === 'glass') { o.material = o.material.clone(); o.material.color.set(0x1b2228); o.material.roughness = 0.05; o.material.metalness = 0.2; o.material.transparent = true; o.material.opacity = 0.72; }
        if (/body|bed|tailgate/.test(o.name)) this.bodyMeshes.push(o); } });
    for (const k in this.wheels) this.wheels[k].userData.rx0 = this.wheels[k].rotation.x;
    this.group.updateMatrixWorld(true); this.livery(); this.extras();
    // first-person cab (dash, gauges, wheel, seats, legs) - only shown while the camera is inside
    const TK = buildTruck(this.group); this.interior = TK.group; this.R = TK.R; this.M = TK.M; this.interior.position.copy(TRUCK.intOff);
    if (this.M && this.M.paint) { this.M.paint.color.set(0xf1f0ea); this.M.paint.map = null; this.M.paint.needsUpdate = true; }
    this.setInside(false); this.restore(); return this;
  }
  // decals laid on the actual door skin: raycast the body for the surface + normal
  livery() {
    const rc = new THREE.Raycaster(); const shield = [shieldTex(false), shieldTex(true)], stripe = stripeTex();
    const lay = (side, z, y, w, h, tex) => { rc.set(V(side * 3, y, z), V(-side, 0, 0)); const hit = rc.intersectObjects(this.bodyMeshes, false)[0]; if (!hit) return;
      const p = this.ext.worldToLocal(hit.point.clone()); const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false });
      const d = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); d.position.copy(p).add(V(side * 0.006, 0, 0)); d.rotation.y = side * Math.PI / 2; if (side < 0) d.scale.x = 1; d.renderOrder = 2; this.ext.add(d); return d; };
    for (const s of [-1, 1]) { lay(s, -0.55, 0.98, 0.62, 0.31, shield[0]); for (const [z, w] of [[-1.85, 1.2], [-0.55, 1.2], [0.6, 1.1], [1.75, 1.3]]) lay(s, z, 0.74, w, 0.05, stripe); }
  }
  extras() {
    const blk = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 }); const amber = new THREE.MeshStandardMaterial({ color: 0xffa020, emissive: 0xff7a00, emissiveIntensity: 0.2, roughness: 0.3, transparent: true, opacity: 0.9 });
    const bar = new THREE.Group(); bar.position.set(0, 1.84, -0.15); this.ext.add(bar); const b = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.24), blk); bar.add(b);
    this.beacons = []; for (const x of [-0.42, -0.14, 0.14, 0.42]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.2), amber.clone()); l.position.set(x, 0.06, 0); bar.add(l); this.beacons.push(l); }
    for (const x of [-0.55, 0.45]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.007, 1.25, 6), blk); a.position.set(x, 2.43, 0.55); this.ext.add(a); const base = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.04, 10), blk); base.position.set(x, 1.83, 0.55); this.ext.add(base); }
    // headlight beams (only when the engine runs at night)
    this.beams = []; for (const x of [-0.62, 0.62]) { const s = new THREE.SpotLight(0xfff2d8, 0, 70, 0.42, 0.5, 1.3); s.position.set(x, 0.85, -2.55); s.target.position.set(x * 1.4, 0.2, -14); this.ext.add(s); this.ext.add(s.target); this.beams.push(s); }
  }
  setInside(on) { this.inside = on; if (this.ext) this.ext.visible = !on; if (this.interior) this.interior.visible = on; }
  // ---- persistence: exactly where it was left ----
  save() { try { localStorage.setItem(SAVE, JSON.stringify({ x: +this.x.toFixed(3), z: +this.z.toFixed(3), yaw: +this.yaw.toFixed(4) })); } catch (e) {} }
  restore() { let s = null; try { s = JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch (e) {} if (s && isFinite(s.x) && isFinite(s.z) && isFinite(s.yaw)) { this.x = s.x; this.z = s.z; this.yaw = s.yaw; } else this.parkAtLot(); this.settle(0, true); }
  parkAtLot() { const L = TER.poi && TER.roads.main; if (L) { const p = roadAt(L, L.L - 9); this.x = p.x; this.z = p.z; this.yaw = Math.atan2(-p.tx, -p.tz); } else { this.x = 7.5; this.z = 26; this.yaw = 0; } }
  // local (truck) point -> world xz using the heading only
  toWorldXZ(lx, lz) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + lx * c + lz * s, this.z - lx * s + lz * c]; }
  wheelPts() { return [[-0.8, TRUCK.zF], [0.8, TRUCK.zF], [-0.8, TRUCK.zR], [0.8, TRUCK.zR]].map(([lx, lz]) => this.toWorldXZ(lx, lz)); }
  // all four tyres on the surface under them (road ribbon, bridge deck or terrain), body pitched/rolled to match
  settle(dt, snap) {
    const P = this.wheelPts(); const ref = this.settled ? this.y + 0.8 : Infinity; const h = P.map(([x, z], i) => groundY(x, z, this.settled ? this.wheelY[i] + 0.6 : ref)); this.wheelY = h;
    const front = (h[0] + h[1]) / 2, rear = (h[2] + h[3]) / 2, left = (h[0] + h[2]) / 2, right = (h[1] + h[3]) / 2;
    const pitch = Math.atan2(front - rear, TRUCK.wb), roll = Math.atan2(right - left, TRUCK.track);
    const yc = (h[0] + h[1] + h[2] + h[3]) / 4; const yAtOrigin = yc + Math.sin(pitch) * TRUCK.mid; // origin is just behind the axle centre
    const k = snap ? 1 : Math.min(1, dt * 10); this.y += (yAtOrigin - this.y) * k; this.pitch += (pitch - this.pitch) * k; this.roll += (roll - this.roll) * k; this.settled = true;
    this.apply();
  }
  apply() { const g = this.group; g.position.set(this.x, this.y, this.z); g.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ'); g.updateMatrixWorld(true); }
  // cutscene: centre of the axles exactly on the road centreline at arclength s (dir +1 = toward the end of the road)
  placeOnRoad(R, s, dir = 1, dt = 0) {
    const p = roadAt(R, s); const tx = p.tx * dir, tz = p.tz * dir; const yaw = Math.atan2(-tx, -tz);
    this.yaw = yaw; this.x = p.x - TRUCK.mid * Math.sin(yaw); this.z = p.z - TRUCK.mid * Math.cos(yaw);
    this.settle(dt, dt === 0);
  }
  axleCentre() { return this.toWorldXZ(0, TRUCK.mid); }
  // ---- driving: kinematic bicycle model, gravity along the slope, solid collisions (no camera shake: the body is filtered) ----
  drive(dt, ctl, blockers) {
    const onRoad = nearestRoad(...this.axleCentre()); const road = onRoad.road && onRoad.d < onRoad.w / 2 + 0.8;
    const vmax = ctl.reverse ? 4.5 : road ? 19 : 8.5; const acc = ctl.throttle * (road ? 3.2 : 2.2), brk = ctl.brake * 7.5;
    this.steer += (THREE.MathUtils.clamp(ctl.steer, -1, 1) * TRUCK.maxSteer * (1 - Math.min(0.55, Math.abs(this.v) / 40)) - this.steer) * Math.min(1, dt * 3.5);
    let a = 0; if (this.engine) { const dir = ctl.reverse ? -1 : 1; if (ctl.throttle > 0.02) a += acc * dir; }
    if (brk > 0) a -= Math.sign(this.v) * Math.min(brk, Math.abs(this.v) / dt);
    a -= 9.81 * Math.sin(this.pitch) * 0.85; a -= this.v * (road ? 0.05 : 0.35); if (!this.engine || (ctl.throttle < 0.02 && brk === 0)) a -= Math.sign(this.v) * Math.min(Math.abs(this.v) / Math.max(dt, 1e-3), road ? 0.25 : 1.4);
    if (ctl.handbrake) a -= Math.sign(this.v) * Math.min(Math.abs(this.v) / Math.max(dt, 1e-3), 6);
    this.v = THREE.MathUtils.clamp(this.v + a * dt, -vmax, vmax);
    const ox = this.x, oz = this.z, oyaw = this.yaw;
    const yawRate = this.v / TRUCK.wb * Math.tan(this.steer); this.yaw += yawRate * dt;
    // move the rear axle along its heading (the truck pivots about it like a real one)
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); this.x += fx * this.v * dt; this.z += fz * this.v * dt;
    if (this.blocked(blockers)) {
      // glancing contact with a guard rail / bench edge: deflect along the road and scrub speed, like a real scrape; otherwise a hard stop
      let ok = false; const n = nearestRoad(ox, oz);
      if (n.road && n.d < n.w && Math.abs(this.v) > 0.3) { const p = roadAt(n.road, n.s); const dir = Math.sign((-Math.sin(oyaw)) * p.tx + (-Math.cos(oyaw)) * p.tz) || 1; const ty = Math.atan2(-p.tx * dir, -p.tz * dir);
        let dy = ty - oyaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        if (Math.abs(dy) < 0.6) { this.yaw = oyaw + THREE.MathUtils.clamp(dy, -0.06, 0.06); const nv = this.v * 0.85; const pull = Math.min(0.08, n.d * 0.05);
          const cx = n.road.x[n.i] + (n.road.x[Math.min(n.road.n - 1, n.i + 1)] - n.road.x[n.i]) * (n.t || 0), cz = n.road.z[n.i] + (n.road.z[Math.min(n.road.n - 1, n.i + 1)] - n.road.z[n.i]) * (n.t || 0);
          const ddx = cx - ox, ddz = cz - oz, dd = Math.hypot(ddx, ddz) || 1;
          this.x = ox - Math.sin(this.yaw) * nv * dt + ddx / dd * pull; this.z = oz - Math.cos(this.yaw) * nv * dt + ddz / dd * pull;
          if (!this.blocked(blockers)) { ok = true; if (Math.abs(this.v) > 4) this.scrape = Math.abs(this.v); this.v = nv; } } }
      if (!ok) { this.x = ox; this.z = oz; this.yaw = oyaw; if (Math.abs(this.v) > 3) this.bump = Math.abs(this.v); this.v = 0; } }
    this.settle(dt, false);
    const hw = 4094 - 6; this.x = THREE.MathUtils.clamp(this.x, -hw, hw); this.z = THREE.MathUtils.clamp(this.z, -hw, hw);
    this.wheelSpin += this.v * dt / TRUCK.wheelR; this.animParts(dt);
    return { road, speed: this.v };
  }
  // oriented-box test against circles {x,z,r} and boxes {x0,z0,x1,z1}; also refuses cliffs and the lake
  blocked(list) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw); const cx = this.x, cz = this.z; const hx = TRUCK.half.x, hz = TRUCK.half.z;
    const inBox = (x, z, r) => { const dx = x - cx, dz = z - cz; const lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < hx + r && Math.abs(lz) < hz + r; };
    const per = this._per || (this._per = (() => { const a = []; for (let k = -2; k <= 2; k++) a.push([-hx, k * hz / 2], [hx, k * hz / 2]); a.push([0, -hz], [0, hz], [-hx / 2, -hz], [hx / 2, -hz], [-hx / 2, hz], [hx / 2, hz]); return a; })());
    for (const o of list) { if (o.fn) { for (const [lx, lz] of per) { const [wx, wz] = this.toWorldXZ(lx, lz); if (o.fn(wx, wz)) return true; } continue; } if (o.r !== undefined) { if (inBox(o.x, o.z, o.r)) return true; } else if (o.x0 !== undefined) { for (const [px, pz] of [[o.x0, o.z0], [o.x1, o.z0], [o.x0, o.z1], [o.x1, o.z1], [(o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2]]) if (inBox(px, pz, 0.1)) return true;
      for (const [lx, lz] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]]) { const [wx, wz] = this.toWorldXZ(lx, lz); if (wx > o.x0 && wx < o.x1 && wz > o.z0 && wz < o.z1) return true; } } }
    // too steep to climb (front wheels against a > 38 deg face) or into deep water
    const P = this.wheelPts(); for (let i = 0; i < 4; i++) { const g = groundY(P[i][0], P[i][1], this.wheelY[i] + 0.6); if (g - this.wheelY[i] > 0.9) return true; if (this.wheelY[i] - g > 1.2) return true; /* ledge / bench edge / deck edge: the tyre would drop off */ if (g < -412.8) return true; }
    // bridge guard rails: on a trestle no corner of the body may pass the rail line
    const cn = nearestRoad(cx, cz); if (cn.bridge && cn.d < cn.w) for (const [lx, lz] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]]) { const [wx, wz] = this.toWorldXZ(lx, lz); const m = nearestRoad(wx, wz); if (m.road === cn.road && m.d > m.w / 2 - 0.05) return true; }
    return false;
  }
  animParts(dt) {
    for (const k in this.wheels) { const w = this.wheels[k]; w.rotation.x = (w.userData.rx0 || 0) - this.wheelSpin; if (k[0] === 'F') w.rotation.y = -this.steer; }
    if (this.steerNode) this.steerNode.rotation.z = this.steer * 2.6;
    if (this.R && this.R.wheel) this.R.wheel.rotation.z = this.steer * 2.6;
    const R = this.R; if (R && R.speedo) { const mph = Math.abs(this.v) * 2.237, rpm = this.engine ? 750 + Math.abs(this.v) * 120 : 0; R.speedo.rotation.z = GAUGE.rot(mph / 100, 130); R.tach.rotation.z = GAUGE.rot(rpm / 7000, 130); R.fuel.rotation.z = GAUGE.rot(0.58, 60); R.temp.rotation.z = GAUGE.rot(this.engine ? 0.5 : 0.1, 60); R.oil.rotation.z = GAUGE.rot(this.engine ? 0.55 : 0, 60); R.batt.rotation.z = GAUGE.rot(this.engine ? 0.6 : 0.45, 60); }
    for (const b of this.beams || []) b.intensity = this.engine && this.lights ? 26 : 0;
  }
  // player collision: is (x,z) inside the parked truck's footprint (+ margin)?
  contains(x, z, m = 0.3) { const dx = x - this.x, dz = z - this.z; const c = Math.cos(this.yaw), s = Math.sin(this.yaw); const lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < TRUCK.half.x + m && Math.abs(lz - 0) < TRUCK.half.z + m; }
  doorPoint() { const [x, z] = this.toWorldXZ(-1.75, -0.5); return V(x, groundY(x, z), z); }
  cabPoint() { const p = V(TRUCK.eye.x, TRUCK.eye.y - 0.3, TRUCK.eye.z).add(TRUCK.intOff); return this.group.localToWorld(p); }
}

// ---- intro / cutscene drive along a road with a realistic speed profile (corner speed from curvature) ----
export function roadProfile(R, sEnd, duration, { vmax = 14, aLat = 2.2, aAcc = 1.4, aDec = 2.4 } = {}) {
  const ds = 2; const n = Math.floor(sEnd / ds) + 1; const v = new Float32Array(n);
  const hd = (s) => { const p = roadAt(R, s); return Math.atan2(p.tx, p.tz); };
  for (let i = 0; i < n; i++) { const s = i * ds; let d = hd(s + 6) - hd(s - 6); d = Math.atan2(Math.sin(d), Math.cos(d)); const k = Math.abs(d) / 12; v[i] = Math.min(vmax, Math.sqrt(aLat / Math.max(k, 1e-4))); }
  v[n - 1] = 0; for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * aDec * ds));
  // walk back from the end until the drive takes `duration` seconds; the truck starts rolling (from a slow roll) there
  let t = 0, i = n - 1; const T = [0]; while (i > 0 && t < duration) { const va = Math.max(0.8, (v[i] + v[i - 1]) / 2); t += ds / va; T.push(t); i--; }
  const i0 = i; const times = new Float32Array(n - i0); for (let k = 0; k < n - i0; k++) times[k] = t - T[n - 1 - (i0 + k)] ; // time at sample i0+k from the start
  return { R, s0: i0 * ds, sEnd, total: t, sAt(tt) { tt = Math.max(0, Math.min(t, tt)); let lo = 0, hi = times.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (times[m] <= tt) lo = m; else hi = m; } const f = (tt - times[lo]) / Math.max(1e-6, times[hi] - times[lo]); return (i0 + lo + f) * ds; } };
}

// ---- the driver: both hands on the wheel (the solved power-grip fist), sleeves to the shoulders ----
function cloneHeldHand(vm) { const src = vm.torchHand; const h = buildHand('R'); const a = [], b = []; src.traverse(o => a.push(o)); h.traverse(o => b.push(o));
  for (let i = 0; i < Math.min(a.length, b.length); i++) { b[i].position.copy(a[i].position); b[i].quaternion.copy(a[i].quaternion); b[i].scale.copy(a[i].scale); }
  h.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true; } }); return h; }
function backDir(vm) { const t = vm.torch; t.updateWorldMatrix(true, true); let bone = null; vm.torchHand.traverse(o => { if (!bone && o.isBone && /hand|wrist|palm/i.test(o.name)) bone = o; });
  const p = new THREE.Vector3(); if (bone) { bone.getWorldPosition(p); t.worldToLocal(p); } else p.set(0, 1, 0); p.z = 0; if (p.lengthSq() < 1e-8) p.set(0, 1, 0); return p.normalize(); }
function orient(g, axis, back, bd) { const z = axis.clone().normalize(); const y = back.clone().sub(z.clone().multiplyScalar(back.dot(z))).normalize(); const x = new THREE.Vector3().crossVectors(y, z);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); const qr = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.atan2(bd.x, bd.y)); g.quaternion.copy(q).multiply(qr); }
export class DriverRig {
  constructor(vm, veh, camera) {
    this.veh = veh; this.camera = camera; const wheel = veh.R.wheel, Rw = veh.R.wheelR; const bd = backDir(vm); this.hands = []; this.sleeves = [];
    const th = Math.PI / 5, rp = V(Math.cos(th) * Rw, Math.sin(th) * Rw, 0);
    for (const side of [1, -1]) { const holder = new THREE.Group(); holder.scale.x = side; wheel.add(holder); const g = new THREE.Group(); const h = cloneHeldHand(vm); g.add(h); holder.add(g);
      g.position.copy(rp); orient(g, V(-Math.sin(th), Math.cos(th), 0), V(Math.cos(th) * 0.35, Math.sin(th) * 0.35, 1).normalize(), bd);
      this.hands.push({ g, h, holder, side }); if (side > 0) this.sleeves.push(addSleeve(h, { z0: 0.03, len: 0.27, upperParent: camera })); }
    this.shoulders = [V(0.21, -0.3, 0.14), V(-0.21, -0.3, 0.14)]; this.visible = true;
  }
  update() { const cam = this.camera; cam.updateMatrixWorld(true);
    aimForearm(this.hands[0].h, cam.localToWorld(V(0.5, -0.5, 0.3)));
    for (let k = 0; k < this.sleeves.length; k++) this.sleeves[k].update(cam.localToWorld(this.shoulders[k].clone())); }
  show(on) { this.visible = on; for (const hd of this.hands) hd.holder.visible = on; for (const s of this.sleeves) { if (s.upper) s.upper.visible = on; if (s.elbow) s.elbow.visible = on; if (s.forearm) s.forearm.visible = on; } }
}
