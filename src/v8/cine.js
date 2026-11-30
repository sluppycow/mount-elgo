// v8: scripted cinematic shots. Smooth camera splines (eased, no shake, no noise), the skinwalker puppeteered on cue,
// radio squelch + bottom text only. A shot: { dur, cam(t) -> {p, look, fov}, sw(t, dt) optional, cues: [[t, fn]], inCab }.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const ease = (k) => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
export const lerpV = (a, b, k) => a.clone().lerp(b, k);
export class Cine {
  constructor({ camera, scene, sw, audio, G }) { this.camera = camera; this.scene = scene; this.sw = sw; this.audio = audio; this.G = G; this.cur = null; this.flash = new THREE.DirectionalLight(0xc8d4ff, 0); this.flash.position.set(-200, 400, 120); scene.add(this.flash); this.flash.target.position.set(0, 0, 0); scene.add(this.flash.target);
    this.torch = new THREE.SpotLight(0xfff1dc, 0, 60, 0.32, 0.6, 1.3); scene.add(this.torch); scene.add(this.torch.target); // the player's flashlight, held on it
    this.fill = new THREE.DirectionalLight(0x8fa6d8, 0); this.fill.position.set(120, 300, -160); scene.add(this.fill); }
  get active() { return !!this.cur; }
  play(shot, onDone) {
    if (this.cur) return false; const c = this.camera; this.cur = { shot, t: 0, onDone, cues: (shot.cues || []).slice().sort((a, b) => a[0] - b[0]), parent: c.parent, pos: c.position.clone(), quat: c.quaternion.clone(), fov: c.fov };
    if (!shot.inCab) { const wp = c.getWorldPosition(V(0, 0, 0)), wq = c.getWorldQuaternion(new THREE.Quaternion()); this.scene.add(c); c.position.copy(wp); c.quaternion.copy(wq); }
    if (this.sw && !this.sw.anim) { this.sw.anim = this.sw.prevAnim = 'idle'; this.sw.blend = 1; } this.fill.intensity = shot.inCab ? 0 : 0.5;
    document.body.classList.add('cine'); this.G.onCine && this.G.onCine(true); return true;
  }
  update(dt) {
    const C = this.cur; if (!C) return; C.t += dt; const t = C.t, s = C.shot, c = this.camera;
    while (C.cues.length && C.cues[0][0] <= t) { const [, fn] = C.cues.shift(); try { fn(this); } catch (e) { console.warn('[safe] cue', e); } }
    if (s.cam) { const k = s.cam(t); if (s.inCab) { c.rotation.set(k.pitch ?? 0, k.yaw ?? 0, 0, 'YXZ'); } else { c.position.copy(k.p); c.lookAt(k.look); } const f = k.fov ?? C.fov; if (Math.abs(c.fov - f) > 1e-3) { c.fov = f; c.updateProjectionMatrix(); } c.updateMatrixWorld(true); }
    if (s.sw) s.sw(t, dt, this.sw);
    { const on = !s.inCab && !s.noTorch && this.sw && this.sw.model.visible; this.torch.intensity = on ? 45 : 0; if (on) { c.getWorldPosition(this.torch.position); this.torch.position.y -= 0.3; this.torch.target.position.copy(this.sw.model.position).add(V(0, 1.1, 0)); this.torch.target.updateMatrixWorld(); } }
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 9);
    if (t >= s.dur) this.end();
  }
  strike(k = 6) { this.flash.intensity = k; this.audio.play('thunder', { vol: 0.9 }); }
  end() { const C = this.cur; if (!C) return; this.cur = null; const c = this.camera; if (C.parent && C.parent !== c.parent) C.parent.add(c); c.position.copy(C.pos); c.quaternion.copy(C.quat); c.fov = C.fov; c.updateProjectionMatrix();
    if (this.sw && C.shot.sw) this.sw.hide(); this.flash.intensity = 0; this.fill.intensity = 0; this.torch.intensity = 0; document.body.classList.remove('cine'); this.G.onCine && this.G.onCine(false); C.onDone && C.onDone(); }
}
// puppet helper: place the skinwalker on a path at time t with an animation
export function swPath(sw, a, b, k, anim, speed, dt, y = null) { const p = lerpV(a, b, ease(k)); sw.place(p, Math.atan2(b.x - a.x, b.z - a.z)); if (y !== null) { sw.model.position.y = y; sw.pos.y = y; } sw.show(true); sw.speed = speed; sw.animate(dt, anim, { lit: 0.6 }); }
