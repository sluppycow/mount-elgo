// v8: CC0 prop library (Poly Haven, packed to 512 px JPEG + quantized). Loaded on demand, cached, snapped to the ground.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { groundY } from '../terrain.js';
const L = new GLTFLoader(); const cache = new Map();
// a few Poly Haven sources are authored as sets / odd units: normalise to real-world size here
const NORM = { steel_frame_shelves_01: 1.85 / 21.41 };
export function loadProp(id) {
  if (!cache.has(id)) cache.set(id, L.loadAsync(`assets/models/v8/props/${id}.glb`).then(g => { const s = g.scene; if (NORM[id]) { const w = new THREE.Group(); w.add(s); s.scale.setScalar(NORM[id]); g.scene = w; } const s2 = g.scene; s2.updateMatrixWorld(true); s2.userData.box = new THREE.Box3().setFromObject(s2);
    s2.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return s2; }).catch(e => { console.warn('[safe] prop', id, e && e.message); return null; }));
  return cache.get(id);
}
export const preload = (ids) => Promise.all(ids.map(loadProp));
// place a clone; y = surface under it unless given; the model's lowest point sits on it (sunk 2 cm so nothing floats)
export async function placeProp(parent, id, x, z, yaw = 0, o = {}) {
  const src = await loadProp(id); if (!src) return null; const s = o.s || 1; const b = src.userData.box;
  const m = src.clone(true); m.scale.setScalar(s); m.rotation.y = yaw; if (o.tilt) { m.rotation.x = o.tilt[0]; m.rotation.z = o.tilt[1]; }
  const y = o.y ?? groundY(x, z, o.ref ?? Infinity); m.position.set(x, y - b.min.y * s - (o.sink ?? 0.02), z); parent.add(m); m.updateMatrixWorld(true);
  m.userData.size = b.getSize(new THREE.Vector3()).multiplyScalar(s); return m;
}
// instanced dressing: every mesh in the prop becomes one InstancedMesh over all transforms [x, y, z, yaw, s, tx, tz]
export async function instanceProp(parent, id, list) {
  const src = await loadProp(id); if (!src || !list.length) return null; const b = src.userData.box; const out = [];
  src.traverse(o => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, list.length); im.castShadow = true; im.receiveShadow = true;
    const local = o.matrixWorld.clone(); const M = new THREE.Matrix4(), T = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach((t, i) => { const [x, y, z, yaw, s, tx = 0, tz = 0] = t; e.set(tx, yaw, tz, 'YXZ'); q.setFromEuler(e); T.compose(new THREE.Vector3(x, y - b.min.y * s - 0.04, z), q, new THREE.Vector3(s, s, s)); M.multiplyMatrices(T, local); im.setMatrixAt(i, M); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); parent.add(im); out.push(im); });
  return { meshes: out, box: b };
}
