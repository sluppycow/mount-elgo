// v8: unlockable areas built on the flattened pads from build_terrain.py - Elgo Ranger Station, the old Calder mine
// (box cut + timbered adit), the Kettle Ridge repeater outpost, and the two locked fire-road gates. Everything sits on
// groundY, every wall / gate / prop is a collider (oriented boxes + circles) for the player, the truck and the skinwalker.
import * as THREE from 'three';
import { TER, groundY, terrainHeight, nearestRoad, roadAt, addCut, addFloor, CUTS } from '../terrain.js';
import { loadProp, placeProp, instanceProp, preload } from './props.js';
import { buildGadgetMesh } from './gadgets.js';
import { archBuilding, archMats, Kit } from '../v9/arch.js';
import { pbr } from '../v9/mats.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const H = (i, s) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(s, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
// box with UVs in metres (texture tiles every `t` m)
function boxG(w, h, d, t = 1.6) { const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv; const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / t, uv.getY(i) * dims[f][1] / t); } return g; }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function corrugated() { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const x = c.getContext('2d'); for (let i = 0; i < 64; i++) { const v = Math.sin(i / 64 * Math.PI * 2 * 4); const n = 128 + v * 110; x.fillStyle = `rgb(${n},128,255)`; x.fillRect(i, 0, 1, 8); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function sign(lines, w = 512, h = 160, bg = '#3d2a17', fg = '#e8d9a8') { return canvasTex(w, h, (c, W, Hh) => { c.fillStyle = bg; c.fillRect(0, 0, W, Hh); c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(8, 8, W - 16, Hh - 16); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  lines.forEach((l, i) => { c.font = (i === 0 ? 'bold ' : '') + l[1] + 'px Georgia, serif'; c.fillText(l[0], W / 2, Hh * (i + 1) / (lines.length + 1)); }); }); }

export class Areas {
  constructor(scene, W, hooks) {
    this.scene = scene; this.W = W; this.h = hooks; this.group = new THREE.Group(); this.group.name = 'areas'; scene.add(this.group);
    this.obbs = []; this.circles = []; this.interact = []; this.doors = []; this.anim = []; this.zones = []; this.items = {}; this.cams = [];
    const T = W.tex || {}; const rep = (t, r) => { if (!t) return null; const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.needsUpdate = true; return c; };
    this.M = {
      wall: new THREE.MeshStandardMaterial({ map: rep(T.brown), normalMap: rep(T.brownN), roughnessMap: rep(T.brownR), color: 0x8f7d68, roughness: 1 }),
      floor: new THREE.MeshStandardMaterial({ map: rep(T.planksDark), normalMap: rep(T.planksDarkN), color: 0x9a8a78, roughness: 0.95 }),
      trim: new THREE.MeshStandardMaterial({ color: 0x3b4a32, roughness: 0.8 }),
      roof: new THREE.MeshStandardMaterial({ color: 0x3f5240, roughness: 0.55, metalness: 0.55, normalMap: corrugated(), normalScale: new THREE.Vector2(1.2, 1.2) }),
      tin: new THREE.MeshStandardMaterial({ color: 0x8c8a84, roughness: 0.5, metalness: 0.7, normalMap: corrugated() }),
      conc: new THREE.MeshStandardMaterial({ color: 0x8a8780, roughness: 0.95 }),
      timber: pbr('weathered_planks', { rep: 1 / 1.6, color: 0x7a6650 }), // v9 scan
      rock: new THREE.MeshStandardMaterial({ map: rep(T.rock), normalMap: rep(T.rockN), color: 0x7a7266, roughness: 1, side: THREE.BackSide }),
      rockF: new THREE.MeshStandardMaterial({ map: rep(T.rock), normalMap: rep(T.rockN), color: 0x7a7266, roughness: 1 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x1b2328, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.55 }),
      steel: new THREE.MeshStandardMaterial({ color: 0x6d7073, roughness: 0.45, metalness: 0.85 }),
      rust: pbr('rusty_metal_02', { rep: 1 / 1.5, color: 0x8a6a58, metal: 0.5 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 }) };
  }
  // ---------------- collision ----------------
  // local (lx,lz) in a frame (x0,z0,yaw) -> world
  W2(F, lx, lz) { const c = Math.cos(F.yaw), s = Math.sin(F.yaw); return [F.x + lx * c + lz * s, F.z - lx * s + lz * c]; }
  addOBB(F, lx, lz, hx, hz, o = {}) { const [x, z] = this.W2(F, lx, lz); const yaw = F.yaw + (o.yaw || 0); const b = { x, z, c: Math.cos(yaw), s: Math.sin(yaw), hx, hz, on: true, tag: o.tag }; this.obbs.push(b); return b; }
  addCircle(x, z, r, tag) { const c = { x, z, r, on: true, tag }; this.circles.push(c); return c; }
  blocked(x, z, m = 0.3) { for (const b of this.obbs) { if (!b.on) continue; const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) + Math.abs(dz) > b.hx + b.hz + m + 1) continue; const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c; if (Math.abs(lx) < b.hx + m && Math.abs(lz) < b.hz + m) return true; }
    for (const c of this.circles) if (c.on && Math.abs(x - c.x) < c.r + m + 0.1 && Math.hypot(x - c.x, z - c.z) < c.r + m) return true; return false; }
  // the truck tests these with its own body outline (see Vehicle.blocked fn); circles also go in as circles
  solids(x, z, R = 12) { const out = []; for (const c of this.circles) if (c.on && Math.hypot(c.x - x, c.z - z) < R + c.r) out.push(c); return out; }
  pushOut(p, m = 0.6) { for (let k = 0; k < 4; k++) { let moved = false; for (const b of this.obbs) { if (!b.on) continue; const dx = p.x - b.x, dz = p.z - b.z; const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c; const ex = b.hx + m - Math.abs(lx), ez = b.hz + m - Math.abs(lz);
      if (ex > 0 && ez > 0) { let nx = lx, nz = lz; if (ex < ez) nx = Math.sign(lx || 1) * (b.hx + m); else nz = Math.sign(lz || 1) * (b.hz + m); p.x = b.x + nx * b.c + nz * b.s; p.z = b.z - nx * b.s + nz * b.c; moved = true; } }
      for (const c of this.circles) { if (!c.on) continue; const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < c.r + m) { const k2 = (c.r + m) / Math.max(d, 1e-3); p.x = c.x + (p.x - c.x) * k2; p.z = c.z + (p.z - c.z) * k2; moved = true; } } if (!moved) break; } return p; }
  mesh(parent, geo, mat, x, y, z, ry = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
  frame(F) { const g = new THREE.Group(); g.position.set(F.x, F.y, F.z); g.rotation.y = F.yaw; this.group.add(g); return g; }
  item(id, F, lx, y, lz, label, take, avail = () => true, mesh = null) { const [x, z] = this.W2(F, lx, lz); const it = { id, pos: V(x, F.y + y, z), r: 1.6, label: () => label, use: () => 'TAKE', avail: () => !this.items[id] && avail(), press: () => { this.items[id] = true; if (it.mesh) it.mesh.visible = false; take(); } };
    if (mesh) { mesh.position.set(lx, y, lz); F.g.add(mesh); it.mesh = mesh; } this.interact.push(it); return it; }
  // ---------------- a timber-frame building with a working door ----------------
  building(F, o) {
    if (o.style) return archBuilding(this, F, o); // v9 real-reference buildings
    const { w, d, h = 2.7, door = 0, doorW = 1.0, windows = [], name } = o; const g = F.g, M = this.M, t = 0.16, fy = 0.18;
    this.mesh(g, boxG(w + 0.4, 0.5, d + 0.4), M.conc, 0, fy - 0.25, 0); this.mesh(g, boxG(w - 0.05, 0.04, d - 0.05, 2), M.floor, 0, fy + 0.02, 0);
    addFloor(F.x, F.z, F.yaw, w / 2 - 0.05, d / 2 - 0.05, F.y + fy + 0.04);
    // walls: back, sides, front split round the door; windows are cut as separate glazing on a lower/upper wall piece
    const wall = (lx, lz, len, ry, gaps = []) => { // gaps: [{c, w, y0, y1}] along the wall
      let cur = -len / 2; const segs = []; const sorted = gaps.slice().sort((a, b) => a.c - b.c);
      for (const q of sorted) { segs.push([cur, q.c - q.w / 2, 0, h]); if (q.y0 > 0) segs.push([q.c - q.w / 2, q.c + q.w / 2, 0, q.y0]); if (q.y1 < h) segs.push([q.c - q.w / 2, q.c + q.w / 2, q.y1, h]); cur = q.c + q.w / 2; } segs.push([cur, len / 2, 0, h]);
      for (const [a, b, y0, y1] of segs) { if (b - a < 0.01) continue; const c = (a + b) / 2, L = b - a; const ox = lx + Math.cos(ry) * c, oz = lz - Math.sin(ry) * c;
        this.mesh(g, boxG(ry ? t : L, y1 - y0, ry ? L : t), M.wall, ox, fy + (y0 + y1) / 2, oz); if (y0 < 1.0) this.addOBB(F, ox, oz, ry ? t / 2 : L / 2, ry ? L / 2 : t / 2); }
      for (const q of sorted) if (q.glass) { const ox = lx + Math.cos(ry) * q.c, oz = lz - Math.sin(ry) * q.c; this.mesh(g, new THREE.BoxGeometry(ry ? 0.02 : q.w, q.y1 - q.y0, ry ? q.w : 0.02), M.glass, ox, fy + (q.y0 + q.y1) / 2, oz).castShadow = false;
        this.mesh(g, boxG(ry ? t + 0.08 : q.w + 0.12, 0.06, ry ? q.w + 0.12 : t + 0.08), M.trim, ox, fy + q.y0, oz); } };
    const win = (c) => ({ c, w: 1.0, y0: 0.95, y1: 1.95, glass: true });
    wall(0, -d / 2 + t / 2, w, 0, (windows.back || []).map(win)); wall(0, d / 2 - t / 2, w, 0, [{ c: door, w: doorW, y0: 0, y1: 2.05 }, ...(windows.front || []).map(win)]);
    wall(-w / 2 + t / 2, 0, d - 2 * t, Math.PI / 2, (windows.left || []).map(win)); wall(w / 2 - t / 2, 0, d - 2 * t, Math.PI / 2, (windows.right || []).map(win));
    // gable roof
    const pitch = 0.42, run = w / 2 + 0.45, rise = Math.tan(pitch) * run, L = run / Math.cos(pitch);
    for (const sd of [-1, 1]) { const r = this.mesh(g, boxG(L, 0.06, d + 0.9, 0.5), M.roof, sd * run / 2, fy + h + rise / 2, 0); r.rotation.z = -sd * pitch; }
    const gable = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, Math.tan(pitch) * w / 2)]); const gg = new THREE.ShapeGeometry(gable);
    for (const sd of [-1, 1]) { const m = this.mesh(g, gg, M.wall, 0, fy + h, sd * (d / 2 - 0.01)); if (sd < 0) m.rotation.y = Math.PI; m.material = M.wall.clone(); m.material.side = THREE.DoubleSide; }
    this.mesh(g, boxG(w - 0.2, 0.03, d - 0.2), M.floor, 0, fy + h - 0.02, 0); // ceiling
    // door leaf on a hinge
    const piv = new THREE.Group(); piv.position.set(door - doorW / 2, fy, d / 2 - t / 2); g.add(piv); const leaf = this.mesh(piv, boxG(doorW - 0.04, 2.02, 0.05), M.trim, doorW / 2, 1.02, 0);
    const knob = this.mesh(piv, new THREE.SphereGeometry(0.03, 12, 8), M.steel, doorW - 0.12, 1.0, 0.05);
    const col = this.addOBB(F, door, d / 2 - t / 2, doorW / 2, 0.08, { tag: 'door' }); const D = { piv, col, open: false, a: 0, locked: !!o.locked, key: o.key, name, F, lx: door, lz: d / 2 + 0.6 };
    this.doors.push(D); const [dx, dz] = this.W2(F, door, d / 2 + 0.2);
    this.interact.push({ id: 'door_' + name, pos: V(dx, F.y + 1.2, dz), r: 2.0, avail: () => true, use: () => D.open ? 'CLOSE' : D.locked ? 'UNLOCK' : 'OPEN',
      label: () => D.open ? 'Close the door' : D.locked ? (this.h.has(D.key) ? 'Unlock the ' + name : 'Locked: ' + name + ' (needs the ' + o.keyName + ')') : 'Open the ' + name,
      press: () => { if (D.locked) { if (!this.h.has(D.key)) { this.h.sound('gateRattle'); this.h.toast('Locked. You need the ' + o.keyName + '.', 2.4); return; } D.locked = false; this.h.sound('magInsert'); this.h.toast(o.name + ' unlocked.', 2); this.h.event('unlock_' + name); } D.open = !D.open; this.h.sound(D.open ? 'doorCreak' : 'drawer'); this.h.event(D.open ? 'open_' + name : 'close_' + name); } });
    return { fy, D };
  }
  // ---------------- a locked iron gate across a fire road ----------------
  async gate(name, poi, roadName, keyId, keyName) {
    const R = TER.roads[roadName]; const n = nearestRoad(poi.x, poi.z); const p = roadAt(n.road || R, n.s); const yaw = Math.atan2(p.tx, p.tz); // local z along the road
    const F = { x: p.x, z: p.z, y: groundY(p.x, p.z), yaw }; F.g = this.frame(F); const w = (n.road ? n.road.w : 4) + 1.4;
    // posts set in concrete either side, the PH gate leaf hinged on the left post
    const pm = new THREE.MeshStandardMaterial({ color: 0x5b4a2c, roughness: 0.55, metalness: 0.6 }); for (const sd of [-1, 1]) { this.mesh(F.g, new THREE.CylinderGeometry(0.1, 0.1, 1.9, 14), pm, sd * (w / 2 + 0.11), 0.35, 0); this.mesh(F.g, new THREE.CylinderGeometry(0.115, 0.115, 0.03, 14), pm, sd * (w / 2 + 0.11), 1.31, 0); this.mesh(F.g, new THREE.CylinderGeometry(0.3, 0.34, 0.5, 12), archMats().conc, sd * (w / 2 + 0.11), -0.2, 0); this.addOBB(F, sd * (w / 2 + 0.11), 0, 0.2, 0.2); }
    // USFS steel pipe swing gate (brown enamel, reflector, chain + padlock on the latch post)
    const piv = new THREE.Group(); piv.position.set(-w / 2, 0, 0); F.g.add(piv); const gm = new THREE.MeshStandardMaterial({ color: 0x5b4a2c, roughness: 0.55, metalness: 0.6 });
    const pipe = (r, L) => new THREE.CylinderGeometry(r, r, L, 10); const L = w - 0.1;
    for (const y of [0.42, 0.78, 1.08]) { const m = this.mesh(piv, pipe(y === 1.08 ? 0.045 : 0.03, L), gm, L / 2 + 0.05, y, 0); m.rotation.z = Math.PI / 2; }
    for (const x of [0.06, L * 0.5, L]) this.mesh(piv, pipe(0.035, 0.75), gm, x, 0.73, 0);
    { const dx = L * 0.5 - 0.06, dy = 0.62; const m = this.mesh(piv, pipe(0.025, Math.hypot(dx, dy)), gm, 0.06 + dx / 2, 0.46 + dy / 2, 0); m.rotation.z = -Math.atan2(dx, dy); }
    { const rf = this.mesh(piv, new THREE.CircleGeometry(0.06, 16), new THREE.MeshStandardMaterial({ color: 0xc81e10, roughness: 0.2, emissive: 0x200000 }), L * 0.75, 1.08, 0.05); rf.castShadow = false; }
    { const lk = new THREE.Group(); lk.position.set(L + 0.05, 0.95, 0.05); piv.add(lk); const cm = this.M.steel; for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 5, 10), cm); t.position.set(0.02 * Math.sin(i), -i * 0.032, 0); t.rotation.y = i % 2 ? Math.PI / 2 : 0; lk.add(t); }
      const pl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.022), new THREE.MeshStandardMaterial({ color: 0xb8963a, roughness: 0.3, metalness: 0.9 })); pl.position.set(0, -0.23, 0); lk.add(pl); this._lk = lk; }
    const sg = this.mesh(F.g, new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshStandardMaterial({ map: sign([['ROAD CLOSED', 44], ['AUTHORIZED VEHICLES ONLY', 22], ['USDA FOREST SERVICE', 20]], 512, 256, '#2a5132', '#f2ead0') }), 0, 1.15, 0.06); sg.castShadow = false;
    const col = this.addOBB(F, 0, 0, w / 2, 0.15, { tag: 'gate' }); const G = { piv, col, open: false, a: 0, name, lock: this._lk }; this.anim.push(() => G);
    const [ix, iz] = this.W2(F, 0, 1.2);
    this.interact.push({ id: 'gate_' + name, pos: V(p.x, F.y + 1.1, p.z), r: 2.6, avail: () => !G.open, use: () => 'OPEN', label: () => this.h.has(keyId) ? 'Open the ' + name : name + ': chained shut (' + keyName + ')',
      press: () => { if (!this.h.has(keyId)) { this.h.sound('gateRattle'); this.h.toast('Chained and padlocked. You need the ' + keyName + '.', 2.6); return; } G.open = true; col.on = false; if (G.lock) G.lock.visible = false; this.h.sound('gateRattle'); this.h.toast(name + ' open.', 2); this.h.event('gate_' + name); } });
    this.gates = this.gates || {}; this.gates[name] = G; return G;
  }
  // ---------------- the areas ----------------
  async build() {
    const P = TER.poi; if (!P) return; const h = this.h;
    preload(['metal_office_desk', 'steel_frame_shelves_01', 'medical_box', 'metal_toolbox', 'ammo_box', 'Lantern_01', 'propane_tank', 'metal_jerrycan', 'wooden_picnic_table', 'stone_fire_pit', 'wooden_crate_01', 'Barrel_01', 'old_military_crate', 'utility_box_01', 'rusted_spade_01', 'wooden_bucket_01', 'hatchet', 'old_tyre', 'portable_searchlight']);
    // ===== Elgo Ranger Station =====
    { const p = P.ranger_station; const n = nearestRoad(p.x, p.z); const fx = (n.road ? (roadAt(n.road, n.s).x - p.x) : 0), fz = (n.road ? (roadAt(n.road, n.s).z - p.z) : 1); const F = { x: p.x, z: p.z, y: p.y, yaw: Math.atan2(fx, fz) }; F.g = this.frame(F); this.station = F;
      const B = this.building(F, { w: 9, d: 6.5, door: -1.6, windows: { front: [1.6], left: [0], back: [-2, 2], right: [0] }, name: 'ranger station', style: 'ccc', locked: true, key: 'stationKey', keyName: 'station key' });
      const sgn = this.mesh(F.g, new THREE.PlaneGeometry(2.4, 0.75), new THREE.MeshStandardMaterial({ map: sign([['ELGO RANGER STATION', 40], ['ELGO RANGER DISTRICT', 24], ['USDA FOREST SERVICE', 22]]) }), 0.9, B.fy + 3.05, 3.26); sgn.castShadow = false;
      const fy = F.y + B.fy + 0.04; const pp = (id, lx, lz, ry, o = {}) => { const [x, z] = this.W2(F, lx, lz); return placeProp(this.group, id, x, z, F.yaw + ry, { y: o.y ?? (o.out ? undefined : fy), s: o.s, sink: o.sink }); };
      const obb = (lx, lz, hx, hz) => this.addOBB(F, lx, lz, hx, hz);
      pp('metal_office_desk', 2.4, -2.3, Math.PI).then(m => { if (m) obb(2.4, -2.3, m.userData.size.x / 2, m.userData.size.z / 2); }); 
      pp('steel_frame_shelves_01', -3.7, -2.6, 0).then(m => { if (m) obb(-3.7, -2.6, m.userData.size.x / 2, m.userData.size.z / 2); });
      pp('medical_box', -3.7, -2.6, 0, { y: fy + 1.86 }); pp('metal_toolbox', -3.3, -1.9, 0.2); pp('ammo_box', -4.0, -1.95, -0.1); pp('Lantern_01', 3.25, -2.35, 0.4, { y: fy + 0.79 });
      pp('wooden_crate_01', -3.6, 2.2, 0.3).then(m => { if (m) obb(-3.6, 2.2, 0.4, 0.4); });
      // outside
      for (const [id, lx, lz, ry, r] of [['propane_tank', 5.6, -2.2, 0, 0.5], ['metal_jerrycan', 5.4, 0.6, 1.2, 0.25], ['wooden_picnic_table', -7.5, 4.5, 0.4, 1.0], ['stone_fire_pit', -7.0, 8.5, 0, 0.7], ['Barrel_01', 5.6, -0.6, 0, 0.35], ['wooden_bucket_01', 5.4, 2.4, 0, 0.25]]) { pp(id, lx, lz, ry, { out: true }); const [x, z] = this.W2(F, lx, lz); this.addCircle(x, z, r); }
      // flag pole
      { const [x, z] = this.W2(F, 3.8, 6.5); const y = groundY(x, z); const pole = this.mesh(this.group, new THREE.CylinderGeometry(0.04, 0.06, 7, 10), this.M.steel, x, y + 3.5, z); this.addCircle(x, z, 0.12);
        const flag = this.mesh(this.group, new THREE.PlaneGeometry(1.2, 0.7), new THREE.MeshStandardMaterial({ map: canvasTex(128, 76, (c, w, hh) => { for (let i = 0; i < 13; i++) { c.fillStyle = i % 2 ? '#f4f0e6' : '#b22234'; c.fillRect(0, i * hh / 13, w, hh / 13 + 1); } c.fillStyle = '#3c3b6e'; c.fillRect(0, 0, w * 0.42, hh * 7 / 13); }), side: THREE.DoubleSide, roughness: 0.9 }), x + 0.62, y + 6.5, z); flag.rotation.y = F.yaw; }
      // pickups (inside, on the desk / shelves / key board)
      h.addPickups && h.addPickups(this, F, fy - F.y, 'station');
      this.zones.push({ id: 'station', x: p.x, z: p.z, r: 26, name: 'Elgo Ranger Station' }); }
    // ===== Old Calder mine =====
    await this.mine(P.old_mine);
    // ===== Kettle Ridge repeater outpost =====
    { const p = P.ridge_outpost; const n = nearestRoad(p.x, p.z); const q = n.road ? roadAt(n.road, n.s) : { x: p.x, z: p.z + 1 }; const F = { x: p.x, z: p.z, y: p.y, yaw: Math.atan2(q.x - p.x, q.z - p.z) || 0 }; F.g = this.frame(F); this.outpost = F;
      const B = this.building(F, { w: 4.6, d: 3.8, door: 0.9, windows: { front: [-1.0], left: [0] }, name: 'repeater hut', style: 'cmu', mast: [-5.1, -3.2], locked: false });
      const fy = F.y + B.fy + 0.04; const pp = (id, lx, lz, ry, o = {}) => { const [x, z] = this.W2(F, lx, lz); return placeProp(this.group, id, x, z, F.yaw + ry, { y: o.y ?? (o.out ? undefined : fy), s: o.s }); };
      pp('utility_box_01', -1.6, -1.4, 0).then(m => { if (m) this.addOBB(F, -1.6, -1.4, m.userData.size.x / 2, m.userData.size.z / 2); }); pp('metal_office_desk', 1.0, -1.35, Math.PI).then(m => { if (m) this.addOBB(F, 1.0, -1.35, m.userData.size.x / 2, m.userData.size.z / 2); });
      pp('propane_tank', 3.6, -1.0, 0, { out: true }); { const [x, z] = this.W2(F, 3.6, -1.0); this.addCircle(x, z, 0.5); } pp('portable_searchlight', -3.2, 2.6, 0.6, { out: true });
      // repeater cabinet light (blinks while the repeater is live)
      const led = this.mesh(F.g, new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2010 }), -1.6, B.fy + 1.25, -1.05); this.repeaterLed = led;
      // lattice mast, 24 m, guyed
      const mast = new THREE.Group(); const [mx, mz] = this.W2(F, -5.5, -3.5); const my = groundY(mx, mz); mast.position.set(mx, my, mz); mast.rotation.y = F.yaw; this.group.add(mast); const Hm = 24, a = 0.45;
      const legG = new THREE.CylinderGeometry(0.035, 0.035, Hm, 6); for (const [lx, lz] of [[a, 0], [-a / 2, a * 0.866], [-a / 2, -a * 0.866]]) this.mesh(mast, legG, this.M.steel, lx, Hm / 2, lz);
      const br = new THREE.CylinderGeometry(0.012, 0.012, 1, 4); const pts = [[a, 0], [-a / 2, a * 0.866], [-a / 2, -a * 0.866]]; const im = new THREE.InstancedMesh(br, this.M.steel, 3 * Math.ceil(Hm / 0.8) * 2); let k = 0; const o3 = new THREE.Object3D();
      for (let y = 0; y < Hm - 0.8; y += 0.8) for (let i = 0; i < 3; i++) { const A = pts[i], Bp = pts[(i + 1) % 3]; for (const [y0, y1] of [[y, y + 0.8], [y + 0.8, y + 0.8]]) { const p0 = V(A[0], y0, A[1]), p1 = V(Bp[0], y1, Bp[1]); o3.position.copy(p0).add(p1).multiplyScalar(0.5); o3.scale.set(1, p0.distanceTo(p1), 1); o3.quaternion.setFromUnitVectors(V(0, 1, 0), p1.clone().sub(p0).normalize()); o3.updateMatrix(); im.setMatrixAt(k++, o3.matrix); } }
      im.count = k; mast.add(im); for (const [lx, ly] of [[0.25, 22], [0.25, 18]]) { const ant = this.mesh(mast, new THREE.CylinderGeometry(0.03, 0.03, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.5 }), lx + 0.35, ly, 0); }
      this.mastTop = mast.localToWorld(V(0, Hm + 0.6, 0)); const beacon = this.mesh(mast, new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff1a08 }), 0, Hm + 0.15, 0); this.mastBeacon = beacon;
      for (const ang of [0, 2.09, 4.19]) { const gx = mx + Math.sin(F.yaw + ang) * 12, gz = mz + Math.cos(F.yaw + ang) * 12; const gy = groundY(gx, gz); const p0 = V(mx, my + 16, mz), p1 = V(gx, gy, gz); const L2 = p0.distanceTo(p1);
        const wire = this.mesh(this.group, new THREE.CylinderGeometry(0.006, 0.006, L2, 4), this.M.steel, 0, 0, 0); wire.position.copy(p0).add(p1).multiplyScalar(0.5); wire.quaternion.setFromUnitVectors(V(0, 1, 0), p1.clone().sub(p0).normalize()); wire.castShadow = false;
        this.mesh(this.group, boxG(0.4, 0.3, 0.4), this.M.conc, gx, gy, gz); this.addCircle(gx, gz, 0.3); }
      this.addCircle(mx, mz, 0.7);
      h.addPickups && h.addPickups(this, F, fy - F.y, 'outpost');
      this.zones.push({ id: 'outpost', x: p.x, z: p.z, r: 30, name: 'Kettle Ridge Repeater' }); }
    // ===== gates =====
    await this.gate('fire-road gate', P.fire_gate, 'ridge_road', 'cutters', 'bolt cutters from the mine');
    await this.gate('mine gate', P.mine_gate, 'mine_road', 'mineKey', 'mine gate key from the ranger station');
    await this.dressing();
  }
  // v9: Calder mine yard after small 1920s Idaho/Montana adit workings: timber ore bin on a trestle with a chute and
  // gate, a board-and-batten tool shack (boarded up) under rusted corrugated iron, lagging over the portal cap.
  mineYard(F, fl, portal, W2) { const AM = archMats(), K = new Kit(); const g = F.g; const gl = (lx, lz) => { const [x, z] = this.W2(F, lx, lz); return terrainHeight(x, z) - fl; };
    const mats = { timber: this.M.timber, plank: AM.oldPlank, iron: pbr('rusty_corrugated_iron', { metal: 0.35 }), rust: AM.rust, dark: AM.black, stone: AM.stone };
    // lagging boards over the cap and battered posts' sill blocks
    for (let i = 0; i < 9; i++) K.box('plank', 0.2, 0.05, 1.2, -W2 + 0.2 + i * (2 * W2 - 0.4) / 8, 3.3, portal + 0.45, { rz: (i % 2 ? 0.03 : -0.02) });
    for (const sd of [-1, 1]) K.box('timber', 0.5, 0.18, 0.5, sd * (W2 - 0.2), 0.09, portal);
    // ore bin: 4 x 4 post trestle, bin with a sloped floor, chute and a slide gate facing the haul road (+z)
    { const bx = 4.6, bz = 2.6, hw = 1.25, legH = 2.3, binH = 1.7; const yb = Math.min(gl(bx - hw, bz - hw), gl(bx + hw, bz - hw), gl(bx - hw, bz + hw), gl(bx + hw, bz + hw), 0) - 0.2;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { K.box('timber', 0.24, legH - yb, 0.24, bx + sx * hw, (legH + yb) / 2, bz + sz * hw); K.box('stone', 0.45, 0.25, 0.45, bx + sx * hw, Math.max(yb + 0.1, gl(bx + sx * hw, bz + sz * hw) - 0.05), bz + sz * hw); }
      for (const sz of [-1, 1]) { K.box('timber', 2 * hw + 0.3, 0.2, 0.2, bx, legH * 0.45, bz + sz * hw); const L = Math.hypot(2 * hw, legH * 0.9); K.box('timber', L, 0.12, 0.1, bx, legH * 0.47, bz + sz * (hw + 0.13), { rz: Math.atan2(legH * 0.9, 2 * hw) * (sz > 0 ? 1 : -1) }); }
      K.box('timber', 2 * hw + 0.4, 0.24, 2 * hw + 0.4, bx, legH, bz); // bin floor frame
      for (let y = legH + 0.15; y < legH + binH; y += 0.21) { K.box('plank', 2 * hw + 0.3, 0.2, 0.05, bx, y, bz - hw - 0.12); K.box('plank', 0.05, 0.2, 2 * hw + 0.3, bx - hw - 0.12, y, bz); K.box('plank', 0.05, 0.2, 2 * hw + 0.3, bx + hw + 0.12, y, bz);
        if (y > legH + 0.6) K.box('plank', 2 * hw + 0.3, 0.2, 0.05, bx, y, bz + hw + 0.12); }
      for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) K.box('timber', 0.16, binH, 0.16, bx + sx * (hw + 0.18), legH + binH / 2, bz + sz * (hw + 0.18));
      const chL = 1.4, ca = 0.6; K.box('plank', 0.7, 0.05, chL, bx, legH + 0.15 - Math.sin(ca) * chL / 2, bz + hw + 0.12 + Math.cos(ca) * chL / 2, { rx: ca }); for (const sx of [-1, 1]) K.box('plank', 0.05, 0.3, chL, bx + sx * 0.36, legH + 0.28 - Math.sin(ca) * chL / 2, bz + hw + 0.12 + Math.cos(ca) * chL / 2, { rx: ca });
      K.box('rust', 0.8, 0.5, 0.03, bx, legH + 0.45, bz + hw + 0.16); K.box('rust', 0.04, 0.9, 0.04, bx + 0.42, legH + 0.75, bz + hw + 0.2); // slide gate + lever
      K.box('stone', 1.6, 0.35, 1.0, bx, -0.05, bz + hw + 1.2); // spilled ore under the chute
      this.addOBB(F, bx, bz, hw + 0.25, hw + 0.25); }
    // tool shack on rock piers, boarded up
    { const sx0 = -5.6, sz0 = -0.6, hw = 1.25, hd = 1.05, wh = 2.2; const ys = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => gl(sx0 + a * hw, sz0 + b * hd)); const fy = Math.max(...ys, 0) + 0.3, yb = Math.min(...ys, 0) - 0.3;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]]) K.box('stone', 0.4, fy - yb, 0.4, sx0 + a * (hw - 0.15), (fy + yb) / 2 - 0.05, sz0 + b * (hd - 0.15));
      K.box('timber', 2 * hw, 0.16, 2 * hd, sx0, fy, sz0);
      const sl = 0.18, yF = fy + wh + 0.25, yB = yF - Math.tan(sl) * 2 * hd; // shed roof falls to the back
      for (const [lx, lz, L, ry] of [[0, -hd, 2 * hw, 0], [0, hd, 2 * hw, 0], [-hw, 0, 2 * hd, 1], [hw, 0, 2 * hd, 1]]) { const top = ry ? null : (lz > 0 ? yF : yB);
        if (!ry) K.box('plank', L, (top - fy), 0.05, sx0 + lx, (top + fy) / 2, sz0 + lz); else { const n = 10; for (let i = 0; i < n; i++) { const z = -hd + (i + 0.5) * 2 * hd / n; const tp = yB + (yF - yB) * (z + hd) / (2 * hd); K.box('plank', 0.05, tp - fy, 2 * hd / n + 0.01, sx0 + lx, (tp + fy) / 2, sz0 + z); } }
        const nb = Math.round(L / 0.3); for (let i = 1; i < nb; i++) { const u = -L / 2 + i * L / nb; if (!ry) K.box('timber', 0.06, top - fy - 0.05, 0.03, sx0 + u, (top + fy) / 2, sz0 + lz + Math.sign(lz) * 0.035); else { const tp = yB + (yF - yB) * (u + hd) / (2 * hd); K.box('timber', 0.03, tp - fy - 0.05, 0.06, sx0 + lx + Math.sign(lx) * 0.035, (tp + fy) / 2, sz0 + u); } } }
      // door boarded with two diagonal planks; window opening with a shutter hanging off one hinge
      K.box('dark', 0.8, 1.9, 0.02, sx0 + 0.4, fy + 0.95, sz0 + hd + 0.04); for (const r of [0.75, -0.75]) K.box('plank', 1.25, 0.14, 0.04, sx0 + 0.4, fy + 0.95, sz0 + hd + 0.08, { rz: r });
      K.box('dark', 0.02, 0.6, 0.6, sx0 - hw - 0.04, fy + 1.4, sz0); K.box('plank', 0.04, 0.62, 0.3, sx0 - hw - 0.07, fy + 1.15, sz0 + 0.42, { rx: 0.5 });
      const L = 2 * hd / Math.cos(sl) + 0.6; K.box(['rust', 'rust', 'iron', 'plank', 'rust', 'rust'], 2 * hw + 0.5, 0.03, L, sx0, (yF + yB) / 2 + 0.06, sz0, { rx: -sl, pre: true });
      K.cyl('dark', 0.07, 0.07, 0, V(sx0 + 0.7, yB - 0.2, sz0 - 0.3), V(sx0 + 0.7, yF + 0.6, sz0 - 0.3), 10); // stovepipe
      this.addOBB(F, sx0, sz0, hw + 0.05, hd + 0.05); }
    K.build(g, mats); }
  async mine(p) {
    const h = this.h; const fx = p.face ? p.face[0] : 0, fz = p.face ? p.face[1] : 1; const yaw = Math.atan2(fx, fz); // local +z = out of the hill
    const F = { x: p.x, z: p.z, y: p.y, yaw }; F.g = this.frame(F); this.mineF = F; const fl = p.y;
    // box cut: from the back of the pad into the slope until the hill is a full tunnel height above the floor
    const W2 = 2.0; let L0 = -(p.r - 3), Lc = L0; for (let s = L0; s > L0 - 30; s -= 0.5) { const [x, z] = this.W2(F, 0, s); let ok = true; for (const o of [-W2 - 0.6, 0, W2 + 0.6]) { const [x2, z2] = this.W2(F, o, s); if (terrainHeight(x2, z2) < fl + 3.6) ok = false; } Lc = s; if (ok) break; }
    const portal = Lc; // local z of the portal face
    const cutLen = L0 - portal + 1.0; const [cx, cz] = this.W2(F, 0, portal + cutLen / 2 - 0.5); addCut(cx, cz, yaw, W2 + 0.75, cutLen / 2 + 0.5, fl);
    const M = this.M; const g = F.g;
    this.mesh(g, boxG(2 * W2 + 1.4, 0.1, cutLen + 1, 2), M.rockF, 0, -0.05, portal + cutLen / 2 - 0.5).material = M.rockF;
    // cribbing walls up the cut sides (logs stacked to the hillside) + collision
    for (const sd of [-1, 1]) { for (let s = portal; s < L0 + 0.5; s += 0.6) { const [x, z] = this.W2(F, sd * (W2 + 0.7), s + 0.3); const top = Math.max(1.2, terrainHeight(x, z) - fl + 0.3); this.mesh(g, boxG(0.3, top, 0.62, 1), M.timber, sd * (W2 + 0.55), top / 2, s + 0.3); }
      this.addOBB(F, sd * (W2 + 0.55), portal + cutLen / 2 - 0.5, 0.2, cutLen / 2 + 0.5); }
    // portal: posts, cap, headwall up to the hill
    for (const sd of [-1, 1]) this.mesh(g, boxG(0.32, 3.0, 0.32, 1), M.timber, sd * (W2 - 0.2), 1.5, portal);
    this.mesh(g, boxG(2 * W2 + 0.4, 0.34, 0.4, 1), M.timber, 0, 3.1, portal); { const [x, z] = this.W2(F, 0, portal); const top = Math.max(1, terrainHeight(x, z) - fl - 3.0 + 1.0); this.mesh(g, boxG(2 * W2 + 1.6, top, 0.5, 1.4), M.timber, 0, 3.27 + top / 2, portal + 0.05); }
    const sg = this.mesh(g, new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshStandardMaterial({ map: sign([['CALDER MINING CO.', 46], ['ADIT No. 2  -  1927', 26], ['DANGER  KEEP OUT', 26]], 512, 160, '#2b2219', '#d9cba0') }), 0, 3.6, portal + 0.32); sg.castShadow = false;
    // adit: 18 m of rock tunnel with timber sets, ending at a collapse
    const AL = 18, aw = 2 * W2 - 0.4, ah = 2.8; const ac = portal - AL / 2;
    const tg = boxG(aw, ah, AL, 2); { const ix = Array.from(tg.index.array); ix.splice(24, 6); tg.setIndex(ix); tg.clearGroups(); } const tun = this.mesh(g, tg, M.rock, 0, ah / 2, ac); tun.castShadow = false; addFloor(...this.W2(F, 0, ac), yaw, aw / 2, AL / 2 + 0.2, fl);
    addFloor(cx, cz, yaw, W2 + 0.75, cutLen / 2 + 0.5, fl);
    for (let s = portal - 1.5; s > portal - AL + 0.5; s -= 2.2) { for (const sd of [-1, 1]) this.mesh(g, boxG(0.22, ah - 0.05, 0.22, 1), M.timber, sd * (aw / 2 - 0.13), ah / 2, s); this.mesh(g, boxG(aw, 0.24, 0.24, 1), M.timber, 0, ah - 0.14, s); }
    for (const sd of [-1, 1]) this.addOBB(F, sd * (aw / 2 + 0.1), ac, 0.12, AL / 2); this.addOBB(F, 0, portal - AL - 0.1, aw / 2, 0.2);
    // collapse at the end: rocks + boards
    { const [x, z] = this.W2(F, 0, portal - AL + 1.2); placeProp(this.group, 'rock_moss_set_01', x, z, yaw, { y: fl, s: 0.7 }); this.addOBB(F, 0, portal - AL + 1.2, aw / 2, 0.9); }
    // rails down the middle, an ore cart
    const railG = boxG(0.05, 0.06, AL + cutLen, 1); for (const sd of [-1, 1]) this.mesh(g, railG, M.rust, sd * 0.35, 0.05, portal - AL / 2 + cutLen / 2);
    for (let s = portal + cutLen - 1; s > portal - AL; s -= 0.7) this.mesh(g, boxG(1.1, 0.06, 0.16, 1), M.timber, 0, 0.02, s);
    { const cart = new THREE.Group(); cart.position.set(0, 0.08, portal - 4); g.add(cart); this.mesh(cart, boxG(0.9, 0.55, 1.3, 1), M.rust, 0, 0.6, 0); for (const [x, z] of [[-0.35, -0.4], [0.35, -0.4], [-0.35, 0.4], [0.35, 0.4]]) { const wl = this.mesh(cart, new THREE.CylinderGeometry(0.15, 0.15, 0.06, 14), M.steel, x, 0.15, z); wl.rotation.z = Math.PI / 2; }
      this.addOBB(F, 0, portal - 4, 0.5, 0.7); }
    const pp = (id, lx, lz, ry, o = {}) => { const [x, z] = this.W2(F, lx, lz); return placeProp(this.group, id, x, z, yaw + ry, { y: o.y ?? fl, s: o.s }); };
    pp('old_military_crate', 1.2, portal - 8, 0.2).then(m => { if (m) this.addOBB(F, 1.2, portal - 8, m.userData.size.x / 2, m.userData.size.z / 2); }); pp('Lantern_01', 1.2, portal - 8, 0.5, { y: fl + 0.42 });
    pp('wooden_bucket_01', -1.2, portal - 6, 0); pp('rusted_spade_01', -1.4, portal - 2.5, 1.3); pp('Barrel_01', 3.2, -1, 0, { y: undefined }); { const [x, z] = this.W2(F, 3.2, -1); this.addCircle(x, z, 0.35); }
    pp('old_tyre', -4, 2, 0.4, { y: undefined }); pp('wooden_crate_01', -3.5, -2.5, 0.2, { y: undefined }).then(m => { if (m) this.addOBB(F, -3.5, -2.5, 0.4, 0.4); });
    // Hale's lantern, still burning on a nail at the portal post
    { const lp = new THREE.Group(); lp.position.set(W2 - 0.05, 2.1, portal + 0.25); g.add(lp); const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10), new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xff9a40, emissiveIntensity: 1.6, roughness: 0.3 })); lp.add(gl);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.07, 10), M.rust); cap.position.y = 0.11; lp.add(cap); const pl = new THREE.PointLight(0xffa050, 6, 16, 1.6); pl.position.z = 0.2; lp.add(pl); this.mineLamp = pl; }
    this.mineYard(F, fl, portal, W2);
    h.addPickups && h.addPickups(this, F, 0, 'mine', { portal });
    { const [x, z] = this.W2(F, 0, portal); this.minePortal = V(x, fl, z); const [ix, iz] = this.W2(F, 0, portal - 12); this.mineInner = V(ix, fl, iz); }
    { const mx = (p.x + this.minePortal.x) / 2, mz = (p.z + this.minePortal.z) / 2; this.zones.push({ id: 'mine', x: mx, z: mz, r: Math.hypot(p.x - mx, p.z - mz) + 18, name: 'Calder Mine, Adit No. 2' }); }
  }
  // roadside dressing: rocks, stumps, dead logs, root clusters and ferns along every road (instanced), all solid but ferns
  async dressing() {
    const kinds = [['rock_moss_set_02', 0.55, 1.0, 1.4], ['rock_07', 0.9, 1.6, 0.9], ['rock_09', 0.9, 1.6, 0.9], ['tree_stump_01', 1, 1, 0.45], ['tree_stump_02', 1, 1, 0.45], ['dead_tree_trunk', 0.8, 1, 0], ['root_cluster_01', 0.8, 1.1, 0.5], ['dry_branches_medium_01', 1, 1, 0], ['fern_02', 1, 1.5, -1]];
    const lists = kinds.map(() => []); let idx = 0;
    for (const name in TER.roads) { const R = TER.roads[name]; const step = name === 'main' ? 38 : 30;
      for (let s = 20; s < R.L - 20; s += step) { idx++; const sd = H(idx, 1) < 0.5 ? -1 : 1; const p = roadAt(R, s + H(idx, 2) * 10); if (p.bridge) continue; const nx = -p.tz * sd, nz = p.tx * sd; const off = R.w / 2 + 2.2 + H(idx, 3) * 3.5; const x = p.x + nx * off, z = p.z + nz * off;
        const nr = nearestRoad(x, z); if (nr.d < nr.w / 2 + 1.6) continue; let skip = false; for (const k in TER.poi) { const q = TER.poi[k]; if (Math.hypot(x - q.x, z - q.z) < (q.r || 8) + 8) skip = true; } for (const q of CUTS.list) { const dx = x - q.x, dz = z - q.z; if (Math.abs(dx * q.c - dz * q.s) < q.hx + 6 && Math.abs(dx * q.s + dz * q.c) < q.hz + 6) skip = true; } if (skip) continue;
        const k = Math.floor(H(idx, 4) * kinds.length); const [id, s0, s1, r] = kinds[k]; const sc = s0 + (s1 - s0) * H(idx, 5); const y = terrainHeight(x, z); const yaw = H(idx, 6) * 6.283;
        // lean with the slope a little (no floating edges): from the terrain gradient
        const gx = (terrainHeight(x + 0.8, z) - terrainHeight(x - 0.8, z)) / 1.6, gz = (terrainHeight(x, z + 0.8) - terrainHeight(x, z - 0.8)) / 1.6; if (Math.hypot(gx, gz) > 1.1) continue;
        lists[k].push([x, y, z, yaw, sc, Math.atan(gz) * 0.6, -Math.atan(gx) * 0.6]); if (r > 0) this.addCircle(x, z, r * sc, 'dress'); else if (r === 0) this.addCircle(x, z, 0.35, 'dress');
        // a fern or two beside rocks
        if (k < 3 && H(idx, 7) < 0.7) { const fx2 = x + (H(idx, 8) - 0.5) * 3, fz2 = z + (H(idx, 9) - 0.5) * 3; if (nearestRoad(fx2, fz2).d > R.w / 2 + 1) lists[8].push([fx2, terrainHeight(fx2, fz2), fz2, H(idx, 10) * 6.28, 1 + H(idx, 11) * 0.5]); } } }
    await Promise.all(kinds.map(([id], k) => instanceProp(this.group, id, lists[k])));
    this.dressCount = lists.reduce((a, l) => a + l.length, 0);
  }
  update(dt) {
    for (const D of this.doors) { const want = D.open ? -1.7 : 0; D.a += (want - D.a) * Math.min(1, dt * 3); D.piv.rotation.y = D.a; D.col.on = Math.abs(D.a) < 1.2; }
    if (this.gates) for (const k in this.gates) { const G = this.gates[k]; const want = G.open ? 1.75 : 0; G.a += (want - G.a) * Math.min(1, dt * 1.2); G.piv.rotation.y = G.a; }
    if (this.repeaterLed) { const on = !this.repeaterOff && (performance.now() % 1400 < 160); this.repeaterLed.visible = on; if (this.mastBeacon) this.mastBeacon.visible = !this.repeaterOff && (performance.now() % 2000 < 1000); }
  }
  // v9: doors / gates persist between sessions
  state() { const g = {}; for (const k in this.gates || {}) g[k] = this.gates[k].open ? 1 : 0; return { doors: this.doors.map(D => [D.open ? 1 : 0, D.locked ? 1 : 0]), gates: g }; }
  load(s) { if (!s) return; (s.doors || []).forEach((v, i) => { const D = this.doors[i]; if (!D) return; D.open = !!v[0]; D.locked = !!v[1]; D.a = D.open ? -1.7 : 0; D.piv.rotation.y = D.a; D.col.on = !D.open; });
    for (const k in s.gates || {}) { const G = this.gates && this.gates[k]; if (G && s.gates[k]) { G.open = true; G.col.on = false; G.a = 1.75; G.piv.rotation.y = G.a; if (G.lock) G.lock.visible = false; } } }
  zoneAt(x, z) { for (const q of this.zones) if (Math.hypot(x - q.x, z - q.z) < q.r) return q; return null; }
}
