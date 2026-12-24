// Core: brick geometry writer, the one plastic material, sky and light, post-processing.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Light } from './light.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
export { THREE };

// Brick module in metres: stud pitch, brick height, plate height
export const S = 0.4, BH = 0.48, PH = 0.16;
// Surface kinds understood by the shader
export const K = { plastic: 0, wall: 1, studs: 2, road: 3, window: 4, chrome: 5, head: 6, tail: 7, rubber: 8, neon: 9,
  sirR: 10, sirB: 11, nsR: 12, nsA: 13, nsG: 14, ewR: 15, ewA: 16, ewG: 17, water: 18, raw: 19, glass: 20, sand: 21, tile: 22, glow: 23, far: 24 };
export const U = { uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunL: { value: new THREE.Color() }, uCloud: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uHeat: { value: 0 }, uSig: { value: 14 }, uSig2: { value: 15 }, uSnow: { value: .7 }, tRef: { value: null }, uRefM: { value: new THREE.Matrix4() }, uRef: { value: 0 }, uWet: { value: .44 }, uRain: { value: 0 }, uDeep: { value: new THREE.Color('#0d4a68') } };
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
// Seeded random, so the city is the same on every visit
export function seeded(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const cc = new Map();
export function rgb(hex) { if (Array.isArray(hex)) return hex; let c = cc.get(hex); if (!c) { const q = new THREE.Color(hex); c = [q.r, q.g, q.b]; cc.set(hex, c); } return c; }

// Bevelled box topology: 24 vertices, 44 triangles, wound outwards
const TOPO = (() => {
  const P = [], idx = [];
  for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) { const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1]; P.push(s.map((v, q) => q === a ? v : v * .8)); }
  const tri = (a, b, c) => { const A = P[a], B = P[b], C = P[c], u = B.map((v, i) => v - A[i]), w = C.map((v, i) => v - A[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = A.map((v, i) => v + B[i] + C[i]);
    n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0 ? idx.push(a, b, c) : idx.push(a, c, b); };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3;
    for (let s = 0; s < 2; s++) { const v = (x, y) => ((s << a) | (x << b) | (y << c)) * 3 + a; quad(v(0, 0), v(1, 0), v(1, 1), v(0, 1)); }
    for (let s = 0; s < 2; s++) for (let t = 0; t < 2; t++) { const q = e => (s << a) | (t << b) | (e << c); quad(q(0) * 3 + a, q(1) * 3 + a, q(1) * 3 + b, q(0) * 3 + b); } }
  for (let c = 0; c < 8; c++) tri(c * 3, c * 3 + 1, c * 3 + 2);
  return idx;
})();

// Corner numbering matches box(): eight corners, three points each, one per face direction
const PLAIN = (() => { const T = []; for (let a = 0; a < 3; a++) for (const s of [0, 1]) { const u = (a + 1) % 3, v = (a + 2) % 3, at = (x, y) => (s << a | x << u | y << v) * 3 + a; s ? T.push(at(0, 0), at(1, 0), at(1, 1), at(0, 0), at(1, 1), at(0, 1)) : T.push(at(0, 0), at(1, 1), at(1, 0), at(0, 0), at(0, 1), at(1, 1)); } return T; })();
export const PLAINS = new Set();
// Shadows never need the bevels
export const plainShadow = m => { const a = m.onBeforeShadow, b = m.onAfterShadow; let k; m.onBeforeShadow = (...q) => { a.apply(m, q); const g = m.geometry; k = g.index; if (g.lo) g.index = g.lo; }; m.onAfterShadow = (...q) => { b.apply(m, q); m.geometry.index = k; }; };
// One huge mesh becomes neighbourhood-sized pieces that share its points, so what is behind you is skipped
export const chunks = (m, size) => { const g = m.geometry, P = g.attributes.position, V = new Map(), put = (idx, k) => { const A = idx.array; for (let i = 0; i < A.length; i += 3) { const x = Math.floor(P.getX(A[i]) / size), z = Math.floor(P.getZ(A[i]) / size), key = x + ',' + z; let c = V.get(key); if (!c) V.set(key, c = { hi: [], lo: [], x: (x + .5) * size, z: (z + .5) * size }); c[k].push(A[i], A[i + 1], A[i + 2]); } }; put(g.hi, 'hi'); put(g.lo, 'lo'); const out = [], B = P.count > 65535 ? THREE.Uint32BufferAttribute : THREE.Uint16BufferAttribute;
  for (const c of V.values()) { if (!c.hi.length) continue; const q = new THREE.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.hi = q.index = new B(c.hi, 1); q.lo = new B(c.lo, 1); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of c.hi) b.expandByPoint(v.fromBufferAttribute(P, i)); q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); PLAINS.add(q); const n = new THREE.Mesh(q, m.material); n.castShadow = m.castShadow; n.receiveShadow = m.receiveShadow; n.matrixAutoUpdate = false; n.matrix.copy(m.matrix); n.layers.mask = m.layers.mask; Object.assign(n.userData, m.userData); if (n.castShadow) plainShadow(n); m.parent.add(n); out.push({ m: n, x: q.boundingSphere.center.x, z: q.boundingSphere.center.z, r: q.boundingSphere.radius }); } m.parent.remove(m); PLAINS.delete(g); return out; };
export const plain = (m, on) => { const g = m.geometry; if (g.lo) g.index = on ? g.lo : g.hi; };
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.i = []; this.j = []; this.li = 0; }
  // Every shape also leaves behind a plain far-away version: the same points, joined without the bevels
  sync() { for (let q = this.li; q < this.i.length; q++) this.j.push(this.i[q]); this.li = this.i.length; }
  far(...t) { for (const q of t) this.j.push(q); this.li = this.i.length; }
  get count() { return this.p.length / 3; }
  // Box by centre and size. topK: kind for the top face. warp(p,n): bends vertices (slopes). ry: turn about its own centre.
  box(x, y, z, w, h, d, color, kind = 0, bev = .018, topK = kind, warp, ry = 0) {
    this.sync(); const C = rgb(color), base = this.count, H = [w / 2, h / 2, d / 2], b = Math.min(bev, H[0] * .9, H[1] * .9, H[2] * .9), cs = Math.cos(ry), sn = Math.sin(ry);
    for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) {
      const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
      const p = [0, 1, 2].map(q => s[q] * (q === a ? H[q] : H[q] - b)), n = [0, 0, 0]; n[a] = s[a];
      if (warp) warp(p, n, H);
      this.p.push(x + p[0] * cs + p[2] * sn, y + p[1], z - p[0] * sn + p[2] * cs);
      this.n.push(n[0] * cs + n[2] * sn, n[1], -n[0] * sn + n[2] * cs);
      this.c.push(C[0], C[1], C[2]); this.k.push(a === 1 && s[1] > 0 ? topK : kind);
    }
    for (const t of TOPO) this.i.push(base + t);
    if (b < .09) { this.li = this.i.length; for (const t of PLAIN) this.j.push(base + t); }
    return this;
  }
  // Box by its low corner
  cbox(x, y, z, w, h, d, ...r) { return this.box(x + w / 2, y + h / 2, z + d / 2, w, h, d, ...r); }
  // Slope brick: dir 0 low at +z, 1 low at +x, 2 low at -z, 3 low at -x
  slope(x, y, z, w, h, d, color, kind = 0, dir = 0, low = .14, bev = .018, topK = kind) {
    const ax = dir % 2 ? 0 : 2, sg = dir === 0 || dir === 1 ? 1 : -1;
    return this.box(x, y, z, w, h, d, color, kind, bev, topK, (p, n, H) => {
      const t = (p[ax] * sg / H[ax] + 1) / 2, f = lerp(1, low, clamp(t, 0, 1)); p[1] = -H[1] + (p[1] + H[1]) * f;
      if (n[1] > .5) { const L = Math.hypot(H[1] * 2 * (1 - low), H[ax] * 2); n[1] = H[ax] * 2 / L; n[ax] = sg * H[1] * 2 * (1 - low) / L; }
    });
  }
  // Rounded-rim cylinder standing on (x,y,z), or lying along x or z
  cyl(x, y, z, r, h, seg, color, kind = 0, axis = 'y', r2 = r, bev = .012) {
    this.sync(); const C = rgb(color), base = this.count, b = Math.min(bev, r2 * .4, h * .4);
    const put = (px, py, pz, nx, ny, nz) => {
      if (axis === 'x') this.p.push(x + py, y + pz, z + px), this.n.push(ny, nz, nx);
      else if (axis === 'z') this.p.push(x + px, y + pz * -1, z + py), this.n.push(nx, -nz, ny);
      else this.p.push(x + px, y + py, z + pz), this.n.push(nx, ny, nz);
      this.c.push(...C); this.k.push(kind);
    };
    for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, c = Math.cos(a), q = Math.sin(a);
      put(c * (r - b), 0, q * (r - b), 0, -1, 0); put(c * r, b, q * r, c, 0, q); put(c * r2, h - b, q * r2, c, 0, q); put(c * (r2 - b), h, q * (r2 - b), 0, 1, 0); }
    put(0, h, 0, 0, 1, 0); put(0, 0, 0, 0, -1, 0);
    const top = base + (seg + 1) * 4, bot = top + 1;
    for (let s = 0; s < seg; s++) { const o = base + s * 4;
      for (let q = 0; q < 3; q++) this.i.push(o + q, o + q + 1, o + q + 4, o + q + 1, o + q + 5, o + q + 4);
      this.i.push(o + 3, top, o + 7, o, o + 4, bot); }
    this.li = this.i.length; if (r < .16) { const m = seg > 5 ? Math.max(2, Math.round(seg / 5)) : 1; for (let s = 0; s < seg; s += m) { const e = Math.min(seg, s + m), o = base + s * 4, q = base + e * 4; this.j.push(o + 1, o + 2, q + 1, o + 2, q + 2, q + 1, o + 2, top, q + 2); } } else { const m = seg > 9 && r < 1.2 ? 2 : 1; for (let s = 0; s < seg; s += m) { const e = Math.min(seg, s + m), o = base + s * 4, q = base + e * 4; this.j.push(o + 1, o + 2, q + 1, o + 2, q + 2, q + 1, o + 2, top, q + 2, o + 1, q + 1, bot); } }
    return this;
  }
  stud(x, y, z, color, seg = 12, kind = 0) { // light version of cyl: no underside, soft rim
    this.sync(); const C = rgb(color), b = this.count, V = (a, h, r, n) => { const c = Math.cos(a), s = Math.sin(a); this.p.push(x + c * r, y + h, z + s * r); this.n.push(n ? c : 0, n ? 0 : 1, n ? s : 0); this.c.push(...C); this.k.push(kind); };
    for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; V(a, 0, .12, 1); V(a, .068, .12, 1); V(a, .08, .108, 0); } if (seg > 10) { for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; V(a, .08, .07, 0); V(a, .068, .058, 0); } } V(0, seg > 10 ? .068 : .08, 0, 0);
    const hi = seg > 10, mid = b + seg * (hi ? 5 : 3); for (let i = 0; i < seg; i++) { const o = b + i * 3, q = b + (i + 1) % seg * 3; this.i.push(o, o + 1, q, o + 1, q + 1, q, o + 1, o + 2, q + 1, o + 2, q + 2, q + 1); if (hi) { const u = b + seg * 3 + i * 2, w = b + seg * 3 + (i + 1) % seg * 2; this.i.push(o + 2, u, q + 2, u, w, q + 2, u, u + 1, w, u + 1, w + 1, w, u + 1, mid, w + 1); } else this.i.push(o + 2, mid, q + 2); }
    this.li = this.i.length; { const m = seg > 7 ? 2 : 1; for (let i = 0; i < seg; i += m) { const o = b + i * 3, q = b + (i + m) % seg * 3; this.j.push(o, o + 1, q, o + 1, q + 1, q, o + 1, mid, q + 1); } }
    return this; }
  // Curved brick: full height at the back, sweeping down in a quarter ellipse. dir as for slope.
  curve(x, y, z, w, h, d, color, kind = 0, dir = 0, low = .1, n = 9) {
    const C = rgb(color), odd = dir % 2, W = odd ? d : w, L = odd ? w : d, a = dir * Math.PI / 2, cs = Math.cos(a), sn = Math.sin(a), put = (p, m) => { this.p.push(x + p[0] * cs + p[2] * sn, y + p[1], z - p[0] * sn + p[2] * cs); this.n.push(m[0] * cs + m[2] * sn, m[1], -m[0] * sn + m[2] * cs); this.c.push(...C); this.k.push(kind); return this.count - 1; };
    const P = []; for (let i = 0; i <= n; i++) { const t = Math.sin(i / n * Math.PI / 2), f = low + (1 - low) * Math.sqrt(Math.max(0, 1 - t * t)); P.push([-L / 2 + t * L, -h / 2 + h * f, t, Math.sqrt(Math.max(0, 1 - t * t))]); }
    const b = Math.min(.02, W * .1); let pr; for (const [Z, Y, t, q] of P) { const l = Math.hypot(t / L, q / (h * (1 - low))) || 1, ny = q / (h * (1 - low)) / l, nz = t / L / l, r = [put([-W / 2 + b, Y, Z], [0, ny, nz]), put([W / 2 - b, Y, Z], [0, ny, nz]), put([-W / 2, Y - b, Z], [-1, 0, 0]), put([W / 2, Y - b, Z], [1, 0, 0]), put([-W / 2, -h / 2, Z], [-1, 0, 0]), put([W / 2, -h / 2, Z], [1, 0, 0])]; if (pr) this.i.push(pr[0], r[0], r[1], pr[0], r[1], pr[1], pr[2], r[2], pr[0], r[2], r[0], pr[0], pr[1], r[1], pr[3], r[1], r[3], pr[3], pr[4], r[4], pr[2], r[4], r[2], pr[2], pr[3], r[3], pr[5], r[3], r[5], pr[5]); pr = r; }
    const f = (Z, Y, m) => { const q = [put([-W / 2, -h / 2, Z], [0, 0, m]), put([W / 2, -h / 2, Z], [0, 0, m]), put([W / 2, Y, Z], [0, 0, m]), put([-W / 2, Y, Z], [0, 0, m])]; m > 0 ? this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]) : this.i.push(q[0], q[2], q[1], q[0], q[3], q[2]); }; f(L / 2, -h / 2 + h * low, 1); f(-L / 2, h / 2, -1); return this; }
  // Soft moulded box with properly round edges
  soft(x, y, z, w, h, d, r, color, kind = 0) { if (r < .055) return this.box(x, y, z, w, h, d, color, kind, r * .7); this.sync(); const C = rgb(color), H = [w / 2, h / 2, d / 2], E = [[-1, -1], [-1, -.5], [-1, 0], [1, 0], [1, .5], [1, 1]], m = 6; r = Math.min(r, ...H);
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const u = (a + 1) % 3, v = (a + 2) % 3, b = this.count; for (const [su, eu] of E) for (const [sv, ev] of E) { const e = [0, 0, 0], I = [0, 0, 0]; e[a] = s; e[u] = eu; e[v] = ev; const l = Math.hypot(...e); I[a] = s * (H[a] - r); I[u] = su * (H[u] - r); I[v] = sv * (H[v] - r); this.p.push(x + I[0] + e[0] / l * r, y + I[1] + e[1] / l * r, z + I[2] + e[2] / l * r); this.n.push(e[0] / l, e[1] / l, e[2] / l); this.c.push(...C); this.k.push(kind); }
      for (let i = 0; i < m - 1; i++) for (let j = 0; j < m - 1; j++) { const o = b + i * m + j; s > 0 ? this.i.push(o, o + m, o + m + 1, o, o + m + 1, o + 1) : this.i.push(o, o + m + 1, o + m, o, o + 1, o + m + 1); }
      { const o = b, e = b + (m - 1) * m, z = m - 1; s > 0 ? this.j.push(o, e, e + z, o, e + z, o + z) : this.j.push(o, e + z, e, o, o + z, e + z); } } this.li = this.i.length; return this; }
  // Flat rectangle facing up
  flat(x0, z0, x1, z1, y, color, kind) { const C = rgb(color), b = this.count;
    for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x1, z0]]) { this.p.push(x, y, z); this.n.push(0, 1, 0); this.c.push(...C); this.k.push(kind); }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); return this; }
  build(far) { this.sync(); const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); { const n = new Int8Array(this.count * 4), c = new Uint16Array(this.count * 4), k = new Uint8Array(this.count * 4); for (let i = 0, m = this.count; i < m; i++) { for (let q = 0; q < 3; q++) { n[i * 4 + q] = Math.round(this.n[i * 3 + q] * 127); c[i * 4 + q] = Math.round(clamp(this.c[i * 3 + q], 0, 1) * 65535); } k[i * 4] = this.k[i]; } const I = (a, s, o, z) => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a, 4), s, o, z); g.setAttribute('normal', I(n, 3, 0, true)); g.setAttribute('color', I(c, 3, 0, true)); g.setAttribute('aK', I(k, 1, 0, false)); }
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); if (far && this.i.length > 600 && this.j.length < this.i.length * .8) { g.hi = g.index; g.lo = this.count > 65535 ? new THREE.Uint32BufferAttribute(this.j, 1) : new THREE.Uint16BufferAttribute(this.j, 1); PLAINS.add(g); g.addEventListener('dispose', () => PLAINS.delete(g)); } return g; }
}

// One physically based material draws everything. Seams, studs, scratches and lamps are worked out per pixel from the kind.
export const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .26, metalness: 0 });
mat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, U);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
    attribute float aK; flat varying float vK; varying vec3 vWP, vWN, vLP, vRaw;`)
    .replace('#include <project_vertex>', `#include <project_vertex>
    { vec4 q = vec4(transformed, 1.); vec3 nn = objectNormal;
    #ifdef USE_INSTANCING
      q = instanceMatrix * q; nn = mat3(instanceMatrix) * nn;
    #endif
    vWP = (modelMatrix * q).xyz; vWN = mat3(modelMatrix) * nn; vK = aK; vLP = position; vRaw = color; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    flat varying float vK; varying vec3 vWP, vWN, vLP, vRaw; uniform float uTime, uNight, uHeat, uSig, uSig2, uSnow, uRef, uWet, uRain; uniform sampler2D tRef; uniform mat4 uRefM; uniform vec3 uDeep, uSunD, uSunL; uniform float uCloud; float gWet = 0.; vec3 gN = vec3(0., 1., 0.);
    float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`)
  .replace('#include <normal_fragment_maps>', `
    { int k = int(vK + .5); vec3 wn = normalize(vWN); vec3 an = abs(wn); vec3 dc = diffuseColor.rgb;
    vec2 lp = an.y > .6 ? vLP.xz : (an.x > .6 ? vLP.zy : vLP.xy);
    float dist = length(vViewPosition), nearF = 1. - smoothstep(12., 40., dist);
    float smudge = nearF > .01 ? vn(lp * 5.) * .6 + vn(lp * 17.) * .4 : .5;
    roughnessFactor = .2 + smudge * .16;
    // hairline scratches on close plastic
    if (nearF > .01) { float sc = vn(vec2(lp.x * 9. + lp.y * 60., lp.y * 7. - lp.x * 11.)); roughnessFactor += smoothstep(.72, .95, sc) * .16 * nearF; }
    if (k == 19) dc = vRaw;
    else if (k == 1) {
      bool sx = an.x > .5; float u = sx ? vWP.z : vWP.x, v = vWP.y; float row = floor(v / .48); float uu = u / 1.6 + .5 * mod(row, 2.);
      vec2 id = vec2(floor(uu) + (sx ? 71. : 0.), row), f = vec2(fract(uu), fract(v / .48)); vec2 e = min(f, 1. - f) * vec2(1.6, .48);
      float px = max(fwidth(u), fwidth(v)), fade = clamp(1.25 - px / .12, 0., 1.);
      vec2 s = vec2(f.x < .5 ? -1. : 1., f.y < .5 ? -1. : 1.) * smoothstep(vec2(.04 + px), vec2(0.), e) * fade;
      float r1 = h21(id), r2 = h21(id + 19.7); vec3 T = sx ? vec3(0, 0, 1) : vec3(1, 0, 0);
      wn = normalize(wn + T * (s.x * .8 + (r1 - .5) * .035) + vec3(0, 1, 0) * (s.y * .8 + (r2 - .5) * .03));
      float hk = h21(id + 3.3), pf = clamp(1.2 - px / .05, 0., 1.);
      if (hk > .9 && e.y > .05 && e.x > .06) { float gy = fract(v / .096); wn = normalize(wn + vec3(0, 1, 0) * (gy < .5 ? -1. : 1.) * smoothstep(.3, .5, abs(gy - .5)) * .7 * pf); dc *= 1. - .3 * smoothstep(.36, .5, abs(gy - .5)) * pf; }
      else if (hk < .07) { vec2 c = vec2((fract(uu * 4.) - .5) * .4, (f.y - .5) * .48); float r = length(c), rim = (1. - smoothstep(0., .03, abs(r - .12))) * pf; vec2 o = normalize(c + 1e-4); wn = normalize(wn + (T * o.x + vec3(0, 1, 0) * o.y) * rim * .9); dc *= 1. - .32 * smoothstep(.115, .13, r) * (1. - smoothstep(.13, .19, r)) * pf; }
      dc *= (.94 + r2 * .12) * mix(1., .42, smoothstep(.012 + px * .7, 0., min(e.x, e.y)) * fade);
    } else if (k == 2 || k == 21) {
      vec2 g = vWP.xz / .4, c = fract(g) - .5; float r = length(c) * .4, px = fwidth(vWP.x) + fwidth(vWP.z), fade = clamp(1.3 - px / .16, 0., 1.);
      if (k == 21) { // sand is mostly smooth tiles, a few showing their studs
        float run = floor(vWP.z / .8), wide = 2. + 2. * step(.5, h21(vec2(run, 4.))), u = vWP.x / .4 + h21(vec2(run, 9.)) * 7., id = floor(u / wide); vec2 t = vec2(fract(u / wide) * wide * .4, fract(vWP.z / .8) * .8), e = min(t, vec2(wide * .4, .8) - t); float hh = h21(vec2(id, run)), sm = min(e.x, e.y);
        fade *= step(.78, hh) * step(.5, wide / 4.) ; float f2 = clamp(1.3 - px / .2, 0., 1.); dc *= (.95 + .1 * h21(vec2(id, run) + 5.)) * mix(1., .66, smoothstep(.012 + px * .7, 0., sm) * f2); vec2 dn = vec2(t.x < wide * .2 ? -1. : 1., t.y < .4 ? -1. : 1.) * smoothstep(vec2(.03 + px), vec2(0.), e) * f2; wn = normalize(wn + vec3(dn.x, 0., dn.y) * .5 + vec3(hh - .5, 0., h21(vec2(run, id)) - .5) * .05); }
      float rim = (1. - smoothstep(0., .03 + px * .5, abs(r - .12))) * fade; vec2 o = normalize(c + 1e-4);
      wn = normalize(wn + vec3(o.x, 0, o.y) * (rim * .9 - (1. - smoothstep(0., .02 + px * .5, abs(r - .064))) * .45 * fade));
      float ao = smoothstep(.115, .13, r) * (1. - smoothstep(.13, .2, r)); dc *= 1. - .38 * ao * fade - (k == 2 ? .1 * (1. - fade) : 0.);
      if (k == 2) { vec2 pl = abs(fract(g / 16.) - .5) * 6.4; float sm = min(3.2 - pl.x, 3.2 - pl.y); dc *= mix(1., .55, smoothstep(.014 + px, 0., sm) * fade);
      dc *= .93 + .14 * h21(floor(g / 16.)); }
      if (k == 21) roughnessFactor += .2;
    } else if (k == 3 || k == 22) {
      float L = k == 3 ? 3.2 : 1.6; vec2 g = vWP.xz / L, f = fract(g), e = min(f, 1. - f) * L; float px = fwidth(vWP.x) + fwidth(vWP.z), fade = clamp(1.3 - px / .2, 0., 1.);
      vec2 s = vec2(f.x < .5 ? -1. : 1., f.y < .5 ? -1. : 1.) * smoothstep(vec2(.03 + px * .5), vec2(0.), e) * fade; float r1 = h21(floor(g)), r2 = h21(floor(g) + 7.);
      if (wn.y > .5) { wn = normalize(wn + vec3(s.x * .6 + (r1 - .5) * .014, 0., s.y * .6 + (r2 - .5) * .014)); dc *= mix(1., .5, smoothstep(.01 + px * .6, 0., min(e.x, e.y)) * fade); }
      if (wn.y > .5 && (vWP.y < 1.2 || k == 3)) { float w = vn(vWP.xz * .13 + 7.) * .62 + vn(vWP.xz * .55) * .38; gWet = mix(smoothstep(.3, .62, w), 1., uRain * .65) * uWet * (k == 3 ? 1. : .62);
        if(uRain>.02 && distance(cameraPosition,vWP)<24.) {
          vec2 tile=vWP.xz*1.6;
          float seed=h21(floor(tile)), age=fract(uTime*1.7+seed*23.);
          vec2 delta=fract(tile)-.25-.5*vec2(seed,fract(seed*73.));
          float ring=1.-smoothstep(.008,.035,abs(length(delta)-age*.24));
          float splash=ring*(1.-age)*uRain*step(.56,seed);
          wn=normalize(wn+vec3(delta.x,0.,delta.y)*splash*1.4);
          dc+=vec3(.14,.17,.2)*splash;
        } }
      dc *= .92 + .16 * r1; roughnessFactor = (k == 3 ? .5 : .36) + vn(vWP.xz * 1.3) * .2 + vn(vWP.xz * .21) * .1;
    } else if (k == 4) {
      // a room behind every pane: walls, floor, ceiling lamp, shelves or a sofa, found by following the eye's ray inside
      float seed = vRaw.r, on = step(.4, seed), lit = on * uNight; bool sx = an.x > .5; vec3 rd = normalize(vWP - cameraPosition), q = vWP; float sd = h21(vec2(floor(seed * 971.), 3.)), s2 = fract(seed * 57.3), s3 = fract(seed * 131.7);
      bool shop = q.y < 3.7; float fy = shop ? q.y - .2 : mod(q.y - 3.84, 3.36), H = shop ? 3.3 : 3.3, W = shop ? 5.2 : 3.6, D = shop ? 5. : 3.4; vec3 o = sx ? vec3(q.z, fy, 0.) : vec3(q.x, fy, 0.), r = sx ? vec3(rd.z, rd.y, abs(rd.x)) : vec3(rd.x, rd.y, abs(rd.z)); o.x = mod(o.x + (sx ? .9 : 2.2), W);
      o.y = clamp(o.y, .01, H - .01); vec3 t = vec3((r.x > 0. ? W - o.x : o.x) / max(abs(r.x), 1e-4), (r.y > 0. ? H - o.y : o.y) / max(abs(r.y), 1e-4), D / max(r.z, 1e-3)); float tm = min(t.x, min(t.y, t.z)); vec3 hp = o + r * tm; float dp = hp.z / D;
      vec3 wc = s2 < .2 ? vec3(.95, .55, .32) : s2 < .4 ? vec3(.9, .78, .55) : s2 < .6 ? vec3(.42, .7, .72) : s2 < .8 ? vec3(.86, .5, .6) : vec3(.62, .52, .85), rm = wc; float detail = clamp(1.4 - dist / 46., 0., 1.);
      if (tm == t.y) rm = r.y > 0. ? vec3(.95) * (.7 + 1.6 * smoothstep(.55, .2, length(vec2(hp.x - W * .5, hp.z - D * .5)))) : mix(vec3(.45, .28, .17), vec3(.55, .36, .22), step(.5, fract(hp.x * 1.3)));
      else if (tm == t.z) { if (shop || s3 > .55) { vec2 c = vec2(hp.x * 1.7, hp.y * 1.55), id = floor(c), f = fract(c); float it = step(.14, f.x) * step(f.x, .86) * step(.1, f.y) * step(f.y, .35 + .5 * h21(id + sd * 9.)); rm = mix(wc * .55, vec3(h21(id + 1.7), h21(id + 5.1), h21(id + 8.3)) * .9 + .15, it * detail); rm *= .55 + .45 * step(.07, f.y); } else { vec2 c = abs(vec2(hp.x - W * .5, hp.y - 1.75)); float pic = step(c.x, .62) * step(c.y, .42); rm = mix(rm, vec3(s3, .5, 1. - s3) * .9 + .1, pic * detail); rm = mix(rm, vec3(.2, .28, .45) + .3 * vec3(sd, .1, .3), step(hp.y, .85) * step(abs(hp.x - W * .5), 1.2)); } }
      { float zt = 1.5 / max(r.z, 1e-3); vec3 pp = o + r * zt; if (zt < tm && detail > .05) { if (shop) { float cn = step(pp.y, 1.02) * step(.7, pp.x) * step(pp.x, W - .9); rm = mix(rm, pp.y > .92 ? vec3(.95) : wc * .8 + .1, cn); float m = step(abs(pp.x - W * (.3 + .4 * sd)), .24) * step(pp.y, 1.75) * step(1.02, pp.y) * step(.35, s3); rm = mix(rm, pp.y > 1.42 ? vec3(.95, .7, .5) : vec3(s2, .35, 1. - s2), m); } else if (s3 < .3) { float m = step(abs(pp.x - W * (.3 + .4 * sd)), .26) * step(pp.y, 1.55); rm = mix(rm, pp.y > 1.2 ? vec3(.92, .68, .48) : vec3(s2, .4, .9 - s2 * .6), m); } } }
      float ao = (1. - .5 * dp) * (.65 + .35 * smoothstep(0., .5, min(hp.x, W - hp.x))), bl = (!shop && sd > .62) ? step(H - .5 - 1.4 * fract(sd * 7.), fy) : 0.; rm *= ao; rm = mix(rm, vec3(.93, .88, .78) * (.72 + .28 * step(.25, fract(fy * 9.))), bl);
      rm = clamp(rm, 0., 2.); dc = mix(vec3(.03, .06, .09), rm * .22, .75); if (!shop) dc = mix(dc, vec3(.045,.225,.26), .53*(1.-uNight)); roughnessFactor = .05; metalnessFactor = .28; wn = normalize(wn + (vec3(sd, s2, s3) - .5) * .035);
      vec3 warm = mix(vec3(1.35, .92, .55), vec3(.85, 1., 1.3), step(.84, seed)); totalEmissiveRadiance += rm * warm * (lit * (shop ? 1.5 : 1.15) + (shop ? .22 : .07) * (1. - uNight)) + vec3(.02, .03, .06) * uNight * (1. - on);
    } else if (k == 5) { metalnessFactor = 1.; roughnessFactor = .12 + smudge * .1; float mx = max(dc.r, max(dc.g, dc.b)); dc = dc / max(mx, .02) * max(mx, .5); }
    else if (k == 6) { totalEmissiveRadiance += vec3(1., .93, .78) * (.25 + 5. * uNight); roughnessFactor = .08; }
    else if (k == 7) { totalEmissiveRadiance += vec3(1., .03, .02) * (.12 + 1.8 * uNight); roughnessFactor = .08; }
    else if (k == 8) { roughnessFactor = .78 + smudge * .15; }
    else if (k == 9) { totalEmissiveRadiance += dc * (.2 + 3.4 * uNight); }
    else if (k == 10 || k == 11) { float on = step(.5, fract(uTime * 2.4 + (k == 10 ? 0. : .5))) * uHeat; totalEmissiveRadiance += dc * (.1 + 7. * on); roughnessFactor = .08; }
    else if (k >= 12 && k <= 17) { totalEmissiveRadiance += dc * (abs(uSig - float(k)) < .5 || abs(uSig2 - float(k)) < .5 ? 3.2 : .02); }
    else if (k == 18) { 
      vec2 p = vWP.xz; float t = uTime; vec2 g = vec2(vn(p * .35 + t * .5) + .5 * vn(p * 1.1 - t * .8), vn(p * .35 + 40. - t * .45) + .5 * vn(p * 1.1 + 20. + t * .7)) - .75;
      wn = normalize(vec3(g.x * .22 * (1. - smoothstep(60., 400., dist) * .7), 1., g.y * .22 * (1. - smoothstep(60., 400., dist) * .7))); roughnessFactor = .07 + smoothstep(40., 300., dist) * .14; metalnessFactor = .1; dc *= .85 + .3 * vn(p * .06);
    } else if (k == 24) { bool sx = an.x > .5; if (wn.y < .5) { float u = (sx ? vWP.z : vWP.x) / 2.7, v = (vWP.y - .4) / 3.36; vec2 f = vec2(fract(u), fract(v)), id = floor(vec2(u, v)); float w = step(.2, f.x) * step(f.x, .8) * step(.2, f.y) * step(f.y, .78), sd = h21(id + (sx ? 31. : 0.)); dc = mix(dc, mix(vec3(.05, .08, .1), vec3(.14, .2, .24), sd), w); roughnessFactor = mix(roughnessFactor, .1, w); totalEmissiveRadiance += w * step(.52, sd) * uNight * vec3(1.3, .75, .35) * .7; } else dc *= .85;
    } else if (k == 23) { totalEmissiveRadiance += dc * 1.9;
    } else if (k == 20) { roughnessFactor = .04; metalnessFactor = .5; dc = mix(dc, vec3(.06, .09, .11), .6); }
    #ifdef SNOW
      float up = smoothstep(.45, .85, normalize(vWN).y); { float wm = min(length((vWP.xz - vec2(-900., 640.)) / vec2(450., 410.)), length((vWP.xz - vec2(1460., 90.)) / vec2(410., 430.))); float cold = smoothstep(.98, 1.12, wm) * max(smoothstep(213., 208., vWP.z), step(345., abs(vWP.x))); float cityHeat = 1. - smoothstep(0., 12., max(abs(vWP.x)-348.,abs(vWP.z+94.)-370.));
      float coastHeat = 1. - smoothstep(0., 12., max(abs(vWP.x+870.)-650.,abs(vWP.z+1018.)-340.));
      up *= cold * (1. - max(cityHeat,coastHeat)); } if (up > .01 && k != 18 && k != 4 && k != 20 && k != 23 && k != 9 && !(k >= 6 && k <= 17 && k != 8)) { float sn = vn(vWP.xz * .31) * .5 + vn(vWP.xz * 1.3) * .3 + vn(vWP.xz * 5.1) * .2, amt = uSnow * (k == 3 ? .36 : k == 22 ? .47 : k == 21 ? .52 : k == 8 ? .5 : .84) * (vWP.y < -1. ? .55 : 1.); float cv = smoothstep(1. - amt - .12, 1. - amt + .16, sn) * up; if (k == 3 || k == 22) cv *= .8; vec3 sc = mix(vec3(.62, .7, .82), vec3(.83, .87, .93), sn); dc = mix(dc, sc, cv * .95); roughnessFactor = mix(roughnessFactor, .62, cv); metalnessFactor *= 1. - cv; gWet *= 1. - cv; dc += step(.9965, h21(floor(vWP.xz * 26.))) * cv * .5 * nearF; }
    #endif
    gN = wn; dc *= 1. - gWet * .38; diffuseColor.rgb = dc; normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`)
  .replace('#include <opaque_fragment>', `
    { int k = int(vK + .5); if (uRef > .5 && (k == 18 || gWet > .02)) { // the mirrored city: crisp on water, smeared on wet tarmac
      vec4 q = uRefM * vec4(vWP, 1.); vec2 uv = q.xy / q.w; float d = length(vViewPosition); vec3 V = normalize(cameraPosition - vWP), r = vec3(0.);
      if (k == 18) { vec2 o = gN.xz * vec2(.05, .16) * clamp(26. / d, .18, 1.); for (int i = 0; i < 3; i++) r += textureLod(tRef, clamp(uv + o * (.55 + float(i) * .45), .002, .998), 1.4).rgb; r /= 3.;
        float F = .06 + .94 * pow(1. - clamp(dot(V, normalize(vec3(gN.x * .5, 1., gN.z * .5))), 0., 1.), 4.2); vec3 L = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; outgoingLight = mix(uDeep * (.25 + dot(L, vec3(.8))), r, clamp(F, 0., .93)) + reflectedLight.directSpecular * .8; }
      else { float j = h21(gl_FragCoord.xy) - .5; vec2 o = (gN.xz - vec2(0.)) * .05; for (int i = 0; i < 4; i++) r += textureLod(tRef, clamp(uv + o + vec2(0., (float(i) - 1.5 + j) * .02), .002, .998), 2.2).rgb; r /= 4.; float F = .13 + .87 * pow(1. - clamp(V.y, 0., 1.), 4.); outgoingLight = mix(outgoingLight, r * 1.05, clamp(F * gWet * 1.15, 0., .8)); } } }
    { int k = int(vK + .5); vec3 V = normalize(cameraPosition - vWP); float nv = clamp(dot(gN, V), 0., 1.), back = clamp(dot(-V, uSunD) * .6 + .4, 0., 1.); if (k != 18 && k != 23) outgoingLight += uSunL * (diffuseColor.rgb * .8 + .08) * pow(1. - nv, 3.) * back * back * .34;
      if (uCloud > .01) { float cs = smoothstep(.42, .72, vn(vWP.xz * .0075 + uTime * vec2(.016, .009)) * .75 + vn(vWP.xz * .021 + uTime * .02) * .25); outgoingLight -= (reflectedLight.directDiffuse + reflectedLight.directSpecular) * cs * uCloud; } }
    #include <opaque_fragment>
    { int k = int(vK + .5); gl_FragColor.a = (k == 18 || k == 23 || gWet > .05) ? 1. : 1. - .9 * smoothstep(.5, .14, roughnessFactor); }`);
};

export const snowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .26, metalness: 0 }); snowMat.defines = { ...snowMat.defines, SNOW: 1 }; snowMat.onBeforeCompile = mat.onBeforeCompile;

export const tmp = { m: new THREE.Matrix4(), m2: new THREE.Matrix4(), m3: new THREE.Matrix4(), v: new THREE.Vector3(), v2: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(), c: new THREE.Color(), one: new THREE.Vector3(1, 1, 1) };

// ---------- Sky, sun and the reflection environment ----------
const skyU = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uGr: { value: new THREE.Color() }, uT: U.uTime, uN: U.uNight };
const skyMat = env => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { ...skyU, uEnv: { value: env ? 1 : 0 } },
  vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 d; uniform vec3 uSun, uTop, uHor, uSunC, uGr; uniform float uT, uN, uEnv;
    float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float fb(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * n(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
    float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y), mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
    float cum(vec3 v){ vec3 p = vec3(normalize(v.xz + 1e-4) * 3.4, v.y * 8.) + vec3(uT * .006, 0., 0.); float a = .52, s = 0.; for (int i = 0; i < 6; i++){ float q = n3(p); s += a * (i == 0 ? q : 1. - abs(q * 2. - 1.)); p = p * 2.1 + 3.7; a *= .47; } float bank = n3(vec3(normalize(v.xz + 1e-4) * 1.5, 4.)); return s + bank * .55 - .3 - v.y * 1.25; }
    void main(){ vec3 v = normalize(d); float y = max(v.y, 0.); float sd = max(dot(v, uSun), 0.);
      vec3 c = mix(uHor, uTop, pow(smoothstep(0., .75, y), .62)); c += uSunC * (pow(sd, 6.) * .13 + pow(sd, 60.) * .3);
      if (v.y > .25) { vec2 p = v.xz / (v.y + .12) * 1.1 + uT * .004; float q = fb(p); float m = smoothstep(.5, .8, q) * smoothstep(.25, .5, v.y);
        float li = (1. - smoothstep(-.25, .2, fb(p + uSun.xz * .16) - q)); c = mix(c, mix(uHor * .8, uHor * .55 + uSunC * .34, li) + .06 * (1. - uN), m * .85); }
      if (v.y > -.01 && v.y < .62) { float q = cum(v), m = smoothstep(.4, .46, q) * smoothstep(-.005, .03, v.y); if (m > .001) { vec3 L = normalize(v + uSun * .085 + vec3(0., .035, 0.)); float li = clamp((q - cum(L)) * 4.2 + .4, 0., 1.); vec3 sh = mix(uTop, uHor, .5) * vec3(.94, .86, .98), hi = uHor * .5 + uSunC * (.42 + .5 * pow(sd, 5.)); c = mix(c, mix(sh, hi, li), m * (.9 - .45 * uN)); } }
      if (uEnv < .5) { c += uSunC * smoothstep(.99955, .9998, sd) * 14. * (1. - uN); vec2 sp = v.xz / (v.y + .35) * 62., si = floor(sp); float sh = h(si), sd2 = length(fract(sp) - .5 - (vec2(h(si + 3.), h(si + 7.)) - .5) * .7); c += step(.955, sh) * smoothstep(.085, .02, sd2) * uN * smoothstep(.02, .2, v.y) * (.5 + 1.6 * fract(sh * 91.)) * mix(vec3(1., .9, .75), vec3(.75, .87, 1.), fract(sh * 37.)); }
      if (v.y < 0.) c = mix(uHor, uGr, uEnv > .5 ? smoothstep(0., -.12, v.y) : 0.);
      if (uEnv > .5) c = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * vec3(1.04, 1., .95), .16); gl_FragColor = vec4(c, 1.); }` });

// Miniature-photo focus. Blurs into its own picture first so the depth it reads is never the one being written
class Focus extends Pass { constructor(W, H, src) { super(); this.src = src; const V = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }'; this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false }); this.u = { tC: { value: null }, tD: { value: null }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, nf: { value: new THREE.Vector2(.1, 1000) }, at: { value: 4 }, amt: { value: 0 } };
    this.a = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: V, fragmentShader: `varying vec2 u; uniform sampler2D tC, tD; uniform vec2 px, nf; uniform float at, amt; float Z(vec2 p){ float d = texture2D(tD, p).x * 2. - 1.; return 2. * nf.x * nf.y / (nf.y + nf.x - d * (nf.y - nf.x)); } float R(float z){ return clamp((abs(z - at) - at * .1) / z * 1.5, 0., 1.) * amt; }
      void main(){ float z = Z(u), r = R(z); vec3 s = texture2D(tC, u).rgb; float w = 1., m = .0165; vec2 k = vec2(px.x / px.y, 1.); float j = fract(sin(dot(u, vec2(12.99, 78.23))) * 43758.5) * 6.28; for (int i = 0; i < 40; i++) { float q = sqrt((float(i) + .5) / 40.), a = float(i) * 2.39996 + j; vec2 p = u + vec2(cos(a), sin(a)) * k * q * m * amt; float zz = Z(p), rr = R(zz); float g = smoothstep(q * amt - .06, q * amt + .02, zz > z + at * .06 ? min(rr, r) : rr); vec3 t = min(texture2D(tC, p).rgb, vec3(9.)); g *= 1. + dot(t, vec3(.33)) * .35; s += t * g; w += g; } gl_FragColor = vec4(s / w, 1.); }` })); this.b = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: this.rt.texture } }, vertexShader: V, fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, u); }' })); }
  setSize(w, h) { this.rt.setSize(w, h); this.u.px.value.set(1 / w, 1 / h); } dispose() { this.rt.dispose(); this.a.material.dispose(); this.b.material.dispose(); this.a.dispose(); this.b.dispose(); }
  render(r, w, rd) { this.u.tC.value = rd.texture; this.u.tD.value = this.src.depthTexture; r.setRenderTarget(this.rt); this.a.render(r); r.setRenderTarget(this.renderToScreen ? null : w); this.b.render(r); } }
export class World {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.autoUpdate = false; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.12; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0xffffff, .00165);
    this.camera = new THREE.PerspectiveCamera(58, 1, .25, 2200);
    const dome = this.dome = new THREE.Mesh(new THREE.SphereGeometry(1900, 32, 20), skyMat(false)); dome.renderOrder = -10; dome.frustumCulled = false; dome.userData.noAO = true; this.scene.add(dome);
    this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), skyMat(true)));
    this.pm = new THREE.PMREMGenerator(r);
    const s = this.sun = new THREE.DirectionalLight(0xffffff, 3); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -.00025; s.shadow.normalBias = .035; s.shadow.radius = 2.2;
    const c = s.shadow.camera; c.left = c.bottom = -62; c.right = c.top = 62; c.near = 1; c.far = 330; this.scene.add(s, s.target); s.layers.enable(1); dome.layers.enable(1);
    this.lamps = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffc98a, 0, 26, 1.7); this.scene.add(l); return l; });
    this.lamps.forEach(l => l.layers.enable(1)); this.beam = new THREE.SpotLight(0xfff1d6, 0, 60, .5, .6, 1.3); this.scene.add(this.beam, this.beam.target);
    this.makeMoon(); this.makeSnow(); this.makeRain(); this.warm = true; this.hour = 14.8; this.envT = 0; this.quality = -1; this.setTime(this.hour, true); this.setQuality(matchMedia('(pointer: coarse)').matches ? 1 : 2);
  }
  setTime(h, force) {
    this.hour = (h + 24) % 24; const a = (Math.round(this.hour * 16) / 16 - 6) / 12 * Math.PI, el = Math.sin(a), day = clamp(el * 3.2 + .15, 0, 1), night = clamp(.25 - el * 2.6, 0, 1), dusk = clamp(1.18 - Math.abs(el - .1) * 1.75, 0, 1);
    const az = a * .8 + .5; const sun = new THREE.Vector3(Math.cos(az) * .8, Math.max(el, -.3) * .95 + .02, Math.sin(az) * .55 + .28).normalize();
    this.isNight = el < .02; if (this.isNight) sun.set(-.52, .62, .5).normalize(); this.sunDir = sun; skyU.uSun.value.copy(sun);
    const mix3 = (n, d, k) => new THREE.Color(n).lerp(new THREE.Color(d), day).lerp(new THREE.Color(k), dusk * Math.min(1, day * 1.4) * .92);
    skyU.uTop.value.copy(mix3('#10204f', '#1f74d6', '#2f6fc6')); skyU.uHor.value.copy(mix3('#3b4b86', '#a9d3ee', '#ffb3a0'));
    const rain=this.rain;
    skyU.uTop.value.lerp(new THREE.Color(this.isNight?'#10162b':'#536985'),rain*.95);
    skyU.uHor.value.lerp(new THREE.Color(this.isNight?'#30394f':'#a3b5c5'),rain*.94);
    this.scene.fog.density=.00165+rain*.0045;
    const sc = this.isNight ? new THREE.Color('#8fb0ff') : new THREE.Color('#ffefd2').lerp(new THREE.Color('#ffa662'), dusk * .8);
    skyU.uSunC.value.copy(sc).multiplyScalar((this.isNight ? .25 : 1.4)*(1-rain*.92)); skyU.uGr.value.copy(skyU.uHor.value).multiply(new THREE.Color(.5, .46, .4));
    this.sun.color.copy(sc); this.sun.intensity = this.isNight ? 1.5 * clamp(night * 1.4, 0, 1) : 5. * clamp(el * 7, 0, 1); this.sun.intensity *= 1-.74*rain; U.uNight.value = night; { const on = night > .02; if (this.lampsOn !== on) { this.lampsOn = on; this.lamps.forEach(l => l.visible = on); this.beam.visible = on; } }
    this.scene.fog.color.copy(skyU.uHor.value).lerp(skyU.uTop.value, .3); this.scene.environmentIntensity = lerp(.98, 1.95, night); this.air = lerp(lerp(.26, 1, dusk), .7, night); U.uSunD.value.copy(sun); U.uSunL.value.copy(sc).multiplyScalar(this.sun.intensity * .5); U.uCloud.value = .42 * day * (1 - night) * (1 - dusk * .6); U.uDeep.value.set('#0a5a7a').lerp(new THREE.Color('#1b3a66'), dusk).lerp(new THREE.Color('#0a1d3f'), night); if (this.lens) { const L = this.lens.uniforms; L.dusk.value = dusk * day * (1-rain); L.night.value = night; }
    if (force) { const old = this.envRT; this.envRT = this.pm.fromScene(this.envScene, .02); this.scene.environment = this.envRT.texture; if (this.onEnv) this.onEnv(this.envRT.texture); if (old) old.dispose(); }
  }
  makeMoon() { // a full moon built out of plates, studs towards us
    const g = new Geo(), R = 13, cr = [[-4, 5, 3.4], [5, 2, 2.6], [-1, -5, 3.8], [6, -6, 2.2], [-8, -2, 2], [2, 9, 2]]; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const r = Math.hypot(i, j); if (r > R + .2) continue; const z = Math.round(Math.sqrt(Math.max(0, R * R - r * r)) * .8); let d = 0; for (const [a, b, q] of cr) { const e = Math.hypot(i - a, j - b); if (e < q) d = Math.max(d, 1 - e / q * .5); } const n = ((i * 73 + j * 151) % 7 + 7) % 7 / 7, li = clamp(.66 + (z / R) * .42 - d * .3 + n * .06 + (i + j) * .008, .3, 1.15), c = [li * .97, li * .95, li * .86]; g.box(i, j, z - d * .8, .98, .98, 2, c, 0, .07); const c2 = c.map(v => Math.min(1.2, v * 1.13)); g.cyl(i, j, z - d * .8 + 1, .3, .26, 12, c2, 0, 'z'); g.cyl(i + .05, j - .06, z - d * .8 + .995, .36, .012, 12, c.map(v => v * .72), 0, 'z'); }
    const geo = g.build(); this.moon = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true })); this.moon.scale.setScalar(7.6); this.moon.frustumCulled = false; this.moon.userData.noAO = true; this.moon.renderOrder = -5; this.scene.add(this.moon); this.moon.layers.enable(1); const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), q = x.createRadialGradient(64, 64, 10, 64, 64, 64); q.addColorStop(0, 'rgba(255,240,205,.75)'); q.addColorStop(.42, 'rgba(200,215,255,.28)'); q.addColorStop(1, 'rgba(160,190,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); this.halo.scale.setScalar(500); this.halo.userData.noAO = true; this.halo.renderOrder = -6; this.scene.add(this.halo); this.halo.layers.enable(1); }
  makeRain() {
    this.weatherMode='auto';
    this.rain=0; this.shower=false; this.showerTime=45;
    // Paired vertices share one seed. Both ends wrap together at the camera boundary.
    const count=5200, coords=new Float32Array(count*6);
    const random=seeded(7821);
    for(let i=0;i<count;i++){
      const x=random()*36,y=random()*22,z=random()*36;
      coords.set([x,y,z,x,y,z],6*i);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(coords,3));
    const material=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{clock:U.uTime,strength:U.uRain,night:U.uNight},
      vertexShader:`
        uniform float clock, strength, night;
        varying float opacity;
        void main(){
          float tip=mod(float(gl_VertexID),2.);
          float s=fract(position.x*.73+position.z*.57);
          vec3 box=vec3(36.,22.,36.);
          vec3 velocity=vec3(2.6+sin(clock*.65)*1.3,-16.-s*9.,1.2);
          vec3 drop=mod(position+velocity*clock-cameraPosition,box)-box*.5;
          vec4 v=viewMatrix*vec4(cameraPosition+drop-velocity*(tip-.5)*.022,1.);
          gl_Position=projectionMatrix*v;
          opacity=strength*(.19+.29*s)*(1.-tip*.86)*smoothstep(.65,2.2,-v.z)*(1.-smoothstep(11.,18.,length(drop)))*(1.-night*.35);
        }`,
      fragmentShader:`
        varying float opacity;
        void main(){gl_FragColor=vec4(.76,.88,1.,opacity);}`
    });
    const streaks=this.streaks=new THREE.LineSegments(geometry,material);
    streaks.visible=false; streaks.frustumCulled=false; streaks.userData.noAO=true;
    streaks.renderOrder=6; this.scene.add(streaks);
  }
  updateRain(dt){
    if(this.weatherMode==='auto' && (this.showerTime-=dt)<=0){
      this.shower=!this.shower;
      this.showerTime=this.shower?40+Math.random()*30:90+Math.random()*90;
    }
    const automatic=this.weatherMode==='auto';
    const on=automatic ? this.warm && this.shower : this.weatherMode==='rain';
    const intensity=on?1:0;
    this.rain+=(intensity-this.rain)*(1-Math.exp(-dt*(automatic?.6:2.8)));
    U.uRain.value=this.rain;
    U.uWet.value+=(.44+.56*this.rain-U.uWet.value)*(1-Math.exp(-dt*(on?1.4:.12)));
    this.streaks.visible=this.rain>.015;
    this.streaks.geometry.setDrawRange(0,[4400,7600,10400][this.quality]||4400);
  }
  makeSnow() { // falling 1 x 1 plates that wrap around the camera
    const n = 5200, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = Math.random() * 70; p[i * 3 + 1] = Math.random() * 34; p[i * 3 + 2] = Math.random() * 70; s[i] = Math.random(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('sd', new THREE.BufferAttribute(s, 1)); this.snowU = { t: U.uTime, cam: { value: new THREE.Vector3() }, amt: { value: 0 }, px: { value: 700 }, day: { value: 1 } }; const m = this.flakes = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.snowU, vertexShader: 'attribute float sd; uniform float t, px; uniform vec3 cam; varying float a, s; void main(){ vec3 b = vec3(70., 34., 70.), q = position + vec3(sin(t * .6 + sd * 40.) * .8 + t * 1.3, -t * (1.7 + sd * 1.5), cos(t * .5 + sd * 23.) * .8 + t * .5); q = mod(q - cam, b) - b * .5 + cam; vec4 v = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * v; s = sd; float d = -v.z; gl_PointSize = clamp(px * (.045 + sd * .05) / d, 1.5, 26.); a = smoothstep(.8, 3., d) * (1. - smoothstep(26., 35., d)); }', fragmentShader: 'uniform float amt, day, t; varying float a, s; void main(){ if (s > amt) discard; float r = s * 50. + t * (s - .5) * 3.; vec2 c = gl_PointCoord - .5; c = mat2(cos(r), -sin(r), sin(r), cos(r)) * c; float q = max(abs(c.x), abs(c.y)); if (q > .36) discard; float st = smoothstep(.2, .16, length(c)); gl_FragColor = vec4(vec3(.8 + .2 * st + .1 * step(q, .3)) * mix(vec3(.62, .7, .9), vec3(1.), day), a * .95); }' })); m.frustumCulled = false; m.userData.noAO = true; m.renderOrder = 6; this.scene.add(m); this.fall = 1; this.fallT = 100; this.cover = .8; }
  weather(dt) { this.updateRain(dt); if ((this.fallT -= dt) < 0) { this.fall = this.fall ? 0 : 1; this.fallT = this.fall ? 90 + Math.random() * 70 : 60 + Math.random() * 60; if (this.onSnow) this.onSnow(this.fall); } this.cover = clamp(this.cover + (this.fall ? .0045 : -.0032) * dt, .5, .97); U.uSnow.value = this.cover; const u = this.snowU; u.amt.value += ((this.warm || this.weatherMode!=='auto' ? 0 : this.fall) - u.amt.value) * Math.min(1, dt * .35); u.cam.value.copy(this.camera.position); u.px.value = this.h * this.ratio(); u.day.value = 1 - U.uNight.value * .75; this.flakes.visible = u.amt.value > .02; const n = U.uNight.value, d = this.moonDir ||= new THREE.Vector3(-.52, .5, .5).normalize(), M = this.moon; M.visible = this.halo.visible = n > .03; if (M.visible) { M.position.copy(this.camera.position).addScaledVector(d, 1000); M.lookAt(this.camera.position); M.material.opacity = Math.min(1, n * 1.3); this.halo.position.copy(this.camera.position).addScaledVector(d, 1040); this.halo.material.opacity = n * .8; } }
  tick(dt, rate) { this.weather(dt); U.uTime.value += dt; const f = Math.abs(((this.hour - (this.envH ?? -9) + 36) % 24) - 12) > (this.busy ? .8 : .3) || this.envH === undefined; if (f) this.envH = this.hour; this.setTime(this.hour + dt * rate * ((this.hour > 16 && this.hour < 18.4) || (this.hour > 5.6 && this.hour < 8) ? .42 : 1), f); }
  follow(x, y, z) { // snap the shadow box to its own texels so edges do not crawl
    const t = 124 / this.sun.shadow.mapSize.x, L = this.sunDir, r = tmp.v.set(0, 1, 0).cross(L).normalize(), u = tmp.v2.copy(L).cross(r);
    const a = Math.round((x * r.x + y * r.y + z * r.z) / t) * t, b = Math.round((x * u.x + y * u.y + z * u.z) / t) * t, c = x * L.x + y * L.y + z * L.z;
    const T = this.sun.target.position.set(r.x * a + u.x * b + L.x * c, r.y * a + u.y * b + L.y * c, r.z * a + u.z * b + L.z * c); this.sun.position.copy(T).addScaledVector(L, 170); this.dome.position.copy(this.camera.position);
  }
  // Everything the game can show is compiled and drawn once behind the loading screen, day and night, so nothing stalls later
  *prime(step) { this.priming = true; const r = this.renderer, q0 = this.quality, h0 = this.hour, s0 = this.scale; this.scale = .3; for (const q of [q0]) { this.setQuality(q); this.fit(); for (const h of [12, 21]) { this.setTime(h, true); step(); this.mn = 0; this.mirror(new THREE.Matrix4(), 0, 5, 0, .3); this.mirror(new THREE.Matrix4(), 0, 5, 0, .3); r.setRenderTarget(this.ms); const back = []; this.scene.traverse(o => { if (o.material && (o.frustumCulled || !o.visible) && o.material !== this.lastM) { const k = o.material.uuid + (o.isInstancedMesh ? 1 : 0) + (o.receiveShadow ? 1 : 0) + (o.castShadow ? 1 : 0); if ((this.pk ||= new Set()).has(k + h + q)) return; this.pk.add(k + h + q); back.push([o, o.frustumCulled, o.visible]); o.frustumCulled = false; o.visible = true; } }); r.compile(this.scene, this.camera); r.setRenderTarget(null); this.render(); for (const [o, f, v] of back) { o.frustumCulled = f; o.visible = v; } this.mirror(null); yield; } } this.priming = false; this.scale = s0; this.setTime(h0, true); this.fit(); }
  // The world is drawn at ratio(), then smoothed and enlarged to the screen's own sharpness, outRatio(), in one last pass
  ratio() { return Math.max(.3, Math.min(window.devicePixelRatio || 1, [1.3, 1.5, 1.75][this.quality]) * this.scale); }
  outRatio() { return Math.min(window.devicePixelRatio || 1, 2); }
  setScale(s) { if (s === this.scale) return; this.scale = s; this.fit(); }
  fit() { const r = this.renderer; r.setPixelRatio(this.outRatio()); r.setSize(this.w, this.h, false); const pr = this.ratio(), W = Math.max(1, Math.floor(this.w * pr)), H = Math.max(1, Math.floor(this.h * pr)); this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix(); this.comp.setSize(W, H); this.lens.uniforms.px.value.set(1 / W, 1 / H); this.soft.uniforms.px.value.set(1 / W, 1 / H); this.sharp.uniforms.px.value.set(1 / W, 1 / H); }
  setQuality(q) { // 0 fast, 1 balanced, 2 best
    if (q === this.quality) return; this.quality = q; const r = this.renderer, sz = [1024, 1536, 2048][q];
    if (this.sun.shadow.mapSize.x !== sz) { this.sun.shadow.mapSize.set(sz, sz); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    this.scale ||= 1; r.setPixelRatio(this.outRatio()); this.resize(true);
  }
  resize(force) {
    const w = innerWidth, h = innerHeight; if (!force && w === this.w && h === this.h) return; this.w = w; this.h = h; if (!w || !h) return; if (!force && this.comp) return this.fit();
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const oc = this.comp, op = this.passes; if (oc) setTimeout(() => { oc.dispose(); op.forEach(p => p.dispose && p.dispose()); }, 400);
    const pr = this.ratio(), W = Math.max(1, Math.floor(w * pr)), H = Math.max(1, Math.floor(h * pr)), q = this.quality;
    // Only the first drawing of the world is multisampled. Everything after it works on plain, cheaper pictures
    const ms = this.ms = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(W, H) }), rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false }), C = this.comp = new EffectComposer(this.renderer, rt);
    C.swapBuffers = () => { const w = C.writeBuffer; C.writeBuffer = w === C.renderTarget1 ? C.renderTarget2 : C.renderTarget1; C.readBuffer = w; }; { const s = C.setSize.bind(C), x = C.dispose.bind(C); C.setSize = (a, b) => { s(a, b); ms.setSize(a, b); }; C.dispose = () => { x(); ms.dispose(); ms.depthTexture.dispose(); }; }
    C.setPixelRatio(1); C.setSize(W, H);
    this.rp = new RenderPass(this.scene, this.camera); { const go = this.rp.render.bind(this.rp); this.rp.render = (r, w, rd, a, b) => { go(r, ms, ms, a, b); C.readBuffer = ms; C.writeBuffer = C.renderTarget1; }; } C.addPass(this.rp); this.passes = [this.rp];
    if (q) { const g = this.ao = new GTAOPass(this.scene, this.camera, W, H); g.output = GTAOPass.OUTPUT.Default; g.blendIntensity = .95;
      g.updateGtaoMaterial({ radius: .55, distanceExponent: 1.5, thickness: 1, scale: 1.25, samples: q > 1 ? 12 : 8, distanceFallOff: 1, screenSpaceRadius: false }); g.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
      { g._renderGBuffer = false; for (const m of [g.gtaoMaterial, g.pdMaterial]) { m.defines.NORMAL_VECTOR_TYPE = 0; m.uniforms.tNormal.value = null; m.needsUpdate = true; } const gr = g.render.bind(g); g.render = (r, w, rd, a, b) => { g.gtaoMaterial.uniforms.tDepth.value = g.pdMaterial.uniforms.tDepth.value = ms.depthTexture; gr(r, w, rd, a, b); }; } const ss = g.setSize.bind(g); g.setSize = (w, h) => ss(Math.ceil(w / 2), Math.ceil(h / 2)); const o = g.overrideVisibility.bind(g); g.overrideVisibility = () => { o(); g.scene.traverse(m => { if (m.userData.noAO) m.visible = false; }); }; C.addPass(g); this.passes.push(g); } else this.ao = null;
    this.light = null; if (q) { const l = this.light = new Light(W, H, q > 1, ms); C.addPass(l); this.passes.push(l); }
    { const f = this.dof = new Focus(W, H, ms); f.enabled = false; C.addPass(f); this.passes.push(f); }
    if (q) { const b = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .4, .68, 1.); C.addPass(b); this.passes.push(b); }
    const o = new OutputPass(); C.addPass(o); this.passes.push(o);
    this.lens = new ShaderPass({ uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, amt: { value: q ? 1 : 0 }, hurt: { value: 0 }, rush: { value: 0 }, time: { value: 0 }, dusk: { value: 0 }, night: { value: 0 }, sunP: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() } }, vertexShader: `varying vec2 u; varying float seen; uniform sampler2D tDiffuse; uniform vec3 sunP; uniform vec2 px; void main(){ u = uv; seen = 0.; if (sunP.z > .01 && min(min(sunP.x, sunP.y), min(1. - sunP.x, 1. - sunP.y)) > 0.) for (int i = 0; i < 9; i++) { vec2 o = vec2(float(i % 3) - 1., float(i / 3) - 1.) * px * 5.; seen += smoothstep(.9, 1., dot(textureLod(tDiffuse, sunP.xy + o, 0.).rgb, vec3(.4, .45, .15))) / 9.; } seen *= sunP.z; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `varying vec2 u; varying float seen; uniform sampler2D tDiffuse; uniform vec2 px; uniform float amt, hurt, rush, time, dusk, night; uniform vec3 sunP, sunC; void main(){ vec4 c = texture2D(tDiffuse, u); float e = pow(abs(u.y - .47) * 1.9, 3.6) * amt * .34;
        if (e > .05) { vec3 s = c.rgb; float w = 1.; for (int i = 0; i < 9; i++){ float a = float(i) * 2.4, r = sqrt(float(i) + .5) * e * 1.7 * (1. / px.y / 900.); s += texture2D(tDiffuse, u + vec2(cos(a), sin(a)) * r * px).rgb; w += 1.; } c.rgb = s / w; }
        vec2 q = u - .5; float v = dot(q, q); if (amt > .5) { float k = (.003 + rush * .03) * smoothstep(.03, .4, v); if (rush > .02) { vec3 s = c.rgb; for (int i = 1; i < 9; i++) s += texture2D(tDiffuse, u - q * k * float(i) * .55).rgb; c.rgb = mix(c.rgb, s / 9., smoothstep(.02, .12, v)); } vec2 o = q * v * .007; c.r = mix(c.r, texture2D(tDiffuse, u - q * k * 1.5 + o).r, .6 * smoothstep(.05, .3, v)); c.b = mix(c.b, texture2D(tDiffuse, u - q * k * 1.5 - o).b, .6 * smoothstep(.05, .3, v)); } if (seen > .004 && amt > .5) { vec2 as = vec2(px.y / px.x, 1.), p = (u - sunP.xy) * as; vec3 f = sunC * exp(-abs(p.y) * 190.) * exp(-abs(p.x) * 2.6) * .22 + sunC * .035 / (.06 + dot(p, p) * 14.); vec2 ax = (vec2(.5) - sunP.xy) * as; for (int i = 0; i < 4; i++) { float fi = float(i), t = .55 + fi * .47, R = .035 + .03 * mod(fi * 2., 3.), l = length(p - ax * t); f += vec3(.5 + .5 * sin(fi * 2.1), .55, .5 + .5 * cos(fi * 1.7)) * smoothstep(R, R * .82, l) * (.35 + .65 * smoothstep(R * .4, R, l)) * .035; } c.rgb += f * seen; }
        float lum = dot(c.rgb, vec3(.3, .55, .15)); vec3 sh = mix(vec3(.93, .97, 1.09), vec3(.95, .92, 1.1), dusk), hi = mix(vec3(1.03, 1.005, .95), vec3(1.05, 1., .93), dusk); c.rgb *= mix(sh, hi, smoothstep(.08, .62, lum)); c.rgb = mix(vec3(dot(c.rgb, vec3(.3, .55, .15))), c.rgb, mix(1.16, 1.06, dusk)); c.rgb = clamp(c.rgb, 0., 1.); c.rgb = mix(c.rgb, smoothstep(0., 1., c.rgb), .34); c.rgb += (fract(sin(dot(u * 917. + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .018; c.rgb *= 1. - v * .36; c.rgb = mix(c.rgb, vec3(.75, .05, .04), clamp(hurt * v * 2.4, 0., .8)); gl_FragColor = c; }` });
    C.addPass(this.lens); this.passes.push(this.lens);
    const V = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', un = () => ({ tDiffuse: { value: null }, px: { value: new THREE.Vector2(1 / W, 1 / H) } });
    // Edge smoothing: find the direction an edge runs in and blend along it
    this.soft = new ShaderPass({ uniforms: un(), vertexShader: V, fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform vec2 px; float L(vec3 c){ return dot(c, vec3(.299, .587, .114)); } vec3 T(vec2 p){ return texture2D(tDiffuse, p).rgb; }
      void main(){ vec3 m = T(u); float M = L(m), a = L(T(u + px * vec2(-1., -1.))), b = L(T(u + px * vec2(1., -1.))), c = L(T(u + px * vec2(-1., 1.))), d = L(T(u + px)), n = L(T(u + px * vec2(0., -1.))), s = L(T(u + px * vec2(0., 1.))), w = L(T(u + px * vec2(-1., 0.))), e = L(T(u + px * vec2(1., 0.))); float lo = min(M, min(min(n, s), min(w, e))), hi = max(M, max(max(n, s), max(w, e))), r = hi - lo; if (r < max(.045, hi * .11)) { gl_FragColor = vec4(m, 1.); return; }
        float H = abs(a + c - 2. * w) + 2. * abs(n + s - 2. * M) + abs(b + d - 2. * e), Z = abs(a + b - 2. * n) + 2. * abs(w + e - 2. * M) + abs(c + d - 2. * s); bool h = H >= Z; float l1 = h ? n : w, l2 = h ? s : e, g1 = abs(l1 - M), g2 = abs(l2 - M); vec2 st = h ? vec2(0., px.y) : vec2(px.x, 0.), al = h ? vec2(px.x, 0.) : vec2(0., px.y); float av; if (g1 >= g2) { st = -st; av = .5 * (l1 + M); } else av = .5 * (l2 + M); float gs = .25 * max(g1, g2);
        vec2 q = u + st * .5, p1 = q - al, p2 = q + al; float e1 = L(T(p1)) - av, e2 = L(T(p2)) - av; bool f1 = abs(e1) >= gs, f2 = abs(e2) >= gs; for (int i = 0; i < 9; i++) { if (f1 && f2) break; float k = i < 4 ? 1. : i < 7 ? 2. : 4.; if (!f1) { p1 -= al * k; e1 = L(T(p1)) - av; f1 = abs(e1) >= gs; } if (!f2) { p2 += al * k; e2 = L(T(p2)) - av; f2 = abs(e2) >= gs; } }
        float d1 = h ? u.x - p1.x : u.y - p1.y, d2 = h ? p2.x - u.x : p2.y - u.y; bool nr = d1 < d2; float off = ((nr ? e1 : e2) < 0.) != (M - av < 0.) ? .5 - min(d1, d2) / (d1 + d2) : 0.; float sa = clamp(abs((2. * (n + s + w + e) + a + b + c + d) / 12. - M) / r, 0., 1.); sa = sa * sa * (3. - 2. * sa); off = max(off, sa * sa * .6); gl_FragColor = vec4(T(u + st * off), 1.); }` });
    // Enlarge with a smooth curve, then bring back a little crispness without halos
    this.sharp = new ShaderPass({ uniforms: un(), vertexShader: V, fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform vec2 px; vec3 T(vec2 p){ return texture2D(tDiffuse, p).rgb; }
      void main(){ vec2 s = u / px, c = floor(s - .5) + .5, f = s - c, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w = w1 + w2, m = (c + w2 / w) * px, a = (c - 1.) * px, b = (c + 2.) * px; vec3 k = T(m), r = (T(vec2(m.x, a.y)) * w.x * w0.y + T(vec2(a.x, m.y)) * w0.x * w.y + k * w.x * w.y + T(vec2(b.x, m.y)) * w3.x * w.y + T(vec2(m.x, b.y)) * w.x * w3.y) / (w.x * w0.y + w0.x * w.y + w.x * w.y + w3.x * w.y + w.x * w3.y);
        vec3 n = T(u + vec2(0., px.y)), o = T(u - vec2(0., px.y)), e = T(u + vec2(px.x, 0.)), q = T(u - vec2(px.x, 0.)), lo = min(k, min(min(n, o), min(e, q))), hi = max(k, max(max(n, o), max(e, q))); r += (r - (n + o + e + q) * .25) * .22; gl_FragColor = vec4(clamp(r, lo, hi), 1.); }` });
    for (const p of [this.soft, this.sharp]) { C.addPass(p); this.passes.push(p); }
  }
  // Planar reflection: the city's light meshes, islands, cars and sky drawn again from under the ground
  reflect() { const q = this.quality, on = q > 0 && this.refl; U.uRef.value = 0; if (!on) return; const C = this.camera, r = this.renderer, y = this.refl.y(), M = this.rcam ||= new THREE.PerspectiveCamera(), W = Math.round(this.w * this.ratio() * (q > 1 ? .5 : .34)), H = Math.round(this.h * this.ratio() * (q > 1 ? .5 : .34)); if (!this.rrt || this.rrt.width !== W || this.rrt.height !== H) { if (this.rrt) this.rrt.dispose(); this.rrt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); }
    C.updateMatrixWorld(); const p = new THREE.Vector3().setFromMatrixPosition(C.matrixWorld), f = new THREE.Vector3(0, 0, -1).transformDirection(C.matrixWorld), u = new THREE.Vector3(0, 1, 0).transformDirection(C.matrixWorld); if (p.y < y + .05) return;
    // Reuse the last reflection with its matching projection between updates.
    const now=performance.now();
    if(!this.priming && this.refTarget===this.rrt && this.refHeight===y && now-this.refAt<(q===2?32:65)){
      U.tRef.value=this.rrt.texture; U.uRef.value=1; return;
    }
    this.refTarget=this.rrt; this.refHeight=y; this.refAt=now;
    M.position.set(p.x, 2 * y - p.y, p.z); M.up.set(u.x, -u.y, u.z); M.lookAt(p.x + f.x, 2 * y - p.y - f.y, p.z + f.z); M.projectionMatrix.copy(C.projectionMatrix); M.projectionMatrixInverse.copy(C.projectionMatrixInverse); M.updateMatrixWorld(); M.layers.set(1);
    U.uRefM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(M.projectionMatrix).multiply(M.matrixWorldInverse); const dm = this.dummy ||= new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); dm.needsUpdate = !this.dummyUp; this.dummyUp = 1; U.tRef.value = dm; { const P = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y - .02).applyMatrix4(M.matrixWorldInverse), c = new THREE.Vector4(P.normal.x, P.normal.y, P.normal.z, P.constant), e = M.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; } const undo = this.refl.show(), au = r.shadowMap.needsUpdate, tm = r.toneMapping; r.shadowMap.needsUpdate = false; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.rrt); r.clear(); this.flat = true; const was = []; for (const g of PLAINS) { was.push(g.index); g.index = g.lo; } r.render(this.scene, M); { let q = 0; for (const g of PLAINS) g.index = was[q++]; } this.flat = false; r.setRenderTarget(null); r.toneMapping = tm; r.shadowMap.needsUpdate = au; undo(); U.tRef.value = this.rrt.texture; U.uRef.value = 1; }
  mirror(M, x, y, z, w) { // rear-view: the light city drawn small, every other frame
    const r = this.renderer, c = this.mcam ||= new THREE.PerspectiveCamera(24, 3.4, .5, 420); if (!this.mrt) { this.mrt = new THREE.WebGLRenderTarget(340, 100, { type: THREE.HalfFloatType }); this.mrt.texture.wrapS = THREE.RepeatWrapping; this.mrt.texture.repeat.x = -1; this.glassM = new THREE.Mesh(new THREE.PlaneGeometry(1, .28), new THREE.MeshBasicMaterial({ map: this.mrt.texture, fog: false })); this.glassM.userData.noAO = true; this.scene.add(this.glassM); }
    const g = this.glassM; g.visible = !!M; if (!M) return; g.matrixAutoUpdate = false; g.matrix.copy(M).multiply(tmp.m3.makeRotationY(Math.PI - .0).setPosition(x, y, z)).scale(tmp.v.set(w, w, 1)); if ((this.mn = (this.mn || 0) + 1) % 2 || !this.refl) return; c.position.set(x, y + .25, z - 1).applyMatrix4(M); c.quaternion.setFromRotationMatrix(M); c.updateMatrixWorld(); c.layers.set(1); c.layers.enable(2); g.visible = false; const undo = this.refl.show(true), a = r.shadowMap.needsUpdate, u = U.uRef.value, tm = r.toneMapping; U.uRef.value = 0; r.shadowMap.needsUpdate = false; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.mrt); r.clear(); r.render(this.scene, c); r.setRenderTarget(null); r.toneMapping = tm; r.shadowMap.needsUpdate = a; U.uRef.value = u; undo(); g.visible = true; }
  shafts() { const L = this.lens.uniforms, v = tmp.v.copy(this.sunDir).multiplyScalar(900).add(this.camera.position).project(this.camera), ok = v.z < 1 && Math.abs(v.x) < 1.5 && Math.abs(v.y) < 1.5; L.sunP.value.set(v.x * .5 + .5, v.y * .5 + .5, ok ? (this.isNight ? .35 : 1) * clamp(1.6 - Math.hypot(v.x, v.y), 0, 1) : 0); L.sunC.value.copy(this.sun.color); }
  render(scene = this.scene, cam = this.camera) { if (scene === this.scene && cam === this.camera) { this.reflect(); this.shafts(); } else { U.uRef.value = 0; this.lens.uniforms.sunP.value.z = 0; } this.renderer.info.reset();
    const now=performance.now();
    const refresh=this.priming || scene!==this.shadowScene || !this.sun.shadow.map || now-this.shadowAt>=[65,48,32][this.quality];
    this.renderer.shadowMap.needsUpdate=refresh;
    if(refresh){this.shadowAt=now;this.shadowScene=scene;} this.rp.scene = scene; this.rp.camera = cam; { const f = this.dof, k = scene === this.scene ? this.focusK || 0 : 0; f.enabled = k > .02 || !!this.priming; f.u.amt.value = Math.max(.001, k); f.u.at.value = this.focusAt || 4; f.u.nf.value.set(cam.near, cam.far); } if (this.ao) { this.ao.scene = scene; this.ao.camera = cam; } if (this.light) { this.light.enabled = scene === this.scene && cam === this.camera; if (this.light.enabled) this.light.aim(this, cam); } this.comp.render(); }
}
