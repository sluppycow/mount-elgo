// v9: real-reference building kit. Elgo Ranger Station follows the 1930s CCC / USFS Region 6 "rustic" standard plans
// (e.g. Wolf Creek & Fish Lake guard stations, Oregon): river-rock foundation and chimney, stained lap siding with cream
// trim, 6-over-6 double-hung wood sash, Forest Service green four-panel door, 7:12 cedar-shake roof with exposed rafter
// tails, purlin ends and knee braces, gabled entry hood on log posts. The repeater hut follows a 1970s-80s mountaintop
// comms shelter: 8x8x16 CMU block on a slab, low-slope corrugated roof, steel door, louvre, ice bridge to the tower.
// All trim/sash/roof pieces are merged per material (one draw call each); walls keep the old colliders exactly.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr, uvMetres } from './mats.js';
import { addFloor } from '../terrain.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export class Kit {
  constructor() { this.b = {}; }
  push(k, g) { (this.b[k] ||= []).push(g); }
  box(keys, w, h, d, x, y, z, { q = null, rx = 0, ry = 0, rz = 0, pre = false } = {}) {
    let g = new THREE.BoxGeometry(w, h, d); if (pre) uvMetres(g);
    const qq = q || new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), qq, V(1, 1, 1)));
    if (!pre) uvMetres(g); g = g.toNonIndexed();
    for (const gr of g.groups) { const key = Array.isArray(keys) ? keys[gr.materialIndex] : keys; if (!key) continue; const s = new THREE.BufferGeometry();
      for (const a of ['position', 'normal', 'uv']) { const src = g.attributes[a]; s.setAttribute(a, new THREE.BufferAttribute(src.array.slice(gr.start * src.itemSize, (gr.start + gr.count) * src.itemSize), src.itemSize)); } this.push(key, s); }
  }
  cyl(key, r0, r1, L, a, b, seg = 8) { const v = b.clone().sub(a); const g = new THREE.CylinderGeometry(r0, r1, v.length(), seg); g.applyMatrix4(new THREE.Matrix4().compose(a.clone().addScaledVector(v, 0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), v.normalize()), V(1, 1, 1))); this.geo(key, g); }
  geo(key, g, m = null, uv = true) { g = g.index ? g.toNonIndexed() : g.clone(); if (m) g.applyMatrix4(m); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.normal) g.computeVertexNormals(); if (uv || !g.attributes.uv) uvMetres(g); this.push(key, g); }
  build(parent, mats, { shadow = true } = {}) { const out = {}; for (const [k, list] of Object.entries(this.b)) { const mat = mats[k]; if (!mat) { console.warn('[arch] no material', k); continue; } const g = mergeGeometries(list, false); if (!g) continue;
      const m = new THREE.Mesh(g, mat); m.castShadow = shadow && !mat.transparent; m.receiveShadow = true; if (mat.transparent) m.renderOrder = 2; m.name = 'arch:' + k; parent.add(m); out[k] = m; } return out; }
}
let MAT = null;
export function archMats() { if (MAT) return MAT; const S = (c, r = 0.7, mt = 0, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: mt, ...x });
  const paintN = pbr('weathered_planks', { rep: 1 / 1.6 }).normalMap; const metalN = pbr('rusty_metal_02').normalMap;
  MAT = {
    siding: pbr('weathered_plank_siding', { color: 0xc7a98a }), pine: pbr('plank_flooring_02', { color: 0xa08c7c, ns: 0.6 }), floor: pbr('plank_flooring_02', { color: 0x8a6e58, rot: Math.PI / 2 }),
    stone: pbr('rustic_stone_wall', { color: 0xa69f96, ns: 1.4 }), shingle: pbr('shingles', { rot: Math.PI / 2, color: 0x8d7b6a }), soffit: pbr('weathered_planks', { color: 0x8f7a64 }), timber: pbr('weathered_planks', { color: 0x7d6650 }),
    log: pbr('wood_trunk_wall', { color: 0x9a8670 }), trim: S(0xd6cdb4, 0.72, 0, { normalMap: paintN, normalScale: new THREE.Vector2(0.35, 0.35) }), green: S(0x2f4a33, 0.6, 0, { normalMap: paintN, normalScale: new THREE.Vector2(0.25, 0.25) }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x26323a, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 0.9, side: THREE.DoubleSide }),
    iron: S(0x1f1d1b, 0.5, 0.85), brass: S(0xa3874e, 0.35, 0.9), black: S(0x111111, 0.6, 0.1),
    cmu: pbr('concrete_block_wall', { color: 0xc6d8ec, ns: 1.2 }), cmuIn: pbr('concrete_block_wall', { color: 0xe6e2d6, ns: 0.6 }), conc: S(0x8d8a84, 0.95, 0, { normalMap: metalN, normalScale: new THREE.Vector2(0.15, 0.15) }),
    corr: pbr('corrugated_iron_02', { rot: Math.PI / 2, metal: 0.6, color: 0xd0d0cc }), rustCorr: pbr('rusty_corrugated_iron', { rot: Math.PI / 2, metal: 0.35 }), steel: S(0x6e7470, 0.5, 0.6, { normalMap: metalN, normalScale: new THREE.Vector2(0.3, 0.3) }),
    galv: S(0x9a9e9c, 0.42, 0.85, { normalMap: metalN, normalScale: new THREE.Vector2(0.2, 0.2) }), rust: pbr('rusty_metal_02', { color: 0x9a7058, metal: 0.5 }), oldPlank: pbr('old_planks_02', { color: 0x9a8a78 }) };
  MAT.cmuIn.map = null; MAT.cmuIn.color.setHex(0xcfcabd); MAT.sidingD = MAT.siding.clone(); MAT.sidingD.side = THREE.DoubleSide; return MAT; }
function signTex(lines, w, h, bg, fg) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => { x.font = 'bold ' + l[1] + 'px Arial'; x.fillText(l[0], w / 2, h * (i + 1) / (lines.length + 1)); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// gabled roof over [cx-hw, cx+hw] x [z0, z1], eaves at y0, ridge along z. Returns ridge height.
function gableRoof(K, { cx = 0, hw, z0, z1, y0, pitch, ov = 0.5, rake = 0.3, th = 0.09, keys, tails = true, bracket = false }) {
  const tp = Math.tan(pitch), run = hw + ov, L = run / Math.cos(pitch); const yu = (ax) => y0 + tp * (hw - ax); const ZA = z0 - rake, ZB = z1 + rake;
  for (const sd of [-1, 1]) { const q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -sd * pitch); const xc = run / 2;
    K.box(keys, L + 0.02, th, ZB - ZA, cx + sd * (xc + Math.sin(pitch) * th / 2), yu(xc) + Math.cos(pitch) * th / 2, (ZA + ZB) / 2, { q, pre: true });
    for (const z of [ZA + 0.02, ZB - 0.02]) K.box('timber', L, 0.2, 0.04, cx + sd * (xc + Math.sin(pitch) * 0.02), yu(xc) - 0.06, z, { q }); // barge boards
    K.box('timber', 0.04, 0.16, ZB - ZA, cx + sd * (run - 0.03), yu(run) - 0.06, (ZA + ZB) / 2); // fascia-less eave edge strip
    if (tails) for (let z = z0 + 0.15; z < z1 - 0.05; z += 0.6) { const ax = hw + ov / 2 - 0.02; K.box('timber', ov + 0.12, 0.13, 0.05, cx + sd * ax, yu(ax) - 0.075, z, { q }); }
    if (bracket) for (const z of [ZA + 0.25, ZB - 0.25]) { /* purlin end through the gable at mid-slope */ const ax = hw * 0.5; K.box('timber', 0.11, 0.17, rake + 0.22, cx + sd * ax, yu(ax) - 0.1, z + (z < (z0 + z1) / 2 ? 0.08 : -0.08)); }
  }
  const yr = y0 + tp * hw; K.box(keys[2], 0.18, 0.18, ZB - ZA + 0.02, cx, yr + th * 0.95, (ZA + ZB) / 2, { rz: Math.PI / 4 }); // ridge cap
  if (bracket) for (const z of [ZA + 0.25, ZB - 0.25]) K.box('timber', 0.14, 0.2, rake + 0.22, cx, yr - 0.06, z + (z < (z0 + z1) / 2 ? 0.08 : -0.08)); // ridge beam end
  return yr; }

export function archBuilding(A, F, o) {
  const M = archMats(); const K = new Kit(), KL = new Kit(); const g = F.g; const ccc = (o.style || 'ccc') === 'ccc';
  const { w, d, door = 0, doorW = 1.0, windows = {}, name } = o; const h = o.h ?? (ccc ? 2.75 : 2.6), t = 0.16, fy = 0.18;
  const EXT = ccc ? 'siding' : 'cmu', INT = ccc ? 'pine' : 'cmuIn';
  // foundation: mortared river rock (CCC) / poured slab with a 0.25 m apron (CMU); buried 0.7 m so nothing floats on the pad
  if (ccc) { K.box('stone', w + 0.22, fy + 0.7, d + 0.22, 0, (fy - 0.7) / 2, 0); } else { K.box('conc', w + 0.5, fy + 0.7, d + 0.5, 0, (fy - 0.7) / 2, 0); }
  K.box(ccc ? ['pine', 'pine', 'floor', 'pine', 'pine', 'pine'] : 'conc', w - 0.05, 0.04, d - 0.05, 0, fy + 0.02, 0);
  addFloor(F.x, F.z, F.yaw, w / 2 - 0.05, d / 2 - 0.05, F.y + fy + 0.04);
  const P = (lx, lz, ry) => { const ax = Math.cos(ry), az = -Math.sin(ry); const nx = ry ? Math.sign(lx) : 0, nz = ry ? 0 : Math.sign(lz); return { ax, az, nx, nz, at: (a, y, off) => V(lx + ax * a + nx * off, y, lz + az * a + nz * off) }; };
  const bx = (Kt, key, fr, wa, hy, dn, a, y, off) => { const p = fr.at(a, y, off); if (Math.abs(fr.ax) > 0.5) Kt.box(key, wa, hy, dn, p.x, p.y, p.z); else Kt.box(key, dn, hy, wa, p.x, p.y, p.z); };
  const winD = [];
  const wall = (lx, lz, len, ry, gaps = []) => { let cur = -len / 2; const segs = []; const sorted = gaps.slice().sort((a, b) => a.c - b.c);
    for (const q of sorted) { segs.push([cur, q.c - q.w / 2, 0, h]); if (q.y0 > 0) segs.push([q.c - q.w / 2, q.c + q.w / 2, 0, q.y0]); if (q.y1 < h) segs.push([q.c - q.w / 2, q.c + q.w / 2, q.y1, h]); cur = q.c + q.w / 2; } segs.push([cur, len / 2, 0, h]);
    const keys = [EXT, EXT, EXT, EXT, EXT, EXT]; if (ry) keys[lx > 0 ? 1 : 0] = INT; else keys[lz > 0 ? 5 : 4] = INT;
    for (const [a, b, y0, y1] of segs) { if (b - a < 0.01) continue; const c = (a + b) / 2, L = b - a; const ox = lx + Math.cos(ry) * c, oz = lz - Math.sin(ry) * c;
      K.box(keys, ry ? t : L, y1 - y0, ry ? L : t, ox, fy + (y0 + y1) / 2, oz); if (y0 < 1.0) A.addOBB(F, ox, oz, ry ? t / 2 : L / 2, ry ? L / 2 : t / 2); }
    const fr = P(lx, lz, ry); for (const q of sorted) if (q.glass) winD.push([fr, q]); };
  const win = (c) => ccc ? { c, w: 0.95, y0: 0.85, y1: 2.1, glass: true } : { c, w: 0.8, y0: 1.25, y1: 1.95, glass: true };
  const dH = 2.08;
  wall(0, -d / 2 + t / 2, w, 0, (windows.back || []).map(win)); wall(0, d / 2 - t / 2, w, 0, [{ c: door, w: doorW, y0: 0, y1: dH }, ...(windows.front || []).map(win)]);
  wall(-w / 2 + t / 2, 0, d - 2 * t, Math.PI / 2, (windows.left || []).map(win)); wall(w / 2 - t / 2, 0, d - 2 * t, Math.PI / 2, (windows.right || []).map(win));
  const o1 = t / 2; // outer face offset from the wall centre line
  // ---- windows ----
  for (const [fr, q] of winD) { const { c, w: ww, y0, y1 } = q; const Y0 = fy + y0, Y1 = fy + y1, hh = y1 - y0, yc = (Y0 + Y1) / 2;
    // jamb liners
    bx(K, 'trim', fr, ww, 0.02, t, c, Y1 - 0.01, 0); bx(K, 'trim', fr, ww, 0.02, t, c, Y0 + 0.01, 0); bx(K, 'trim', fr, 0.02, hh, t, c - ww / 2 + 0.01, yc, 0); bx(K, 'trim', fr, 0.02, hh, t, c + ww / 2 - 0.01, yc, 0);
    if (ccc) { // casings out + in, sill, apron, drip cap
      for (const off of [o1 + 0.012, -o1 - 0.012]) { bx(K, 'trim', fr, ww + 0.26, 0.15, 0.025, c, Y1 + 0.075, off); bx(K, 'trim', fr, 0.11, hh, 0.025, c - ww / 2 - 0.055, yc, off); bx(K, 'trim', fr, 0.11, hh, 0.025, c + ww / 2 + 0.055, yc, off); }
      bx(K, 'trim', fr, ww + 0.34, 0.045, 0.1, c, Y0 - 0.015, o1 + 0.03); bx(K, 'trim', fr, ww + 0.14, 0.1, 0.02, c, Y0 - 0.1, o1 + 0.012); bx(K, 'trim', fr, ww + 0.32, 0.03, 0.05, c, Y1 + 0.165, o1 + 0.03); bx(K, 'trim', fr, ww + 0.2, 0.03, 0.1, c, Y0 - 0.01, -o1 - 0.03);
      // two sashes (lower in the outer track), each 3 x 2 lights with true muntins
      const sh = hh / 2 + 0.02, ow = ww - 0.04;
      for (const [sy0, off, br] of [[Y0 + 0.02, 0.025, 0.075], [Y1 - 0.02 - sh, -0.02, 0.035]]) { const sy1 = sy0 + sh, scy = (sy0 + sy1) / 2; const top = br === 0.075 ? 0.035 : 0.055;
        bx(K, 'trim', fr, 0.055, sh, 0.035, c - ow / 2 + 0.0275, scy, off); bx(K, 'trim', fr, 0.055, sh, 0.035, c + ow / 2 - 0.0275, scy, off); bx(K, 'trim', fr, ow, br, 0.035, c, sy0 + br / 2, off); bx(K, 'trim', fr, ow, top, 0.035, c, sy1 - top / 2, off);
        const gx0 = c - ow / 2 + 0.055, gx1 = c + ow / 2 - 0.055, gy0 = sy0 + br, gy1 = sy1 - top; for (const k of [1, 2]) bx(K, 'trim', fr, 0.02, gy1 - gy0, 0.025, gx0 + (gx1 - gx0) * k / 3, (gy0 + gy1) / 2, off); bx(K, 'trim', fr, gx1 - gx0, 0.02, 0.025, c, (gy0 + gy1) / 2, off);
        bx(K, 'glass', fr, gx1 - gx0, gy1 - gy0, 0.004, c, (gy0 + gy1) / 2, off); }
    } else { // steel fixed window with security bars
      for (const off of [o1 + 0.01]) { bx(K, 'steel', fr, ww + 0.08, 0.05, 0.04, c, Y1, off); bx(K, 'steel', fr, ww + 0.08, 0.05, 0.04, c, Y0, off); bx(K, 'steel', fr, 0.05, hh, 0.04, c - ww / 2, yc, off); bx(K, 'steel', fr, 0.05, hh, 0.04, c + ww / 2, yc, off); }
      bx(K, 'conc', fr, ww + 0.2, 0.06, 0.12, c, Y0 - 0.04, o1 + 0.04); bx(K, 'glass', fr, ww - 0.04, hh - 0.04, 0.006, c, yc, 0);
      for (let i = 1; i < 6; i++) { const p = fr.at(c - ww / 2 + ww * i / 6, yc, o1 + 0.05); K.cyl('iron', 0.008, 0.008, hh, V(p.x, Y0, p.z), V(p.x, Y1, p.z), 6); } }
  }
  // ---- door: frame, casing, threshold; leaf on the hinge pivot (kept separate so it can swing) ----
  const fF = P(0, d / 2 - t / 2, 0); const dX0 = door - doorW / 2, dX1 = door + doorW / 2, DY = fy + dH;
  bx(K, 'trim', fF, doorW, 0.03, t, door, DY - 0.015, 0); bx(K, 'trim', fF, 0.03, dH, t, dX0 + 0.015, fy + dH / 2, 0); bx(K, 'trim', fF, 0.03, dH, t, dX1 - 0.015, fy + dH / 2, 0); bx(K, ccc ? 'timber' : 'steel', fF, doorW + 0.04, 0.025, t + 0.08, door, fy + 0.0125, 0.02);
  if (ccc) for (const off of [o1 + 0.012, -o1 - 0.012]) { bx(K, 'trim', fF, doorW + 0.26, 0.15, 0.025, door, DY + 0.075, off); bx(K, 'trim', fF, 0.11, dH, 0.025, dX0 - 0.055, fy + dH / 2, off); bx(K, 'trim', fF, 0.11, dH, 0.025, dX1 + 0.055, fy + dH / 2, off); }
  const piv = new THREE.Group(); piv.position.set(dX0, fy, d / 2 - t / 2); g.add(piv); const LW = doorW - 0.04, LH = dH - 0.04, LT = 0.045;
  const leafKey = ccc ? 'green' : 'steel'; KL.box(leafKey, LW, LH, LT, doorW / 2, 0.01 + LH / 2, 0);
  if (ccc) for (const zs of [1, -1]) { const zz = zs * (LT / 2 + 0.008); // four-panel: stiles, rails, mullion as raised mouldings
    KL.box('green', 0.12, LH, 0.016, doorW / 2 - LW / 2 + 0.06, 0.01 + LH / 2, zz); KL.box('green', 0.12, LH, 0.016, doorW / 2 + LW / 2 - 0.06, 0.01 + LH / 2, zz);
    for (const [yy, hh] of [[LH - 0.06, 0.12], [1.0, 0.18], [0.12, 0.22]]) KL.box('green', LW - 0.24, hh, 0.016, doorW / 2, 0.01 + yy, zz); KL.box('green', 0.1, LH - 0.4, 0.016, doorW / 2, 0.01 + LH / 2, zz);
    KL.box('brass', 0.06, 0.16, 0.006, doorW - 0.12, 1.0, zs * (LT / 2 + 0.003)); const kn = new THREE.SphereGeometry(0.03, 12, 8); kn.translate(doorW - 0.12, 0.97, zs * (LT / 2 + 0.045)); KL.geo('brass', kn); KL.cyl('brass', 0.012, 0.012, 0, V(doorW - 0.12, 0.97, zs * LT / 2), V(doorW - 0.12, 0.97, zs * (LT / 2 + 0.03)), 8);
    if (zs > 0) KL.box('brass', 0.07, 0.07, 0.008, doorW - 0.12, 1.12, zz); }
  else { for (const zs of [1, -1]) { KL.box('black', 0.05, 0.12, 0.012, doorW - 0.1, 1.0, zs * (LT / 2 + 0.006)); KL.box('galv', 0.14, 0.022, 0.022, doorW - 0.15, 0.96, zs * (LT / 2 + 0.045)); KL.cyl('galv', 0.01, 0.01, 0, V(doorW - 0.1, 0.96, zs * LT / 2), V(doorW - 0.1, 0.96, zs * (LT / 2 + 0.045)), 6); } KL.box('steel', LW, 0.02, 0.06, doorW / 2, LH - 0.1, -LT / 2 - 0.03); }
  for (const yy of [0.25, 1.05, LH - 0.2]) KL.box('iron', 0.02, 0.1, 0.07, 0.0, 0.01 + yy, 0); // butt hinges on the hinge edge
  if (ccc) KL.box('brass', LW - 0.08, 0.2, 0.004, doorW / 2, 0.12, LT / 2 + 0.003); // kick plate
  else { const sm = new THREE.MeshStandardMaterial({ map: signTex([['AUTHORIZED', 46], ['PERSONNEL ONLY', 46], ['RF HAZARD AREA', 34]], 256, 192, '#e8e4d8', '#b8261a'), roughness: 0.5 }); const s = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.255), sm); s.position.set(doorW / 2, 1.55, LT / 2 + 0.002); piv.add(s); }
  // ---- roof ----
  let yr;
  if (ccc) { const pitch = Math.atan(7 / 12); yr = gableRoof(K, { hw: w / 2, z0: -d / 2, z1: d / 2, y0: fy + h, pitch, ov: 0.55, rake: 0.35, keys: ['timber', 'timber', 'shingle', 'soffit', 'timber', 'timber'], bracket: true });
    const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, Math.tan(pitch) * w / 2)]);
    for (const sd of [-1, 1]) { const gg = new THREE.ShapeGeometry(tri); const m = new THREE.Matrix4().compose(V(0, fy + h, sd * (d / 2 - t / 2 + 0.06)), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), sd < 0 ? Math.PI : 0), V(1, 1, 1)); K.geo('sidingD', gg, m, true);
      // gable louvre vent
      const vy = fy + h + Math.tan(pitch) * w / 2 - 0.9, vz = sd * (d / 2 + 0.0); K.box('trim', 0.62, 0.48, 0.06, 0, vy, vz + sd * 0.0); for (let i = 0; i < 5; i++) K.box('timber', 0.52, 0.03, 0.05, 0, vy - 0.17 + i * 0.085, vz + sd * 0.03, { rx: sd * 0.6 }); }
    K.box('pine', w - 0.2, 0.03, d - 0.2, 0, fy + h - 0.02, 0); // ceiling
    // water table + corner boards
    for (const sz of [-1, 1]) K.box('trim', w + 0.06, 0.16, 0.03, 0, fy + 0.08, sz * (d / 2 + 0.015)); for (const sx of [-1, 1]) K.box('trim', 0.03, 0.16, d + 0.06, sx * (w / 2 + 0.015), fy + 0.08, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { K.box('trim', 0.12, h, 0.03, sx * (w / 2 - 0.045), fy + h / 2, sz * (d / 2 + 0.016)); K.box('trim', 0.03, h, 0.12, sx * (w / 2 + 0.016), fy + h / 2, sz * (d / 2 - 0.045)); }
    // gabled entry hood on peeled-log posts over stone piers + plank stoop (walkable)
    { const hw = doorW / 2 + 0.45, z0 = d / 2, z1 = d / 2 + 1.35, yE = fy + 2.42; gableRoof(K, { cx: door, hw, z0, z1, y0: yE, pitch: Math.atan(8 / 12), ov: 0.2, rake: 0.15, keys: ['timber', 'timber', 'shingle', 'soffit', 'timber', 'timber'], tails: false });
      const tri2 = new THREE.Shape([new THREE.Vector2(-hw, 0), new THREE.Vector2(hw, 0), new THREE.Vector2(0, Math.tan(Math.atan(8 / 12)) * hw)]); K.geo('sidingD', new THREE.ShapeGeometry(tri2), new THREE.Matrix4().makeTranslation(door, yE + 0.12, z1 - 0.02));
      K.box('timber', 2 * hw + 0.1, 0.2, 0.16, door, yE + 0.02, z1 - 0.05); for (const sx of [-1, 1]) K.box('timber', 0.14, 0.2, z1 - z0, door + sx * hw, yE + 0.02, (z0 + z1) / 2);
      for (const sx of [-1, 1]) { const px = door + sx * (hw - 0.05), pz = z1 - 0.08; K.cyl('log', 0.1, 0.11, 0, V(px, fy + 0.1, pz), V(px, yE - 0.08, pz), 10); K.box('stone', 0.36, 0.5, 0.36, px, fy - 0.15, pz);
        K.cyl('log', 0.05, 0.05, 0, V(px, yE - 0.5, pz), V(px - sx * 0.02, yE - 0.06, pz - 0.45), 6); const [wx, wz] = A.W2(F, px, pz); A.addCircle(wx, wz, 0.16); }
      for (let z = z0 + 0.02, i = 0; z < z1 + 0.1; z += 0.15, i++) K.box('oldPlank', 2 * hw + 0.2, 0.05, 0.14, door, fy + 0.015, z + 0.07); addFloor(...(() => { const [x, z] = A.W2(F, door, (z0 + z1 + 0.1) / 2); return [x, z]; })(), F.yaw, hw + 0.1, (z1 + 0.1 - z0) / 2, F.y + fy + 0.04);
      // porch light: bare-bulb jelly-jar fixture under the hood
      K.box('iron', 0.12, 0.12, 0.04, door + hw - 0.3, yE - 0.12, d / 2 + 0.03); const jj = new THREE.CylinderGeometry(0.04, 0.04, 0.12, 12); jj.translate(door + hw - 0.3, yE - 0.24, d / 2 + 0.08); K.geo('glass', jj); }
    // exterior river-rock chimney on the right wall (wood stove flue)
    if (o.chimney !== false) { const cz = o.chimneyZ ?? -d / 2 + 1.2, cx = w / 2 + 0.3, top = yr + 0.7; K.box('stone', 0.6, fy + h - 0.2 + 0.7, 1.1, cx, (fy + h - 0.2 - 0.7) / 2, cz); const sh = new THREE.CylinderGeometry(0.42 / Math.SQRT2 * 1.0, 0.78 / Math.SQRT2, 0.6, 4, 1); sh.rotateY(Math.PI / 4); sh.scale(0.78, 1, 1.4); K.geo('stone', sh, new THREE.Matrix4().makeTranslation(cx, fy + h, cz));
      K.box('stone', 0.5, top - (fy + h + 0.3), 0.6, cx, (top + fy + h + 0.3) / 2, cz); K.box('conc', 0.6, 0.06, 0.7, cx, top + 0.03, cz); K.cyl('black', 0.09, 0.09, 0, V(cx, top + 0.06, cz), V(cx, top + 0.3, cz), 10);
      A.addOBB(F, cx, cz, 0.32, 0.56); }
  } else { // CMU shelter: low-slope corrugated roof on purlins, steel fascia/gutter, louvre, conduit, meter
    const s = 0.04, ov = 0.3, yB = fy + h + 0.22, yF = yB + Math.tan(s) * (d + 2 * ov); const L = (d + 2 * ov) / Math.cos(s); const q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -s);
    K.box(['steel', 'steel', 'corr', 'galv', 'steel', 'steel'], w + 2 * ov, 0.04, L, 0, (yB + yF) / 2 + 0.02, 0, { q, pre: true }); yr = yF;
    for (const sz of [-1, 1]) K.box('galv', w + 2 * ov + 0.04, 0.2, 0.03, 0, (sz > 0 ? yF : yB) - 0.04, sz * (d / 2 + ov)); for (const sx of [-1, 1]) K.box('galv', 0.03, 0.2, L, sx * (w / 2 + ov), (yB + yF) / 2 - 0.04, 0, { q });
    for (const x of [-w / 2 + 0.3, 0, w / 2 - 0.3]) K.box('steel', 0.06, 0.1, d + 0.1, x, fy + h + 0.16, 0, { q }); K.box('cmu', w, 0.1, d, 0, fy + h + 0.05, 0); // bond beam / roof deck
    K.box('cmuIn', w - 0.3, 0.02, d - 0.3, 0, fy + h - 0.01, 0);
    // louvre + meter + conduit on the right wall, bulkhead light over the door, cable entry port on the back wall
    { const lx = w / 2 + 0.03; K.box('galv', 0.05, 0.45, 0.6, lx, fy + 1.9, 0.6); for (let i = 0; i < 7; i++) K.box('galv', 0.06, 0.02, 0.56, lx + 0.01, fy + 1.7 + i * 0.06, 0.6, { rz: -0.5 });
      K.box('galv', 0.12, 0.38, 0.26, lx + 0.04, fy + 1.45, -0.9); const mg = new THREE.CylinderGeometry(0.08, 0.08, 0.08, 16); mg.rotateZ(Math.PI / 2); mg.translate(lx + 0.14, fy + 1.5, -0.9); K.geo('glass', mg); K.cyl('galv', 0.018, 0.018, 0, V(lx + 0.03, fy + 1.26, -0.9), V(lx + 0.03, -0.2, -0.9), 6); K.cyl('galv', 0.018, 0.018, 0, V(lx + 0.03, fy + 1.64, -0.9), V(lx + 0.03, fy + h, -0.9), 6); }
    { const lb = new THREE.CylinderGeometry(0.08, 0.08, 0.1, 14); lb.rotateX(Math.PI / 2); lb.translate(door, fy + dH + 0.25, d / 2 + 0.05); K.geo('glass', lb); K.box('galv', 0.2, 0.2, 0.03, door, fy + dH + 0.25, d / 2 + 0.015); }
    K.box('galv', 0.5, 0.5, 0.04, -w / 2 + 0.6, fy + 2.15, -d / 2 - 0.02);
    // ice bridge to the lattice mast (galvanised grating on pipe posts) with coax runs
    if (o.mast) { const a = V(-w / 2 + 0.6, fy + 2.15, -d / 2 - 0.05), b = V(o.mast[0], fy + 2.15, o.mast[1]); const v = b.clone().sub(a); const Lb = v.length(), ang = Math.atan2(v.x, v.z); const mid = a.clone().add(b).multiplyScalar(0.5);
      K.box('galv', 0.32, 0.04, Lb, mid.x, a.y + 0.12, mid.z, { ry: ang }); for (const s2 of [-1, 1]) K.box('galv', 0.03, 0.06, Lb, mid.x + Math.cos(ang) * s2 * 0.16, a.y + 0.16, mid.z - Math.sin(ang) * s2 * 0.16, { ry: ang });
      for (let k = 0; k < 4; k++) { const tt = (k + 0.5) / 4; K.cyl('black', 0.022, 0.022, 0, V(a.x + v.x * 0 + Math.cos(ang) * (k - 1.5) * 0.06, a.y + 0.165, a.z - Math.sin(ang) * (k - 1.5) * 0.06), V(b.x + Math.cos(ang) * (k - 1.5) * 0.06, a.y + 0.165, b.z - Math.sin(ang) * (k - 1.5) * 0.06), 6); }
      const n = Math.max(1, Math.floor(Lb / 1.6)); for (let k = 1; k <= n; k++) { const p = a.clone().addScaledVector(v, k / (n + 1)); K.cyl('galv', 0.04, 0.04, 0, V(p.x, -0.4, p.z), V(p.x, a.y + 0.1, p.z), 8); const [wx, wz] = A.W2(F, p.x, p.z); A.addCircle(wx, wz, 0.1); } }
  }
  K.build(g, M); const leaf = new THREE.Group(); piv.add(leaf); KL.build(leaf, M);
  // door logic identical to v8 (collider, interact, events, persistence)
  const col = A.addOBB(F, door, d / 2 - t / 2, doorW / 2, 0.08, { tag: 'door' }); const D = { piv, col, open: false, a: 0, locked: !!o.locked, key: o.key, name, F, lx: door, lz: d / 2 + 0.6 };
  A.doors.push(D); const [dx, dz] = A.W2(F, door, d / 2 + 0.2);
  A.interact.push({ id: 'door_' + name, pos: V(dx, F.y + 1.2, dz), r: 2.0, avail: () => true, use: () => D.open ? 'CLOSE' : D.locked ? 'UNLOCK' : 'OPEN',
    label: () => D.open ? 'Close the door' : D.locked ? (A.h.has(D.key) ? 'Unlock the ' + name : 'Locked: ' + name + ' (needs the ' + o.keyName + ')') : 'Open the ' + name,
    press: () => { if (D.locked) { if (!A.h.has(D.key)) { A.h.sound('gateRattle'); A.h.toast('Locked. You need the ' + o.keyName + '.', 2.4); return; } D.locked = false; A.h.sound('magInsert'); A.h.toast(o.name + ' unlocked.', 2); A.h.event('unlock_' + name); } D.open = !D.open; A.h.sound(D.open ? 'doorCreak' : 'drawer'); A.h.event(D.open ? 'open_' + name : 'close_' + name); } });
  return { fy, D, ridge: yr };
}
