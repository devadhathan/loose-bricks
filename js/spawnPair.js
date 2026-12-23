// Adapted from VTX's vehicle models. Chiron mesh adaptation: CC BY-NC-SA 4.0.
// https://sketchfab.com/3d-models/lego-technic-bugatti-chiron-c2a54e2e979a4905b859c1533b498221
// https://creativecommons.org/licenses/by-nc-sa/4.0/
import { THREE, mat, PH } from './core.js';
const cars = [
  { id:'chiron', name:'Bugatti Chiron', base:'sports', color:'#128dc8', side:-1, length:5.6, width:2.55,
    axles:[[.18676,.07217,-.31839],[-.18676,.07217,-.31839],[-.1881,.07589,.26183],[.1881,.07589,.26184]] },
  { id:'defender', name:'Land Rover Defender', base:'badger', color:'#9b9a5a', side:1, length:5.3, width:2.5,
    axles:[[-.22508,.09258,.27181],[.18874,.09258,.27234],[.18875,.09349,-.25503],[-.18875,.09349,-.25503]] }
];

// One palette and five indexed meshes. Rebase each wheel around its own axle.
async function decode(model) {
  const response = await fetch(new URL('../models/' + model.id + '.txt', import.meta.url));
  if (!response.ok) throw Error(response.statusText);
  const bytes = Uint8Array.from(atob(await response.text()), c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const a = new Uint8Array(await new Response(stream).arrayBuffer());
  let i = 0;
  const byte = () => a[i++], word = () => byte() + 256 * byte();
  const colors = Array.from({length:byte()}, () => new THREE.Color(byte()/255, byte()/255, byte()/255).convertSRGBToLinear());
  return [[0,0,0], ...model.axles].map(origin => {
    const count = word(), faces = word() + 65536 * byte(), start = i;
    i += count * 3;
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(faces*9), col = new Uint16Array(faces*9);
    for (let f = 0; f < faces; f++) {
      for (let j = 0; j < 3; j++) {
        const p = start + 3 * word(), v = f*9 + j*3;
        pos[v] = ((a[p]-128)/130-origin[0])*model.length;
        pos[v+1] = ((a[p+1]-3)/130-origin[1])*model.length;
        pos[v+2] = ((a[p+2]-128)/130-origin[2])*model.length;
      }
      const c = colors[byte()];
      for (let v = f*9; v < f*9+9; v+=3) {
        col[v] = c.r*65535; col[v+1] = c.g*65535; col[v+2] = c.b*65535;
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
    geo.setAttribute('color', new THREE.BufferAttribute(col,3,true));
    geo.setAttribute('aK', new THREE.BufferAttribute(new Uint8Array(faces*3),1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  });
}

export function spawnPair(game, garage) {
  for (const model of cars) {
    const x = garage.x + model.side * 4, z = garage.z + 5.6;
    const c = game.addCar(model.base, x, z, 0, {col:model.color, y:PH+.06, set:{keep:true, starter:model.name}});
    c.hi = true;
    c.sit = model.id === 'chiron' ? {x:.46, y:.47, z:-.22, k:.52} : {x:.46, y:1.05, z:.03, k:.69};
    c.L = model.length;
    c.W = model.width;
    // Stock chassis stays drivable even when asset loading is unavailable.
    decode(model).then(([body, ...wheels]) => {
      if (c.dead) return;
      c.m.geometry = body;
      c.rng = [];
      c.own = true;
      c.axles = wheels.map((geo, index) => {
        const wheel = new THREE.Mesh(geo, mat);
        wheel.position.fromArray(model.axles[index]).multiplyScalar(model.length);
        wheel.castShadow = wheel.receiveShadow = true;
        c.m.add(wheel);
        return wheel;
      });
    }).catch(error => console.warn(model.name, error));
  }
}

export function rollWheels(c) {
  for (const wheel of c.axles) {
    wheel.rotation.set(c.spin * .39 / wheel.position.y, wheel.position.z > 0 ? c.st * .42 : 0, 0, 'YXZ');
  }
}
