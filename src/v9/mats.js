// v9: shared photoscanned PBR material library. Poly Haven CC0 scans (diffuse / OpenGL normal / roughness), 512 px JPEG
// for the phone budget, one texture set per id shared by every material that uses it (only the repeat differs).
import * as THREE from 'three';
const BASE = 'assets/tex/v9/';
const TL = new THREE.TextureLoader(); const cache = {};
// real-world tile size of each scan (metres), from the Poly Haven asset dimensions
export const TILE = { wood_trunk_wall: 1.25, weathered_plank_siding: 1.57, rustic_stone_wall: 1.52, wood_peeling_paint_weathered: 0.76, weathered_planks: 1.6, rusty_corrugated_iron: 1.5, corrugated_iron_02: 1.5,
  concrete_block_wall: 2.0, old_planks_02: 1.6, rusty_metal_02: 1.5, plank_flooring_02: 2.0, painted_concrete: 2.0, shingles: 1.0 };
function base(id, suf, srgb) { const k = id + suf; if (!cache[k]) { const t = TL.load(BASE + id + '_' + suf + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; cache[k] = t; } return cache[k]; }
function inst(t, rx, ry, rot) { const c = t.clone(); c.repeat.set(rx, ry); if (rot) { c.center.set(0.5, 0.5); c.rotation = rot; } const chk = () => { if (t.image && (t.image.width || t.image.naturalWidth)) c.needsUpdate = true; else setTimeout(chk, 120); }; chk(); return c; }
// pbr('weathered_plank_siding', { rep: [x, y] | number (UVs in metres -> repeat = 1 / tile), color, ns, rough, metal, rot })
export function pbr(id, o = {}) {
  if (id === 'shingles') return shingleMat(o);
  let rx, ry; if (Array.isArray(o.rep)) [rx, ry] = o.rep; else { const r = o.rep ?? (1 / (TILE[id] || 1.5)); rx = ry = r; }
  const m = new THREE.MeshStandardMaterial({ map: inst(base(id, 'd', true), rx, ry, o.rot), normalMap: inst(base(id, 'n'), rx, ry, o.rot), roughnessMap: inst(base(id, 'r'), rx, ry, o.rot),
    normalScale: new THREE.Vector2(o.ns ?? 1, o.ns ?? 1), roughness: o.rough ?? 1, metalness: o.metal ?? 0, color: o.color ?? 0xffffff, side: o.side ?? THREE.FrontSide });
  m.name = 'v9:' + id; return m;
}
// metres-based box UVs for any geometry (box projection on the dominant normal axis) so scans keep their real scale
export function uvMetres(g) { const p = g.attributes.position, n = g.attributes.normal; const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i) * Math.sign(n.getX(i) || 1); v = p.getY(i); } else { u = -p.getX(i) * Math.sign(n.getZ(i) || 1); v = p.getY(i); }
    uv[i * 2] = u; uv[i * 2 + 1] = v; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; }
export function boxM(w, h, d) { return uvMetres(new THREE.BoxGeometry(w, h, d)); }
// cedar shakes: no CC0 scan exists, so the shingle sheet is cut from the weathered_planks photo (real grain), with a
// per-shake height/normal relief and butt-edge shadow. 8 courses per metre (~125 mm exposure, like 18" #1 cedar shakes).
let SH = null;
function shingleMat(o) { if (!SH) { const S = 512, cd = document.createElement('canvas'), cn = document.createElement('canvas'), cr = document.createElement('canvas'); for (const c of [cd, cn, cr]) c.width = c.height = S;
    const td = new THREE.CanvasTexture(cd), tn = new THREE.CanvasTexture(cn), tr = new THREE.CanvasTexture(cr); td.colorSpace = THREE.SRGBColorSpace; for (const t of [td, tn, tr]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
    SH = { td, tn, tr }; const im = new Image(); im.onload = () => { const x = cd.getContext('2d'), xn = cn.getContext('2d'), xr = cr.getContext('2d'); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
      xn.fillStyle = 'rgb(128,128,255)'; xn.fillRect(0, 0, S, S); xr.fillStyle = '#d0d0d0'; xr.fillRect(0, 0, S, S); const rows = 8, rh = S / rows;
      for (let r = 0; r < rows; r++) { let px = -R() * 40; const y0 = r * rh; while (px < S) { const w = 22 + R() * 46; const sx = R() * (im.width - w * 2), sy = R() * (im.height - rh * 2); const tone = 0.72 + R() * 0.4;
          for (const ox of [0, S]) { x.save(); x.beginPath(); x.rect(px - ox + 1, y0, w - 2, rh); x.clip(); x.filter = `brightness(${tone}) saturate(${0.75 + R() * 0.3})`; x.drawImage(im, sx, sy, w * 1.6, rh * 2.2, px - ox, y0, w, rh); x.restore();
            const gd = x.createLinearGradient(0, y0, 0, y0 + rh); gd.addColorStop(0, 'rgba(0,0,0,0.38)'); gd.addColorStop(0.25, 'rgba(0,0,0,0)'); gd.addColorStop(0.92, 'rgba(0,0,0,0)'); gd.addColorStop(1, 'rgba(0,0,0,0.25)'); x.fillStyle = gd; x.fillRect(px - ox, y0, w, rh);
            const tilt = (R() - 0.5) * 40; xn.fillStyle = `rgb(${128 + tilt | 0},${150},${235})`; xn.fillRect(px - ox + 1, y0, w - 2, rh); xn.fillStyle = 'rgb(128,40,180)'; xn.fillRect(px - ox, y0, w, 3); xn.fillStyle = 'rgb(60,128,200)'; xn.fillRect(px - ox, y0, 2, rh); xn.fillStyle = 'rgb(196,128,200)'; xn.fillRect(px - ox + w - 2, y0, 2, rh);
            const rv = 190 + R() * 50 | 0; xr.fillStyle = `rgb(${rv},${rv},${rv})`; xr.fillRect(px - ox, y0, w, rh); }
          x.fillStyle = 'rgba(8,6,4,0.85)'; x.fillRect(px + w - 1.5, y0, 2.5, rh); px += w; } }
      td.needsUpdate = tn.needsUpdate = tr.needsUpdate = true; }; im.src = BASE + 'weathered_planks_d.jpg'; }
  const rx = Array.isArray(o.rep) ? o.rep[0] : (o.rep ?? 1), ry = Array.isArray(o.rep) ? o.rep[1] : (o.rep ?? 1);
  const c = (t) => { const k = t.clone(); k.repeat.set(rx, ry); if (o.rot) { k.center.set(0.5, 0.5); k.rotation = o.rot; } k.needsUpdate = true; const iv = setInterval(() => { k.needsUpdate = true; }, 400); setTimeout(() => clearInterval(iv), 6000); return k; };
  const m = new THREE.MeshStandardMaterial({ map: c(SH.td), normalMap: c(SH.tn), roughnessMap: c(SH.tr), normalScale: new THREE.Vector2(o.ns ?? 1.2, o.ns ?? 1.2), roughness: 1, color: o.color ?? 0x9c8a78 }); m.name = 'v9:shingles'; return m; }
