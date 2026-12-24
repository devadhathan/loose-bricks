import { THREE, mat, PH } from './core.js';
import { DESIGN } from './cars.js';

import originals from './vehicles/silhouettes.js';
import additions from './vehicles/extras.js';
const previews={...originals,...additions};

// Final fields are a garage offset pair or a target city location [x,z].
const lineup = [
  ['corvette','Chevrolet Corvette Stingray','sports','#ffc514',5.35,2.82,.46,.53,-4,5.6],
  ['aston','Aston Martin Valkyrie','arclite','#009885',5.55,2.48,.42,.53,[96,-32]],
  ['bmw','BMW M4 GT3 EVO','muscle','#ebeff2',5.65,2.5,.56,.61,[-160,-96]],
  ['ferrari','Ferrari FXX K','ferrin','#dd210e',5.65,2.58,.49,.55,4,5.6],
  ['lamborghini','Lamborghini Revuelto','sports','#b9da30',5.65,2.46,.39,.5,[224,32]],
  ['mclaren','McLaren Senna GTR','sports','#1469ae',5.65,2.43,.48,.57,[-96,160]],
  ['haas','Haas VF-24 F1','needle','#ebebeb',6.35,2.45,.36,.58,[-286,160]],
  ['bulldozer','Mini Bulldozer','badger','#f8b820',4.25,2.91,1.18,.63,[-227,-227]],
];


// Partition whole triangles into local damage sections. Each section owns
// contiguous vertices so the game's existing shed() never tears adjacent panels.
function build(vertices, faces, palette, body) {
  const groups = new Map();
  for (let i=0; i<faces.length; i+=4) {
    const a=3*faces[i], b=3*faces[i+1], c=3*faces[i+2];
    const cell = (j,size) => Math.floor((vertices[a+j]+vertices[b+j]+vertices[c+j])/(size*3));
    const key = body ? cell(0,.46)*65536 + cell(1,.36)*256 + cell(2,.55) : 0;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(i);
  }
  const pos=new Float32Array(faces.length/4*9), col=new Uint16Array(pos.length), rng=[];
  let cursor=0;
  for (const list of groups.values()) {
    const start=cursor, counts=new Map();
    let dominant=0, best=0;
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for (const i of list) {
      const index=faces[i+3], color=palette[index], count=(counts.get(index)||0)+1;
      counts.set(index,count);
      if (count>best) { dominant=index; best=count; }
      for (let j=0;j<3;j++) {
        const v=3*faces[i+j];
        for(let k=0;k<3;k++){
          const value=vertices[v+k];
          min[k]=Math.min(min[k],value); max[k]=Math.max(max[k],value);
          pos[cursor]=value; col[cursor++]=color[k];
        }
      }
    }
    if (body) rng.push({s:start/3,n:(cursor-start)/3,x:(min[0]+max[0])/2,y:(min[1]+max[1])/2,z:(min[2]+max[2])/2,
      w:max[0]-min[0],h:max[1]-min[1],l:max[2]-min[2],c:palette[dominant][3],t:'b'});
  }
  // Reserve two low central chassis sections, as on the standard cars.
  rng.sort((a,b)=>a.y+Math.abs(a.x)+Math.abs(a.z)-b.y-Math.abs(b.x)-Math.abs(b.z));
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.BufferAttribute(col,3,true));
  geo.setAttribute('aK',new THREE.BufferAttribute(new Uint8Array(cursor/3),1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return {geo,rng};
}

async function readModel(id,length,full=false) {
  const packed = full ? (await import(`./vehicles/${id}.js`)).default : previews[id];
  const bytes=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data=new Uint8Array(await new Response(stream).arrayBuffer());
  let offset=0;
  const byte=()=>data[offset++];
  function uint(){
    let n=0,b,scale=1;
    do { b=byte(); n+=(b&127)*scale; scale*=128; } while(b&128);
    return n;
  }
  function delta(){const n=uint();return (n>>>1)^-(n&1);}
  
  const palette=Array.from({length:uint()},()=>{
    const color=new THREE.Color(byte()/255,byte()/255,byte()/255).convertSRGBToLinear();
    if(id==='corvette' && color.getHex()===0xf8b80c) color.set('#ffca12');
    if(id==='lamborghini' && color.r>.79 && color.g===color.r && color.b===color.r && color.r<.83) color.set('#aed831');
    return [color.r*65535,color.g*65535,color.b*65535,'#'+color.getHexString()];
  });
  const axles=Array.from({length:4},()=>[delta()/2048,delta()/2048,delta()/2048]);
  const meshes=[[0,0,0],...axles].map((origin,part)=>{
    const n=uint(), m=uint();
    const vertices=new Float32Array(n*3), faces=new Uint32Array(m*4);
    const xyz=[0,0,0];
    for(let j=0;j<vertices.length;j++){
      const axis=j%3;
      const q=(xyz[axis]+=delta())/2048;
      // Preview wheels are already axle-local. Only full meshes use car coordinates.
      vertices[j]=(full ? q-origin[axis] : q)*length;
    }
    let index=0;
    for(let j=0;j<faces.length;j+=4){
      for(let k=0;k<3;k++) faces[j+k]=(index+=delta());
      faces[j+3]=uint();
    }
    return build(vertices,faces,palette,!part);
  });
  if (offset!==data.length) throw Error('Invalid vehicle stream');
  return {meshes,axles};
}

async function fit(c,id) {
  const {meshes,axles}=await readModel(id,c.L);
  if (c.dead || c.own) {for(const m of meshes)m.geo.dispose();return;}
  c.stock={geo:c.m.geometry,rng:c.rng};
  c.preview=meshes; c.assetId=id;
  c.body=meshes[0];
  c.axles=axles.map((origin,i)=>{
    const wheel=new THREE.Mesh(meshes[i+1].geo,mat);
    wheel.position.fromArray(origin).multiplyScalar(c.L);
    wheel.castShadow=wheel.receiveShadow=true;
    c.m.add(wheel);
    return wheel;
  });
  setDetail(c,true);
}

// Fetch at most two nearby models at once, only after the player leaves the menu.
let inFlight=0;
function release(meshes) { if(meshes) for(const m of meshes) m.geo.dispose(); }
export function disposeGridCar(c) {
  release(c.preview);
  release(c.full);
  c.stock?.geo.dispose();
}
export function updateGridCar(c,distance,playing) {
  if (!c.preview || c.dead) return;
  // Stream ahead of the changeover and keep the mesh through small camera movements.
  const nearby=c.driver || distance < (c.body===c.full?.[0] ? 46 : 36);
  const preload=c.driver || distance<48;
  if (playing && preload && !c.own && !c.full && !c.failed && !c.loading && inFlight<2 && !document.hidden) {
    inFlight++;
    c.loading=true;
    readModel(c.assetId,c.L,true).then(({meshes})=>{
      if(c.dead || c.own) release(meshes);
      else c.full=meshes;
    }).catch(e=>{ c.failed=true; console.warn(c.starter,e); })
      .finally(()=>{inFlight--; c.loading=false;});
  }
  // Damage ranges refer to one specific vertex array. Never switch a damaged body.
  if (!c.own) {
    const meshes=nearby && c.full ? c.full : c.preview;
    if(c.body!==meshes[0]){
      c.body=meshes[0];
      c.axles.forEach((w,i)=>w.geometry=meshes[i+1].geo);
      if(c.hi){ c.m.geometry=c.body.geo; c.rng=c.body.rng; }
    }
    if(distance>95 && c.full && c.body!==c.full[0]) {
      release(c.full);
      c.full=null;
    }
  }
  const shadow=distance<16 || !!c.driver;
  for (const wheel of c.axles) wheel.castShadow=shadow;
}

export function setDetail(c,near) {
  if (!c.body) return;
  const show=near || c.own || !!c.driver;
  if(c.hi===show)return;
  const model=show?c.body:c.stock;
  c.m.geometry=model.geo; c.rng=model.rng; c.hi=show;
  for(const wheel of c.axles)wheel.visible=show;
}

export function rollWheels(c) {
  for(const wheel of c.axles) wheel.rotation.set(c.spin*.39/wheel.position.y,c.assetId!=='bulldozer' && wheel.position.z>0?c.st*.42:0,0,'YXZ');
}

function addModel(game,row,spot,ai=null) {
  const [id,name,kind,col,length,width,y,k]=row;
  const design=DESIGN[kind](col);
  if(id==='bulldozer') design.mods={...design.mods,mass:1.8,top:.38,acc:.72,grip:1.35};
  const car=game.addCar(kind,spot.x,spot.z,spot.h,{
    design,col,y:spot.y,ai,set:{keep:!ai,starter:name,assetId:id,trafficModel:!!ai}
  });
  car.L=length;car.W=width;
  if(id==='haas'){
    Object.assign(car.spec,{top:300/3.6,acc:21,brk:1.65,grip:10.4,limiter:true});
  }
  car.sit={x:id==='haas'||id==='bulldozer'?0:.43,y,z:id==='bulldozer'?-.8:id==='corvette'?-.18:0,k};
  car.modelReady=fit(car,id).catch(error=>console.warn(name,error));
  return car;
}

// Replace ordinary lane traffic, respecting its existing population limit.
export function trafficModel(game,x,z,h,ai) {
  const active=game.cars.filter(c=>c.trafficModel && !c.dead);
  if(active.length>=3 || (active.length && Math.random()>.28))return;
  const available=lineup.filter(([id])=>!active.some(c=>c.assetId===id) &&
    !game.cars.some(c=>c.assetId===id && Math.hypot(c.x-x,c.z-z)<65));
  if(!available.length)return;
  const row=available[Math.floor(Math.random()*available.length)];
  if(row[0]==='bulldozer')ai.v=6;
  return addModel(game,row,{x,z,h},ai);
}

export function spawnPair(game,garage) {
  const ready=[],reserved=[];
  const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
  const bays=game.city.parking.filter(p=>!p.cop && !p.kind && !p.show && !p.lux &&
    !p.car && distance(p,garage)>55 && p.y===PH+.06);
  for(const row of lineup){
    const [,,,,,,,,dx,dz]=row;
    let spot;
    if(row[0]==='haas' && game.city.height){
      spot={x:-332,z:-850,h:Math.PI,y:game.city.height(-332,-850)};
    }else if(dz!==undefined)spot={x:garage.x+dx,z:garage.z+dz,h:0,y:PH+.06};
    else {
      // Prefer a different lot for each model, then a separate bay in a shared lot.
      const target={x:dx[0],z:dx[1]};
      bays.sort((a,b)=>distance(a,target)-distance(b,target));
      for(const clearance of [55,24,8]){
        spot=bays.find(p=>reserved.every(q=>distance(p,q)>clearance));
        if(spot)break;
      }
      if(!spot)continue;
    }
    reserved.push(spot);
    ready.push(addModel(game,row,spot).modelReady);
  }
  // Keep regular parked cars out of the garage forecourt and reserved bays.
  game.city.parking=game.city.parking.filter(p=>distance(p,garage)>26 &&
    reserved.every(q=>distance(p,q)>4));
  game.gridReady=Promise.all(ready);
}
