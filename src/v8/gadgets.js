// v8: field gadgets - headlamp, binoculars (existing), thermal monocular, radio scanner, flare gun, trail cameras and
// motion sensors. Q / GEAR cycles, X / ACT uses. All of it works on touch. No camera shake anywhere.
import * as THREE from 'three';
import { groundY } from '../terrain.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
export const GADGETS = { headlamp: 'HEADLAMP', bino: 'BINOCULARS', thermal: 'THERMAL', scanner: 'SCANNER', flaregun: 'FLARE GUN', trailcam: 'TRAIL CAM', sensor: 'MOTION SENSOR' };
// small physical models (pickups, placed devices)
export function buildGadgetMesh(kind) {
  const g = new THREE.Group(); const blk = std(0x1c1d1e, 0.5, 0.2), od = std(0x4a5236, 0.8), org = std(0xe0561b, 0.45), gl = new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.05, metalness: 0.4 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; g.add(o); return o; };
  if (kind === 'thermal') { add(new THREE.CylinderGeometry(0.028, 0.028, 0.15, 18), blk, 0, 0.03, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.034, 0.03, 0.04, 18), blk, 0, 0.03, -0.09, Math.PI / 2); add(new THREE.CircleGeometry(0.026, 18), gl, 0, 0.03, -0.111, Math.PI); add(new THREE.BoxGeometry(0.03, 0.012, 0.05), od, 0, 0.062, 0.01); }
  else if (kind === 'trailcam') { add(new THREE.BoxGeometry(0.11, 0.15, 0.07), od, 0, 0.075, 0); add(new THREE.CircleGeometry(0.018, 14), gl, 0, 0.1, 0.0355); add(new THREE.BoxGeometry(0.07, 0.03, 0.002), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0x330000 }), 0, 0.05, 0.036); }
  else if (kind === 'sensor') { add(new THREE.BoxGeometry(0.08, 0.06, 0.05), std(0xd8d4c8, 0.6), 0, 0.03, 0); add(new THREE.SphereGeometry(0.02, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, transparent: true, opacity: 0.8 }), 0, 0.045, 0.025, Math.PI / 2); add(new THREE.CylinderGeometry(0.002, 0.002, 0.16, 4), blk, 0.03, 0.14, 0); }
  else if (kind === 'scanner') { add(new THREE.BoxGeometry(0.06, 0.12, 0.03), blk, 0, 0.06, 0); add(new THREE.BoxGeometry(0.045, 0.03, 0.002), new THREE.MeshStandardMaterial({ color: 0x4d6a3a, emissive: 0x18300c }), 0, 0.09, 0.016); add(new THREE.CylinderGeometry(0.004, 0.006, 0.09, 6), blk, 0.02, 0.165, 0); }
  else if (kind === 'flaregun') { add(new THREE.CylinderGeometry(0.02, 0.02, 0.17, 14), org, 0, 0.06, -0.04, Math.PI / 2); add(new THREE.BoxGeometry(0.03, 0.1, 0.045), org, 0, 0.0, 0.04, -0.3); }
  else if (kind === 'headlamp') { add(new THREE.TorusGeometry(0.08, 0.012, 6, 24), blk, 0, 0.012, 0, Math.PI / 2); add(new THREE.BoxGeometry(0.05, 0.035, 0.03), std(0x8a8f96, 0.4, 0.5), 0, 0.02, 0.085); }
  else if (kind === 'key' || kind === 'cutters') { if (kind === 'key') { add(new THREE.TorusGeometry(0.014, 0.004, 6, 16), std(0xb8963a, 0.3, 0.9), 0, 0.004, 0, Math.PI / 2); add(new THREE.BoxGeometry(0.006, 0.004, 0.05), std(0xb8963a, 0.3, 0.9), 0, 0.004, 0.035); }
    else { add(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8), std(0xb01818, 0.6), -0.03, 0.012, 0.15, Math.PI / 2, 0, 0.12); add(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8), std(0xb01818, 0.6), 0.03, 0.012, 0.15, Math.PI / 2, 0, -0.12); add(new THREE.BoxGeometry(0.05, 0.02, 0.12), std(0x555a5e, 0.4, 0.8), 0, 0.012, -0.15); } }
  else if (kind === 'note') { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.28), new THREE.MeshStandardMaterial({ color: 0xe9e2cc, roughness: 0.95 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.003; g.add(m); }
  return g;
}
export class Gadgets {
  constructor({ scene, camera, renderer, audio, G, save }) {
    this.scene = scene; this.camera = camera; this.renderer = renderer; this.audio = audio; this.G = G; this.saveFn = save;
    this.own = { bino: true }; this.cur = 'bino'; this.shells = 0; this.camsLeft = 0; this.sensorsLeft = 0; this.cams = []; this.sensors = []; this.flares = []; this.thermal = false; this.scan = false; this.lamp = false; this.log = [];
    // headlamp (on the head, so it lights where you look, hands stay free)
    this.lampL = new THREE.SpotLight(0xfff0d8, 0, 38, 0.5, 0.6, 1.5); this.lampL.position.set(0, 0.08, 0); this.lampL.target.position.set(0, -0.2, -5); camera.add(this.lampL); camera.add(this.lampL.target);
    // thermal pass materials
    this.cold = new THREE.MeshLambertMaterial({ color: 0x3b3d3f, emissive: 0x0c0d0e }); this.hot = new THREE.MeshBasicMaterial({ color: 0xfff7e6, fog: false });
    this.snapRT = null; this.snapCam = new THREE.PerspectiveCamera(58, 16 / 9, 0.3, 300);
    this.hud = document.getElementById('gadgetbar'); this.scanEl = document.getElementById('scanner'); this.thEl = document.getElementById('thermalOv'); this.camEl = document.getElementById('camfeed');
  }
  give(k, n = 0) { const first = !this.own[k]; this.own[k] = true; if (k === 'flaregun') this.shells += n || 4; if (k === 'trailcam') this.camsLeft += n || 3; if (k === 'sensor') this.sensorsLeft += n || 2; if (first) this.cur = k; this.refresh(); this.saveFn && this.saveFn(); }
  list() { return Object.keys(GADGETS).filter(k => this.own[k]); }
  cycle() { const L = this.list(); if (!L.length) return; const i = L.indexOf(this.cur); this.cur = L[(i + 1) % L.length]; this.audio.play('torchClick', { vol: 0.35 }); this.refresh(); }
  label() { const k = this.cur; let x = GADGETS[k] || ''; if (k === 'flaregun') x += ' \u00b7 ' + this.shells; if (k === 'trailcam') x += ' \u00b7 ' + this.camsLeft + ' left'; if (k === 'sensor') x += ' \u00b7 ' + this.sensorsLeft + ' left';
    if (k === 'thermal' && this.thermal) x += ' \u00b7 ON'; if (k === 'scanner' && this.scan) x += ' \u00b7 ON'; if (k === 'headlamp' && this.lamp) x += ' \u00b7 ON'; return x; }
  refresh() { if (this.hud) { const t = this.list().length ? `<span class="gk">${this.G.touch() ? 'GEAR' : 'Q'}</span> ${this.label()} <span class="gk">${this.G.touch() ? 'ACT' : 'X'}</span>` : ''; if (this.hud.innerHTML !== t) this.hud.innerHTML = t; }
    const a = document.getElementById('tAct'); if (a) a.textContent = ({ headlamp: 'LAMP', bino: 'BINO', thermal: 'THERM', scanner: 'SCAN', flaregun: 'FLARE', trailcam: 'CAM', sensor: 'SENS' })[this.cur] || 'ACT'; }
  // ---- use the current gadget ----
  use(ctx) { const k = this.cur, a = this.audio;
    if (k === 'headlamp') { this.lamp = !this.lamp; a.play('torchClick', { vol: 0.5 }); }
    else if (k === 'bino') ctx.setBino();
    else if (k === 'thermal') { this.thermal = !this.thermal; a.play('torchClick', { vol: 0.5 }); if (this.thermal) this.G.event('thermal_on'); }
    else if (k === 'scanner') { this.scan = !this.scan; a.play('radioClick', { vol: 0.5 }); this.scanT = 0; }
    else if (k === 'flaregun') this.fireFlare(ctx);
    else if (k === 'trailcam') this.placeDevice('cam', ctx);
    else if (k === 'sensor') this.placeDevice('sensor', ctx);
    this.refresh(); }
  fireFlare(ctx) { if (this.shells <= 0) { this.audio.play('dryfire'); this.G.toast('No flare shells left.', 2); return; } this.shells--;
    const cam = this.camera; const o = cam.getWorldPosition(V(0, 0, 0)); const f = V(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())); const v = f.clone().multiplyScalar(38).add(V(0, 16, 0));
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5030 })); m.position.copy(o).addScaledVector(f, 0.6); this.scene.add(m);
    const L = new THREE.PointLight(0xff3a20, 0, 110, 1.6); m.add(L); this.flares.push({ m, L, v, t: 0, pop: false });
    this.audio.play('gunshot', { vol: 0.35 }); this.G.toast('Flare away. Shells left: ' + this.shells, 1.8); this.saveFn && this.saveFn(); }
  placeDevice(kind, ctx) { const left = kind === 'cam' ? this.camsLeft : this.sensorsLeft; if (left <= 0) { this.G.toast(kind === 'cam' ? 'No trail cameras left. Pick one up to move it.' : 'No motion sensors left.', 2.4); return; }
    if (ctx.mode !== 'ground') { this.G.toast('Set it down outside.', 2); return; }
    const p = ctx.pos, yaw = ctx.yaw; const x = p.x - Math.sin(yaw) * 1.1, z = p.z - Math.cos(yaw) * 1.1; if (ctx.blocked(x, z)) { this.G.toast('No room there.', 1.6); return; }
    this.addDevice(kind, x, z, yaw + Math.PI); if (kind === 'cam') this.camsLeft--; else this.sensorsLeft--; this.audio.play('pickup', { vol: 0.5 }); this.G.toast(kind === 'cam' ? 'Trail camera ' + this.cams.length + ' armed. It photographs anything warm that crosses its view.' : 'Motion sensor ' + this.sensors.length + ' armed (25 m).', 3); this.saveFn && this.saveFn(); }
  addDevice(kind, x, z, yaw) { // yaw: the direction the device looks (world, -z = 0)
    const m = buildGadgetMesh(kind === 'cam' ? 'trailcam' : 'sensor'); const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.9, 8), std(0x5a4632, 1)); post.position.y = 0.45; const g = new THREE.Group(); g.add(post); m.position.y = 0.82; m.rotation.y = Math.PI; g.add(m);
    g.position.set(x, groundY(x, z) - 0.05, z); g.rotation.y = yaw; this.scene.add(g); const d = { kind, x, z, yaw, g, cool: 0, n: (kind === 'cam' ? this.cams : this.sensors).length + 1 }; (kind === 'cam' ? this.cams : this.sensors).push(d); return d; }
  pickupItems() { // interact entries for picking devices back up
    return [...this.cams, ...this.sensors].map(d => ({ id: 'dev', pos: V(d.x, groundY(d.x, d.z) + 0.9, d.z), r: 1.6, avail: () => true, use: () => 'TAKE', label: () => (d.kind === 'cam' ? 'Take trail camera ' : 'Take motion sensor ') + d.n,
      press: () => { this.scene.remove(d.g); const L = d.kind === 'cam' ? this.cams : this.sensors; L.splice(L.indexOf(d), 1); if (d.kind === 'cam') this.camsLeft++; else this.sensorsLeft++; this.audio.play('pickup', { vol: 0.5 }); this.refresh(); this.saveFn && this.saveFn(); } })); }
  zones() { return this.flares.filter(f => f.pop && f.t < 26).map(f => ({ p: f.m.position, r: 26 })); }
  // ---- per frame ----
  update(dt, ctx) {
    const sw = ctx.sw; const swOn = sw && sw.model.visible && sw.state !== 'off'; const swp = sw ? sw.model.position : null;
    this.lampL.intensity = this.lamp ? 40 : 0;
    for (let i = this.flares.length - 1; i >= 0; i--) { const f = this.flares[i]; f.t += dt;
      if (!f.pop) { f.v.y -= 9.8 * dt; f.m.position.addScaledVector(f.v, dt); if (f.t > 1.6 || f.v.y < 0) { f.pop = true; f.t = 0; f.L.intensity = 60; this.audio.play('floodOn', { vol: 0.4 }); } }
      else { f.m.position.y -= 1.4 * dt; f.m.position.x += 0.3 * dt; f.L.intensity = f.t < 24 ? 60 * (0.85 + 0.15 * Math.sin(f.t * 23) * Math.sin(f.t * 7)) : Math.max(0, 60 * (26 - f.t) / 2); const gy = groundY(f.m.position.x, f.m.position.z); if (f.m.position.y < gy + 0.2 || f.t > 26) { this.scene.remove(f.m); this.flares.splice(i, 1); } } }
    // trail cams: anything warm in the cone -> IR photo
    for (const d of this.cams) { d.cool -= dt; if (!swOn || d.cool > 0) continue; const dx = swp.x - d.x, dz = swp.z - d.z; const L = Math.hypot(dx, dz); if (L > 24 || L < 1) continue; const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw); if ((dx * fx + dz * fz) / L < 0.8) continue;
      d.cool = 40; this.snapshot(d, swp, ctx); }
    for (const d of this.sensors) { d.cool -= dt; if (!swOn || d.cool > 0) continue; const L = Math.hypot(swp.x - d.x, swp.z - d.z); if (L < 25) { d.cool = 20; this.audio.play('radioClick', { vol: 0.8 }); setTimeout(() => this.audio.play('radioClick', { vol: 0.8 }), 180);
      const b = Math.round(((Math.atan2(d.x - ctx.pos.x, -(d.z - ctx.pos.z)) * 180 / Math.PI) + 360) % 360); this.G.toast(`MOTION \u2014 SENSOR ${d.n}  \u00b7  ${String(b).padStart(3, '0')}\u00b0  ${Math.round(Math.hypot(d.x - ctx.pos.x, d.z - ctx.pos.z))} m`, 3.5); this.G.event('sensor_trip'); } }
    // scanner: RF interference rises as it gets close; story traffic on 151.400
    if (this.scanEl) { this.scanEl.classList.toggle('on', this.scan); if (this.scan) { this.scanT = (this.scanT || 0) + dt; const dist = swOn ? swp.distanceTo(ctx.pos) : 999; const sig = Math.max(0, Math.min(1, 1 - (dist - 10) / 110)); const noise = 0.08 + 0.05 * Math.sin(this.scanT * 13) * Math.sin(this.scanT * 3.1);
      const f = (151.4 + Math.sin(this.scanT * 0.7) * (sig > 0.05 ? 0 : 0.6)).toFixed(3); const lvl = Math.round((sig * 0.92 + noise) * 10); const bars = '\u2588'.repeat(lvl) + '\u2591'.repeat(Math.max(0, 10 - lvl));
      const t = `RF SCAN ${f} MHz<br>${bars}<br><span class="small">${sig > 0.6 ? 'STRONG CARRIER \u2014 NO ID' : sig > 0.2 ? 'carrier, unmodulated' : (ctx.story && ctx.story.scanLine) || 'no traffic'}</span>`; if (this.scanEl.innerHTML !== t) this.scanEl.innerHTML = t;
      this.sigCk = (this.sigCk || 0) - dt; if (sig > 0.2 && this.sigCk <= 0) { this.audio.play('radioClick', { vol: 0.25 + sig * 0.5 }); this.sigCk = 1.6 - sig * 1.3; } } }
    if (this.thEl) this.thEl.classList.toggle('on', this.thermal);
    this.hudT = (this.hudT || 0) - dt; if (this.hudT <= 0) { this.hudT = 0.25; this.refresh(); }
  }
  snapshot(d, swp, ctx) {
    const R = this.renderer; if (!this.snapRT) this.snapRT = new THREE.WebGLRenderTarget(256, 144); const c = this.snapCam; c.position.set(d.x, groundY(d.x, d.z) + 0.85, d.z); c.lookAt(swp.x, swp.y + 1.1, swp.z); c.updateMatrixWorld();
    const prev = R.getRenderTarget(); const ov = this.scene.overrideMaterial; this.scene.overrideMaterial = null; R.setRenderTarget(this.snapRT); R.clear(); R.render(this.scene, c); R.setRenderTarget(prev); this.scene.overrideMaterial = ov;
    const px = new Uint8Array(256 * 144 * 4); R.readRenderTargetPixels(this.snapRT, 0, 0, 256, 144, px); const cv = document.createElement('canvas'); cv.width = 256; cv.height = 144; const x = cv.getContext('2d'); const im = x.createImageData(256, 144);
    for (let yy = 0; yy < 144; yy++) for (let xx = 0; xx < 256; xx++) { const i = ((143 - yy) * 256 + xx) * 4, o = (yy * 256 + xx) * 4; const l = Math.min(255, (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) * 3.2 + 18 + Math.random() * 14); im.data[o] = im.data[o + 1] = im.data[o + 2] = l; im.data[o + 3] = 255; }
    x.putImageData(im, 0, 0); x.fillStyle = '#fff'; x.font = '10px monospace'; const clock = ctx.clock || '--:--'; x.fillText(`CAM ${d.n}  ${clock}  IR  ${Math.round(swp.distanceTo(c.position))}m`, 6, 138);
    if (this.camEl) { this.camEl.innerHTML = ''; this.camEl.appendChild(cv); this.camEl.classList.add('on'); clearTimeout(this._camT); this._camT = setTimeout(() => this.camEl.classList.remove('on'), 6500); }
    this.audio.play('radioClick', { vol: 0.7 }); this.G.toast(`TRAIL CAM ${d.n}: motion captured at ${clock}.`, 3); this.log.push({ cam: d.n, t: clock }); this.G.event('trailcam_photo');
  }
  // thermal render: everything cold grey, the thing (and fires) white-hot; no shake, just a 2.5x eyepiece
  render(renderer, scene, camera) {
    const ac = renderer.autoClear; renderer.autoClear = false; renderer.clear(); const bg = scene.background, fog = scene.fog; scene.background = null; scene.overrideMaterial = this.cold; renderer.render(scene, camera);
    camera.layers.set(3); scene.overrideMaterial = this.hot; renderer.render(scene, camera); camera.layers.set(0); scene.overrideMaterial = null; scene.background = bg; renderer.autoClear = ac;
  }
  state() { return { own: this.own, cur: this.cur, shells: this.shells, camsLeft: this.camsLeft, sensorsLeft: this.sensorsLeft, cams: this.cams.map(d => [d.x, d.z, d.yaw]), sensors: this.sensors.map(d => [d.x, d.z, d.yaw]) }; }
  load(s) { if (!s) return; Object.assign(this.own, s.own || {}); this.cur = s.cur || this.cur; this.shells = s.shells || 0; this.camsLeft = s.camsLeft || 0; this.sensorsLeft = s.sensorsLeft || 0;
    for (const [x, z, y] of s.cams || []) this.addDevice('cam', x, z, y); for (const [x, z, y] of s.sensors || []) this.addDevice('sensor', x, z, y); this.refresh(); }
}
