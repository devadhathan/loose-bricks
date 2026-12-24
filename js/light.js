// Light in the air, reflections on glossy bricks and colour bouncing between surfaces.
// All of it is worked out in one pass at half size, tidied once, then blended over the picture.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const V = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quad = (uniforms, fragmentShader, defines = {}, more = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, defines, vertexShader: V, fragmentShader, depthTest: false, depthWrite: false, ...more }));
const val = v => ({ value: v });
export class Light extends Pass {
  constructor(W, H, best, src) { super(); this.src = src; this.needsSwap = false; this.best = best; const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); this.a = rt(); this.b = rt();
    const nf = val(new THREE.Vector2()), hp = val(new THREE.Vector2()), tD = val(null);
    const U = this.u = { tC: val(null), tG: val(null), tD, tS: val(null), nf, hp, P: val(new THREE.Matrix4()), Pi: val(new THREE.Matrix4()), M: val(new THREE.Matrix4()), S: val(new THREE.Matrix4()), sun: val(new THREE.Vector3()), sunC: val(new THREE.Color()), air: val(1), hasS: val(0), lp: val([0, 1, 2, 3].map(() => new THREE.Vector3())), lc: val([0, 1, 2, 3].map(() => new THREE.Color())), lampK: val(0) };
    const Z = 'float Z(float d){ d = d * 2. - 1.; return 2. * nf.x * nf.y / (nf.y + nf.x - d * (nf.y - nf.x)); }';
    this.q1 = quad(U, `#include <packing>
      varying vec2 u; uniform sampler2D tC, tG, tD, tS; uniform vec2 nf, hp; uniform mat4 P, Pi, M, S; uniform vec3 sun, sunC, lp[4], lc[4]; uniform float air, hasS, lampK; ${Z}
      vec3 at(vec2 p, float z){ return vec3((p * 2. - 1.) * vec2(Pi[0][0], Pi[1][1]) * z, -z); }
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){ float d = texture2D(tD, u).x, z = Z(d), j = ign(gl_FragCoord.xy); vec3 p = at(u, z), v = normalize(p), wv = normalize(mat3(M) * v), eye = M[3].xyz; bool sky = d > .99999; vec3 add = vec3(0.); float k = 0.; float D = sky ? 160. : length(p);
        // sunbeams: walk along the view and ask the shadow map whether each spot of air is lit
        { float L = min(D, 58.), s = L / float(STEPS), lit = 0., w = 0.; for (int i = 0; i < STEPS; i++) { vec3 q = eye + wv * s * (float(i) + j); vec4 c = S * vec4(q, 1.); vec3 e = c.xyz / c.w; float in1 = step(0., min(min(e.x, e.y), min(1. - e.x, 1. - e.y))), a = exp(-max(q.y, 0.) * .045); lit += a * mix(1., step(e.z - .0012, unpackRGBAToDepth(texture2D(tS, e.xy))), in1 * hasS); w += a; }
          float c = dot(wv, sun), g = .72, ph = .16 + .84 * (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5) * .11; add += sunC * air * ph * (lit / float(STEPS)) * (1. - exp(-L * .022)); k += air * .1 * (1. - exp(-L * .012)) * (1. - lit / max(w, .001)); }
        // street lamps glow in the night air
        if (lampK > .01) for (int i = 0; i < 4; i++) { vec3 q = eye - lp[i]; float b = dot(wv, q), s = inversesqrt(max(dot(q, q) - b * b, .12)); add += lc[i] * lampK * .0042 * s * (atan((min(D, 60.) + b) * s) - atan(b * s)); }
        if (!sky && z < 90.) {
          float zr = Z(texture2D(tD, u + vec2(hp.x, 0.)).x), zl = Z(texture2D(tD, u - vec2(hp.x, 0.)).x), zu = Z(texture2D(tD, u + vec2(0., hp.y)).x), zd = Z(texture2D(tD, u - vec2(0., hp.y)).x);
          vec3 dx = abs(zr - z) < abs(zl - z) ? at(u + vec2(hp.x, 0.), zr) - p : p - at(u - vec2(hp.x, 0.), zl), dy = abs(zu - z) < abs(zd - z) ? at(u + vec2(0., hp.y), zu) - p : p - at(u - vec2(0., hp.y), zd), n = normalize(cross(dx, dy));
          vec3 own = min(texture2D(tC, u).rgb, vec3(2.));
          // bounce: nearby bright surfaces tint this one
          if (z < 45.) { vec3 b = vec3(0.); float R = clamp(1.3 * P[1][1] * .5 / z, .012, .2); for (int i = 0; i < 6; i++) { float r = sqrt((float(i) + .3 + .6 * j) / 6.), a = (float(i) + j) * 2.39996; vec2 o = u + vec2(cos(a) * hp.x / hp.y, sin(a)) * r * R; vec3 q = at(o, Z(texture2D(tD, o).x)) - p; float l2 = dot(q, q); b += min(texture2D(tC, o).rgb, vec3(1.6)) * max(dot(n, q) * inversesqrt(l2 + 1e-4) - .08, 0.) / (1. + l2 * 1.1); }
            add += b / 6. * own / (dot(own, vec3(.33)) + .2) * .62 * (1. - smoothstep(28., 45., z)); }
          // reflections: follow the mirrored ray across the picture
          float gl = clamp((1. - texture2D(tG, u).a) * 1.12, 0., 1.); if (gl > .06) { float F = gl * (.055 + .945 * pow(1. - clamp(dot(n, -v), 0., 1.), 4.6)); if (F > .035) { vec3 r = reflect(v, n); if (r.z < .75) { float t = .12 + z * .012, h = 0.; vec2 hu = u; for (int i = 0; i < RAYS; i++) { vec3 q = p + n * .02 * (1. + z * .1) + r * t * (.82 + .36 * j); if (-q.z < .3) break; vec4 c = P * vec4(q, 1.); vec2 s = c.xy / c.w * .5 + .5; if (min(min(s.x, s.y), min(1. - s.x, 1. - s.y)) < 0.) break; float sz = Z(texture2D(tD, s).x), dz = -q.z - sz; if (dz > 0. && dz < .25 + t * .42) { hu = s; h = 1.; break; } t *= GROW; }
              if (h > 0.) { vec2 e = min(hu, 1. - hu); F = min(F, .72) * smoothstep(0., .1, min(e.x, e.y)) * (1. - smoothstep(60., 90., z)); add += min(texture2D(tC, hu).rgb, vec3(3.)) * F; k += F; } } } } }
        gl_FragColor = vec4(add, clamp(k, 0., .9)); }`, { STEPS: best ? 14 : 9, RAYS: best ? 14 : 9, GROW: best ? '1.42' : '1.66' });
    // one tidy-up blur that will not cross an edge
    this.q2 = quad({ t: val(this.a.texture), tD, nf, hp }, `varying vec2 u; uniform sampler2D t, tD; uniform vec2 nf, hp; ${Z} void main(){ float z = Z(texture2D(tD, u).x), w = 0.; vec4 s = vec4(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = u + vec2(float(x), float(y)) * 1.5 * hp; float k = 1. / (1. + abs(Z(texture2D(tD, o).x) - z) / z * 60.); s += texture2D(t, o) * k; w += k; } gl_FragColor = s / w; }`);
    this.q3 = quad({ t: val(this.b.texture), tD, nf, hp }, `varying vec2 u; uniform sampler2D t, tD; uniform vec2 nf, hp; ${Z} void main(){ float z = Z(texture2D(tD, u).x), w = 0.; vec4 s = vec4(0.); for (int i = 0; i < 4; i++) { vec2 o = u + (vec2(float(i & 1), float(i >> 1)) - .5) * hp; float k = 1. / (.02 + abs(Z(texture2D(tD, o).x) - z) / z * 20.); s += texture2D(t, o) * k; w += k; } gl_FragColor = s / w; }`, {}, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.setSize(W, H); }
  setSize(w, h) { const k = this.best ? .5 : .4, a = Math.max(1, Math.round(w * k)), b = Math.max(1, Math.round(h * k)); this.a.setSize(a, b); this.b.setSize(a, b); this.u.hp.value.set(1 / a, 1 / b); }
  dispose() { this.a.dispose(); this.b.dispose(); for (const q of [this.q1, this.q2, this.q3]) { q.material.dispose(); q.dispose(); } }
  // Everything it needs to know about the camera, the sun and the lamps
  aim(world, cam) { const u = this.u, s = world.sun, m = s.shadow.map; u.nf.value.set(cam.near, cam.far); u.P.value.copy(cam.projectionMatrix); u.Pi.value.copy(cam.projectionMatrixInverse); u.M.value.copy(cam.matrixWorld); u.S.value.copy(s.shadow.matrix); u.tS.value = m ? m.texture : null; u.hasS.value = m ? 1 : 0; u.sun.value.copy(world.sunDir); u.sunC.value.copy(s.color).multiplyScalar(s.intensity * .2); u.air.value = world.air; world.lamps.forEach((l, i) => { u.lp.value[i].copy(l.position); u.lc.value[i].copy(l.color).multiplyScalar(l.visible ? l.intensity : 0); }); u.lampK.value = world.lampsOn ? 1 : 0; }
  render(r, w, rd) { const u = this.u, ac = r.autoClear; u.tC.value = rd.texture; u.tG.value = this.src.texture; u.tD.value = this.src.depthTexture; r.autoClear = false; r.setRenderTarget(this.a); this.q1.render(r); r.setRenderTarget(this.b); this.q2.render(r); r.setRenderTarget(rd); this.q3.render(r); r.autoClear = ac; } }
