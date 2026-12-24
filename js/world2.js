// The outer islands: Sunspine Desert, Halcyon Point (a second city), Cinder Peak (a live volcano), Emerald Keys and the Gasket Ring race track.
import { plant, patch } from './flora.js';
import { THREE, Geo, K, PH, seeded, clamp, lerp } from './core.js';
import { SPOT, DX, DZ, RX, RZ } from './city.js';
import { ROADS, noise } from './isles.js';
const C = 6.4, sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, hyp = Math.hypot, TAU = Math.PI * 2;
const VC = { x: 290, z: -1010, R: 310, H: 150, cr: 48, fl: 104 }, cone = d => VC.H * Math.pow(Math.max(0, 1 - d / VC.R), 1.45);
const MESA = [[-890, 650, 96, 36], [-1190, 760, 74, 52], [-1010, 330, 60, 30], [-780, 960, 66, 40], [-560, 620, 44, 24], [-1230, 520, 50, 40], [-840, 540, 30, 22]];
const spiral = () => { const L = [[560, -752, .5], [552, -775, 1]]; for (let i = 0; i <= 26; i++) { const t = i / 26, a = .72 + t * 7.6, d = lerp(318, 74, Math.pow(t, .9)); L.push([VC.x + Math.cos(a) * d, VC.z + Math.sin(a) * d, Math.max(1.4, cone(d))]); } return L; };
Object.assign(ROADS, {
  des: [[[-660, 296, .6], [-660, 360, 2], [-700, 420, 4], [-800, 440, 6], [-920, 430, 8], [-1040, 470, 12], [-1120, 560, 16], [-1130, 680, 14], [-1080, 800, 9], [-960, 880, 5], [-820, 880, 3], [-700, 830, 2], [-620, 780, 1], [-508, 768, .6]], [[-700, 420, 4], [-692, 470, 3], [-690, 520, 3], [-690, 620, 3], [-690, 720, 3], [-700, 830, 2]], [[-1040, 470, 12], [-1010, 540, 18], [-985, 610, 25], [-960, 660, 31], [-915, 672, 36]]],
  hal: [[[64, 552, .3], [64, 600, .2], [64, 640, 0]], [[-188, 768, .3], [-120, 768, .2], [-64, 768, 0]], [[256, 640, 0], [320, 676, .2], [346, 768, .3], [320, 860, .2], [256, 896, 0]]],
  vol: [spiral()],
  key: [[[1142, 120, .6], [1200, 140, 1], [1240, 220, 3], [1300, 330, 5], [1420, 392, 6], [1560, 384, 5], [1680, 320, 4], [1740, 200, 3], [1730, 60, 3], [1660, -60, 4], [1560, -150, 5], [1460, -200, 4], [1450, -282, .6]], [[1200, 140, 1], [1230, 40, 3], [1290, -70, 5], [1380, -150, 5], [1460, -200, 4]]],
  ring: [[[1300, -600, 1], [1450, -592, 1], [1610, -600, 1], [1716, -656, 2], [1734, -756, 4], [1660, -826, 5], [1560, -792, 4], [1484, -816, 3], [1440, -896, 3], [1340, -930, 3], [1224, -892, 2], [1184, -784, 2], [1254, -714, 1], [1218, -640, 1], [1300, -600, 1]], [[1450, -512, .6], [1462, -548, .8], [1474, -594, 1]]] });
export const ISLES2 = [
  { id: 'des', name: 'Sunspine Desert', x: -900, z: 640, rx: 430, rz: 390, warm: 1, labels: 1 }, { id: 'hal', name: 'Halcyon Point', x: 96, z: 772, rx: 340, rz: 275 }, { id: 'vol', name: 'Cinder Peak', x: 300, z: -1010, rx: 440, rz: 340 },
  { id: 'key', name: 'Emerald Keys', x: 1460, z: 90, rx: 390, rz: 410, warm: 1 }, { id: 'ring', name: 'Gasket Ring', x: 1455, z: -755, rx: 390, rz: 280 }];
// Catmull-Rom through the control points, about one point every 8 m
export function smooth(L, step = 8) { const shut = hyp(L[0][0] - L.at(-1)[0], L[0][1] - L.at(-1)[1]) < 1, n = L.length, g = i => shut ? L[(i + (n - 1) * 4) % (n - 1)] : L[clamp(i, 0, n - 1)], O = []; for (let i = 0; i < n - 1; i++) { const a = g(i - 1), b = L[i], c = L[i + 1], d = g(i + 2), m = Math.max(1, Math.round(hyp(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < m; k++) { const t = k / m, f = q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); O.push([f(0), f(1), f(2)]); } } O.push(L.at(-1).slice()); O.shut = shut; return O; }
const HX = [-64, 256], HZ = [640, 896]; // Halcyon's street grid, 64 m apart
function profile(I, x, z, n, big) { if(I.id==="coast")return coastProfile(x,z,n,big); // returns [height, type]
  const u = (x - I.x) / I.rx, v = (z - I.z) / I.rz, e = hyp(u, v) + (big(x * .011, z * .011) - .5) * .3, shore = lerp(1.1, -5, sm((e - .84) / .12)); if (shore < -1) return [shore, 0]; const rim = sm((.86 - e) / .22), a = n(x * .014, z * .014), b = n(x * .05, z * .05); let h = shore, t = 0;
  if (I.id === 'des') { h += rim * (a * 9 + Math.abs(Math.sin(x * .035 + a * 5 + z * .012)) * 3.2); for (const [mx, mz, r, top] of MESA) { const d = hyp(x - mx, z - mz) + (b - .5) * 22, q = (r - d) / r; if (q > -.35) h = Math.max(h, top * sm((q + .3) / .34) * (q > .03 ? 1 : .8)); } const cz = 600 + Math.sin(x * .012) * 60, cy = Math.abs(z - cz - (x + 1120) * .25); if (x < -1000 && cy < 26 && h > 4) h = lerp(2, h, sm((cy - 12) / 14)); return [h, 0]; }
  if (I.id === 'hal') { const gx = x > HX[0] - 34 && x < HX[1] + 34, gz = z > HZ[0] - 34 && z < HZ[1] + 34; if (x > HX[0] - 6.4 && x < HX[1] + 6.4 && z > HZ[0] - 6.4 && z < HZ[1] + 6.4) { const m = q => { const w = ((q + 6.4) % 64 + 64) % 64; return w < 12.8; }; return m(x) || m(z) ? [0, 2] : [.16, 3]; } if (gx && gz) return [.16, 3]; return [Math.max(shore > .3 ? .32 : shore, -5) + (rim > .5 ? 0 : 0), shore < .5 ? 0 : 7]; }
  if (I.id === 'vol') { const d = hyp(x - VC.x, z - VC.z) + (b - .5) * 16; h += rim * (a * 5 + b * 1.6) + cone(d) * (.93 + b * .14); if (d < VC.cr + 14) h = Math.max(VC.fl, h); if (d < VC.cr) { h = lerp(VC.fl, VC.fl + 26, sm((d - VC.cr + 12) / 12)); if (d < VC.cr - 9) return [VC.fl, 6]; } const an = Math.atan2(z - VC.z, x - VC.x), wob = Math.sin(d * .035) * .12; if (d > VC.cr && d < 330 && Math.abs(an + 2.5 - wob) * d < 7 + d * .02) return [h - 1.2, 6]; return [h, 0]; }
  if (I.id === 'key') { h += rim * (a * 22 + b * 3); const d = hyp(x - 1480, z - 110); h = lerp(-3.4, h, sm((d - 104) / 34)); if (d < 46) h = lerp(3, h, sm((d - 28) / 18)); return [h, 0]; }
  h += rim * (a * 6); return [h, 0]; }
const RING3 = ['#5fae4c', '#57a245', '#68b854'];
function colour(I, h, t, v, x, z) { if (t === 2) return ['#3f4246', K.road]; if (t === 3) return ['#b8b8b2', K.tile]; if (t === 6) return [['#ff5a1a', '#ff8a2a', '#ff3b0a'][v % 3], K.glow]; if (t === 1) return ['#6b5a44', 0];
  if(I.id==='coast')return h<.55||(x>-310&&z>-1100&&z<-815)?['#ffe4ad',K.sand]:x> -575&&z> -1100&&z< -810?['#cabfbb',K.tile]:[h>14?'#627e52':x> -1000&&x< -650?'#669c64':'#85ba59',K.studs]; if (h < .15 && t !== 7) return [I.id === 'vol' ? '#4a4648' : '#ead9b2', K.sand]; if (I.id === 'key' && h < 2.6) return [['#ead9b2', '#e6d3a8', '#eedfbd'][v % 3], K.sand];
  if (I.id === 'des') return h < 14 ? [['#e3b365', '#dda757', '#e9bd72'][v % 3], K.sand] : [['#d98a45', '#c8693a', '#e6a55a', '#b4532f'][Math.floor(h / 3.2) % 4], K.studs]; if (I.id === 'vol') return [h > 96 ? ['#5a3f3a', '#4a3a38'][v % 2] : h > 12 ? ['#4b474a', '#413e42', '#575255'][v % 3] : ['#4f6b45', '#5a7548', '#5f5c50'][v % 3], K.studs]; if (I.id === 'key') return [h > 20 ? ['#2f7a3b', '#3a8a40'][v % 2] : ['#3f9a48', '#4aa64c', '#37904a'][v % 3], K.studs]; return [RING3[v % 3], K.studs]; }
export function outer(city) { const R = seeded(909); city.paths = []; for (const id of ['air', 'rock', 'pine']) for (const L of ROADS[id]) city.paths.push({ pts: L.flatMap((a, i) => { const b = L[i + 1]; if (!b) return [a]; const m = Math.max(1, Math.round(hyp(b[0] - a[0], b[1] - a[1]) / 6)); return Array.from({ length: m }, (_, k) => a.map((v, q) => v + (b[q] - v) * k / m)); }), id }); city.bridgeTo(-660, -64, -660, 302, 9); city.bridgeTo(64, 209, 64, 558, 9); city.bridgeTo(-514, 768, -182, 768, 9); city.bridgeTo(560, -746, 560, -420, 9); city.bridgeTo(966, 120, 1148, 120, 7); city.bridgeTo(1450, -506, 1450, -288, 7);
  city.bridgeTo(-320,-780,-320,-454,9);
  for (const I of ISLES2) land(city, I, R);
  land(city,coast,seeded(717)); glasswater(city); for (const p in city.props) city.props[p] = city.props[p].filter(q => { const on = city.bridges.some(b => q.x > b.x0 - 2 && q.x < b.x1 + 2 && q.z > b.z0 - 2 && q.z < b.z1 + 2); if (on && q.col) q.col.off = true; return !on; });
  desert(city, R); halcyon(city, R); volcano(city, R); keys(city, R); ring(city, R); for (const [n, x, z] of [['helibeach', -108, 224], ['heliair', 605, -118]]) { const g = new Geo(); pad(city, g, x, .5, z, 'wasp'); done(city, g, x, z, 40); spot(n, x + 9, z); } for (const g of city.isles) far(city, g); spans(city); for (const f of city.far) if (!f.g) f.g = city.isles.find(g => f.x > g.X0 && f.z > g.Z0 && f.x < g.X0 + g.nx * g.C && f.z < g.Z0 + g.nz * g.C && !f.bridge) || null; }
function land(city, I, R) { const n = noise(I.x * .01 + 3), big = noise(I.z * .01 + 8), X0 = Math.floor((I.x - I.rx - 48) / 64) * 64 + (I.id === 'hal' ? -6.4 : 0), Z0 = Math.floor((I.z - I.rz - 48) / 64) * 64 + (I.id === 'hal' ? -6.4 : 0), nx = Math.ceil((I.rx * 2 + 160) / C), nz = Math.ceil((I.rz * 2 + 160) / C), H = new Float32Array(nx * nz), T = new Uint8Array(nx * nz), D = new Float32Array(nx * nz).fill(1e9), Y = new Float32Array(nx * nz), S = new Int32Array(nx * nz).fill(-1), P = []; for (const L of ROADS[I.id]) { const p = smooth(L); city.paths.push({ pts: p, id: I.id, ring: I.id === 'ring' && p.shut }); const b = P.length; p.forEach((q, i) => P.push([q[0], q[1], q[2], i < p.length - 1 ? 1 : 0])); }
  for (let k = 0; k < P.length; k++) { const a = P[k]; if (!a[3]) continue; const b = P[k + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, r = 74; for (let j = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r - Z0) / C)); j < Math.min(nz, (Math.max(a[1], b[1]) + r - Z0) / C); j++) for (let i = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r - X0) / C)); i < Math.min(nx, (Math.max(a[0], b[0]) + r - X0) / C); i++) { const x = X0 + (i + .5) * C, z = Z0 + (j + .5) * C, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), d = hyp(x - a[0] - dx * t, z - a[1] - dz * t), q = j * nx + i; if (d < D[q]) { D[q] = d; Y[q] = a[2] + (b[2] - a[2]) * t; S[q] = k; } } }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, x = X0 + (i + .5) * C, z = Z0 + (j + .5) * C; let [h, t] = profile(I, x, z, n, big); const d = D[q]; if (t !== 2 && t !== 3 && d < 9.6) { h = Y[q] - .24; t = 1; } else if (d < 74 && t !== 2 && t !== 3) { const k = (d - 9.6) * (I.id === 'vol' ? .95 : .6); if (h > Y[q] + k || h < Y[q] - k) { h = clamp(h, Y[q] - k, Y[q] + k); if (t === 6) t = 0; } } H[q] = t === 1 || t === 2 ? h : Math.round(h / .16) * .16; T[q] = t; }
  const G = { ...I, C, X0, Z0, nx, nz, H, T, S, P }; city.isles.push(G); const at = (i, j) => i < 0 || j < 0 || i >= nx || j >= nz ? -9 : H[j * nx + i], Q = 16;
  for (let cj = 0; cj < nz; cj += Q) for (let ci = 0; ci < nx; ci += Q) { const g = new Geo(); for (let j = cj; j < Math.min(nz, cj + Q); j++) for (let i = ci; i < Math.min(nx, ci + Q); i++) { const h = at(i, j), t = T[j * nx + i]; if (h < -4) continue; const x = X0 + i * C, z = Z0 + j * C, v = (i * 7 + j * 13) % 5, [c, k] = colour(I, h, t, v, x, z); let w = 1; if (t !== 6) while (i + w < Math.min(nx, ci + Q) && at(i + w, j) === h && T[j * nx + i + w] === t && (t === 2 || t === 3)) w++; g.flat(x, z, x + C * w, z + C, h, c, k); for (let e = 0; e < w; e++) sides(g, G, i + e, j, h, t, at); i += w - 1; } if (g.count) { const m = city.isleMesh(g, X0 + (ci + Q / 2) * C, Z0 + (cj + Q / 2) * C, Q * C * .71, true); city.far.at(-1).g = G; } }
  ribbon(city, G); if(I.id!=='coast')scatter(city, G, R); return G; }
function sides(g, G, i, j, h, t, at) { for (let s = 0; s < 4; s++) { const n = at(i + DX[s], j + DZ[s]); if (n >= h - .01) continue; const col = new THREE.Color(t === 6 ? '#ff6a1a' : G.id === 'des' ? '#c4703c' : G.id === 'vol' ? '#3a3638' : h < 1.5 ? '#c9b07a' : '#7a5a3c'), X = G.X0 + (i + .5) * C, Z = G.Z0 + (j + .5) * C, r = C / 2, lo = Math.max(n, -5); if (G.id !== 'des' || h - lo < 4) { quad(g, s, X, Z, r, lo, h, col, t === 6 ? K.glow : K.wall); } else for (let y = lo; y < h; y += 3.2) quad(g, s, X, Z, r, y, Math.min(h, y + 3.2), new THREE.Color(['#d98a45', '#c8693a', '#e6a55a', '#b4532f'][Math.floor((y + 9.6) / 3.2) % 4]), K.wall); } }
function quad(g, s, X, Z, r, lo, h, col, k) { const px = DZ[s] * r, pz = -DX[s] * r, q = g.count; for (const [e, y] of [[1, lo], [-1, lo], [-1, h], [1, h]]) { g.p.push(X + DX[s] * r + px * e, y, Z + DZ[s] * r + pz * e); g.n.push(DX[s], 0, DZ[s]); g.c.push(col.r, col.g, col.b); g.k.push(k); } g.i.push(q, q + 2, q + 1, q, q + 3, q + 2); }
function ribbon(city, G) { const P = G.P; let g = new Geo(), n = 0; const race = G.id === 'ring', nor = i => { const a = P[i > 0 && P[i - 1][3] ? i - 1 : i], b = P[P[i][3] ? i + 1 : i], l = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }, flush = i => { if (g.count) { city.isleMesh(g, P[i][0], P[i][1], 110); city.far.at(-1).g = G; city.far.at(-1).m.layers.enable(2); } g = new Geo(); n = 0; }, C1 = new THREE.Color('#46474a'), strip = (a, b, na, nb, u0, u1, dy, col, k) => { const q = g.count; for (const [p, m, u] of [[a, na, u0], [b, nb, u0], [b, nb, u1], [a, na, u1]]) { g.p.push(p[0] + m[0] * u, p[2] + dy, p[1] + m[1] * u); g.n.push(0, 1, 0); g.c.push(col.r, col.g, col.b); g.k.push(k); } g.i.push(q, q + 1, q + 2, q, q + 2, q + 3, q, q + 2, q + 1, q, q + 3, q + 2); };
  const yel = new THREE.Color('#f2c230'), wh = new THREE.Color('#f1efe8'), red = new THREE.Color('#d8302a'), dirt = new THREE.Color('#6b5a44'); for (let i = 0; i < P.length; i++) { const a = P[i]; if (!a[3]) { flush(i); continue; } const b = P[i + 1], na = nor(i), nb = nor(i + 1); strip(a, b, na, nb, -6.2, 6.2, 0, C1, K.road); if (race) { for (const s of [-1, 1]) strip(a, b, na, nb, s * 6.2, s * 7.3, .03, i % 2 ? red : wh, 0); } else { for (const s of [-1, 1]) strip(a, b, na, nb, s * 5.6, s * 5.8, .025, wh, 0); if (i % 2) strip(a, b, na, nb, -.09, .09, .025, yel, 0); } for (const s of [-1, 1]) { const q = g.count, u = s * (race ? 7.3 : 6.2); for (const [p, m, y] of [[a, na, 0], [b, nb, 0], [b, nb, -1.6], [a, na, -1.6]]) { g.p.push(p[0] + m[0] * u, p[2] + y, p[1] + m[1] * u); g.n.push(m[0] * s, 0, m[1] * s); g.c.push(dirt.r, dirt.g, dirt.b); g.k.push(0); } g.i.push(q, q + 1, q + 2, q, q + 2, q + 3, q, q + 2, q + 1, q, q + 3, q + 2); if (!race && i % 3 === 0) { const X = a[0] + na[0] * s * 6.8, Z = a[1] + na[1] * s * 6.8; g.box(X, a[2] + .35, Z, .14, .9, .14, '#f4f1ea', 0, .02); g.box(X, a[2] + .72, Z, .17, .12, .17, s > 0 ? '#ff4a3b' : '#ffc83b', K.neon, .02); } } if (++n > 20) flush(i); } flush(P.length - 1); }
function scatter(city, G, R) { const N = { des: 560, hal: 120, vol: 420, key: 1250, ring: 420 }[G.id]; for (let k = 0; k < N; k++) { const i = Math.floor(R() * G.nx), j = Math.floor(R() * G.nz), q = j * G.nx + i, h = G.H[q], t = G.T[q]; if (h < .25 || t && t !== 7) continue; let ok = true; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ([1, 2, 6].includes(G.T[clamp(j + b, 0, G.nz - 1) * G.nx + clamp(i + a, 0, G.nx - 1)])) ok = false; if (!ok) continue; const x = G.X0 + (i + .2 + R() * .6) * C, z = G.Z0 + (j + .2 + R() * .6) * C, r = R(), s = 1 + R() * .7; if (G.id === 'des') city.prop(h < 14 && r < .7 ? 'cactus' : 'rock', x, z, R() * 6, h, { s: r < .7 ? .8 + R() * .8 : 1 + R() * 2.2 }); else if (G.id === 'hal') city.prop(r < .5 ? 'palm' : 'tree', x, z, R() * 6, h, { s }); else if (G.id === 'vol') { if (h < 46 || r < .3) city.prop(r < .55 && h < 46 ? 'pine' : 'rock', x, z, R() * 6, h, { s: s * 1.2 }); } else if (G.id === 'key') city.prop(r < .42 ? 'palm' : r < .93 ? 'jungle' : 'rock', x, z, R() * 6, h, { s: s * 1.15 }); else if (hyp(x - 1460, z + 750) > 60) city.prop(r < .85 ? 'tree' : 'rock', x, z, R() * 6, h, { s }); } if (G.id === 'key' || G.id === 'hal') { const y = (x, z) => city.height(x, z); for (let k = 0, n = G.id === 'key' ? 330 : 60; k < n; k++) { const i = Math.floor(R() * G.nx), j = Math.floor(R() * G.nz); let ok = true; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const q = clamp(j + b, 0, G.nz - 1) * G.nx + clamp(i + a, 0, G.nx - 1); if (G.H[q] < .2 || G.H[q] > 9 || G.T[q]) ok = false; } if (!ok) continue; const x = G.X0 + (i + .5) * C, z = G.Z0 + (j + .5) * C, h = G.H[j * G.nx + i]; if (R() < .3) plant(city, 'slab', x, z, Math.floor(R() * 4) * 1.5708, h, 1); else patch(city, x, z, R, y, 1); } } }
// One light mesh per island, shown when you are far away
function far(city, g) { const st = Math.max(1, Math.round(26 / g.C)), nx = Math.ceil(g.nx / st), nz = Math.ceil(g.nz / st), o = new Geo(), c = new THREE.Color(), h = (i, j) => { let s = 0, m = 0; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const x = clamp(i * st + a, 0, g.nx - 1), z = clamp(j * st + b, 0, g.nz - 1); s += g.H[z * g.nx + x]; m++; } return s / m; }; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const y = h(i, j), t = g.T[clamp(j * st, 0, g.nz - 1) * g.nx + clamp(i * st, 0, g.nx - 1)], ex = (h(i - 1, j) - h(i + 1, j)) / (2 * st * g.C), ez = (h(i, j - 1) - h(i, j + 1)) / (2 * st * g.C), l = hyp(ex, 1, ez); let q = t === 6 ? '#ff6a1a' : y < .4 ? '#d8c08a' : g.id === 'des' ? (y > 14 ? '#c8703c' : '#dfae5e') : g.id === 'vol' ? (y > 12 ? '#4b474a' : '#55704a') : g.id === 'rock' ? (y > 10 ? '#86837e' : '#76804e') : g.id === 'hal' ? '#aeb0ab' : g.id === 'pine' ? (y > 58 ? '#eef2f6' : y > 34 ? '#85888c' : '#3f7f3a') : '#4a9a48'; c.set(q); o.p.push(g.X0 + i * st * g.C, y - .4, g.Z0 + j * st * g.C); o.n.push(ex / l, 1 / l, ez / l); o.c.push(c.r, c.g, c.b); o.k.push(t === 6 ? K.glow : 8); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1; if (o.p[a * 3 + 1] < -4 && o.p[b * 3 + 1] < -4 && o.p[d * 3 + 1] < -4 && o.p[e * 3 + 1] < -4) continue; o.i.push(a, d, b, b, d, e); } city.isleMesh(o, g.x, g.z, Math.max(g.rx, g.rz), true); const f = city.far.at(-1); f.g = g; f.lo = true; f.m.visible = false; }
const H = (c, x, z) => c.height(x, z), done = (city, g, x, z, r) => { city.isleMesh(g, x, z, r); }, spot = (k, x, z) => SPOT[k] = { x, z };
function pad(city, g, x, y, z, k) { g.cyl(x, y - .3, z, 7, .34, 36, '#3b3f45'); g.cyl(x, y + .03, z, 6.2, .02, 36, '#f2c230'); g.cyl(x, y + .04, z, 5.7, .02, 36, '#3b3f45'); for (const e of [-1.5, 1.5]) g.box(x + e, y + .07, z, .7, .03, 4.4, '#f4f1ea', 0, .005); g.box(x, y + .07, z, 2.6, .03, .7, '#f4f1ea', 0, .005); for (let i = 0; i < 10; i++) { const a = i * .628; g.box(x + Math.cos(a) * 6.6, y + .12, z + Math.sin(a) * 6.6, .24, .2, .24, i % 2 ? '#3bd16f' : '#ffc83b', K.neon, .04); } city.ramps.push({ x, z, w: 13, l: 13, h: .001, d: 0, base: y + .06, bridge: true }); if (k) city.craftPads.push({ k, x, z, h: 0, y: y + .06 }); }
function desert(city, R) { let g = new Geo(); city.dg = g; const b = city.blds.length; // motel, garage, dishes and pump jacks
  { const x = -650, z = 560, y = H(city, x, z); for (let i = 0; i < 5; i++) { g.cbox(x + i * 6.4 - 8, y - 1, z, 6.2, 4.6, 7, i % 2 ? '#3cc9b4' : '#ff9465', K.wall, .03, K.studs); g.box(x + i * 6.4 - 5.6, y + 1.3, z - .06, 1.2, 2.5, .14, '#fff4ea'); g.box(x + i * 6.4 - 3.6, y + 1.7, z - .06, 1.6, 1.3, .14, [.7, .5, .5], K.window); } g.box(x + 8, y + 3.9, z - 1, 33, .3, 2.6, '#fff4ea', 0, .04, K.studs); g.box(x + 8, y + 3.7, z - 2.3, 33, .12, .12, '#ff4fa0', K.neon); city.solid(x - 8, z, x + 24, z + 7, y + 4); for (const e of [0, 3]) g.box(x - 13 + e, y + 4, z - 6, .4, 9, .4, '#3b3f45'); g.box(x - 11.5, y + 7.5, z - 6, 7, 3.4, .5, '#7a2f63', 0, .05); city.sign('Dry Dock Motel', x - 11.5, y + 7.5, z - 6.32, 6.4, 2.8, Math.PI, '#7a2f63', '#ffd23a'); city.sign('Dry Dock Motel', x - 11.5, y + 7.5, z - 5.68, 6.4, 2.8, 0, '#7a2f63', '#ffd23a'); g.box(x - 11.5, y + 9.4, z - 6, 7.4, .16, .16, '#36f0ff', K.neon); }
  { const x = -650, z = 640, y = H(city, x, z); g.box(x, y + 5, z, 16, .7, 11, '#d8302a', 0, .06, K.studs); g.box(x, y + 4.6, z, 16.2, .16, 11.2, '#fff4ea', K.neon); for (const [a, c] of [[-6, -3], [6, -3], [-6, 3], [6, 3]]) { g.box(x + a, y + 2.3, z + c, .5, 4.8, .5, '#f4f1ea'); city.solid(x + a - .3, z + c - .3, x + a + .3, z + c + .3, y + 5); } for (const a of [-3, 3]) { g.soft(x + a, y + 1, z, 1, 2, .8, .14, '#d8302a'); g.box(x + a, y + 1.4, z - .42, .7, .5, .04, '#1fae6a', K.glow); tubeish(g, x + a, y, z); } city.sign('Last Drop Fuel', x, y + 5.02, z - 5.58, 11, .62, Math.PI, '#d8302a', '#fff'); }
  for (const [x, z] of [[-780, 720], [-805, 760], [-760, 790], [-1050, 720], [-1010, 760]]) { const y = H(city, x, z); g.box(x, y + .4, z, 3, .8, 7, '#3b3f45', 0, .04); for (const e of [-.7, .7]) { g.box(x + e, y + 2.6, z, .3, 4.6, .3, '#3b3f45'); } g.box(x, y + 5, z + .4, .6, .7, 8, '#e3a21c', 0, .04); g.soft(x, y + 4.6, z + 4.6, .9, 1.9, 1.1, .2, '#e3a21c'); g.box(x, y + 2.6, z + 4.6, .08, 3.4, .08, '#c9ccca', K.chrome); g.cyl(x - .5, y + 1.6, z - 3, 1.1, 1, 18, '#8a2f24', 0, 'x'); city.solid(x - 1.5, z - 3.5, x + 1.5, z + 3.5, y + 5); }
  for (const [x, z] of [[-905, 640], [-880, 668], [-870, 630]]) { const y = H(city, x, z); g.cyl(x, y, z, .9, 5, 16, '#e8e6df'); for (let i = 0; i < 4; i++) g.cyl(x, y + 5 + i * .5, z, 2 + i * 1.5, .5, 28, i % 2 ? '#f4f1ea' : '#dfe3e2', 0, 'y', 3.4 + i * 1.5); g.cyl(x, y + 7, z, .12, 4, 8, '#c9ccca', K.chrome); g.box(x, y + 11, z, .5, .5, .5, '#ff3b2f', K.neon); city.solid(x - 1, z - 1, x + 1, z + 1, y + 6); }
  { const x = -900, z = 386, y = H(city, x, z); for (let i = 0; i < 13; i++) { const a = i / 12 * Math.PI, s = 9; g.soft(x + Math.cos(a) * 17, y + Math.sin(a) * 17, z, s * .8, s * .72, s * .9, 1.2, ['#c8693a', '#d98a45', '#b4532f'][i % 3]); } for (const e of [-17, 17]) city.solid(x + e - 3.4, z - 4, x + e + 3.4, z + 4, y + 9); }
  pad(city, g, -930, H(city, -930, 620) + .3, 620, 'wasp'); done(city, g, -760, 640, 260); g = new Geo(); city.ramp(g, -690, 560, 8, 13, 3.4, 0, 3); done(city, g, -690, 560, 20); for (const [k, x, z, h] of [['pickup', -640, 552, 0], ['rattlecan', -634, 552, 0], ['muscle', -650, 652, 1.5], ['sandfly', -626, 552, 0], ['howler', -618, 552, 0]]) city.parking.push({ x, z, h, y: H(city, x, z), kind: k }); spot('desert', -640, 550); spot('mesa', -915, 650); }
const tubeish = (g, x, y, z) => { for (let i = 0; i < 5; i++) g.cyl(x + .55, y + .4 + i * .3, z + Math.sin(i) * .1, .05, .3, 6, '#17181a', K.rubber); };
function halcyon(city, R) { const wall = ['#ff7f9f', '#3cc9b4', '#6fb8ff', '#fff1dc', '#ff9465', '#a889f0', '#ffcf4d', '#f6e0b4'], glass = ['#dfe3e2', '#48b4cf', '#c9dfe0', '#3f5866', '#f0ede4', '#5b3f8f'], pk = a => a[Math.floor(R() * a.length)]; const lit = (b0, t0, cx, cz, g, fine) => { const L = new Geo(); L.box(cx, .02, cz, 51, .3, 51, '#b8b8b2', 0, 0); for (const b of city.blds.slice(b0)) { L.cbox(b.x0, 0, b.z0, b.x1 - b.x0, b.h + .5, b.z1 - b.z0, b.col, K.far, 0, 0); if (b.neon) L.box((b.x0 + b.x1) / 2, b.h + .8, (b.z0 + b.z1) / 2, b.x1 - b.x0 + .5, .24, b.z1 - b.z0 + .5, b.neon, K.neon, 0); } for (const b of city.tops.slice(t0)) L.cbox(b.x0, b.y, b.z0, b.w, b.h, b.d, b.col, K.far, 0, 0); const lm = city.mesh(L, { cast: false }); lm.visible = false; city.blocks.push({ m: city.mesh(g), l: lm, x: cx, z: cz }); if (fine.count) city.fine.push({ m: city.mesh(fine, { cast: false }), x: cx, z: cz }); };
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const cx = HX[0] + 32 + i * 64, cz = HZ[0] + 32 + j * 64, x0 = cx - 22, z0 = cz - 22, g = new Geo(), fine = city.dg = new Geo(), b0 = city.blds.length, t0 = city.tops.length; for (let s = 0; s < 4; s++) for (const u of [-16, 0, 16]) { const x = cx + DX[s] * 24.6 + RX[s] * u, z = cz + DZ[s] * 24.6 + RZ[s] * u; if (u) { city.prop('lamp', x, z, s * Math.PI / 2); city.pools.push([x + DX[s] * 2, z + DZ[s] * 2, s]); } else city.prop(R() < .5 ? 'palm' : 'tree', x - DX[s] * .6, z - DZ[s] * .6, R() * 6); }
    if (i === 2 && j === 1) { // the big wheel and its garden
      city.lawn(x0, z0, x0 + 44, z0 + 44, PH + .16, '#4aa64c', g); for (let q = 0; q < 10; q++) city.prop('blossom', x0 + 3 + R() * 38, z0 + (q % 2 ? 3 : 40), 1, PH + .16); for (const e of [-3, 3]) for (const q of [-9, 9]) { const n = 12; for (let k = 0; k < n; k++) g.box(cx + q * (1 - k / n), 1 + k * 2.1, cz + e, .8, 2.3, .8, '#f4f1ea', 0, .03); } city.wheel = { x: cx, y: 25, z: cz, r: 21 }; city.solid(cx - 10, cz - 4, cx + 10, cz + 4, 4); lit(b0, t0, cx, cz, g, fine); continue; }
    const tower = R() < .55; if (tower) { const w = 25.6 + Math.floor(R() * 3) * 3.2, fl = 11 + Math.floor(R() * 11), o = { col: pk(glass), trim: pk(['#f4f1ea', '#2c3036', '#ffcf4d']), frame: '#2c3036', bay: 3.2, band: 4 + Math.floor(R() * 3), glassy: true, pil: true, shop: true, awn: pk(wall) }, H0 = city.building(g, x0, z0, w, 24, fl, o); if (i === 1 && j === 2) { pad(city, g, x0 + w / 2, H0 + 1.4, z0 + 12, 'wasp'); g.cbox(x0 + w / 2 - 6, H0, z0 + 6, 12, 1.1, 12, '#8a8f94'); city.roofPad = { x: x0 + w / 2, z: z0 + 12, y: H0 + 1.46 }; } else city.towerTop(g, x0, z0, w, 24, H0, o); } else city.building(g, x0, z0, 28.8, 20.8, 3 + Math.floor(R() * 5), { col: pk(wall), trim: '#fff4ea', frame: '#23407a', bay: 3.4, band: 2, shop: true, awn: pk(wall), balc: true });
    city.building(g, x0 + 32, z0, 12, 20.8, 2 + Math.floor(R() * 6), { col: pk(wall), trim: '#fff4ea', frame: '#145a63', bay: 3.4, band: 2, shop: true, awn: pk(wall), tank: R() < .4 }); city.building(g, x0, z0 + 27.2, 20.8, 16, 2 + Math.floor(R() * 5), { col: pk(wall), trim: '#fff4ea', frame: '#432f86', bay: 3.4, band: 1, shop: true, awn: pk(wall), balc: R() < .5 }); city.lot(g, x0 + 23, z0 + 27, x0 + 44, z0 + 44, 4); city.sign(pk(['Salt & Neon', 'The Long Room', 'Wave Bank', 'Pixel Bar', 'Night Tiles', 'Coral Tower']), x0 + 13, 4.35, z0 - .5, 8, 1, Math.PI, pk(['#432f86', '#d8302a', '#145a63', '#20242a']), '#fff'); lit(b0, t0, cx, cz, g, fine); }
  const g = new Geo(); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) for (let q = -4; q <= 4; q++) g.box(HX[0] + i * 64, .03, HZ[0] + 32 + j * 64 + q * 5, .16, .02, 2.4, '#f2c230', 0, .004); for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) for (let q = -4; q <= 4; q++) g.box(HX[0] + 32 + i * 64 + q * 5, .03, HZ[0] + j * 64, 2.4, .02, .16, '#f2c230', 0, .004); done(city, g, 96, 768, 220); const loop = (a, b, c, d) => { const L = []; for (const [x, z] of [[a, b], [c, b], [c, d], [a, d], [a, b]]) L.push([x, z, 0]); const O = []; for (let k = 0; k < 4; k++) { const p = L[k], q = L[k + 1], m = Math.round(hyp(q[0] - p[0], q[1] - p[1]) / 8); for (let t = 0; t < m; t++) O.push([lerp(p[0], q[0], t / m), lerp(p[1], q[1], t / m), 0]); } O.push(L[0].slice()); O.shut = true; city.paths.push({ pts: O, id: 'hal' }); }; loop(-64, 640, 256, 896); loop(0, 704, 192, 832); loop(256, 704, 64, 832); loop(-64, 832, 128, 640);
  ROADS.hal.push(...[0, 1, 2, 3, 4, 5].map(i => [0, 1, 2, 3, 4].map(j => [HX[0] + i * 64, 640 + j * 64, 0])), ...[0, 1, 2, 3, 4].map(j => [0, 1, 2, 3, 4, 5].map(i => [-64 + i * 64, 640 + j * 64, 0]))); ROADS.hal.grid = true; spot('halcyon', 64, 672); spot('bigwheel', 96, 734); city.craftPads.push({ k: 'dart', x: -40, z: 1052, h: 2 }); }
function volcano(city, R) { const g = new Geo(); { const x = VC.x + 66, z = VC.z + 24, y = H(city, x, z); g.cyl(x, y - 3, z, 7, 7, 32, '#f4f1ea', K.wall); for (let i = 0; i < 6; i++) g.cyl(x, y + 4 + i * 1, z, 6.6 * Math.cos(i * .26), 1.02, 32, '#c9d2d6', K.chrome, 'y', 6.6 * Math.cos((i + 1) * .26)); g.box(x - 3, y + 7, z, 6, 3, 1.4, '#1b2a33'); g.cyl(x - 8, y + 7.6, z, .8, 5, 16, '#e8e6df', 0, 'x'); city.solid(x - 6.5, z - 6.5, x + 6.5, z + 6.5, y + 9); city.sign('Cinder Peak Observatory', x, y + 2.6, z + 7.1, 9, 1.2, 0, '#26282b', '#ffb347'); }
  for (const [x, z, r] of [[520, -880, 9], [505, -905, 6], [540, -905, 7]]) { const y = H(city, x, z); g.cyl(x, y - 1, z, r + 1.4, 1.5, 28, '#8f8c82'); g.cyl(x, y + .3, z, r, .3, 28, '#3cc9b4', K.water); } pad(city, g, 470, H(city, 470, -820) + .3, -820, 'wasp'); done(city, g, 400, -930, 200); city.steam = [[520, -880], [505, -905], [540, -905], [VC.x, VC.z], [VC.x + 14, VC.z - 10], [VC.x - 12, VC.z + 14]]; spot('volcano', 505, -870); spot('crater', VC.x + 60, VC.z + 36); city.parking.push({ x: 552, z: -800, h: 1, y: H(city, 552, -800), kind: 'mudlark' }, { x: 546, z: -806, h: 1, y: H(city, 546, -806), kind: 'gnat' }); }
function keys(city, R) { const g = new Geo(); city.dg = g; const x = 1480, z = 110, y = 2.9, st = ['#b9a77a', '#a8966c', '#c7b688']; for (let i = 0; i < 9; i++) { const w = 34 - i * 3.6; g.box(x, y + i * 1.7 + .5, z, w, 1.72, w, st[i % 3], K.wall, .06, K.studs); city.solid(x - w / 2, z - w / 2, x + w / 2, z + w / 2, y + i * 1.7 + 1.36); } for (let i = 0; i < 30; i++) g.box(x, y + .4 + i * .5, z + 19 - i * .54, 5, .5, .7, '#d8c89a', 0, .03); city.ramps.push({ x, z: z + 10.6, w: 5, l: 17, h: 15.6, d: 2, base: y - .2 }); for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) g.box(x + a, y + 17.6, z + b, .8, 4, .8, '#c7b688', 0, .05); g.box(x, y + 20, z, 6.4, .9, 6.4, '#a8966c', 0, .06, K.studs); g.soft(x, y + 17, z, 1.4, 2, 1.2, .3, '#f2c230', K.chrome); g.soft(x, y + 18.4, z, 1.1, 1, 1, .3, '#f2c230', K.chrome); for (const e of [-.25, .25]) g.box(x + e, y + 18.5, z + .5, .2, .2, .1, '#3bd16f', K.glow); spot('temple', x, z + 24);
  for (let i = 0; i < 24; i++) g.box(x, .9 + Math.sin(i / 23 * Math.PI) * .7, z + 27 + i * 4.1, 3.6, .25, 3.9, i % 2 ? '#9a7a55' : '#8a6a48', 0, .03); city.ramps.push({ x, z: z + 76, w: 3.6, l: 104, h: .001, d: 0, base: 1.5, bridge: true });
  for (let i = 0; i < 9; i++) { const a = 2.2 + i * .28, X = 1480 + Math.cos(a) * 122, Z = 110 + Math.sin(a) * 122, Y = Math.max(.8, H(city, X, Z)); g.cbox(X - 2.6, Y, Z - 2.6, 5.2, 3, 5.2, '#d9b98a', K.wall); for (let q = 0; q < 4; q++) g.box(X, Y + 3.2 + q * .6, Z, 7 - q * 1.7, .62, 7 - q * 1.7, q % 2 ? '#c9a24a' : '#b8913f', 0, .05); g.box(X, Y + 1.1, Z + 2.65, 1.1, 2.1, .1, '#6b4a33'); city.solid(X - 2.6, Z - 2.6, X + 2.6, Z + 2.6, Y + 4); for (let q = 0; q < 4; q++) g.box(X - 2 + q * 1.3, Y + 2.9, Z + 2.8, .16, .2, .16, ['#ff4a3b', '#3bd16f', '#ffc83b', '#4ab8ff'][q], K.neon, .03); }
  { const X = 1640, Z = 250, Y = H(city, X, Z); for (let i = 0; i < 12; i++) g.box(X + (i % 3 - 1) * 2.2, Y + 9 - Math.floor(i / 3) * 4, Z + Math.floor(i / 3) * 1.4, 2.1, 5, .6, i % 2 ? '#a8e0ee' : '#dff3fa', K.glass, .05); } pad(city, g, 1330, H(city, 1330, 20) + .3, 20, 'wasp'); done(city, g, 1480, 130, 170); spot('keys', 1210, 150); city.craftPads.push({ k: 'dart', x: 1400, z: 70, h: 1 }, { k: 'gull', x: 1100, z: -60, h: 0 }); for (const [k, X, Z] of [['velvet', 1214, 158], ['sandfly', 1220, 164], ['pedal', 1206, 160]]) city.parking.push({ x: X, z: Z, h: 1, y: H(city, X, Z), kind: k }); }
function ring(city, R) { const g = new Geo(); city.dg = g; const y = .9; for (const e of [-8.6, 8.6]) { g.box(1450, y + 4, -592 + e, 1, 8.4, 1, '#26282b', 0, .05); city.solid(1449.5, -592 + e - .5, 1450.5, -592 + e + .5, 9); } g.box(1450, y + 8.6, -592, 1.6, 2, 18.4, '#d8302a', 0, .06, K.studs); city.sign('Gasket Ring', 1449.1, y + 8.6, -592, 13, 1.6, -Math.PI / 2, '#d8302a', '#fff'); city.sign('Gasket Ring', 1450.9, y + 8.6, -592, 13, 1.6, Math.PI / 2, '#d8302a', '#fff'); for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) g.box(1449.6 + j * .8, y + .15, -597.5 + i * 1, .8, .03, 1, (i + j) % 2 ? '#fff' : '#17181a', 0, .002); for (let i = 0; i < 5; i++) g.box(1449.1, y + 7.2, -596 + i * 2, .2, .7, .7, '#ff3b2f', K.neon, .1);
  for (const [X, w] of [[1390, 60], [1520, 60]]) for (let r = 0; r < 7; r++) { g.box(X, H(city, X, -626) + .5 + r * .9, -612 - r * 1.5, w, .9, 1.5, r % 2 ? '#8a8f94' : '#9aa0a5', 0, .03); for (let q = 0; q < w / 1.1; q++) if (R() < .5) g.soft(X - w / 2 + .6 + q * 1.1, H(city, X, -626) + 1.35 + r * .9, -612 - r * 1.5, .6, .9, .5, .15, ['#d8302a', '#1f77b8', '#f2c230', '#f4f1ea', '#2f9a58', '#e8772a'][Math.floor(R() * 6)]); if (!r) city.solid(X - w / 2, -623, X + w / 2, -611, 9); }
  { const X = 1400, Z = -574, Y = H(city, X, Z); for (let i = 0; i < 5; i++) { g.cbox(X + i * 9 - 10, Y - .5, Z + 6, 8.8, 5, 9, i % 2 ? '#f4f1ea' : '#d8302a', K.wall, .03, K.studs); g.box(X + i * 9 - 5.6, Y + 1.8, Z + 5.94, 6.4, 3.6, .16, '#26282b'); } city.solid(X - 10, Z + 6, X + 35, Z + 15, Y + 5); }
  for (let k = 0; k < 90; k++) { const p = city.paths.find(p => p.ring).pts, i = Math.floor(k / 90 * (p.length - 2)), a = p[i], b = p[i + 1], l = hyp(b[0] - a[0], b[1] - a[1]), s = k % 2 ? 1 : -1, X = a[0] + (b[1] - a[1]) / l * 9.4 * s, Z = a[1] - (b[0] - a[0]) / l * 9.4 * s; if (Math.abs(X - 1464) < 26 && Z < -580 && Z > -605) continue; for (let q = 0; q < 3; q++) g.cyl(X, H(city, X, Z) + q * .36, Z, .6, .34, 14, q % 2 ? '#f4f1ea' : '#d8302a', K.rubber, 'y', .6, .1); } pad(city, g, 1560, H(city, 1560, -560) + .3, -560, 'wasp'); done(city, g, 1450, -600, 130); spot('ring', 1446, -572); ['needle', 'sports', 'howler', 'zephyrine', 'arclite'].forEach((k, i) => city.parking.push({ x: 1404 + i * 9, z: -573, h: Math.PI, y: H(city, 1404 + i * 9, -573), kind: k })); }

// From far away a bridge is a deck and two red gates; the cables and planks only appear up close
function spans(city) { for (const f of city.far.filter(f => f.bridge)) { const b = city.bridges.slice().sort((p, q) => Math.hypot((p.x0 + p.x1) / 2 - f.x, (p.z0 + p.z1) / 2 - f.z) - Math.hypot((q.x0 + q.x1) / 2 - f.x, (q.z0 + q.z1) / 2 - f.z))[0], L = b.along ? b.x1 - b.x0 : b.z1 - b.z0, W = b.along ? b.z1 - b.z0 : b.x1 - b.x0, m = b.along ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2, a = b.along ? b.x0 : b.z0, g = new Geo(), n = Math.max(4, Math.round(L / 14)), at = t => b.along ? [a + t, m] : [m, a + t]; for (let i = 0; i < n; i++) { const [x, z] = at((i + .5) * L / n), y = city.height(x, z); g.box(x, y - .35, z, b.along ? L / n + .3 : W, .7, b.along ? W : L / n + .3, '#4a4e55', 0, .02); g.box(x, y + .9, z, b.along ? L / n + .3 : W, .12, b.along ? W : L / n + .3, '#dfe3e2', 0, .01); } let last = -99; for (let t = 2; t < L - 2; t += 1) { const [x, z] = at(t); for (const o of [-1, 1]) { const X = b.along ? x : m + o * W / 2, Z = b.along ? m + o * W / 2 : z, q = city.blocked(X, 12, Z) || city.blocked(b.along ? X : X - o * .8, 12, b.along ? Z - o * .8 : Z); if (q && q.h > 14 && t - last > 8) { last = t; for (const e of [-1, 1]) g.box(b.along ? x + .6 : m + e * W / 2, q.h / 2 - 2, b.along ? m + e * W / 2 : z + .6, 1.4, q.h + 4, 1.4, '#c9302a', 0, .03); for (const k of [.62, .8, .97]) g.box(b.along ? x + .6 : m, q.h * k, b.along ? m : z + .6, b.along ? 1 : W, 1, b.along ? W : 1, '#c9302a', 0, .03); } } } const M = city.mesh(g, { cast: false }); M.visible = false; M.layers.enable(1); f.lowM = M; } }

// Glasswater Coast. Road knots are shared by traffic, navigation and terrain.
const coast={id:'coast',name:'Glasswater Coast',warm:1,x:-880,z:-1000,rx:620,rz:322};
const lines=[
 [[-320,-780],[-320,-840],[-320,-920],[-320,-1000],[-320,-1080],[-320,-1150]],
 [[-560,-840],[-480,-840],[-400,-840],[-320,-840]],
 [[-560,-920],[-480,-920],[-400,-920],[-320,-920]],
 [[-560,-1000],[-480,-1000],[-400,-1000],[-320,-1000]],
 [[-560,-1080],[-480,-1080],[-400,-1080],[-320,-1080]],
 ...[-560,-480,-400].map(x=>[-840,-920,-1000,-1080].map(z=>[x,z])),
 [[-320,-1150],[-380,-1200],[-510,-1210],[-620,-1180],[-760,-1200],[-880,-1230,6],[-1010,-1190,17],[-1120,-1170,24],[-1250,-1160,10],[-1350,-1110],[-1370,-990],[-1340,-860],[-1260,-800],[-1120,-810],[-1000,-780],[-880,-795],[-760,-780],[-640,-820],[-560,-840]],
 [[-560,-1000],[-660,-1000],[-760,-980],[-870,-1000],[-980,-990],[-1120,-990],[-1260,-990],[-1370,-990]],
 [[-760,-1200],[-735,-1100],[-760,-980],[-780,-870],[-760,-780]],
 [[-1120,-1170,24],[-1125,-1145,23.7],[-1130,-1125,21.5],[-1140,-1080,11],[-1120,-990],[-1100,-900],[-1120,-810]],
];
ROADS.coast=lines.map(l=>l.map(([x,z,h=1.2])=>[x,z,z===-780 && x===-320 ? .26 : h]));
const districts=[
 ['Prism Beach',-405,-898],['Glasswater',-481,-1052],['Saltworks',-648,-1154],
 ['Heron Sound',-873,-850],['Lantern Ridge',-1110,-1210],['Tidebreak',-1320,-900]
];
function coastProfile(x,z,n,big){
 const rad=(a,b,w,d)=>Math.hypot((x-a)/w,(z-b)/d);
 const edge=Math.min(rad(-892,-1000,608,310),rad(-455,-995,212,283),rad(-348,-851,86,93),rad(-1240,-995,221,253));
 const shore=edge+.09*(big(x*.017,z*.017)-.5)+.045*(n(x*.044,z*.044)-.5);
 const lagoon=Math.min(rad(-932,-889,116,69),rad(-642,-900,55,45),rad(-890,-1100,114,68),rad(-1222,-900,59,57));
 const d=Math.min((1-shore)*175,(lagoon-1)*45+16*(big(x*.035,z*.035)-.5));
 if(d<-5)return [-6,0];
 if(d<10)return [Math.max(-4.8,d*.154-.38),0];
 const ridge=Math.max(0,1-rad(-1100,-1195,248,158));
 return [1.12+ridge*(41+17*n(x*.02,z*.02))+ (x< -580?1.6*big(x*.017,z*.017):0),0];
}
function glasswater(city){
 const R=seeded(861),G=city.isles.find(g=>g.id==='coast');
 G.districts=districts;G.blocks=[];
 city.coastPins=[];
 const pin=(name,sub,x,z)=>city.coastPins.push({name,sub:'Glasswater Coast · '+sub,x,z,i:'dot',cat:'Coast',c:'#097c83'});
 const local=(x,z)=>{const i=Math.floor((x-G.X0)/C),j=Math.floor((z-G.Z0)/C);return j*G.nx+i};
 const finishes=['#ff9b80','#61d8cf','#ffde8d','#f8ebe0','#91bbeb','#ec8da7'];
 const ivory='#fff2d2',dark='#233b54',gold='#ffb536';
 function block(g,x,z,w,d,h,tint){
   let y=city.height(x,z);
   if(y<0)return;
   const hotel=x>-395;
   if(hotel)h+=16;
   const top=y+h;
   g.box(x,top/2-1,z,w,top+2,d,tint,K.wall,.08);
   for(let j=3;j<h-1;j+=4){
     g.box(x,y+j,z,w+.19,hotel?3.72:1.94,d+.19,hotel?'#368699':dark,K.glass,.03);
     g.box(x,y+j-1,z,w+1,.24,d+1,ivory,0,.03);
   }
   if(hotel)for(const s of [-1,1])for(let n=-2;n<=2;n++){
     g.box(x+s*(w/2+.18),y+h/2,z+n*d*.205,.32,h,.27,ivory);
     g.box(x+n*w*.205,y+h/2,z+s*(d/2+.18),.27,h,.32,ivory);
   }
   g.box(x,top,z,w+1,.48,d+1,ivory,K.studs,.04);
   g.box(x,top+1,z,w*.4,1.8,d*.45,tint);
   g.box(x,y+1.5,z+d/2,3,3,.3,dark,K.glass);
   g.box(x,y+3.2,z+d/2+1,6,.4,2.6,gold);
   city.solid(x-w/2,z-d/2,x+w/2,z+d/2,top+1.9);
   G.blocks.push([x-w/2,z-d/2,w,d]);
 }
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
   const X=-520+80*i,Z=-1040+80*j,g=new Geo();
   for(const a of [-1,1])for(const b of [-1,1]){
     const x=X+a*14,z=Z+b*15;
     if(i===1&&j===1)continue;
     block(g,x,z,19+R()*4,21,7+4*Math.floor(R()*(j===0?14:5)),finishes[Math.floor(R()*6)]);
   }
   if(i===1&&j===1){
     pad(city,g,X,1.32,Z,'wasp');
     for(const s of [-1,1])for(const t of [-1,1])city.prop('palm',X+s*19,Z+t*19,0,city.height(X+s*19,Z+t*19));
   }
   for(let u=-24;u<=24;u+=16)for(let s of [-1,1]){
     city.prop('palm',X+u,Z+s*30,R()*6,city.height(X+u,Z+s*30));
     city.prop('lamp',X+s*30,Z+u,0,city.height(X+s*30,Z+u));
   }
   city.parking.push({x:X+30,z:Z,h:0,y:city.height(X+30,Z),want:true});
   done(city,g,X,Z,72);
 }
 // Beachfront highway and lookout
 for(const z of [-809,-969]){
   const x=-320,y=city.height(x,z),g=new Geo();
   for(const s of [-1,1]){
     g.box(x+s*8,y+4,z,.28,8,.36,dark);
     const a=x+s*3.67;
     g.box(a,y+6.85,z,7.1,2.15,.24,ivory);
     city.sign(s===1?'Prism Beach ↑':z===-809?'← Paddock':'← Glasswater',a,y+6.94,z+.14,6.94,1.79,0,'#006653','#ffffff');
     g.box(a,y+5.93,z+.15,6.94,.16,.04,gold);
   }
   for(const h of [6,7.8])g.box(x,y+h,z-.21,16,.2,.18,dark);
   done(city,g,x,z,22);
 }
 for(let j=0;j<18;j++){
   const z=-836-j*14,x=-305+Math.sin(j*3)*2;
   city.prop('palm',x,z,j,city.height(x,z),{s:1+(j%3)*.17});
   for(let k=0;k<5;k++){
     const a=x+Math.cos(k*2)*1.5,b=z+Math.sin(k*2)*1.5;
     city.prop(k%2?'tuft':'blooms',a,b,k,city.height(a,b));
   }
 }
 {
   const g=new Geo(),x=-290,z=-937,y=city.height(x,z),red='#ef5139';
   g.box(x,y+5,z,4,10,4,ivory,K.wall);
   g.box(x,y+9.6,z,4.2,.8,4.2,red);
   g.box(x,y+10,z,7,.35,7,dark);
   g.box(x,y+11.4,z,5.3,2.6,5.3,'#24677b',K.glass);
   for(const s of [-1,1]){
     g.box(x+s*3.3,y+11,z,.1,.12,6.7,ivory);
     g.box(x,y+11,z+s*3.3,6.7,.12,.1,ivory);
     for(let i=-3;i<=3;i++){
       g.box(x+s*3.3,y+10.55,z+i,.08,1,.08,ivory);
       g.box(x+i,y+10.55,z+s*3.3,.08,1,.08,ivory);
     }
     for(const t of [-1,1])g.box(x+s*2.65,y+11.4,z+t*2.65,.26,2.8,.26,red);
   }
   for(let i=0;i<7;i++)g.box(x,y+12.8+i*.27,z,8-i,.3,8-i,i?dark:red);
   g.box(x,y+15.7,z,.13,3,.13,ivory);
   g.box(x+.85,y+16.8,z,1.7,.82,.09,red);
   city.solid(x-2,z-2,x+2,z+2,y+10);
   done(city,g,x,z,32);
 }
 // Relay equipment, built on the actual shoulders rather than the carriageway.
 for(const [x,z] of [[-331,-916],[-660,-987],[-870,-989],[-1106,-977],[-1137,-1187],[-777,-763]]){
   const y=city.height(x,z),g=new Geo();
   g.box(x,y+.88,z,1.6,1.76,1.15,'#14636d',K.wall);
   g.box(x,y+1.84,z,1.8,.16,1.35,ivory,K.studs);
   for(let j=0;j<4;j++)g.box(x-.43+j*.29,y+1.28,z+.6,.18,.19,.1,j===0?'#ffc633':'#83ffcc',K.neon);
   g.cyl(x,y+4,z,.1,5,8,dark);
   for(let j=0;j<3;j++)g.box(x,y+5+j*.56,z,2.8-j*.55,.1,.12,ivory);
   g.cyl(x,y+6.6,z,.18,.28,8,'#ff4b30',K.neon);
   city.solid(x-.8,z-.58,x+.8,z+.58,y+1.96);
   done(city,g,x,z,10);
 }
 pin('Prism Beach','Ocean drive and beachfront hotels',-320,-920);
 pin('Glasswater Plaza','Downtown skyline',-480,-1080);
 pin('Sunburst Helipad','Fly a Wasp over the coast',-440,-951);
 pin('Heron Sound','Wetlands and lagoon crossing',-870,-1000);
 pin('Lantern Pass','Mountain switchbacks',-1010,-1190);
 pin('West Ferry Road','Waterfront drive',-1260,-800);
 pin('Gridline Paddock','Haas VF-24 F1 starting bay',-333,-849);
 pin('South Causeway','Return to Port Clutch',-320,-780);
 const sites=[
 ['Saltworks','Container depot',-660,-1000,0],
 ['Beacon 12','Striped coastal lighthouse',-380,-1200,1],
 ['Orchid Court','Roadside motel',-760,-780,2],
 ['Lantern Ridge','Hilltop radio mast',-1120,-1170,3],
 ['Tidebreak','Fishing village',-1370,-990,4],
 ['Sailcloth Farm','Wind turbines',-1120,-810,5],
 ['Pelican Point','Lookout over the marsh',-760,-1200,1],
 ['Bluefin Row','Pastel cottages',-1260,-990,2]
 ];
 for(const [name,sub,x,z,type] of sites){
   pin(name,sub,x,z);
   const g=new Geo(),X=x+(type===1?-26:25),Z=z+(type===5?-38:25),y=city.height(X,Z);
   if(type===0){
     for(let i=0;i<4;i++)for(let j=0;j<3;j++){
       const a=X+i*12,b=Z+j*6;
       g.box(a,2.8,b,11,3.2,5,finishes[(i+j)%6],K.studs);
       city.solid(a-5.5,b-2.5,a+5.5,b+2.5,4.4);
     }
     for(let s of [-1,1])g.box(X+18+s*24,10,Z+6,2,20,2,gold);
     g.box(X+18,20,Z+6,56,2,2,gold);
   }else if(type===1||type===3){
     for(let i=0;i<8;i++)g.cyl(X,y+2+i*4,Z,type===3?1.1:5-i*.34,4,16,i%2?ivory:'#ec473f');
     g.cyl(X,y+32,Z,4.6,1,16,dark);g.cyl(X,y+34,Z,2.4,3,16,gold,K.neon);
     g.cyl(X,y+36,Z,3.5,1,16,dark);
     city.solid(X-3,Z-3,X+3,Z+3,y+36);
   }else if(type===5){
     for(let j=0;j<3;j++){
       const a=X+j*34,b=city.height(a,Z);
       g.cyl(a,b+14,Z,1,28,10,ivory);
       city.solid(a-1,Z-1,a+1,Z+1,b+28);
       for(let k=0;k<3;k++)for(let l=1;l<=7;l++){
         const t=k*2.094+j*.34;
         g.box(a+Math.cos(t)*l*1.8,b+28+Math.sin(t)*l*1.8,Z+1.5,2,2,.65,l===7?gold:ivory);
       }
     }
   }else{
     for(let i=0;i<3;i++)for(let j=0;j<2;j++)block(g,X+i*20,Z+j*20,15,14,type===4?6:10,finishes[i+j]);
   }
   done(city,g,X+20,Z,86);
 }
 for(let i=0;i<1800;i++){
   const x=-1480+R()*1230,z=-1320+R()*640,q=local(x,z),y=G.H[q];
   if(!(y>.12)||G.T[q]||lines.some(l=>l.some(([a,b])=>Math.hypot(x-a,z-b)<14)))continue;
   if(x>-584&&z>-1100&&z< -810||sites.some(([,,a,b])=>Math.abs(x-a-37)<62&&Math.abs(z-b-28)<40))continue;
   let clear=true;
   for(const offset of [-1,1,-G.nx,G.nx])if(G.T[q+offset])clear=false;
   if(clear)city.prop(y>9?'pine':x< -700&&x> -1060?'jungle':'palm',x,z,R()*6,y,{s:.8+R()*.9});
 }
}
