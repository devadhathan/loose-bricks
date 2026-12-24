// Articulated brick figures. All parts share the existing instanced animation rig.
import { addBody } from './body.js';
import { heads, FACE_IDS, HAIR_IDS, PRINT_IDS } from './heads.js';
import { THREE, Geo, K, mat, tmp, rgb, pick, rnd, clamp, lerp } from './core.js';
export const SKIN = ['#8a5a3c', '#e0a878', '#c98a5a', '#f0c8a0', '#6b4430', '#d8a07a'], SHIRT = ['#c9302a', '#1f77b8', '#f0ede4', '#2f9a58', '#e8772a', '#5b3f8f', '#e3b93c', '#3b3f45', '#7fa9b8', '#d66a8a'], PANTS = ['#2b3a55', '#3b3f45', '#6b5a45', '#26282b', '#7a8a90', '#8a3b2e'], HAIR = ['#2a1c14', '#5a3a22', '#c98a3a', '#1a1a1c', '#8a8f94', '#a03c22'];
const G = () => new Geo();
const YELLOW = '#ffcd23';

// Bend everything worn on the head from square to round. Long faces are split first so they follow the curve
const HEADS = ['hard', 'helmet', 'shades', 'goggles', 'phones', 'hood'];
function rounded(g) { const o = new Geo(), W = .3, D = .262, put = v => { o.p.push(v[0], v[1], v[2]); o.n.push(v[3], v[4], v[5]); o.c.push(v[6], v[7], v[8]); o.k.push(v[9]); return o.count - 1; }, V = i => [g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2], g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2], g.c[i * 3], g.c[i * 3 + 1], g.c[i * 3 + 2], g.k[i]], mid = (a, b) => a.map((q, i) => i === 9 ? q : (q + b[i]) / 2), cut = (a, b, c, n) => { const L = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]), x = L(a, b), y = L(b, c), z = L(c, a), m = Math.max(x, y, z); if (n > 0 && m > .15) { if (m === x) { const q = mid(a, b); cut(a, q, c, n - 1); cut(q, b, c, n - 1); } else if (m === y) { const q = mid(b, c); cut(a, b, q, n - 1); cut(a, q, c, n - 1); } else { const q = mid(c, a); cut(a, b, q, n - 1); cut(q, b, c, n - 1); } return; } o.i.push(put(a), put(b), put(c)); }; for (let i = 0; i < g.i.length; i += 3) cut(V(g.i[i]), V(g.i[i + 1]), V(g.i[i + 2]), 5);
  for (let i = 0; i < o.p.length; i += 3) { const u = o.p[i] / W, v = o.p[i + 2] / D, m = Math.max(Math.abs(u), Math.abs(v)), r = Math.hypot(u, v), s = r > 1e-4 ? lerp(1, m / r, .94) : 1; o.p[i] = u * s * .305; o.p[i + 2] = v * s * .297; const ny = o.n[i + 1], h = Math.sqrt(Math.max(0, 1 - ny * ny)); if (r > .3 && Math.abs(ny) < .92) { const a = o.p[i], b = o.p[i + 2], l = Math.hypot(a, b) || 1, sg = Math.sign(o.n[i] * a + o.n[i + 2] * b) || 1; o.n[i] = a / l * h * sg; o.n[i + 2] = b / l * h * sg; } } return o; }
function parts() { const o = {}; let g; heads(o);
  g = o.torso = addBody(G(), 'shell');
  for (const s of [-1, 1]) { g.box(s * .11, .67, .212, .15, .035, .02, '#fff', 0, .008, 0, null, 0); g.soft(s * .19, .48, .2, .17, .14, .03, .012, '#fff'); g.box(s * .19, .54, .218, .17, .025, .012, '#fff', 0, .005); } g.box(0, .44, .206, .018, .5, .014, '#1c1e21', K.raw, .004); for (let i = 0; i < 4; i++) g.cyl(.04, .3 + i * .11, .205, .015, .014, 8, '#e8e6df', K.raw, 'z');
  o.hip = addBody(G(), 'hip');
  for (const side of [-1, 1]) {
    const suffix = side > 0 ? 'R' : 'L';
    o['leg' + suffix] = addBody(G(), 'leg' + suffix, side * .552, 1.284);
    for (const part of ['arm', 'hand']) {
      const key = part + suffix;
      o[key] = addBody(G(), key, side * .82, 3.15);
    }
  }
  g = o.gun = G(); g.box(0, -.62, .26, .1, .14, .6, '#e8772a', 0, .02); g.box(0, -.74, .1, .09, .2, .13, '#26282b', 0, .02); g.cyl(0, -.62, .54, .05, .12, 10, '#26282b', 0, 'z'); g.box(0, -.52, .16, .09, .08, .3, '#f2b51c', 0, .02);
  // the rest of the toy box: each blaster fires studs of a different sort
  g = o.scatter = G(); g.soft(0, -.62, .3, .16, .16, .5, .03, '#2f5f9a'); for (const s of [-1, 1]) g.cyl(s * .045, -.6, .54, .045, .3, 12, '#26282b', 0, 'z'); g.soft(0, -.68, .56, .17, .09, .2, .03, '#f2b51c'); g.box(0, -.74, .1, .09, .2, .13, '#26282b', 0, .02); g.stud(0, -.545, .2, '#2f5f9a', 12);
  g = o.rattle = G(); g.soft(0, -.62, .24, .13, .17, .52, .03, '#3dbb68'); g.cyl(0, -.62, .48, .04, .24, 12, '#26282b', 0, 'z'); g.box(0, -.82, .3, .09, .26, .12, '#f0ede4', 0, .02); g.box(0, -.74, .08, .09, .2, .12, '#26282b', 0, .02); g.cyl(-.09, -.6, .2, .07, .18, 12, '#f2b51c', 0, 'x'); g.box(0, -.5, .3, .04, .06, .3, '#26282b', 0, .01);
  g = o.launch = G(); g.cyl(0, -.58, -.2, .13, 1.05, 18, '#5b3f8f', 0, 'z'); g.cyl(0, -.58, .84, .17, .1, 18, '#f2b51c', 0, 'z'); g.cyl(0, -.58, .93, .11, .02, 16, '#111', K.rubber, 'z'); g.cyl(0, -.58, -.28, .16, .1, 18, '#f2b51c', 0, 'z'); g.box(0, -.76, .1, .09, .22, .13, '#26282b', 0, .02); g.stud(0, -.46, .3, '#5b3f8f', 12);
  for (const k of ['gun', 'scatter', 'rattle', 'launch']) { const q = o[k]; for (let i = 0; i < q.p.length; i += 3) { const y = q.p[i + 1], z = q.p[i + 2], ny = q.n[i + 1], nz = q.n[i + 2]; q.p[i + 1] = -.26 - z; q.p[i + 2] = y + .66; q.n[i + 1] = -nz; q.n[i + 2] = ny; } } // barrels follow the forearm
  // The Lamplighter: a lantern for a head, a long copper coat and amber gliding fins
  g = o.lantern = G(); g.cyl(0, -.07, 0, .15, .1, 16, '#8a4a22', K.chrome); g.cyl(0, .02, 0, .3, .07, 8, '#b8662e', K.chrome); g.cyl(0, .09, 0, .2, .4, 8, '#ffc24a', K.glow, 'y', .23); for (let i = 0; i < 8; i++) { const a = i * .7854 + .3927; g.cyl(Math.cos(a) * .25, .08, Math.sin(a) * .25, .018, .43, 8, '#b8662e', K.chrome); } g.cyl(0, .5, 0, .33, .06, 8, '#b8662e', K.chrome); g.cyl(0, .56, 0, .3, .2, 8, '#c5753a', K.chrome, 'y', .1); g.cyl(0, .76, 0, .05, .06, 10, '#d9b56a', K.chrome); for (let i = 0; i < 8; i++) { const a = i * .7854; g.box(Math.cos(a) * .08, .87 + Math.sin(a) * .08, 0, .035, .035, .03, '#d9b56a', K.chrome, .01); } for (const s of [-1, 1]) g.box(s * .09, .32, .222, .07, .035, .02, '#5a2a10', K.raw, .008);
  g = o.coat = G(); g.soft(0, .5, -.02, .8, .5, .48, .07, '#8f4f2a'); g.box(0, .45, .225, .22, .52, .03, '#1f3a40', K.raw, .01); for (const s of [-1, 1]) { g.slope(s * .16, .62, .235, .14, .3, .05, '#c5753a', 0, 0, .7, .01); g.soft(s * .24, -.02, -.1, .34, .42, .3, .055, '#8f4f2a'); g.box(s * .24, -.22, -.1, .35, .04, .31, '#c5753a', 0, .012); for (let i = 0; i < 3; i++) g.cyl(s * .14, .3 + i * .13, .24, .022, .015, 10, '#d9b56a', K.chrome, 'z'); } g.soft(0, .77, -.12, .62, .16, .26, .05, '#c5753a'); g.box(0, .12, .02, .82, .08, .5, '#2a2320', K.raw, .02);
  g = o.fins = G(); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { g.box(s * (.55 + i * .34), .6 - i * .03, -.18 - i * .05, .32, .03, 1.15 - i * .2, '#e08a2a', 0, .01); g.box(s * (.39 + i * .34), .62 - i * .03, -.18 - i * .05, .03, .05, 1.2 - i * .2, '#8a4a22', K.chrome, .01); }
  g = o.vest = G(); g.box(0, .46, 0, .78, .44, .44, '#1f3f66', K.raw, .03); g.box(0, .46, .225, .5, .1, .02, '#f2f6a8', K.raw, .01); g.box(0, .46, -.225, .5, .1, .02, '#f2f6a8', K.raw, .01);
  // hats, faces and kit: every one is a separate brick that any local can wear
  g = o.hard = G(); g.cyl(0, .5, -.01, .37, .24, 16, '#fff', 0, 'y', .28, .05); g.box(0, .52, .06, .74, .05, .78, '#fff', 0, .02); g.box(0, .74, -.01, .12, .06, .5, '#fff', 0, .02);
  g = o.chef = G(); g.cyl(0, .5, 0, .3, .24, 14, '#fff'); g.cyl(0, .72, 0, .33, .26, 14, '#fff', 0, 'y', .4, .08);
  g = o.crest = G(); for (let i = 0; i < 5; i++) g.box(0, .6 + Math.sin(i / 4 * 3.14) * .08, .2 - i * .12, .12, .28, .11, '#fff', 0, .02);
  g = o.helmet = G(); g.box(0, .4, -.03, .68, .46, .62, '#fff', 0, .1); g.box(0, .36, .29, .56, .2, .05, '#17222a', K.glass, .02);
  g = o.sunhat = G(); g.cyl(0, .5, 0, .52, .06, 20, '#fff'); g.cyl(0, .54, 0, .3, .2, 16, '#fff', 0, 'y', .25, .04); g.cyl(0, .55, 0, .31, .06, 16, '#c9302a', K.raw);
  g = o.shades = G(); for (const s of [-1, 1]) { g.box(s * .135, .31, .285, .21, .15, .04, '#12485a', K.glass, .02); g.box(s * .285, .34, .1, .03, .04, .36, '#17181a', K.raw, .01); } g.box(0, .35, .285, .1, .04, .03, '#17181a', K.raw, .01);
  g = o.goggles = G(); for (const s of [-1, 1]) { g.cyl(s * .14, .56, .26, .12, .09, 14, '#c98a3a', K.chrome, 'z'); g.cyl(s * .14, .56, .33, .09, .03, 14, '#1b2a33', K.glass, 'z'); } g.box(0, .53, -.01, .65, .08, .6, '#3b2a20', K.raw, .02);
  for (let i = 0; i < o.goggles.p.length; i += 3) { o.goggles.p[i] *= 1.1; o.goggles.p[i + 1] -= .05; o.goggles.p[i + 2] = o.goggles.p[i + 2] * 1.1 + .012; }
  g = o.phones = G(); for (const s of [-1, 1]) g.cyl(s > 0 ? .28 : -.4, .3, 0, .15, .12, 14, '#fff', 0, 'x'); g.box(0, .66, 0, .72, .06, .12, '#26282b', K.raw, .02); for (const s of [-1, 1]) g.box(s * .35, .52, 0, .05, .3, .11, '#26282b', K.raw, .02);
  g = o.apron = G(); g.box(0, .3, .2, .52, .62, .05, '#fff', 0, .02); g.box(0, .12, .235, .3, .16, .03, '#fff', 0, .01);
  g = o.hivis = G(); g.box(0, .46, 0, .78, .46, .45, '#fff', 0, .03); for (const y of [.36, .56]) g.box(0, y, 0, .79, .06, .46, '#e8e6df', K.raw, .01);
  g = o.suit = G(); g.box(0, .58, .205, .2, .28, .02, '#fdfdfb', K.raw, .008); g.box(0, .5, .222, .08, .4, .02, '#fff', 0, .008); for (const s of [-1, 1]) g.box(s * .14, .56, .21, .08, .32, .03, '#1c1e21', K.raw, .01);
  g = o.pack = G(); g.box(0, .42, -.32, .54, .56, .26, '#fff', 0, .05); g.box(0, .32, -.47, .36, .24, .08, '#fff', 0, .03); for (const s of [-1, 1]) g.box(s * .22, .5, .2, .08, .44, .03, '#fff', 0, .01);
  g = o.chain = G(); for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.4; g.box(Math.sin(a) * .2, .66 - Math.cos(a) * .16, .215, .06, .06, .03, '#e3b93c', K.chrome, .01); } g.cyl(0, .42, .2, .07, .04, 12, '#e3b93c', K.chrome, 'z');
  g = o.hoodie = G(); g.soft(0, .32, 0, .7, .4, .44, .09, '#fff'); g.soft(0, .6, 0, .8, .32, .46, .1, '#fff'); g.soft(0, .24, .225, .4, .2, .05, .02, '#fff'); for (const s of [-1, 1]) { g.cyl(s * .07, .5, .235, .012, .2, 8, '#f4f1ea', K.raw); g.cyl(s * .07, .485, .235, .018, .03, 8, '#8a8f94', K.raw); } g.soft(0, .13, 0, .68, .06, .43, .02, '#fff');
  g = o.hood = G(); g.soft(0, .3, -.07, .72, .66, .56, .15, '#fff'); for (const s of [-1, 1]) g.soft(s * .325, .27, .2, .08, .5, .12, .035, '#fff'); g.soft(0, .575, .19, .62, .09, .14, .04, '#fff'); g.soft(0, -.02, .02, .6, .14, .54, .06, '#fff');
  g = o.puffer = G(); for (let i = 0; i < 5; i++) g.soft(0, .17 + i * .13, 0, .76 + (i > 2 ? .06 : 0), .14, .5, .06, '#fff'); g.box(0, .44, .25, .03, .62, .02, '#e8e6df', K.chrome, .006); g.soft(0, .8, -.02, .44, .12, .42, .05, '#fff'); for (const s of [-1, 1]) g.box(s * .24, .3, .25, .13, .02, .02, '#1c1e21', K.raw, .005);
  g = o.varsity = G(); g.soft(0, .32, 0, .7, .38, .43, .07, '#fff'); g.soft(0, .6, 0, .8, .3, .45, .09, '#fff'); for (const y of [.13, .755]) g.box(0, y, 0, .69 - (y > .5) * .2, .05, .44, '#f4f1ea', K.raw, .012); g.box(0, .44, .222, .02, .56, .015, '#f4f1ea', K.raw, .004); g.soft(.2, .58, .228, .16, .17, .02, .008, '#f4f1ea', K.raw); g.box(.2, .58, .242, .09, .1, .008, '#c9302a', K.raw, .003); for (let i = 0; i < 4; i++) g.cyl(-.03, .24 + i * .12, .228, .016, .012, 8, '#d9b56a', K.raw, 'z');
  g = o.scarf = G(); g.soft(0, .76, 0, .5, .15, .48, .06, '#fff'); g.soft(.14, .55, .235, .15, .42, .06, .02, '#fff'); for (let i = 0; i < 3; i++) { g.box(.14, .42 + i * .1, .268, .152, .03, .008, '#f4f1ea', K.raw, .003); g.box(.09 + i * .05, .32, .235, .025, .07, .02, '#fff', 0, .005); }
  g = o.duffel = G(); g.cyl(-.36, .16, -.34, .19, .72, 18, '#fff', 0, 'x', .19, .05); for (const s of [-1, 1]) g.cyl(s * .22 - .03, .16, -.34, .198, .06, 18, '#1c1e21', K.raw, 'x'); g.box(0, .345, -.34, .5, .02, .03, '#d9b56a', K.chrome, .006); for (let i = 0; i < 9; i++) { const t = i / 8, a = (t - .5) * 2; g.box(lerp(-.34, .34, t), .34 + (1 - a * a) * .1 + t * .28, .235, .1, .05, .025, '#1c1e21', K.raw, .008, K.raw, null, 0); } g.box(-.2, .52, -.22, .05, .5, .03, '#1c1e21', K.raw, .008);
  g = o.cargo = G(); for (const s of [-1, 1]) g.soft(s * .182, -.17, 0, .05, .17, .2, .015, '#fff'); g.box(0, -.1, .164, .2, .02, .02, '#fff', 0, .005);
  g = o.stripe = G(); for (const s of [-1, 1]) g.box(s * .182, -.16, 0, .012, .28, .06, '#f4f1ea', K.raw, .003);
  g = o.board = G(); g.box(.1, .5, -.32, .5, 2.1, .08, '#fff', 0, .04); g.box(.1, .5, -.37, .1, 2, .02, '#f0ede4', K.raw, .01);
  g = o.belt = G(); for (const s of [-1, 1]) g.box(s * .362, .02, .095, .1, .24, .24, '#a8703f', K.raw, .02); g.box(.38, .16, .19, .05, .2, .05, '#d6d8d8', K.chrome, .01);
  return o; }
const ON_HEAD = new Set(['seaglass','hood', 'beard', 'shades', 'goggles', 'phones', 'under']), HAIRY = new Set(HAIR_IDS);
const smooth = x => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
// Seconds for two steps at a given speed. Walking and running share one curve, so there is no pop between them.
export const cycle = v => v < .1 ? 1 : lerp(.95, .4, smooth(v / 6.5));
export const gait = (p, dt) => { p.ph = (p.ph || 0) + dt / cycle(p.sp || 0) * smooth((p.sp || 0) / .3); const dv = (p.sp - (p.ps ?? p.sp)) / Math.max(dt, .004), dh = ((p.h - (p.ph0 ?? p.h) + 9.4248) % 6.2832 - 3.1416) / Math.max(dt, .004); p.ps = p.sp; p.ph0 = p.h; const k = Math.min(1, dt * 7); p.lean = lerp(p.lean || 0, clamp(dv * .018, -.16, .16), k); p.bank = lerp(p.bank || 0, clamp(dh * p.sp * .012, -.2, .2), k); };
export class People {
  constructor(scene, max = 96) { const P = parts(); for (const k of HEADS) P[k] = rounded(P[k]); this.m = {}; for (const k in P) { const n = ['cargo', 'stripe'].includes(k) ? max * 2 : max, m = new THREE.InstancedMesh(P[k].build(), mat, n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); this.m[k] = m; } this.o = new THREE.Matrix4(); this.a = new THREE.Matrix4(); this.b = new THREE.Matrix4(); this.u = new THREE.Matrix4(); this.p = new THREE.Matrix4(); this.h = new THREE.Matrix4(); this.j = new THREE.Matrix4(); this.e = new THREE.Euler(); }
  begin() { for (const k in this.m) this.m[k].count = 0; }
  put(k, M, c) { const m = this.far && this.m[k + '~'] || this.m[k], i = m.count++; if (i >= m.instanceMatrix.count) { m.count--; return; } M.toArray(m.instanceMatrix.array, i * 16); const q = rgb(c), A = m.instanceColor.array; A[i * 3] = q[0]; A[i * 3 + 1] = q[1]; A[i * 3 + 2] = q[2]; }
  // child joint: M = parent * move(x,y,z) * turn(rx,ry,rz)
  joint(out, par, x, y, z, rx = 0, ry = 0, rz = 0) { out.makeRotationFromEuler(this.e.set(rx, ry, rz, 'YXZ')); out.setPosition(x, y, z); return out.premultiply(par); }
  leg(side, hipY, fz, fy, toe, splay, c) {
    // One solid leg per hip. Follow the foot target without bending the mould.
    const swing = Math.atan2(fz, Math.max(.035, hipY - fy - .142));
    this.joint(this.a, this.p, side * .2186, -.1422, 0, -swing, 0, side * splay);
    this.put(side > 0 ? 'legR' : 'legL', this.a, c);
    if (this.trim) this.put(this.trim, this.a, c);
  }
  arm(side, rx, bend, rz, L, gun, ry = 0) {
    const suffix = side > 0 ? 'R' : 'L';
    // The source arm already includes its resting elbow bend and outward angle.
    const pitch = rx - .54 * (bend - .52);
    const J = this.joint(this.a, this.u, side * .32472, .59677, 0, pitch, ry, side * (rz - .18));
    this.put('arm' + suffix, J, L.tank && L.top ? (L.skin || YELLOW) : L.shirt);
    this.put('hand' + suffix, J, (L.skin || YELLOW));
    if (gun) {
      const grip = this.joint(this.j, J, side * .178, -.5, .277, rx - bend - pitch);
      grip.multiply(this.b.makeTranslation(0, .335, -.078));
      this.put(gun === true ? 'gun' : gun, grip, '#fff');
    }
  }
  draw(p, t) { // p: x y z h, look, sp speed, ph gait cycle 0..1, pose
    const L = p.look; this.trim = L.trim; this.far = !!this.eye && (p.x - this.eye.x) ** 2 + (p.y - this.eye.y) ** 2 + (p.z - this.eye.z) ** 2 > 110; const R = p.ride, id = p.id || 0, v = p.sp || 0, dn = p.down > 0, sit = p.pose === 'sit', B = p.pose === 'board', mix = B ? p.mix : 0, up = p.pose === 'up', air = p.air && !dn, phone = p.pose === 'phone', S = Math.sin, C = Math.cos, TAU = 6.2832, w = sit || air || p.glide || dn || mix > 0 ? 0 : smooth(v / .7), run = smooth((v - 2.6) / 2.6), br = S(t * 1.9 + id), sh = S(t * .55 + id * 3);
    // how each foot travels: planted and moving back at ground speed, then lifted and swung through
    const T = cycle(v), reach = lerp(.25, .3, run), duty = clamp(reach * 2 / Math.max(v * T, .01), .2, .64), ph = ((p.ph || 0) % 1 + 1) % 1, foot = f => { f = ((f % 1) + 1) % 1; if (f < duty) { const q = f / duty; return [lerp(reach, -reach, q), lerp(0, .055, smooth((q - .55) / .45)), lerp(-.22, 0, smooth(q / .2)) + .62 * smooth((q - .55) / .45)]; } const q = (f - duty) / (1 - duty), e = q * q * (3 - 2 * q); return [lerp(-reach, reach, e), .055 * (1 - q) + S(q * Math.PI) * lerp(.1, .24, run), lerp(.62, -.22, smooth(q * 1.15))]; };
    const f1 = foot(ph), f2 = foot(ph + .5), beat = C(ph * TAU * 2 - .5), hop = run * .055 * Math.max(0, S((ph * 2 - duty * .5) * TAU + .4)), hip = .709 - w * lerp(.012, .026, run) + w * (beat * -.02 + hop) - (1 - w) * (.002 + br * .001);
    const sway = w * S(ph * TAU) * lerp(.045, .02, run) + (1 - w) * sh * .02, roll = w * S(ph * TAU) * .05 + (1 - w) * sh * -.03, tw = w * C(ph * TAU) * lerp(.16, .26, run), lean = w * lerp(.03, .2, run) + (p.lean || 0), bank = (p.bank || 0);
    const O = this.o.makeRotationY(p.h); if (p.k) O.scale(tmp.v.set(p.k, p.k, p.k)); O.setPosition(p.x, p.y, p.z); if (dn) { O.multiply(this.b.makeRotationX(-1.5)); O.elements[13] += .28; } else if (p.swim) { O.multiply(this.b.makeRotationX(1.32 * p.sw)); const q = .8 * p.sw; O.elements[12] -= S(p.h) * q; O.elements[14] -= C(p.h) * q; } else if (p.glide) O.multiply(this.b.makeRotationX(1)); else if (bank) O.multiply(this.b.makeRotationZ(-bank));
    const P = this.joint(this.p, O, sway, p.bust ? -.84 : B ? lerp(hip, R ? R.y : .39, mix) : R ? R.y : sit ? .39 : hip, R ? R.z * (B ? mix : 1) : 0, 0, sit ? 0 : -tw * .5, roll * .6);
    if (!p.bust) { this.put('hip', P, L.pants); if (B && mix > 0) { const hy = lerp(hip, R ? R.y : .39, mix); for (const s of [-1, 1]) { const q = smooth(s < 0 ? mix * 1.7 : mix * 1.7 - .7), k = S(q * Math.PI), a = (p.crank || 0) + (s > 0 ? Math.PI : 0), fz = R ? R.crank ? R.crank[1] + C(a) * R.crank[2] : R.foot[0] : .42, fy = R ? R.crank ? R.crank[0] - S(a) * R.crank[2] : R.foot[1] : -.06; this.leg(s, 0, lerp(0, fz, q) + k * .06, lerp(-(hy - .1), fy, q) + k * (R ? s < 0 ? .5 : .1 : .16), lerp(0, -.2, q) + k * .3, .05 + k * (R && s < 0 ? .5 : .04), L.pants); } } else if (p.swim) { const a = t * (5 + 5 * p.sw); for (const s of [-1, 1]) this.leg(s, 0, S(a + s * 1.57) * lerp(.2, .16, p.sw), -.52 + C(a) * .03 * s, .7, .08, L.pants); } else if (R && R.crank) for (const s of [-1, 1]) { const a = (p.crank || 0) + (s > 0 ? Math.PI : 0); this.leg(s, 0, R.crank[1] + C(a) * R.crank[2], R.crank[0] - S(a) * R.crank[2], .05, .03, L.pants); } else if (R) for (const s of [-1, 1]) this.leg(s, 0, R.foot[0], R.foot[1], .05, .2, L.pants); else if (sit) for (const s of [-1, 1]) this.leg(s, 0, .42, -.06, -.3, .05, L.pants); else if (air || dn) { this.leg(-1, 0, p.glide ? -.2 : .22, -.42, .5, .06, L.pants); this.leg(1, 0, p.glide ? -.12 : -.16, p.glide ? -.55 : -.5, .7, .06, L.pants); } else { const a = hip - .1; this.leg(-1, 0, f1[0] * w, -a + f1[1] * w, f1[2] * w, .02 * w, L.pants); this.leg(1, 0, f2[0] * w, -a + f2[1] * w, f2[2] * w, .02 * w, L.pants); } }
    const U = this.joint(this.u, P, 0, 0, 0, (R ? R.lean : 0) + lean + (dn ? .1 : 0), tw * 1.25, -roll * 1.3); if (!(p.nohead && R)) { this.put(L.top || 'torso', U, L.shirt); if (L.top) { this.put('scoop', U, (L.skin || YELLOW)); if (L.print && !this.far0) this.put(L.print, U, '#fff'); } } if (L.vest && !(p.nohead && R)) this.put('vest', U, '#fff');
    // arms swing against the legs, elbows bend more the faster you go
    const sw = w * C(ph * TAU) * lerp(.55, .95, run), eb = lerp(.52, lerp(.47, 1.51, run), w), pun = p.punch > 0 ? p.punch / .35 : 0, st = p.st || 0; let lR = sw, rR = -sw, lE = eb + Math.max(0, -sw) * .35, rE = eb + Math.max(0, sw) * .35, lZ = .18 - w * .04, rZ = lZ;
    lR += (1 - w) * br * .025; rR -= (1 - w) * br * .025; if (p.swim) { const a = t * 5.2; lR = lerp(-.9 + S(t * 3) * .3, -a, p.sw); rR = lerp(-.9 - S(t * 3) * .3, -a - Math.PI, p.sw); lE = lerp(.5, .3 + .5 * Math.max(0, C(a)), p.sw); rE = lerp(.5, .3 - .5 * Math.min(0, C(a)), p.sw); lZ = rZ = lerp(.75, .12, p.sw); } else if (up) { lR = rR = -2.75 + br * .06; lE = rE = .35; } else if (B) { const g = p.reach || 0, m = smooth(mix), r2 = R ? -1.02 + R.lean * .35 : -1.35; lR = lerp(lR, r2, m); rR = lerp(rR, r2, m); lE = lerp(lE, .3, m); rE = lerp(rE, .3, m); lR = lerp(lR, -1.25, g); lE = lerp(lE, .25 + S(g * Math.PI) * .5, g); if (mix > 0 && mix < 1) { rR -= S(mix * Math.PI) * .5; rZ += S(mix * Math.PI) * .5; } } else if (R) { lR = -1.02 + R.lean * .35 - st * .14; rR = -1.02 + R.lean * .35 + st * .14; lE = rE = .3 + R.lean * .3; lZ = rZ = .06; if (R.arm) { lR = -R.arm - st * .1; rR = -R.arm + st * .1; lE = rE = .22; lZ = rZ = -.12; } } else if (sit) { lR = -1.05 - st * .35; rR = -1.05 + st * .35; lE = rE = .55; lZ = rZ = -.18; if (p.wheel) { lR = -1.42 - st * .22; rR = -1.42 + st * .22; lE = rE = .16; lZ = rZ = -.5; } } else if (p.glide) { lR = rR = -.2; lE = rE = .05; lZ = rZ = 1.35; } else if (air) { lR = -1.3; rR = -.7; lE = rE = .7; lZ = rZ = .5; } if (p.hang) { rR = -3; rE = .05; } else if (p.aim) { rR = -1.5 + (p.pitch || 0) - lean; rE = .02; lR = rR + .12; lE = .45; lZ = -.42; } else if (pun) { const k = S(Math.min(1, (1 - pun) * 1.6) * Math.PI); rR = lerp(.5, -1.65, k); rE = lerp(1.6, .05, k); rZ = -.1; } else if (phone) { rR = -.75; rE = 1.75; rZ = -.12; } else if (p.gun && !air) { rR = rR * .3 - .25; rE = .9; }
    if (p.talk) { rR = -.7 + S(t * 3.1 + id) * .22; rE = 1.1 + S(t * 4.3) * .3; lR = -.2 + S(t * 2.3 + 1) * .15; lE = .7; }
    this.arm(1, lR, lE, lZ, L); this.arm(-1, rR, rE, rZ, L, p.gun && !sit ? p.gun : 0); if (p.glide) this.put('fins', U, '#fff');
    // the head stays level and looks where it is going
    const nod = (p.swim ? -1.0 * p.sw : 0) - (lean + (R ? R.lean : 0)) * .8 + (phone ? .35 : 0) + w * beat * .02 + br * .008 + (p.talk ? S(t * 5) * .05 : 0), H = this.joint(this.h, U, 0, .82, 0, nod, -tw * 1.0 + (1 - w) * (sit ? st * .3 : S(t * .37 + id * 5) * .35 * (p.aim ? 0 : 1)), roll); if (!p.nohead) this.put(L.face || 'head', H, L.face === 'lantern' ? '#fff' : (L.skin || YELLOW)); if (!p.nohead && L.face !== 'lantern' && !this.far) this.put('brow' + (L.face || 'head'), H, L.brow || (HAIRY.has(L.ht) ? L.hair : '#2a1c14')); if (!p.nohead && !L.ht && L.face !== 'lantern') this.put('headStud', H, (L.skin || YELLOW)); if (L.ht && !p.nohead) this.put(L.ht, H, L.hair); if (L.ex) for (const [k, c] of L.ex) if (!p.nohead || (!R && !ON_HEAD.has(k))) this.put(k, ON_HEAD.has(k) ? H : U, c); }
  end() { for (const k in this.m) { const m = this.m[k]; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } }
}
// Port Clutch locals by trade. Colours vary; the kit makes each one readable from across the street.
const TRADES = [
  () => ({ ht: 'hard', hair: pick(['#f2b51c', '#f0ede4', '#e8772a']), shirt: '#3b3f45', pants: '#6b5a45', ex: [['hivis', '#e8772a'], ['belt', '#fff']] }),
  () => ({ ht: 'chef', hair: '#f7f6f2', shirt: '#f0ede4', pants: '#3b3f45', ex: [['apron', pick(['#c9302a', '#2f5a4a', '#f7f6f2'])]] }),
  () => ({ shirt: pick(['#2b3a55', '#3b3f45', '#5a4a3c']), pants: '#26282b', ex: [['suit', pick(['#c9302a', '#1f77b8', '#5b3f8f'])]] }),
  () => ({ ht: 'beanie', ex: [['phones', pick(['#c9302a', '#3aa6a0', '#f2b51c'])]] }),
  () => ({ ht: 'backCap', hair: pick(['#182134','#833d31','#1e504d']), shirt: '#1c1e21', pants: '#26282b', ex: [['chain', '#fff'], ['shades', '#fff']] }),
  () => ({ ht: 'bun', hair: pick(['#c9ccca', '#8a8f94', '#e8e6df']), shirt: pick(['#d98a74', '#8b6aa8', '#7fa9b8']) }),
  () => ({ ht: 'sunhat', hair: '#e8d6a8', shirt: pick(['#e3b93c', '#3aa6a0', '#d66a8a']), pants: '#d8c7a0', ex: [['pack', pick(['#c9302a', '#2f5a4a'])], ['shades', '#fff']] }),
  () => ({ ht: 'hairB', hair: '#d6a84a', shirt: '#3aa6a0', pants: '#e8772a', ex: [['board', pick(['#f2b51c', '#35aef0', '#f3b3c6'])]] }),
  () => ({ ht: 'helmet', hair: pick(['#c9302a', '#1f77b8', '#26282b']), shirt: '#26282b', pants: '#26282b' }),
  () => ({ ex: [['beard', pick(HAIR)]] }), () => ({ ht: 'bun' }), () => ({ ex: [['pack', pick(SHIRT)]] }), () => ({}), () => ({ ex: [['shades', '#fff']] })];
const TEES = ['#17181b', '#17181b', '#f1ede2', '#7a2a2c', '#22405a', '#2f5a4a', '#5a4a6b', '#8a8f94'], DARKTEE = ['#17181b', '#17181b', '#1f3350', '#5a1f24', '#23463a', '#3a2c4a'];
export const newLook = () => { const hc = pick(HAIR), kit = pick(TRADES)(), L = { skin: pick(SKIN), shirt: pick(SHIRT), pants: pick(PANTS), hair: hc, ht: pick(HAIR_IDS), face: pick(FACE_IDS), ...kit }; if (!kit.shirt && !(kit.ex || []).some(e => e[0] === 'suit') && Math.random() < .72) { L.top = 'tee'; if (Math.random() < .7) { L.print = pick(PRINT_IDS); L.shirt = pick(DARKTEE); } else L.shirt = pick(TEES); } if (!L.top && !(L.ex || []).some(([k])=>['hivis','suit','apron','chain'].includes(k))) {
    L.top='tee'; L.print=pick(PRINT_IDS);
  }
  if(L.top && Math.random()<.35) L.tank=true;
  if (['santa', 'beanie', 'hairC', 'sunhat'].includes(L.ht) && Math.random() < .6) L.ex = [...(L.ex || []), ['under', hc]]; L.brow = L.hair === hc ? hc : pick(HAIR.slice(0, 2)); return L; };
export const watchLook = () => ({ skin: pick(SKIN), shirt: '#7fa9b8', pants: '#1f3f66', hair: '#1f3f66', ht: 'hairC', ex:[['under','#392625']], vest: true, face: pick(['head', 'headC']) })
export const goonLook = () => ({ skin: pick(SKIN), shirt: '#1c1e21', pants: '#3b3f45', hair: '#33282b', top:'tee',print:'pBolt',ht: pick(['backCap', 'fade', 'helmet']), face: 'headC', ex: [['shades', '#fff'], ['chain', '#fff']] });
