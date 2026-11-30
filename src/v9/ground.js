// v9: MyChief ground detail (5 CC0 PBR scans: meadow, dry grass, wet mud, cracked mud, forest floor), packed into three
// DataArrayTextures (albedo / normal / roughness) so the terrain uses 3 samplers for 15 maps. 512 px on LOW and phones.
import * as THREE from 'three';
export const GROUND_LAYERS = ['grass-meadow', 'grass-dry', 'mud-wet', 'mud-cracked', 'forest-floor'];
const TILE = [3.0, 3.0, 2.5, 4.0, 2.5], NSCALE = [1.0, 0.9, 0.8, 1.2, 1.0];
function loadImg(src) { return new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => rej(new Error('ground: ' + src)); im.src = src; }); }
async function arr(kind, S, suf, srgb, aniso) {
  const imgs = await Promise.all(GROUND_LAYERS.map(n => loadImg(`assets/tex/ground/mychief-${n}-${kind}${suf}.jpg`)));
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(S * S * 4 * GROUND_LAYERS.length);
  imgs.forEach((im, i) => { cx.setTransform(1, 0, 0, -1, 0, S); cx.clearRect(0, 0, S, S); cx.drawImage(im, 0, 0, S, S); data.set(cx.getImageData(0, 0, S, S).data, i * S * S * 4); }); // flipped: row 0 = bottom (GL v up)
  const t = new THREE.DataArrayTexture(data, S, S, GROUND_LAYERS.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t; }
export function loadGround(small) {
  const S = small ? 512 : 1024, suf = small ? '-512' : '', sp = small ? 1024 : 2048, aniso = small ? 4 : 8;
  const U = { uGAlb: { value: null }, uGNrm: { value: null }, uGRgh: { value: null }, uSplatGround: { value: null }, uMudWet: { value: null }, uTile: { value: TILE }, uNScale: { value: NSCALE }, uFade: { value: new THREE.Vector2(600, 900) }, uGReady: { value: 0 } };
  const tl = new THREE.TextureLoader(); const lin = (t) => { t.colorSpace = THREE.NoColorSpace; return t; };
  Promise.all([arr('albedo', S, suf, true, aniso), arr('normal', S, suf, false, aniso), arr('rough', S, suf, false, aniso), tl.loadAsync(`assets/map/mychief-map-splat-ground-${sp}.png`).then(lin), tl.loadAsync(`assets/map/mychief-map-mud-wet-${sp}.png`).then(lin)])
    .then(([a, n, r, s, w]) => { U.uGAlb.value = a; U.uGNrm.value = n; U.uGRgh.value = r; U.uSplatGround.value = s; U.uMudWet.value = w; U.uGReady.value = 1; })
    .catch(e => console.warn('[ground] detail textures failed, using the old blend', e));
  return U; }
export const GROUND_FRAG_HEAD = `precision highp sampler2DArray;
uniform sampler2DArray uGAlb, uGNrm, uGRgh; uniform sampler2D uSplatGround, uMudWet; uniform float uTile[5]; uniform float uNScale[5]; uniform vec2 uFade; uniform float uGReady; varying vec3 vGNrmW;`;
