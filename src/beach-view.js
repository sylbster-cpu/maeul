// 마당 남쪽의 바닷가를 그린다: 모래사장, 젖은 모래, 바다, 밀려왔다 빠지는 파도.
// 규칙(물이 어디인지)은 parts.js 의 BEACH·shoreZ 와 fishing.js 의 waterAt 이 정하고, 여기서는 그 모양대로 그리기만 한다.
// 2026-11-22 사용자 결정: 따로 된 장면이 아니라 바깥을 넓혀 걸어서 가는 바닷가.
// 움직임 줄이기를 켠 기기에서는 파도를 움직이지 않는다.
import * as THREE from './three.js';
import { prepareStrip } from './coast-clip.js';
import { surfaceMap, worldUV } from './art-style.js';
import { BEACH, shoreZ } from './parts.js';
import { roundedRockGeometry,reedClumpGeometry,natureBatches,seeded } from './nature-art.js';

const WATER_Y = -0.035; // 연못과 같은 물 높이 (찌와 물보라가 같은 높이에 뜬다)
const X0 = -200, X1 = 220; // 옆으로는 화면 끝 너머까지 이어 그린다
const STEP = 1; // 물가선을 따라 이만큼마다 점을 찍는다
const FAR = 260; // 바다는 수평선 너머까지

// 물가선을 따라가는 띠. edge(x) 에서 시작해 rows 의 거리만큼 남쪽으로 줄을 더한다.
// colors 가 있으면 줄마다 색을 칠한다 (얕은 물은 밝게, 깊은 물은 짙게)
function ribbon(edge, rows, colors = null, irregular = 0) {
  const cols = Math.round((X1 - X0) / STEP) + 1;
  const position = [], color = [], index = [];
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols; c++) {
      const x = X0 + c * STEP;
      position.push(x, 0, edge(x) + rows[r] + irregular*Math.sin(x*.83+r*.65)*Math.sin(x*.23));
      if(colors){const v=colors[r],k=1+.022*Math.sin(x*.77+r*.62);color.push(v[0]*k,v[1]*k,v[2]*k);if(v.length===4)color.push(v[3]);}
    }
  }
  // 한 열의 삼각형을 모아 두면 화면에 걸친 열만 한 번에 그릴 수 있다.
  for (let c = 0; c < cols - 1; c++) {
    for (let r = 0; r < rows.length - 1; r++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      index.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  if (colors) geo.setAttribute('color', new THREE.Float32BufferAttribute(color, colors[0].length));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

export function createBeachView({ parent, calm }) {
  const group = new THREE.Group();
  parent.add(group);

  // 모래사장: 풀밭 끝(조금 굽이침)에서 물가선 너머까지. 바다가 그 위를 덮는다
  const sandEdge = (x) => BEACH.sand + 0.35 * Math.sin(x * 0.5) + 0.2 * Math.sin(x * 1.3 + 1);
  const sand = new THREE.Mesh(
    worldUV(ribbon(sandEdge, [0, BEACH.shore + BEACH.wave + 3 - BEACH.sand])),
    new THREE.MeshStandardMaterial({ color: 0xeedcaa,map:surfaceMap('sand'), roughness: 1 }),
  );
  sand.position.y = -0.06;
  sand.receiveShadow = true;
  // 젖은 모래: 물가선 바로 앞의 짙은 띠. 파도가 빠진 자리다
  const wet = new THREE.Mesh(worldUV(ribbon(shoreZ, [-1.50,-.92,-.35,.25], [[...rgb(0xcdb985),0],[...rgb(0xd6c092),.46],[...rgb(0xbda47c),.9],[...rgb(0xad9b7d),1]],.07)), new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,map:surfaceMap('sand'),transparent:true,depthWrite:false,roughness:.88}));
  const edgeBlend=new THREE.Mesh(worldUV(ribbon(sandEdge,[-.70,-.32,.06,.38],[[...rgb(0xeedcaa),0],[...rgb(0xeedcaa),.20],[...rgb(0xeedcaa),.75],[...rgb(0xeedcaa),1]],.08)),new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,map:surfaceMap('sand'),transparent:true,depthWrite:false,roughness:1}));edgeBlend.position.y=-.057;edgeBlend.receiveShadow=true;group.add(edgeBlend);
  wet.position.y = -0.052;
  wet.receiveShadow = true;
  // 바다: 물가에서 멀어질수록 짙어진다
  const sea = new THREE.Mesh(
    worldUV(ribbon(shoreZ, [0,.5,1.6,3.2,7,14,FAR], [rgb(0xb4dfca),rgb(0x9cd7c8),rgb(0x73c9c3),rgb(0x54b6bc),rgb(0x419eb3),rgb(0x3285ac),rgb(0x2a6c9c)])),
    new THREE.MeshStandardMaterial({ vertexColors: true,map:surfaceMap('water'), roughness: 0.32, metalness: 0.05 }),
  );
  sea.position.y = WATER_Y;
  sea.receiveShadow = true;
  group.add(sand, wet, sea);

  // 파도: 물가에 붙은 거품(밀려왔다 빠진다)과, 바다에서 다가오다 부서지는 물마루 하나
  const foamMat = new THREE.MeshBasicMaterial({color:0xfff9ea,vertexColors:true,transparent:true,opacity:.7,depthWrite:false});
  const white=a=>[1,1,1,a];
  const foam = new THREE.Mesh(ribbon(shoreZ,[-.34,-.12,.03,.22,.42],[white(0),white(.32),white(1),white(.42),white(0)],.10),foamMat);
  foam.position.y = WATER_Y + 0.006;
  const crestMat = foamMat.clone();
  const crest = new THREE.Mesh(ribbon(shoreZ,[-.14,.015,.15,.34],[white(0),white(.90),white(.5),white(0)],.15),crestMat);
  crest.position.y = WATER_Y + 0.005;
  group.add(foam, crest);

  // 바위 몇 개. 걷는 범위(parts.js OUTDOOR, x -14 ~ 38.5) 바깥 모래와 얕은 물에만 두어 길을 막지 않는다
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xb1afa3, roughness:.95,vertexColors:true });
  const rockGeo = roundedRockGeometry(THREE);
  for (const [x, dz, s] of [[-16.5, -0.6, 0.9], [-18, 0.8, 0.6], [40.5, -0.4, 1.1], [43, 1.2, 0.7], [-22, 2.5, 1.3]]) {
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(x, 0.1 * s, shoreZ(x) + dz);
    rock.scale.set(s, s * 0.55, s * 0.85);
    rock.rotation.set(x, x * 2, 0);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // 풀밭 가장자리와 젖은 모래의 잔돌. 모두 낮은 장식이며 걸음과 낚시 터치를 막지 않는다.
  const random=seeded(20261210),tufts=[],pebbles=[];
  for(let i=0;i<48;i++){
    const x=-13+51*random(),z=sandEdge(x)-.15+random()*.45,s=.13+random()*.22;
    tufts.push({x,z,y:-.045,sx:s,sy:s*.7,sz:s,a:random()*6.28,color:[0xffffff,0xe7d8a4,0xa1bb8b][i%3]});
  }
  for(let i=0;i<70;i++){
    const x=-13+51*random(),z=shoreZ(x)-.43-random()*2.7,s=.035+random()*.095;
    pebbles.push({x,z,y:-.025,sx:s,sy:s*.28,sz:s*.85,a:random()*6.28,color:[0xcebea4,0xaeb8aa,0xe5d9b5,0xb2a58d][i%4]});
  }
  natureBatches(THREE,group,reedClumpGeometry(THREE),tufts,new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,side:THREE.DoubleSide,roughness:1}));
  natureBatches(THREE,group,rockGeo,pebbles,new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:1}));
  const strips = [sand, wet, edgeBlend, sea, foam, crest].map(mesh =>
    prepareStrip(mesh, Math.round((X1-X0)/STEP)));
  let t = 0;
  const WAVE = 4.2; // 파도 한 번의 길이(초)
  return {
    group,
    clip(frustum) { for (const clip of strips) clip(frustum); },
    update(dt) {
      if (calm) return;
      t += dt;
      // 거품은 물가에서 조금 올라왔다가 물러난다. 올라올 때 짙고, 물러날 때 옅어진다
      const swash = Math.sin((t / WAVE) * Math.PI * 2);
      foam.position.z = -0.35 * Math.max(0, swash) + 0.12;
      foamMat.opacity = 0.45 + 0.3 * Math.max(0, swash);
      // 물마루는 바다 쪽 3칸에서 물가까지 다가오며 나타났다 사라진다 (거품이 올라오기 직전에 닿는다)
      const k = ((t / WAVE) + 0.75) % 1;
      crest.position.z = 3.2 * (1 - k);
      crestMat.opacity = 0.55 * Math.sin(Math.PI * k);
    },
    // 자동 시험이 읽는다
    get waves() { return { foamZ: foam.position.z, crestZ: crest.position.z, crestOpacity: crestMat.opacity }; },
  };
}
