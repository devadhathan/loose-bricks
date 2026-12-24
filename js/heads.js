// Moulded heads, printed expressions, fitted hair and graphic tees.
import { addBody } from './body.js';
import { Geo, K, rgb, clamp, lerp } from './core.js';
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k), sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// Surface nets: turns a distance function into a mesh. tint(x,y,z) darkens creases or warms cheeks
export function sculpt(g, F, lo, hi, st, tint, col = '#fff', kind = 0) {
  const [x0, y0, z0] = lo, nx = Math.ceil((hi[0] - x0) / st) + 1, ny = Math.ceil((hi[1] - y0) / st) + 1, nz = Math.ceil((hi[2] - z0) / st) + 1, V = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), sx = 1, sy = nx, sz = nx * ny, C = rgb(col);
  // coarse first: far from the surface nothing needs measuring finely
  for (let k = 0; k < nz; k += 3) for (let j = 0; j < ny; j += 3) for (let i = 0; i < nx; i += 3) { const v = F(x0 + Math.min(i + 1, nx - 1) * st, y0 + Math.min(j + 1, ny - 1) * st, z0 + Math.min(k + 1, nz - 1) * st), far = Math.abs(v) > st * 4.2; for (let c = k; c < Math.min(k + 3, nz); c++) for (let b = j; b < Math.min(j + 3, ny); b++) for (let a = i; a < Math.min(i + 3, nx); a++) V[a + b * sy + c * sz] = far ? v : F(x0 + a * st, y0 + b * st, z0 + c * st); }
  const N = (x, y, z) => { const e = .003, a = F(x + e, y, z) - F(x - e, y, z), b = F(x, y + e, z) - F(x, y - e, z), c = F(x, y, z + e) - F(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l, l / (2 * e)]; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const o = i + j * sy + k * sz; let m = 0; for (let c = 0; c < 8; c++) if (V[o + (c & 1) * sx + (c >> 1 & 1) * sy + (c >> 2) * sz] < 0) m |= 1 << c; if (!m || m === 255) continue;
    let X = 0, Y = 0, Z = 0, q = 0; for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) { if (c >> a & 1) continue; const d = c | 1 << a; if ((m >> c & 1) === (m >> d & 1)) continue; const s0 = V[o + (c & 1) + (c >> 1 & 1) * sy + (c >> 2) * sz], s1 = V[o + (d & 1) + (d >> 1 & 1) * sy + (d >> 2) * sz], t = s0 / (s0 - s1); X += (c & 1) + (a === 0 ? t : 0); Y += (c >> 1 & 1) + (a === 1 ? t : 0); Z += (c >> 2) + (a === 2 ? t : 0); q++; }
    let x = x0 + (i + X / q) * st, y = y0 + (j + Y / q) * st, z = z0 + (k + Z / q) * st; for (let t = 0; t < 2; t++) { const n = N(x, y, z), d = clamp(F(x, y, z) / Math.max(n[3], .3), -st * .6, st * .6); x -= n[0] * d; y -= n[1] * d; z -= n[2] * d; } const n = N(x, y, z), t = tint ? tint(x, y, z) : 1; id[o] = g.count; g.p.push(x, y, z); g.n.push(n[0], n[1], n[2]); Array.isArray(t) ? g.c.push(C[0] * t[0], C[1] * t[1], C[2] * t[2]) : g.c.push(C[0] * t, C[1] * t, C[2] * t); g.k.push(kind); }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? g.i.push(a, b, c, a, c, d) : g.i.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = i + j * sy + k * sz, s = V[o] < 0; if (s !== V[o + 1] < 0) quad(id[o - sy - sz], id[o - sz], id[o], id[o - sy], s); if (s !== V[o + sy] < 0) quad(id[o - 1 - sz], id[o - 1], id[o], id[o - sz], s); if (s !== V[o + sz] < 0) quad(id[o - 1 - sy], id[o - sy], id[o], id[o - 1], s); }
  return g; }
// Hair follows the same barrel as the plastic head, with a small clearance.
const radius = .282;
const skull = (x, y, z) => Math.max(Math.hypot(x, z) - radius, Math.abs(y - .263) - .26);
const ball = (x, y, z, a, b, c, r) => { const q = Math.hypot((x) / a, (y) / b, (z) / c); return (q - 1) * Math.min(a, b, c); };
const onHead = (x, y, lift) => {
  const nx = x / radius, nz = Math.sqrt(1 - nx * nx);
  return [nx * (radius + lift), y, nz * (radius + lift), nx, 0, nz];
};
// A printed shape. pts is a closed outline, sheet says where the surface is
function print(g, sheet, pts, col, lift, rings = 2, raw = K.raw) { const C = rgb(col), b = g.count, n = pts.length; let cx = 0, cy = 0; for (const p of pts) { cx += p[0] / n; cy += p[1] / n; } const put = (x, y) => { const q = sheet(x, y, lift); g.p.push(q[0], q[1], q[2]); g.n.push(q[3], q[4], q[5]); g.c.push(...C); g.k.push(raw); }; put(cx, cy); for (let r = 1; r <= rings; r++) for (const p of pts) put(lerp(cx, p[0], r / rings), lerp(cy, p[1], r / rings)); let A = 0; for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; } const T = (a, c, d) => A > 0 ? g.i.push(a, c, d) : g.i.push(a, d, c); for (let i = 0; i < n; i++) { const j = (i + 1) % n; T(b, b + 1 + i, b + 1 + j); for (let r = 0; r < rings - 1; r++) { const o = b + 1 + r * n; T(o + i, o + n + i, o + n + j); T(o + i, o + n + j, o + j); } } }
// A printed line of changing thickness
function ink(g, sheet, pts, w, col, lift, seg = 14) { const C = rgb(col), b = g.count, at = t => { const n = pts.length - 1, f = Math.min(t * n, n - 1e-6), i = f | 0, u = f - i, P = k => pts[clamp(k, 0, n)], [a, p, q, r] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; return [0, 1].map(k => .5 * (2 * p[k] + (q[k] - a[k]) * u + (2 * a[k] - 5 * p[k] + 4 * q[k] - r[k]) * u * u + (3 * p[k] - a[k] - 3 * q[k] + r[k]) * u * u * u)); }; for (let i = 0; i <= seg; i++) { const t = i / seg, p = at(t), q = at(Math.min(1, t + .01)), o = at(Math.max(0, t - .01)), dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1, h = (typeof w === 'function' ? w(t) : w) / 2; for (const s of [-1, 1]) { const v = sheet(p[0] - dy / l * h * s, p[1] + dx / l * h * s, lift); g.p.push(v[0], v[1], v[2]); g.n.push(v[3], v[4], v[5]); g.c.push(...C); g.k.push(K.raw); } if (i) { const c = b + i * 2; g.i.push(c - 2, c, c - 1, c - 1, c, c + 1); g.i.push(c - 2, c - 1, c, c - 1, c + 1, c); } } }
const oval = (x, y, a, b, n = 20, top = 1, tilt = 0) => Array.from({ length: n }, (_, i) => { const t = i / n * 6.28319, c = Math.cos(t) * a, s = Math.sin(t) * b * (Math.sin(t) > 0 ? top : 1); return [x + c * Math.cos(tilt) - s * Math.sin(tilt), y + c * Math.sin(tilt) + s * Math.cos(tilt)]; });
const DARK = '#15110f';
function eyes(g, o) {
  for (const s of [-1, 1]) {
    const x = s * .104, y = .284;
    print(g, onHead, oval(x, y, .035, .042, o.lo ? 12 : 24, o.lid ?? 1), DARK, .004);
    print(g, onHead, oval(x - .009, y + .014, .009, .009, 10), '#fff', .007);
    if (o.lash) ink(g, onHead, [[x, y + .03], [x + s * .03, y + .026], [x + s * .045, y + .04]], .009, DARK, .005);
  }
}
const line = (p, w, c, z = .0045, s = 14) => g => ink(g, onHead, p, w, c, z, s), taper = (w, e = .25) => t => w * (e + (1 - e) * Math.sin(t * 3.1416));
const FACES = {
  // easy smile
  head: { m: [line([[-.085, .122], [-.045, .101], [0, .095], [.045, .101], [.088, .126]], taper(.013), '#4a1c18', .005), line([[-.03, .071], [0, .067], [.03, .071]], taper(.006, 0), '#8a4a3a', .004, 6)] },
  // big grin
  headB: { m: [g => { print(g, onHead, [[-.1, .142], [-.05, .134], [0, .132], [.05, .134], [.1, .142], [.085, .098], [.05, .068], [0, .057], [-.05, .068], [-.085, .098]], '#4a1218', .004); print(g, onHead, [[-.09, .137], [-.045, .13], [0, .128], [.045, .13], [.09, .137], [.078, .112], [.04, .104], [0, .102], [-.04, .104], [-.078, .112]], '#fdfcf8', .0065); print(g, onHead, oval(0, .074, .04, .014, 14), '#d9626a', .0065); }, line([[-.112, .152], [-.103, .142], [-.104, .13]], .006, '#4a1c18', .007, 5), line([[.112, .152], [.103, .142], [.104, .13]], .006, '#4a1c18', .007, 5)] },
  // seen it all
  headC: { lid: .6, m: [line([[-.07, .112], [-.02, .109], [.03, .111], [.075, .122]], taper(.013), '#3f1a16', .005)] },
  // lashes and full lips
  headD: { lash: 1, lid: .88, m: [g => { print(g, onHead, [[-.062, .119], [-.034, .129], [-.012, .133], [0, .129], [.012, .133], [.034, .13], [.066, .123], [.034, .113], [0, .11], [-.034, .112]], '#8f3f38', .0045); print(g, onHead, [[-.056, .117], [-.03, .112], [0, .11], [.03, .112], [.06, .12], [.034, .1], [0, .093], [-.034, .099]], '#a9564c', .0045); print(g, onHead, oval(.004, .103, .013, .003, 10), '#d89a8c', .007, 1); }, line([[-.082, .126], [-.04, .113], [0, .11], [.04, .113], [.088, .131]], taper(.0085), '#2a1210', .008), g => print(g, onHead, oval(.108, .152, .0065, .0065, 8), '#3a1f18', .004, 1)] },
  // freckles and a crooked smirk
  headE: { lash: 1, m: [line([[-.06, .107], [-.02, .101], [.035, .108], [.085, .137]], taper(.012), '#4a1c18', .005), line([[.092, .15], [.1, .138], [.098, .124]], .0055, '#6a2c22', .005, 5), g => { for (const [x, y] of [[.1, .222], [.13, .205], [.152, .226], [.118, .188], [.165, .2], [.082, .2]]) for (const s of [-1, 1]) print(g, onHead, oval(s * x + (s > 0 ? .004 : 0), y, .0055, .005, 7), '#8f4a2c', .003, 1); }] },
  // laugh lines
  headF: { lid: .72, m: [line([[-.078, .118], [-.04, .1], [0, .095], [.04, .1], [.08, .12]], taper(.012), '#4a1c18', .005), ...[-1, 1].flatMap(s => [line([[s * .066, .2], [s * .1, .165], [s * .108, .125]], taper(.0065, 0), '#7a4030', .004, 8), line([[s * .172, .322], [s * .192, .334]], taper(.005, .3), '#7a4030', .004, 4), line([[s * .173, .304], [s * .195, .303]], taper(.005, .3), '#7a4030', .004, 4)]), line([[-.09, .452], [0, .46], [.09, .452]], taper(.0055, 0), '#7a4030', .004, 10)] } };
const BROWS = { head: [0, .012, 0], headB: [.008, .014, 0], headC: [-.012, -.004, .02], headD: [.006, .02, 0], headE: [.002, .012, .016], headF: [.004, .008, 0] };
export const FACE_IDS = Object.keys(FACES);
// ---------- hair ----------
const seg = (x, y, z, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - lerp(a[3], b[3], t); };
// a lock of hair is a bent, tapering rope: start, middle, end, thick, thin
const lock = (a, m, b, r0, r1, n = 5) => { const P = []; let lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, q = [0, 1, 2].map(k => a[k] * u * u + m[k] * 2 * u * t + b[k] * t * t), r = lerp(r0, r1, t * t) * (t < .15 ? .85 + t : 1); q.push(r); P.push(q); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k] - r); hi[k] = Math.max(hi[k], q[k] + r); } } return { P, lo, hi }; };
const locks = (L, x, y, z, k, d, out) => { let m = 9, n2 = 9; for (const l of L) { const bx = Math.max(l.lo[0] - x, 0, x - l.hi[0]), by = Math.max(l.lo[1] - y, 0, y - l.hi[1]), bz = Math.max(l.lo[2] - z, 0, z - l.hi[2]), far = Math.hypot(bx, by, bz); if (far > .09) { d = Math.min(d, far + .01); continue; } let q = 9; for (let i = 0; i < l.P.length - 1; i++) q = Math.min(q, seg(x, y, z, l.P[i], l.P[i + 1])); if (q < m) { n2 = m; m = q; } else if (q < n2) n2 = q; d = smin(d, q, k); } if (out) { out[0] = m; out[1] = n2; } return d; };
// everything in front of the hairline is cut away so the face shows
const hole = (x, y, z, top = .43, side = .222) => { const a = Math.abs(x) - side + Math.max(0, y - top + .1) * .55, b = y - top + x * x * 1.1, c = .05 - z; return Math.max(a, b, c); };
const TAU = 6.28319, ring = (a, y, r) => [Math.sin(a) * r, y, Math.cos(a) * r];
const groove = (u, n, d) => Math.abs(Math.sin(u * n)) * d;
const HAIR = {
  // hairA: short sides, a thick swept top
  hairA: () => { const L = []; for (let i = 0; i < 9; i++) { const t = i / 8, x = lerp(-.21, .2, t); L.push(lock([x - .05, .5, -.2 + Math.abs(t - .5) * .1], [x - .02, .655 - Math.abs(t - .45) * .1, .04], [x + .085, .53 + .05 * Math.sin(t * 3), .285 - Math.abs(x) * .32], .062, .026)); } for (let i = 0; i < 4; i++) L.push(lock([-.1 + i * .08, .57, .02], [-.02 + i * .075, .665, .14], [.07 + i * .058, .545 - i * .012, .3 - i * .026], .05, .018)); return { lo: [-.36, .02, -.36], hi: [.36, .7, .36], f: (x, y, z, o) => { let d = skull(x, y, z) - .02 - .016 * sst(.3, .46, y); d = smax(d, .13 + .12 * sst(-.12, .12, z) - y, .03); d = smax(d, -hole(x, y, z, .44, .235), .02); return locks(L, x, y, z, .055, d, o); } }; },
  // hairB: a moulded bob, combed over from a side parting and flicked at the ends
  hairB: () => { const PX = .1, L = [lock([PX, .575, .13], [-.08, .66, .27], [-.245, .43, .235], .075, .062, 7), lock([-.21, .47, .24], [-.315, .33, .235], [-.27, .13, .2], .062, .034, 6), lock([PX, .575, .13], [.22, .59, .24], [.265, .42, .19], .055, .05, 6), lock([.255, .45, .19], [.325, .3, .19], [.275, .12, .17], .052, .03, 6)];
    return { lo: [-.46, -.06, -.46], hi: [.46, .72, .4], f: (x, y, z, o) => { const a = Math.atan2(x, z + .02), t = clamp((.56 - y) / .5, 0, 1), th = .05 + .05 * Math.sin(t * 2.6) + .022 * sst(.8, 1, t), flow = Math.atan2(x - PX, z + .05) * 11 + (y - .5) * (y < .5 ? 2.5 : 0) * Math.sign(x - PX), comb = Math.abs(Math.sin(flow)) ** .6; let d = skull(x, Math.max(y, .1), z) - th - .011 * comb; d += .02 * Math.exp(-(((x - PX) / .02) ** 2)) * sst(.5, .58, y) * sst(-.2, 0, z); const hem = .055 + .022 * Math.sin(a * 5) + .05 * sst(1.6, .7, Math.abs(a)); d = smax(d, hem - y, .045); d = smax(d, -Math.max(Math.hypot(x, z) - .272, y - .26), .03); d = smax(d, -hole(x, y, z, .44, .222), .03); const c = locks(L, x, y, z, .05, d, null); if (o) { o[0] = 0; o[1] = .002 + comb * .03; } return c - 0; } }; },
  // curls: a cloud of coils
  curls: () => { const B = []; for (let i = 0; i < 120; i++) { const y = 1 - (i + .5) / 120 * 2, a = i * 2.39996, r = Math.sqrt(1 - y * y), k = 1 + ((i * 7) % 5) * .012, p = [Math.cos(a) * r * .335 * k, .345 + y * .3 * k, Math.sin(a) * r * .33 * k - .02]; if (p[1] < .1 || (p[2] > .1 && p[1] < .45 && Math.abs(p[0]) < .24)) continue; B.push([...p, .055 + ((i * 3) % 4) * .006]); } return { lo: [-.46, .02, -.46], hi: [.46, .74, .42], f: (x, y, z, o) => { let d = skull(x, y, z) - .045, m = 9, n2 = 9; d = smax(d, .1 - y, .04); d = smax(d, -hole(x, y, z, .44, .225), .02); for (const b of B) { const q = Math.hypot(x - b[0], y - b[1], z - b[2]) - b[3]; if (q < m) { n2 = m; m = q; } else if (q < n2) n2 = q; if (q < .1) d = smin(d, q, .02); } if (o) { o[0] = m; o[1] = n2; } return Math.min(d, Math.max(m, d - .001)); } }; },
  // pony: combed back into a high tail
  pony: () => { const L = [lock([0, .5, -.24], [.02, .72, -.42], [.06, .36, -.52], .066, .078, 7), lock([.03, .48, -.27], [.1, .6, -.48], [.12, .2, -.45], .05, .05, 7), lock([-.03, .48, -.27], [-.08, .62, -.46], [-.05, .12, -.44], .055, .03, 7), lock([0, .5, -.28], [0, .5, -.54], [.03, .06, -.4], .05, .016, 7), lock([-.13, .5, .2], [-.25, .46, .24], [-.268, .2, .15], .022, .008), lock([.14, .5, .2], [.26, .46, .22], [.272, .24, .14], .02, .007)]; return { lo: [-.36, .0, -.64], hi: [.36, .72, .36], f: (x, y, z, o) => { let d = skull(x, y, z) - .032 + groove(Math.atan2(x, y - .5 + (z + .2) * .2 - .12), 15, .009); d = smax(d, .14 - y + z * .3, .03); d = smax(d, -hole(x, y, z, .465, .238), .02); d = locks(L, x, y, z, .024, d, o); const t = Math.hypot(Math.hypot(x, (y - .515) * .9) - .048, z + .27) - .024; return Math.min(d, t); } }; },
  // locs: long ropes tied nowhere in particular
  locs: () => { const L = []; for (let i = 0; i < 20; i++) { const a = lerp(.86, TAU - .86, i / 19), len = .02 + ((i * 5) % 7) * .022, f = ring(a, .32, .322), w = .034; L.push(lock([Math.sin(a) * .07, .585, Math.cos(a) * .07 - .03], [f[0] * 1.02, .57, f[2]], f, w, w, 4)); L.push(lock(f, ring(a, .2, .35), ring(a + ((i % 3) - 1) * .07, len, .345), w, w * .8, 4)); } for (let i = 0; i < 5; i++) L.push(lock([-.02, .58, -.02], [-.18 + i * .09, .64, .16], [-.2 + i * .1, .475 - Math.abs(i - 2) * .02, .262 - Math.abs(i - 2) * .025], .034, .03, 4)); return { lo: [-.44, -.04, -.44], hi: [.44, .7, .4], f: (x, y, z, o) => { let d = skull(x, y, z) - .02; d = smax(d, .2 - y, .03); d = smax(d, -hole(x, y, z, .46, .225), .02); return locks(L, x, y, z, .01, d, o); } }; },
  // bun: combed up with a twist on top
  bun: () => { const L = []; for (let i = 0; i < 3; i++) { const a = i * 2.094; L.push(lock([Math.cos(a) * .1, .58, Math.sin(a) * .1 - .07], [Math.cos(a + 1.1) * .19, .67, Math.sin(a + 1.1) * .19 - .07], [Math.cos(a + 2.3) * .05, .735, Math.sin(a + 2.3) * .05 - .07], .06, .042, 6)); } L.push(lock([-.12, .5, .2], [-.25, .47, .22], [-.27, .22, .14], .02, .008)); return { lo: [-.36, .05, -.38], hi: [.36, .82, .36], f: (x, y, z, o) => { let d = skull(x, y, z) - .03 + groove(Math.atan2(x, z + .07), 14, .008); d = smax(d, .15 - y + z * .25, .03); d = smax(d, -hole(x, y, z, .465, .236), .02); d = smin(d, ball(x, y - .65, z + .07, .1, .08, .1), .03); return locks(L, x, y, z, .018, d, o); } }; },
  // fade: tight at the sides, flat and sharp on top
  fade: () => ({ lo: [-.38, .1, -.38], hi: [.38, .7, .38], f: (x, y, z) => { let d = skull(x, y, z) - .012 - .052 * sst(.36, .47, y) + .0045 * Math.sin(x * 105) * Math.sin(y * 105) * Math.sin(z * 105); d = smax(d, .2 - y + .1 * sst(-.1, .15, z), .02); d = smax(d, y - .592, .03); return smax(d, -hole(x, y, z, .455, .225), .012); } }),
  // beard: full, combed down
  beard: () => { const L = []; for (let i = 0; i < 9; i++) { const a = lerp(-1.12, 1.12, i / 8), c = Math.cos(a); L.push(lock(ring(a, .13, .272), ring(a, .03, .315), [Math.sin(a) * .2, -.075 - c * .035, Math.cos(a) * .3], .045, .016, 4)); } for (const s of [-1, 1]) L.push(lock([s * .008, .176, .3], [s * .07, .184, .3], [s * .125, .118, .272], .021, .009, 4)); return { lo: [-.36, -.18, -.1], hi: [.36, .34, .4], f: (x, y, z, o) => { let d = skull(x, y, z) - .02; d = smax(d, y - .1 - .22 * sst(.17, .27, Math.abs(x)), .025); d = smax(d, .02 - z, .02); d = locks(L, x, y, z, .022, d, o); return smax(d, -Math.max(Math.abs(x) - .075, Math.abs(y - .11) - .024, .1 - z), .014); } }; },
  // hairC: a cap with a bent brim
  hairC: () => ({ lo: [-.36, .28, -.36], hi: [.36, .68, .66], f: (x, y, z) => { let d = skull(x, y - .018, z) - .036 + .004 * Math.exp(-((Math.abs(Math.sin(Math.atan2(x, z) * 3)) / .05) ** 2)); d = smax(d, .405 - y - z * .06, .012); const yb = .418 - x * x * 1.15 - Math.max(0, z - .3) * .12, b = Math.max(Math.hypot(x / .235, (z - .27) / .3) * .235 - .235, .2 - z), br = Math.hypot(Math.max(b + .012, 0), Math.max(Math.abs(y - yb) - .004, 0)) - .013; d = smin(d, br, .012); return Math.min(d, ball(x, y - .6, z, .028, .014, .028)); } }),
  // beanie: ribbed knit, rolled cuff, bobble
  beanie: () => ({ lo: [-.4, .32, -.4], hi: [.4, .84, .4], f: (x, y, z) => { const a = Math.atan2(x, z), rib = .008 * Math.cos(a * 26) * sst(.02, .12, Math.hypot(x, z)); let d = skull(x, y - .06 * sst(.4, .6, y), z) - .04 - rib; d = smax(d, .4 - y, .02); const c = smax(skull(x, .36, z) - .066 - rib * 1.2, Math.abs(y - .44) - .05, .035); d = smin(d, c, .012); const p = [x, y - .7, z], q = Math.hypot(...p) - .082 - .01 * Math.sin(p[0] * 75) * Math.sin(p[1] * 75) * Math.sin(p[2] * 75); return Math.min(d, q); } }),
  // under: what shows below a hat
  under: () => { const L = []; for (let i = 0; i < 12; i++) { const a = lerp(.95, TAU - .95, i / 11), f = ring(a, .38, .3); L.push(lock(f, ring(a, .2, .36), ring(a + (i % 2 ? .1 : -.1), .02 + (i % 3) * .02, .325), .058, .022, 5)); } return { lo: [-.42, -.06, -.42], hi: [.42, .46, .36], f: (x, y, z, o) => { let d = skull(x, y, z) - .02; d = smax(d, .15 - y, .03); d = smax(d, y - .42, .02); d = smax(d, -hole(x, y, z, .5, .24), .02); return locks(L, x, y, z, .024, d, o); } }; } };
export const HAIR_IDS = ['hairA', 'hairB', 'curls', 'pony', 'locs', 'bun', 'fade'];
const santaRed = (x, y, z) => { const P = SL.P; let d = smax(skull(x, y - .02, z) - .034, .44 - y, .02); let q = 9; for (let i = 0; i < P.length - 1; i++) q = Math.min(q, seg(x, y, z, P[i], P[i + 1])); return smin(d, q, .09); }, SL = lock([0, .56, -.02], [.06, .92, -.1], [.36, .56, -.14], .16, .045, 7), fluff = (x, y, z) => .009 * Math.sin(x * 62 + z * 20) * Math.sin(y * 66) * Math.sin(z * 62 - x * 18);
// ---------- printed tees ----------
// Printed graphics sit just above the flat front of the imported shell.
const onTee = (x, y, lift) => [x, y, .202 + lift, 0, 0, 1];
const ABC = { A: [[[0, 0], [.5, 1], [1, 0]], [[.2, .36], [.8, .36]]], B: [[[0, 0], [0, 1], [.75, .94], [.8, .6], [0, .53]], [[0, .53], [.95, .42], [.9, .06], [0, 0]]], C: [[[.95, .85], [.5, 1], [.05, .75], [.05, .25], [.5, 0], [.95, .15]]], D: [[[0, 0], [0, 1], [.7, .9], [.95, .5], [.7, .1], [0, 0]]], E: [[[.9, 1], [0, 1], [0, 0], [.9, 0]], [[0, .52], [.7, .52]]], H: [[[0, 0], [0, 1]], [[.95, 0], [.95, 1]], [[0, .5], [.95, .5]]], I: [[[.5, 0], [.5, 1]]], K: [[[0, 0], [0, 1]], [[.9, 1], [0, .45], [.95, 0]]], L: [[[0, 1], [0, 0], [.85, 0]]], M: [[[0, 0], [.05, 1], [.5, .3], [.95, 1], [1, 0]]], N: [[[0, 0], [0, 1], [.95, 0], [.95, 1]]], O: [[[.5, 0], [.05, .25], [.05, .75], [.5, 1], [.95, .75], [.95, .25], [.5, 0]]], R: [[[0, 0], [0, 1], [.8, .92], [.85, .58], [0, .48]], [[.4, .5], [.95, 0]]], S: [[[.9, .86], [.5, 1], [.08, .8], [.5, .52], [.92, .22], [.5, 0], [.06, .14]]], T: [[[0, 1], [1, 1]], [[.5, 1], [.5, 0]]], U: [[[0, 1], [.03, .2], [.5, 0], [.95, .2], [.95, 1]]], W: [[[0, 1], [.25, 0], [.5, .7], [.75, 0], [1, 1]]] };
const words = (g, s, y, h, w, col, bend = 0) => { const n = s.length, gap = w / n, cw = gap * .74; for (let i = 0; i < n; i++) for (const l of ABC[s[i]] || []) for (let k = 0; k < l.length - 1; k++) { const P = q => { const x = -w / 2 + i * gap + (gap - cw) / 2 + q[0] * cw; return [x, y + q[1] * h - bend * x * x]; }; ink(g, onTee, [P(l[k]), P(l[k + 1])], h * .17, col, .0055, 2); } };
const flip = q => q.map(p => [-p[0], p[1]]);
const PRINTS = {
  pMoth: g => { const c = '#e9dfc4', u = [[.012, .5], [.06, .56], [.13, .585], [.19, .57], [.175, .51], [.12, .47], [.03, .455]], d = [[.012, .46], [.07, .455], [.125, .43], [.115, .375], [.075, .345], [.035, .39]]; for (const f of [q => q, flip]) { print(g, onTee, f(u), c, .004); print(g, onTee, f(d), c, .004); const s = f([[.115, 0]])[0][0]; print(g, onTee, oval(s, .525, .026, .024, 14), '#b8452f', .0065); print(g, onTee, oval(s, .525, .011, .011, 10), '#1c1512', .009, 1); ink(g, onTee, f([[.006, .555], [.03, .595], [.065, .612]]), t => .009 * (1 - t * .5), c, .004, 6); } print(g, onTee, oval(0, .475, .017, .085, 16), c, .0068); words(g, 'MOTH CLUB', .245, .062, .44, c); },
  pTide: g => { print(g, onTee, oval(0, .5, .1, .1, 24), '#f2a33a', .004); for (let i = 0; i < 4; i++) { const y = .475 - i * .034; ink(g, onTee, Array.from({ length: 9 }, (_, k) => [-.17 + k * .0425, y + (k % 2 ? .012 : -.012)]), taper(.019, .2), ['#f4efe2', '#3aa6a0', '#f4efe2', '#3aa6a0'][i], .007, 28); } words(g, 'LOW TIDE', .25, .066, .42, '#f4efe2'); },
  pBolt: g => { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, c = Math.cos(a), s = Math.sin(a); ink(g, onTee, [[c * .115, .465 + s * .115], [c * .168, .465 + s * .15]], t => .016 * (1 - t * .7), '#f4efe2', .004, 3); } print(g, onTee, oval(0, .465, .1, .1, 24), '#c9302a', .004); print(g, onTee, [[.03, .59], [-.055, .455], [-.004, .458], [-.035, .335], [.06, .49], [.008, .487]], '#f7d04a', .0075, 1); words(g, 'STATIC', .235, .07, .38, '#f4efe2'); },
  pTape: g => { const R = (x, y, w, h, c, l) => print(g, onTee, [[x - w, y - h * .8], [x - w * .95, y - h], [0, y - h], [x + w * .95, y - h], [x + w, y - h * .8], [x + w, y], [x + w, y + h * .8], [x + w * .95, y + h], [0, y + h], [x - w * .95, y + h], [x - w, y + h * .8], [x - w, y]], c, l); R(0, .475, .165, .1, '#f4efe2', .004); R(0, .505, .142, .05, '#e8772a', .0065); R(0, .497, .092, .026, '#2a2622', .009); for (const s of [-1, 1]) { print(g, onTee, oval(s * .066, .497, .02, .02, 14), '#f4efe2', .0115, 1); print(g, onTee, oval(s * .066, .497, .009, .009, 8), '#2a2622', .0135, 1); } R(0, .4, .085, .016, '#8a8378', .0065); words(g, 'NO BRAKES', .24, .06, .45, '#f4efe2'); } };
export const PRINT_IDS = Object.keys(PRINTS);
// ---------- build them all, each at two levels of detail ----------
export function heads(o) { const G = () => new Geo(), both = (k, make) => { o[k] = make(false); o[k + '~'] = make(true); };
  const crease = o => { const d = o[1] - o[0]; return lerp(.5, 1.04, sst(-.002, .03, d)); };
  o.headStud = G().cyl(0, .519, 0, .131, .083, 24, '#fff');
  for (const lo of [false, true]) {
    const n = lo ? 20 : 48;
    for (const [k, f] of Object.entries(FACES)) {
      const g = G();
      g.cyl(0, -.094, 0, .154, .12, n, '#fff');
      g.cyl(0, 0, 0, radius, .526, n, '#fff', 0, 'y', radius, .035);
      eyes(g, { ...f, lo });
      for (const draw of f.m) draw(g);
      o[k + (lo ? '~' : '')] = g;
    }
  }
  for (const k in FACES) { const g = o['brow' + k] = G(), [a, b, slant] = BROWS[k]; for (const s of [-1, 1]) { const u = s > 0 ? b : a; ink(g, onHead, [[s * .058, .376 + u - slant], [s * .096, .389 + u], [s * .13, .386 + u], [s * .158, .37 + u]], t => .0165 * (1 - t * .7) + .002, '#ffffff', .007, 10); } for (let i = 0; i < g.k.length; i++) g.k[i] = 0; }
  const out = [9, 9]; for (const k in HAIR) { const h = HAIR[k](), plain = ['fade', 'hairC', 'beanie'].includes(k); both(k, lo => sculpt(G(), h.f, h.lo, h.hi, lo ? .056 : k === 'beanie' ? .021 : .028, plain ? (k === 'beanie' ? (x, y, z) => .84 + .2 * Math.cos(Math.atan2(x, z) * 26) * (y < .6 ? 1 : 0) : null) : (x, y, z) => { h.f(x, y, z, out); return crease(out) * lerp(.9, 1.04, sst(.1, .6, y)); })); }
  // A single fitted cut below a panelled baseball cap. Keep the temples clear of the lenses.
  both('backCap', lo => {
    const step = lo ? .034 : .018;
    const g = sculpt(G(), (x,y,z) => {
      const r = Math.hypot(x,z), a = Math.atan2(x,z);
      const seam = .005 * Math.exp(-((Math.sin(a*3)/.095)**2)) * sst(.03,.12,r);
      const dome = Math.hypot(r, Math.max(0,y-.451)*1.34) - .332 + seam;
      const notch = Math.max(Math.hypot(x,(y-.413)*1.35)-.113,.22-z);
      let crown = smax(dome,.412+.055*z-y,.018);
      crown = smax(crown,-notch,.012);
      const rim = Math.hypot(x,(z+.298)*.9)-.245;
      const brim = smax(rim,Math.abs(y-.423+x*x*.76-.085*(z+.29))-(lo?.024:.018),.016);
      const button = ball(x,y-.7,z,.036,.018,.036);
      return smin(smin(crown,brim,.012),button,.008);
    },[-.39,.29,-.65],[.39,.77,.4],step);
    return sculpt(g,(x,y,z)=>{
      const neckline = .152 + .08*sst(-.19,.05,z) + .202*sst(.095,.204,z);
      const base = smax(Math.hypot(x,z)-.305,neckline-y,.045);
      const cut = smax(base,y-.528,.05);
      const sweep = ball(x-.025,y-.46+x*.32,z-.284,.122,.043,.037);
      return smin(cut,sweep,.016);
    },[-.36,.08,-.36],[.36,.59,.39],step,null,'#482d26',K.raw);
  });
  const shades = o.seaglass = G();
  for (const s of [-1,1]) {
    const lens = [[.018,.344],[.083,.355],[.224,.35],[.245,.332],[.223,.231],[.19,.207],[.112,.201],[.056,.22],[.033,.264]];
    const shape = t => lens.map(([x,y])=>[s*(.13+(x-.13)*t),.28+(y-.28)*t]);
    print(shades,onHead,shape(1),'#191929',.013,5);
    print(shades,onHead,shape(.83),'#085463',.018,5);
    ink(shades,onHead,[[s*.064,.316],[s*.121,.325],[s*.20,.321]],.009,'#7ee8e3',.022);
    ink(shades,onHead,[[s*.038,.323],[0,.326]],.021,'#191929',.014);
    ink(shades,onHead,[[0,.161],[s*.04,.171],[s*.081,.148]],.014,'#392221',.009);
    for(let i=0;i<26;i++){
      const x=.122+(i%6)*.019+(i%2)*.005,y=.045+Math.floor(i/6)*.023+(i%6)*.009;
      print(shades,onHead,oval(s*x,y,.004,.005,6),'#532e26',.006,1);
    }
  }
  ink(shades,onHead,[[-.076,.056],[-.055,.026],[0,.021],[.055,.026],[.076,.056]],.017,'#352127',.007);
  both('santa', lo => { const g = sculpt(G(), santaRed, [-.36, .36, -.38], [.5, .92, .36], lo ? .056 : .03), E = SL.P[SL.P.length - 1]; sculpt(g, (x, y, z) => smax(skull(x, .36, z) - .07, Math.abs(y - .455) - .055, .05) - fluff(x, y, z), [-.42, .34, -.42], [.42, .56, .42], lo ? .056 : .026, null, '#f6f8fa', K.raw); return sculpt(g, (x, y, z) => Math.hypot(x - E[0], y - E[1] + .02, z - E[2]) - .082 - fluff(x, y, z), [E[0] - .12, E[1] - .14, E[2] - .12], [E[0] + .12, E[1] + .1, E[2] + .12], lo ? .056 : .026, null, '#f6f8fa', K.raw); });
  both('tee', lo => { const g = addBody(G(), 'shell'); if (!lo) ink(g, onTee, [[-.128, .742], [-.1, .69], [-.05, .655], [0, .645], [.05, .655], [.1, .69], [.128, .742]], .022, '#ffffff', .007, 18); return g; });
  { const g = o.scoop = G(); print(g, onTee, [[-.118, .745], [-.092, .695], [-.046, .665], [0, .656], [.046, .665], [.092, .695], [.118, .745], [.06, .75], [0, .75], [-.06, .75]], '#ffffff', .005, 3, 0); }
  for (const k in PRINTS) PRINTS[k](o[k] = G());
}
export { sculpt as mesh };
