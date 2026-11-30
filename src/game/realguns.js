// v8: photoscanned CC0 gun models (Poly Haven, Mateusz Sadek) skinned onto the existing animated gun rigs.
// The procedural guns stay as the invisible skeleton (slide / mag / bolt / trigger groups, hand-grip solves, muzzle and
// ejection points); every visible part is the real model, parented to the matching moving group so reloads move the
// real slide, magazine and bolt.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export const REAL = { pistol: null, rifle: null };
export async function loadRealGuns() {
  const L = new GLTFLoader(); const get = (u) => L.loadAsync(u).then(g => g.scene).catch(e => { console.warn('[safe] gun model', u, e && e.message); return null; });
  [REAL.pistol, REAL.rifle] = await Promise.all([get('assets/models/v8/pistol.glb'), get('assets/models/v8/rifle.glb')]);
  for (const s of [REAL.pistol, REAL.rifle]) if (s) { s.updateMatrixWorld(true); s.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; if (o.material) { o.material.envMapIntensity = 0.9; } } }); }
}
const _inv = new THREE.Matrix4();
// hide the procedural meshes collected before hands were attached; meshes that parent moving parts keep their transform
function hideProcedural(root, keep = []) {
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); const list = [];
  root.traverse(o => { if (keep.some(k => k && isUnder(o, k))) return; if (o.isMesh) list.push(o); });
  for (const o of list) { if (o.children.length) o.material = ghost; else o.visible = false; }
}
function isUnder(o, k) { for (let p = o; p; p = p.parent) if (p === k) return true; return false; }
// place a PH node (world matrix in PH space) into `target`, through the PH->gun map H, given the rig at rest
function put(root, target, node, H) {
  root.updateMatrixWorld(true); const rootInv = _inv.copy(root.matrixWorld).invert();
  const tInGun = new THREE.Matrix4().multiplyMatrices(rootInv, target.matrixWorld);
  const m = new THREE.Mesh(node.geometry, node.material); m.name = 'real_' + node.name; m.frustumCulled = false; m.castShadow = false;
  const local = new THREE.Matrix4().copy(tInGun).invert().multiply(H).multiply(node.matrixWorld); local.decompose(m.position, m.quaternion, m.scale); target.add(m); return m;
}
function phNodes(scene) { const o = {}; scene.traverse(n => { if (n.isMesh) o[n.name] = n; }); return o; }
// glTF +X forward / +Y up -> gun -Z forward / +Y up (rotation about Y by +90 deg), then offset
const mapH = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));

export function skinPistol(gun, vm) {
  const S = REAL.pistol; if (!S) return false; const U = gun.userData;
  hideProcedural(gun, [U.muzzle, U.ejectPort]);
  // P38-pattern service pistol: bore 64 mm up in model space, slide rear face at x = -36 mm -> rig slide rear (z = +20 mm)
  const H = mapH(0, -0.064, -0.0163); const N = phNodes(S); const get = (k) => Object.values(N).find(n => n.name.includes(k));
  for (const [k, t] of [['pistol_a', gun], ['hammer_a', gun], ['slide_a', U.slide], ['magazine_loaded', U.mag], ['trigger_a', U.trigger || gun]]) { const n = get(k); if (n) put(gun, t, n, H); }
  if (U.muzzle) U.muzzle.position.set(0, 0, -0.19 - (U.slideZ0 || 0));
  if (U.optic) U.optic.visible = false;
  // iron sights: front-post top is the point that lands on the line of sight when aiming
  if (vm) vm.dotPoint = () => new THREE.Vector3(0, 0.0135, -0.178);
  gun.userData.real = true; return true;
}
export function skinRifle(rifle, setAds) {
  const S = REAL.rifle; if (!S) return false; const U = rifle.userData;
  // where the rig's trigger is (the hand solves are built round it)
  rifle.updateMatrixWorld(true); const tb = new THREE.Box3().setFromObject(U.trigger); const rifleInv = new THREE.Matrix4().copy(rifle.matrixWorld).invert(); tb.applyMatrix4(rifleInv);
  const tz = (tb.min.z + tb.max.z) / 2;
  hideProcedural(rifle, [U.light, U.muzzle, U.ejectPort, U.eyepiece]);
  // Mosin-pattern scoped rifle with a detachable box magazine: bore 51 mm up, trigger blade at x = -0.289
  const DY = -0.051 - 0.03, DZ = tz - 0.289 + 0.02; // the straight Mosin wrist sits in the rig's (lower, raked) pistol-grip hand
  const H = mapH(0, DY, DZ); const N = phNodes(S); const get = (k) => Object.values(N).filter(n => n.name.startsWith(k) || (n.parent && n.parent.name.startsWith(k)));
  for (const n of get('r_body')) put(rifle, rifle, n, H); for (const n of get('r_scope')) put(rifle, rifle, n, H);
  for (const n of get('r_trigger')) put(rifle, U.trigger, n, H); for (const n of get('r_mag')) put(rifle, U.mag, n, H);
  for (const n of get('r_bolt2')) put(rifle, U.bolt, n, H); for (const n of get('r_bolt').filter(n => !/r_bolt2/.test(n.name + (n.parent ? n.parent.name : '')))) put(rifle, U.boltHandle || U.bolt, n, H);
  // muzzle: PH barrel crown at x = +0.596
  if (U.muzzle) U.muzzle.position.set(0, 0.051 + DY, -(0.596) + DZ);
  // scope: tube axis and rear lens in rig space -> aiming eye point
  const sc = get('r_scope')[0]; if (sc && setAds) { const b = new THREE.Box3().setFromObject(sc); const c = b.getCenter(new THREE.Vector3()); // PH space
    const yS = c.y + DY, zRear = -(b.min.x) + DZ; setAds(yS, zRear); if (U.eyepiece) U.eyepiece.position.set(0, yS, zRear); }
  rifle.userData.real = true; return true;
}
