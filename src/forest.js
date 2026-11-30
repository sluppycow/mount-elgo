// v8: streamed conifer forest. Deterministic per-cell scatter (same trees every visit), near / mid rings follow the
// player or truck anywhere on the map; far impostors cover the whole map and hide themselves inside the mid ring.
// Near trees are solid: trunk circles for the player, the truck and the skinwalker.
import * as THREE from 'three';
import { forest, height } from './geo.js';
import { TER, CUTS } from './terrain.js';

const H = (i, j, s) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
export const treeHeight = (s, i) => (14 + 14 * (s - 0.65) / 0.75);
function poiClear(x, z) { for (const q of CUTS.list) { const dx = x - q.x, dz = z - q.z; const lx = dx * q.c - dz * q.s, lz = dx * q.s + dz * q.c; if (Math.abs(lx) < q.hx + 9 && Math.abs(lz) < q.hz + 9) return 0; } const P = TER.poi; if (!P) return 1; for (const k in P) { const p = P[k]; const r = (p.r || 10) + 9; const d = Math.hypot(x - p.x, z - p.z); if (d < r) return 0; if (d < r + 10) return (d - r) / 10; } return 1; }
export class Forest {
  constructor(group, { nearGeo, nearMat, midGeo, midMat, farGeo, farMat, nearR, nearStep, midR, midStep, farStep, shadows }) {
    this.nearR = nearR; this.nearStep = nearStep; this.midR = midR; this.midStep = midStep; this.cache = [new Map(), new Map()];
    const cap = (R, s) => Math.ceil(Math.PI * (R + s * 2) ** 2 / (s * s) * 1.05) + 16;
    this.near = new THREE.InstancedMesh(nearGeo, nearMat, cap(nearR, nearStep)); this.near.count = 0; this.near.castShadow = !!shadows; this.near.receiveShadow = true; this.near.frustumCulled = false; group.add(this.near);
    this.mid = new THREE.InstancedMesh(midGeo, midMat, cap(midR, midStep)); this.mid.count = 0; this.mid.frustumCulled = false; group.add(this.mid);
    // far: every forested 'farStep' cell on the map, discarded in the vertex shader inside the mid ring
    const far = []; const half = (TER.ready ? TER.NT * TER.TS / 2 : 4094) - 4;
    for (let i = Math.floor(-half / farStep); i < half / farStep; i++) for (let j = Math.floor(-half / farStep); j < half / farStep; j++) { const t = this.cell(i, j, farStep, 7, true); if (t) far.push(t); }
    this.uFar = { uC: { value: new THREE.Vector2() }, uR: { value: midR * 0.92 } };
    farMat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, this.uFar);
      sh.vertexShader = 'uniform vec2 uC; uniform float uR;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 io = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); if (distance(io.xz, uC) < uR) gl_Position = vec4(0.0, 0.0, -2.0, 1.0); }'); };
    this.far = new THREE.InstancedMesh(farGeo, farMat, Math.max(1, far.length)); this.fill(this.far, far); this.far.frustumCulled = false; group.add(this.far);
    this.list = []; this.c = new THREE.Vector2(1e9, 1e9); this.grid = new Map(); this.farCount = far.length;
  }
  cell(i, j, step, seed, far = false) {
    const x = (i + 0.5 + (H(i, j, seed) - 0.5) * 0.9) * step, z = (j + 0.5 + (H(i, j, seed + 1) - 0.5) * 0.9) * step;
    const f = forest(x, z) * poiClear(x, z); if (H(i, j, seed + 2) > f) return null;
    const s = 0.65 + H(i, j, seed + 3) * 0.75; return [x, height(x, z) - 0.3, z, s, H(i, j, seed + 4) * 6.283, (i * 7919 + j * 104729) & 1023];
  }
  ring(cache, cx, cz, R0, R1, step, seed) { const out = []; const i0 = Math.floor((cx - R1) / step), i1 = Math.floor((cx + R1) / step), j0 = Math.floor((cz - R1) / step), j1 = Math.floor((cz + R1) / step);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 65536 + j; let t = cache.get(k); if (t === undefined) { t = this.cell(i, j, step, seed); cache.set(k, t); } if (!t) continue; const d = Math.hypot(t[0] - cx, t[2] - cz); if (d >= R0 && d < R1) out.push(t); }
    if (cache.size > 60000) cache.clear(); return out; }
  fill(m, list) { const o = new THREE.Object3D(), col = new THREE.Color(); const n = Math.min(list.length, m.instanceMatrix.count);
    for (let k = 0; k < n; k++) { const t = list[k], h = treeHeight(t[3]), v = t[5]; o.position.set(t[0], t[1], t[2]); o.rotation.set(0, t[4], 0); o.scale.set(h * (0.85 + 0.3 * (v % 13) / 13), h, h * 0.95); o.updateMatrix(); m.setMatrixAt(k, o.matrix);
      col.setHSL(0.22 + 0.08 * (v % 17) / 17, 0.28, 0.62 + 0.3 * (v % 11) / 11); m.setColorAt(k, col); }
    m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  update(p) {
    if (Math.hypot(p.x - this.c.x, p.z - this.c.y) < 36) return false; this.c.set(p.x, p.z); this.uFar.uC.value.set(p.x, p.z);
    const near = this.ring(this.cache[0], p.x, p.z, 0, this.nearR, this.nearStep, 11); const mid = this.ring(this.cache[1], p.x, p.z, this.nearR, this.midR, this.midStep, 23);
    this.fill(this.near, near); this.fill(this.mid, mid); this.list = near;
    // collision grid: trunk circles (16 m buckets)
    this.grid = new Map(); for (const t of near) { const k = Math.floor(t[0] / 16) + ',' + Math.floor(t[2] / 16); let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push({ x: t[0], z: t[2], r: 0.22 + 0.22 * t[3] }); }
    return true;
  }
  // trunk circles within R of (x, z)
  solids(x, z, R = 8) { const out = []; for (let i = Math.floor((x - R) / 16); i <= Math.floor((x + R) / 16); i++) for (let j = Math.floor((z - R) / 16); j <= Math.floor((z + R) / 16); j++) { const a = this.grid.get(i + ',' + j); if (a) for (const c of a) if (Math.hypot(c.x - x, c.z - z) < R + c.r) out.push(c); } return out; }
  hit(x, z, m = 0.3) { for (const c of this.solids(x, z, 2)) if (Math.hypot(c.x - x, c.z - z) < c.r + m) return true; return false; }
}
