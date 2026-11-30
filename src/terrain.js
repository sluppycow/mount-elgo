// v8 terrain: 512 m tiles with distance LOD (4 m carved road corridor / 8 / 16 / 32 m), every road as a graded
// ribbon on the same dense Catmull-Rom centreline the truck drives, timber trestles on bridge spans, and streamed
// forest chunks around the player. height() always returns the finest rendered surface, so nothing floats.
import * as THREE from 'three';
const ORG = -4094, EXT = 8188;
export const TER = { ready: false };
function sstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

export async function loadTerrain(M) {
  const [J, buf] = await Promise.all([fetch('assets/map/elgo-terrain.json').then(r => { if (!r.ok) throw new Error('terrain json'); return r.json(); }), fetch('assets/map/elgo-hi.u16').then(r => { if (!r.ok) throw new Error('terrain hi'); return r.arrayBuffer(); })]);
  const raw = new Uint16Array(buf); const N = J.hiN, span = J.hmax - J.hmin; const hi = new Map();
  J.hi.forEach(([tx, tz], k) => { const a = new Float32Array(N * N); const o = k * N * N; for (let i = 0; i < N * N; i++) a[i] = J.hmin + raw[o + i] / 65535 * span; hi.set(tx + ',' + tz, a); });
  Object.assign(TER, { J, hi, M, N, TS: J.tile, NT: J.nt, ready: true, roads: {}, poi: J.poi });
  for (const [name, r] of Object.entries(J.roads)) {
    const p = r.p; const n = p.length; const x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n), b = new Uint8Array(n), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { x[i] = p[i][0]; y[i] = p[i][1]; z[i] = p[i][2]; b[i] = p[i][3]; if (i) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]); }
    TER.roads[name] = { name, x, y, z, b, s, L: s[n - 1], w: r.w, kind: r.kind, n };
  }
  buildRoadGrid(); return TER;
}
// ---------------- height ----------------
function triSample(get, fx, fz) { // same diagonal as the tile index buffer: (a,b,d) + (b,c,d)
  const c = Math.floor(fx), r = Math.floor(fz); const u = fx - c, v = fz - r;
  const ya = get(r, c), yb = get(r + 1, c), yc = get(r + 1, c + 1), yd = get(r, c + 1);
  return u + v <= 1 ? ya + (yd - ya) * u + (yb - ya) * v : yc + (yb - yc) * (1 - u) + (yd - yc) * (1 - v);
}
export function terrainHeight(x, z) {
  const T = TER, TS = T.TS; x = Math.min(ORG + EXT - 0.01, Math.max(ORG, x)); z = Math.min(ORG + EXT - 0.01, Math.max(ORG, z));
  const tx = Math.min(T.NT - 1, Math.floor((x - ORG) / TS)), tz = Math.min(T.NT - 1, Math.floor((z - ORG) / TS)); const a = T.hi.get(tx + ',' + tz);
  if (a) { const N = T.N, x0 = ORG + tx * TS, z0 = ORG + tz * TS; let fx = (x - x0) / 4, fz = (z - z0) / 4; fx = Math.min(N - 1.0001, Math.max(0, fx)); fz = Math.min(N - 1.0001, Math.max(0, fz)); return triSample((r, c) => a[r * N + c], fx, fz); }
  const M = T.M, n = M.n, H = M.heights; let fx = (x - ORG) / M.step, fz = (z - ORG) / M.step; fx = Math.min(n - 1.0001, Math.max(0, fx)); fz = Math.min(n - 1.0001, Math.max(0, fz));
  return triSample((r, c) => H[r * n + c], fx, fz);
}
// ---------------- roads: spatial grid over the dense centrelines ----------------
const CELL = 32; const RG = new Map();
function buildRoadGrid() {
  RG.clear();
  for (const R of Object.values(TER.roads)) for (let i = 0; i < R.n - 1; i++) {
    const x0 = Math.min(R.x[i], R.x[i + 1]) - 12, x1 = Math.max(R.x[i], R.x[i + 1]) + 12, z0 = Math.min(R.z[i], R.z[i + 1]) - 12, z1 = Math.max(R.z[i], R.z[i + 1]) + 12;
    for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++) for (let gz = Math.floor(z0 / CELL); gz <= Math.floor(z1 / CELL); gz++) { const k = gx + ',' + gz; let a = RG.get(k); if (!a) RG.set(k, a = []); a.push(R, i); }
  }
}
// nearest road point: { d, y (graded surface at the projection), w, bridge, road, s (arclength), side }
export function nearestRoad(x, z, maxD = 1e9) {
  const a = RG.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)); let best = { d: 1e9, y: 0, w: 0, bridge: false, road: null, s: 0, side: 0 };
  if (!a) return best;
  for (let k = 0; k < a.length; k += 2) { const R = a[k], i = a[k + 1]; const ax = R.x[i], az = R.z[i], dx = R.x[i + 1] - ax, dz = R.z[i + 1] - az; const L2 = dx * dx + dz * dz || 1e-6;
    let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t)); const px = ax + dx * t, pz = az + dz * t; const d = Math.hypot(x - px, z - pz);
    if (d < best.d) { const side = Math.sign(dx * (z - az) - dz * (x - ax)); best = { d, y: R.y[i] + (R.y[i + 1] - R.y[i]) * t, w: R.w, bridge: !!(R.b[i] || R.b[i + 1]), road: R, s: R.s[i] + (R.s[i + 1] - R.s[i]) * t, side, i, t }; } }
  return best;
}
const CROWN = 0.06;
function surf(R, i, t, d) { const hw = R.w / 2; const y = R.y[i] + (R.y[i + 1] - R.y[i]) * t; const br = !!(R.b[i] || R.b[i + 1]); if (d > hw + (br ? 0.3 : 0.6)) return null; const u = Math.min(1, d / hw); return y + (br ? 0.32 : CROWN * (1 - u * u)) + 0.02; }
// every road / deck surface under (x,z) (an underpass can have two)
export function roadSurfaces(x, z) {
  const a = RG.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)); const out = []; if (!a) return out;
  const best = new Map();
  for (let k = 0; k < a.length; k += 2) { const R = a[k], i = a[k + 1]; const ax = R.x[i], az = R.z[i], dx = R.x[i + 1] - ax, dz = R.z[i + 1] - az; const L2 = dx * dx + dz * dz || 1e-6;
    let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t)); const d = Math.hypot(x - ax - dx * t, z - az - dz * t); const y = surf(R, i, t, d); if (y === null) continue;
    const key = R.name + ':' + Math.round(y); const o = best.get(key); if (!o || d < o.d) best.set(key, { d, y }); }
  for (const v of best.values()) out.push(v.y); return out;
}
export function roadSurface(x, z) { const s = roadSurfaces(x, z); return s.length ? Math.max(...s) : null; }
// what the wheels / boots stand on: the highest of terrain / road / deck that is not above refY + step
// v8: open cuts (mine box-cut): the terrain mesh is discarded inside and the floor is the cut's own deck
export const CUTS = { list: [], uA: { value: Array.from({ length: 4 }, () => new THREE.Vector4(1e9, 1e9, 1, 0)) }, uB: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) } };
export function addCut(x, z, yaw, hx, hz, y) { const c = Math.cos(yaw), s = Math.sin(yaw); const k = CUTS.list.length; if (k >= 4) return; CUTS.list.push({ x, z, c, s, hx, hz, y }); CUTS.uA.value[k].set(x, z, c, s); CUTS.uB.value[k].set(hx, hz, y, 0); }
export function cutAt(x, z) { for (const q of CUTS.list) { const dx = x - q.x, dz = z - q.z; const lx = dx * q.c - dz * q.s, lz = dx * q.s + dz * q.c; if (Math.abs(lx) < q.hx && Math.abs(lz) < q.hz) return q; } return null; }
// v8: walkable floors (building slabs, the mine adit) that win over the terrain for anyone standing at that level
export const FLOORS = [];
export function addFloor(x, z, yaw, hx, hz, y) { FLOORS.push({ x, z, c: Math.cos(yaw), s: Math.sin(yaw), hx, hz, y }); }
export function floorAt(x, z, refY) { let best = null; for (const q of FLOORS) { const dx = x - q.x, dz = z - q.z; const lx = dx * q.c - dz * q.s, lz = dx * q.s + dz * q.c; if (Math.abs(lx) < q.hx && Math.abs(lz) < q.hz && refY <= q.y + 2.4 && refY >= q.y - 1.2 && (best === null || q.y > best)) best = q.y; } return best; }
export function groundY(x, z, refY = Infinity, step = 0.7) { if (FLOORS.length && refY !== Infinity) { const f = floorAt(x, z, refY); if (f !== null) return f; } const q = CUTS.list.length ? cutAt(x, z) : null; if (q) return q.y; let g = terrainHeight(x, z); for (const s of roadSurfaces(x, z)) if (s > g && s <= refY + step) g = s; return g; }
// sample a road by arclength: position, tangent
export function roadAt(R, s) {
  s = Math.max(0, Math.min(R.L, s)); let lo = 0, hi = R.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R.s[m] <= s) lo = m; else hi = m; }
  const f = (s - R.s[lo]) / Math.max(1e-6, R.s[hi] - R.s[lo]); const x = R.x[lo] + (R.x[hi] - R.x[lo]) * f, z = R.z[lo] + (R.z[hi] - R.z[lo]) * f, y = R.y[lo] + (R.y[hi] - R.y[lo]) * f;
  const a = Math.max(0, lo - 1), b = Math.min(R.n - 1, hi + 1); let tx = R.x[b] - R.x[a], tz = R.z[b] - R.z[a]; const L = Math.hypot(tx, tz) || 1;
  return { x, y, z, tx: tx / L, tz: tz / L, bridge: !!(R.b[lo] || R.b[hi]) };
}

// ---------------- terrain tiles ----------------
function tileGeometry(tx, tz, step) {
  const T = TER, TS = T.TS; let x0 = ORG + tx * TS, z0 = ORG + tz * TS; const hiA = T.hi.get(tx + ',' + tz); const M = T.M;
  let get, base, maxC, maxR;
  if (hiA && step <= 32) { base = 4; maxC = maxR = T.N - 1; get = (r, c) => hiA[r * T.N + c]; }
  else { base = M.step; const c0 = Math.round((x0 - ORG) / base), r0 = Math.round((z0 - ORG) / base); maxC = Math.min(M.n - 1, Math.round((x0 + TS - ORG) / base)) - c0; maxR = Math.min(M.n - 1, Math.round((z0 + TS - ORG) / base)) - r0;
    get = (r, c) => M.heights[(r0 + r) * M.n + c0 + c]; x0 = ORG + c0 * base; z0 = ORG + r0 * base; }
  const m = Math.max(1, Math.round(step / base)); const cols = [], rowsI = []; for (let k = 0; k < maxC; k += m) cols.push(k); cols.push(maxC); for (let k = 0; k < maxR; k += m) rowsI.push(k); rowsI.push(maxR);
  const maxIdx = Math.max(maxC, maxR);
  const nc = cols.length, nr = rowsI.length; const NV = nc * nr + 2 * (nc + nr);
  const P = new Float32Array(NV * 3), Nn = new Float32Array(NV * 3), UV = new Float32Array(NV * 2); const I = [];
  const hAt = (r, c) => get(Math.min(maxR, Math.max(0, r)), Math.min(maxC, Math.max(0, c)));
  let v = 0; const nrm = (r, c, k) => { const s = m; const hl = hAt(r, c - s), hr = hAt(r, c + s), hu = hAt(r - s, c), hd = hAt(r + s, c); let nx = (hl - hr) / (2 * s * base), nz = (hu - hd) / (2 * s * base); const L = Math.hypot(nx, 1, nz); Nn[k * 3] = nx / L; Nn[k * 3 + 1] = 1 / L; Nn[k * 3 + 2] = nz / L; };
  for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) { const r = rowsI[i], c = cols[j]; const x = x0 + c * base, z = z0 + r * base, y = get(r, c);
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; nrm(r, c, v); UV[v * 2] = (x - ORG) / EXT; UV[v * 2 + 1] = 1 - (z - ORG) / EXT; v++; }
  for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) { const a = i * nc + j, b = (i + 1) * nc + j, c = (i + 1) * nc + j + 1, d = i * nc + j + 1; I.push(a, b, d, b, c, d); }
  // skirts: hang a curtain under each edge so LOD seams never open a crack
  const drop = step * 0.9 + 3; const edge = (idxs) => { const s0 = v; for (const k of idxs) { P[v * 3] = P[k * 3]; P[v * 3 + 1] = P[k * 3 + 1] - drop; P[v * 3 + 2] = P[k * 3 + 2]; Nn.set(Nn.subarray(k * 3, k * 3 + 3), v * 3); UV[v * 2] = UV[k * 2]; UV[v * 2 + 1] = UV[k * 2 + 1]; v++; }
    for (let q = 0; q < idxs.length - 1; q++) { const a = idxs[q], b = idxs[q + 1], c = s0 + q, d = s0 + q + 1; I.push(a, c, b, b, c, d, a, b, c, b, d, c); } };
  const top = [], bot = [], lef = [], rig = []; for (let q = 0; q < nc; q++) { top.push(q); bot.push((nr - 1) * nc + q); } for (let q = 0; q < nr; q++) { lef.push(q * nc); rig.push(q * nc + nc - 1); }
  edge(top); edge(bot); edge(lef); edge(rig);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P.subarray(0, v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn.subarray(0, v * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV.subarray(0, v * 2), 2));
  g.setIndex(v > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
export class TerrainTiles {
  constructor(mat, opts = {}) {
    this.group = new THREE.Group(); this.group.name = 'terrain'; this.mat = mat; this.tiles = []; this.near = opts.near || 260; this.mid = opts.mid || 950; this.far = opts.far || 2300;
    const T = TER; for (let tx = 0; tx < T.NT; tx++) for (let tz = 0; tz < T.NT; tz++) { if (ORG + tx * T.TS >= ORG + EXT || ORG + tz * T.TS >= ORG + EXT) continue;
      const m = new THREE.Mesh(undefined, mat); m.receiveShadow = true; m.userData.terrain = true; m.name = 'terrain'; m.matrixAutoUpdate = false;
      const t = { tx, tz, x0: ORG + tx * T.TS, z0: ORG + tz * T.TS, hi: T.hi.has(tx + ',' + tz), mesh: m, geos: {}, step: 0 }; this.tiles.push(t); this.group.add(m); }
    this.update(new THREE.Vector3(0, 0, 0), true);
  }
  stepFor(t, p) { const TS = TER.TS; const dx = Math.max(t.x0 - p.x, 0, p.x - (t.x0 + TS)), dz = Math.max(t.z0 - p.z, 0, p.z - (t.z0 + TS)); const d = Math.hypot(dx, dz);
    return d < this.near ? (t.hi ? 4 : 8) : d < this.mid ? 8 : d < this.far ? 16 : 32; }
  update(p, force) {
    if (!force && this._last && Math.hypot(p.x - this._last.x, p.z - this._last.z) < 24) return; this._last = p.clone();
    for (const t of this.tiles) { const s = this.stepFor(t, p); if (s === t.step) continue; t.step = s; if (!t.geos[s]) t.geos[s] = tileGeometry(t.tx, t.tz, s); t.mesh.geometry = t.geos[s];
      for (const k in t.geos) if (+k === 4 && s !== 4) { t.geos[k].dispose(); delete t.geos[k]; } }
  }
}
// ---------------- road ribbons + bridges ----------------
// columns across the road (metres from the centreline, scaled by half width for the running surface)
export function buildRoads(roadMat, deckMat, timberMat) {
  const g = new THREE.Group(); g.name = 'roads'; const bents = [], braces = [], rails = [], posts = [];
  for (const R of Object.values(TER.roads)) {
    const hw = R.w / 2; const OFF = [-hw - 1.7, -hw - 0.7, -hw, -hw * 0.55, -hw * 0.2, 0, hw * 0.2, hw * 0.55, hw, hw + 0.7, hw + 1.7]; const nc = OFF.length;
    let i0 = 0; const CH = 90; // ~180 m chunks for culling
    while (i0 < R.n - 1) { let i1 = Math.min(R.n - 1, i0 + CH); const br = R.b[i0]; while (i1 > i0 + 1 && R.b.slice(i0, i1 + 1).some(v => v !== br)) i1--; // split at bridge ends
      const pos = [], uv = [], idx = []; let rows = 0;
      for (let i = i0; i <= i1; i++) { const a = Math.max(0, i - 1), b = Math.min(R.n - 1, i + 1); let tx = R.x[b] - R.x[a], tz = R.z[b] - R.z[a]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L; const nx = -tz, nz = tx;
        for (let c = 0; c < nc; c++) { const o = OFF[c]; const px = R.x[i] + nx * o, pz = R.z[i] + nz * o; let y;
          if (br) y = R.y[i] + 0.32 + (Math.abs(o) > hw ? -0.0 : 0);
          else if (Math.abs(o) <= hw) { const u = Math.abs(o) / hw; y = R.y[i] + CROWN * (1 - u * u); }
          else if (Math.abs(o) < hw + 1) y = R.y[i] - 0.05;
          else y = Math.min(R.y[i] - 0.06, terrainHeight(px, pz) + 0.05);
          pos.push(px, y + 0.02, pz); uv.push(0.5 + o / R.w * (br ? 1 : 1), R.s[i] / R.w); }
        if (i < i1) { const k = rows * nc; for (let q = 0; q < nc - 1; q++) { if (br && (q === 0 || q === nc - 2)) continue; idx.push(k + q, k + q + 1, k + q + nc, k + q + 1, k + q + nc + 1, k + q + nc); } }
        rows++;
        if (br && i % 3 === 0) { // trestle bent every ~6 m: 4 posts to the ground, cap beam, X bracing when tall
          const top = R.y[i] + 0.1; for (const o of [-hw + 0.3, -hw * 0.35, hw * 0.35, hw - 0.3]) { const px = R.x[i] + nx * o, pz = R.z[i] + nz * o; const gy = terrainHeight(px, pz) - 0.6; if (top - gy > 0.4) posts.push([px, (top + gy) / 2, pz, top - gy, Math.atan2(tx, tz)]); }
          const gyc = terrainHeight(R.x[i], R.z[i]); bents.push([R.x[i], top - 0.12, R.z[i], R.w + 0.4, Math.atan2(tx, tz)]);
          const hgt = top - gyc; for (let lv = 0; lv < Math.min(12, Math.floor(hgt / 4)); lv++) { const yb = top - 0.4 - lv * 4; braces.push([R.x[i], yb - 2, R.z[i], Math.hypot(R.w, 4), Math.atan2(tx, tz), lv % 2 ? 1 : -1]); }
          rails.push([R.x[i] + nx * (hw + 0.15), R.y[i] + 0.95, R.z[i] + nz * (hw + 0.15)], [R.x[i] - nx * (hw + 0.15), R.y[i] + 0.95, R.z[i] - nz * (hw + 0.15)]);
        }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, br ? deckMat : roadMat); mesh.receiveShadow = true; mesh.castShadow = br; mesh.userData.road = R.name; g.add(mesh);
      i0 = i1;
    }
  }
  const o = new THREE.Object3D();
  const inst = (geo, mat, list, fn) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((p, i) => { fn(p); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); g.add(m); };
  inst(new THREE.BoxGeometry(0.32, 1, 0.32), timberMat, posts, p => { o.position.set(p[0], p[1], p[2]); o.rotation.set(0, p[4], 0); o.scale.set(1, p[3], 1); });
  inst(new THREE.BoxGeometry(1, 0.3, 0.36), timberMat, bents, p => { o.position.set(p[0], p[1], p[2]); o.rotation.set(0, p[4] + Math.PI / 2, 0); o.scale.set(p[3], 1, 1); });
  inst(new THREE.BoxGeometry(1, 0.18, 0.12), timberMat, braces, p => { o.position.set(p[0], p[1], p[2]); o.rotation.set(0, p[4] + Math.PI / 2, 0); o.rotateZ(p[5] * Math.atan2(4, 5.5)); o.scale.set(p[3], 1, 1); });
  // guard rail: short timber stringers between consecutive posts on each side
  const rl = []; for (let k = 0; k + 2 < rails.length; k += 2) for (const sd of [0, 1]) { const a = rails[k + sd], b = rails[k + 2 + sd]; const L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L < 9) rl.push([a, b, L]); }
  inst(new THREE.BoxGeometry(0.14, 0.2, 1), timberMat, rl, ([a, b, L]) => { o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); o.scale.set(1, 1, 1); o.rotation.set(0, 0, 0); o.lookAt(b[0], b[1], b[2]); o.scale.set(1, 1, L + 0.1); });
  inst(new THREE.BoxGeometry(0.16, 1.0, 0.16), timberMat, rails, p => { o.position.set(p[0], p[1] - 0.45, p[2]); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); });
  return g;
}
