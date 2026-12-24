// Each car uses the standard stud grid, moving panels, wheels and damage ranges.
import { PH } from './core.js';
import { base, DK, GL } from './cars.js';
const silver = '#c9cdd2', black = '#171a1f';

function defender() {
  const parts = [], olive = '#95994e', ivory = '#f5eedb';
  const p = base(parts, olive, 7, 14, { arch: black, core: DK });
  // Split the flanks at the door pillars and wheel arches.
  for (const x of [0, 5]) {
    for (const z of [0, 2, 4, 6, 8]) p('b', 2, 2, 2.5, x, 3, z, olive);
    for (const z of [10, 12]) p('b', 2, 2, 2, x, 3, z, olive);
  }
  p('t', 3, 10, 2.5, 2, 3, 0, olive);
  p('b', 3, 4, 2, 2, 3, 10, olive);
  for (const x of [0, 5.8]) p('t', 1.2, 4, .5, x, 5, 10, black);
  p('b', 4.6, 3, .65, 1.2, 5, 10, olive);
  p('s', 4.6, 1, .65, 1.2, 5, 13, olive);
  p('g', 6.4, 8.4, 4.5, .3, 5.5, .35, GL);
  p('gs', 6.4, 1.35, 4.5, .3, 5.5, 8.75, GL);
  for (const x of [.1, 6.45]) {
    for (const z of [.1, 3.4, 5.8, 8.4]) p('t', .45, .38, 4.5, x, 5.5, z, black);
    p('t', .45, 8.6, .45, x, 5.5, .1, olive);
  }
  for (const x of [-.16, 7]) {
    p('t', .16, 6, .6, x, .25, 4, black);
    for (const z of [4, 6.4]) p('t', .16, .72, .32, x, 4.65, z, black);
  }
  for (const z of [0, 3, 6]) p('b', 7, 3, .8, 0, 10, z, ivory);
  p('s', 7, .7, .8, 0, 10, 9, ivory);
  for (const x of [.5, 6.15]) p('t', .35, 7.8, .65, x, 10.8, .5, black);
  for (const z of [1, 4, 7]) p('t', 6, .35, .35, .5, 11.45, z, black);
  p('b', 3, 2, 1, 2, 11.8, .75, '#837b68');
  p('t', 3, 2, .3, 2, 12.8, .75, DK);
  p('t', 4.4, .18, 2.2, 1.3, 2.65, 14, black);
  for (const y of [3, 3.65, 4.3]) p('ch', 4, .12, .19, 1.5, y, 14.18, silver);
  for (const x of [.16, 5.84]) p('hl', 1, .22, 1.7, x, 3, 14, ivory);
  p('spare', 2.5, .82, 6.25, 2.25, 3, -.85, black);
  return {parts, W:7, L:14, pw:23, top:39, lift:.09, wheel:1.13, rim:1, kind:'badger'};
}

function chiron() {
  const parts = [], navy = '#102f62', blue = '#119edc';
  const p = base(parts, navy, 6, 14, {arch: navy, core: black});
  for (const q of parts) if (q.c === navy && q.z >= 10) q.c = blue;
  for (const x of [0, 3]) {
    for (const z of [0, 2, 4, 6]) p('b', 3, 2, 1.5, x, 3, z, z < 6 ? navy : blue);
    p('cv', 3, 6, 1.55, x, 3, 8, blue);
  }
  p('cg', 5, 2.5, 3, .5, 4.5, 1, GL, 2);
  p('g', 5, 3.3, 3, .5, 4.5, 3.5, GL);
  p('cg', 5, 2.4, 3, .5, 4.5, 6.8, GL);
  for (const x of [.5, 3]) p('t', 2.5, 3.4, .54, x, 7.5, 3.45, navy);
  for (const x of [.5, 4.5]) p('b', 1, 2, .3, x, 8.04, 4, navy);
  for (const x of [-.1, 6]) {
    p('t', .1, 4, 2.5, x, .55, 6, blue);
    p('t', .1, 1.55, 2, x, 1.2, 4.4, black);
    p('ch', .1, .22, 3.7, x, .9, 4.1, silver);
    p('ch', .1, 5.8, .3, x, .6, 4.2, silver);
  }
  for (const x of [.38, 5.22]) p('t', .4, .5, 3, x, 4.5, 3.5, navy);
  for (const x of [1.35, 4.15]) p('t', .5, 2.5, .23, x, 4.5, 1, black);
  p('t', 4.4, .3, 1.8, .8, 1.25, 14, black);
  p('ch', 1.6, .12, 2.6, 2.2, .65, 14.3, silver);
  p('t', 1.25, .1, 2.15, 2.375, .8, 14.42, black);
  for (const x of [.12, 4.48]) for (let j=0;j<4;j++) p('hl', .31, .17, .48, x+j*.36, 3, 14, '#eefaff');
  p('tl', 5.65, .15, .34, .175, 3.6, -.16, '#ff2129');
  for (const x of [1.9, 3.3]) p('r', .8, .62, .6, x, .55, -.72, silver);
  p('w', 5.8, .88, .76, .1, 4.7, -.1, navy);
  return {parts, W:6, L:14, pw:32, top:60, lift:-.05, lux:true, rim:2, kind:'sports'};
}

export function spawnPair(game, garage) {
  for (const [side, name, design, col] of [
    [-1, 'Bugatti Chiron', chiron(), '#119edc'],
    [1, 'Land Rover Defender', defender(), '#95994e']
  ]) {
    game.addCar(design.kind, garage.x + side*4, garage.z + 5.6, 0,
      {design, col, y:PH+.06, set:{keep:true, starter:name}});
  }
}
