// Turns the numbers from layout.js into terrain, trees, towns, landmarks and water.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BIOMES, clamp, fbm, noise, random, smooth } from './layout.js';
import { strip } from './border.js';
import { Kit, LANDMARKS, cottage } from './buildings.js';
import { NOISE } from './noise.js';
import { built, leafy, paint, rgb } from './paint.js';
import { oak, pine } from './trees.js';

const { PI, sin, cos, hypot, max, min, round, log10 } = Math;
const SAND = rgb('#c9b684'), ROCK = rgb('#7d766a'), SNOW = rgb('#e8ecef'), DIRT = rgb('#c2a878'), BED = rgb('#57604a'), ASH = rgb('#40383a'), WHEAT = ['#c9a94e', '#a9a24b', '#8d9a45', '#b98f4a', '#7b8f3e'].map(rgb), PETALS = ['#c9647a', '#e6d36a', '#9a7cc4', '#efe9dc'].map(rgb);

export function terrain(land) {
  const { W, H, CELL, X0, Z0 } = land.grid;
  const n = W * H, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), glow = new Float32Array(n), index = new Uint32Array((W - 1) * (H - 1) * 6);
  const tint = land.sites.map((s) => [rgb(BIOMES[s.biome].a), rgb(BIOMES[s.biome].b)]);
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
    const x = X0 + i * CELL, z = Z0 + j * CELL, h = land.height[k];
    const k3 = k * 3; pos[k3] = x; pos[k3 + 1] = h; pos[k3 + 2] = z;
    const patch = smooth(0.3, 0.7, fbm(x * 0.5, z * 0.5));
    let cr = 0, cg = 0, cb = 0, t = 0;
    for (let m = k * 4; m < k * 4 + land.mixes.count; m++) {
      const w = 1 - smooth(0, 1.6, land.mixes.edge[m]);
      if (w) {
        const [a, b] = tint[land.mixes.site[m]], sr = a[0] + (b[0] - a[0]) * patch, sg = a[1] + (b[1] - a[1]) * patch, sb = a[2] + (b[2] - a[2]) * patch;
        cr += sr * w; cg += sg * w; cb += sb * w; t += w;
      }
    }
    cr /= t; cg /= t; cb /= t;
    const own = land.sites[land.owner[k]], biome = BIOMES[own.biome], slope = hypot(land.height[min(n - 1, k + 1)] - h, land.height[min(n - 1, k + W)] - h) / CELL, gap = hypot(x - own.x, z - own.z);
    if (biome.fields && slope < 0.35 && land.edge[k] > 0.45 && gap > 1.9 && fbm(x * 0.16 + 20, z * 0.16) < 0.36 + biome.fields * 0.4) { // patchwork of ploughed strips
      const a = own.x * 0.7, u = (x * cos(a) + z * sin(a)) / 1.5, v = (z * cos(a) - x * sin(a)) / 0.95, fu = Math.floor(u + 0.4 * Math.floor(v)), fv = Math.floor(v), pickN = noise(fu * 3.7 + 0.5, fv * 5.3 + 0.5);
      const hedge = min((u + 0.4 * fv) - fu, 1 - (u + 0.4 * fv) + fu, v - fv, 1 - v + fv);
      if (pickN > 0.36) {
        const crop = WHEAT[Math.floor(pickN * 31) % 5], row = 0.86 + 0.14 * Math.sign(sin(v * 46)), mix = 0.8 * smooth(0.03, 0.09, hedge);
        cr += (crop[0] * row - cr) * mix; cg += (crop[1] * row - cg) * mix; cb += (crop[2] * row - cb) * mix;
        if (hedge < 0.045) { cr *= 0.55; cg *= 0.55; cb *= 0.55; }
      }
    }
    if (biome.flowers && noise(x * 9, z * 9) > 0.72 && fbm(x * 0.7, z * 0.7) > 0.5) { const petal = PETALS[Math.floor(noise(x * 0.8, z * 0.8) * 3.99)]; cr += (petal[0] - cr) * 0.65; cg += (petal[1] - cg) * 0.65; cb += (petal[2] - cb) * 0.65; }
    const rock = own.biome === 'ash' ? ASH : ROCK, rocky = smooth(0.65, 1.2, slope);
    cr += (rock[0] - cr) * rocky; cg += (rock[1] - cg) * rocky; cb += (rock[2] - cb) * rocky;
    if (own.biome === 'mountain') { const snowy = smooth(2.7, 3.5, h + noise(x * 2, z * 2) * 0.6) * (1 - smooth(1.6, 2.6, slope)); cr += (SNOW[0] - cr) * snowy; cg += (SNOW[1] - cg) * snowy; cb += (SNOW[2] - cb) * snowy; }
    const sandy = (1 - smooth(0.12, 0.34, h)) * (own.biome === 'marsh' ? 0.15 : 0.9) * (land.shore[k] < 3 ? 1 : 0.35);
    cr += (SAND[0] - cr) * sandy; cg += (SAND[1] - cg) * sandy; cb += (SAND[2] - cb) * sandy;
    const dirty = 0.85 * (1 - smooth(0.1, 0.24, land.road[k] + (noise(x * 5, z * 5) - 0.5) * 0.08)) + 0.4 * (own.landmark === 'volcano' ? 0 : 1 - smooth(0.7, 1.8, gap + noise(x * 2, z * 2) * 0.8));
    cr += (DIRT[0] - cr) * dirty; cg += (DIRT[1] - cg) * dirty; cb += (DIRT[2] - cb) * dirty;
    if (h < 0.02) { const bed = smooth(0.02, -0.4, h) || clamp(-h * 2); cr += (BED[0] - cr) * bed; cg += (BED[1] - cg) * bed; cb += (BED[2] - cb) * bed; }
    const border = 1 - smooth(0.03, 0.1, land.edge[k]);
    if (h > 0.05) { const shade = 1 - border * 0.34; cr *= shade; cg *= shade; cb *= shade; }
    col[k3] = cr; col[k3 + 1] = cg; col[k3 + 2] = cb;
    glow[k] = own.lit ? own.lit * Math.exp(-gap * gap / (2.2 + own.lit)) : 0;
    if (own.landmark === 'volcano') glow[k] = gap < 0.55 ? 3.2 : 0.5 * Math.exp(-gap) + (h > 0.8 && Math.abs(noise(x * 1.3, z * 1.3) - 0.5) < 0.035 && gap < 3 ? 1.7 * (1 - gap / 3.2) : 0);
  }
  let q = 0;
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; index[q] = a; index[q + 1] = a + W; index[q + 2] = a + 1; index[q + 3] = a + 1; index[q + 4] = a + W; index[q + 5] = a + W + 1; q += 6; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow;varying float vGlow;varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=aGlow;vW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vGlow;varying vec3 vW;${NOISE}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat dA=fb(vW.xz*3.5),dB=fb(vW.xz*14.+vW.y*9.);diffuseColor.rgb*=.62+.42*dA+.38*dB;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec2 e=vec2(.03,0.);float n0=fb(vW.xz*7.);normal=normalize(normal+(viewMatrix*vec4(n0-fb((vW.xz+e.xy)*7.),0.,n0-fb((vW.xz+e.yx)*7.),0.)).xyz*2.2);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=(vGlow>1.2?vec3(2.6,.55,.08)*vGlow:diffuseColor.rgb*vec3(1.9,.95,.36)*vGlow);');
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = mesh.castShadow = true;
  return mesh;
}

export function water(land) {
  const { W, H, CELL, X0, Z0 } = land.grid, glsl = (v) => v.toFixed(4);
  const tex = new THREE.DataTexture(land.height, W, H, THREE.RedFormat, THREE.FloatType);
  tex.needsUpdate = true; // nearest filtering is smoothed by hand in the shader
  const mat = new THREE.ShaderMaterial({
    transparent: true, uniforms: { uH: { value: tex }, uSun: { value: new THREE.Vector3(1, 1, 1) }, uDeep: { value: new THREE.Color('#0c2233') }, uShallow: { value: new THREE.Color('#1f4a52') }, uLight: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vW;void main(){vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}',
    fragmentShader: `varying vec3 vW;uniform sampler2D uH;uniform vec3 uSun,uDeep,uShallow,uLight;${NOISE}
float hh(vec2 w){vec2 g=(w-vec2(${glsl(X0)},${glsl(Z0)}))/${glsl(CELL)};g=clamp(g,vec2(0),vec2(${W - 2}.,${H - 2}.));vec2 i=floor(g),f=g-i;ivec2 c=ivec2(i);return mix(mix(texelFetch(uH,c,0).r,texelFetch(uH,c+ivec2(1,0),0).r,f.x),mix(texelFetch(uH,c+ivec2(0,1),0).r,texelFetch(uH,c+ivec2(1,1),0).r,f.x),f.y);}
void main(){float d=-hh(vW.xz);vec2 p=vW.xz;
vec2 g=vec2(fb(p*2.2)-fb(p*2.2+vec2(.15,0)),fb(p*2.2)-fb(p*2.2+vec2(0,.15)));
vec3 n=normalize(vec3(g.x*2.4,1.,g.y*2.4));vec3 v=normalize(cameraPosition-vW);v=normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]));
float s=pow(max(dot(n,normalize(uSun+v)),0.),90.);vec3 c=mix(uShallow,uDeep,smoothstep(.05,1.5,d));c*=.8+.4*fb(p*.7)+g.x*1.6;
float foam=smoothstep(.16,.02,d+.05*sin(p.x*2.+p.y*2.4)+.09*(fb(p*5.)-.5));
c+=uLight*(s*1.5+foam*.5);gl_FragColor=vec4(c,clamp(smoothstep(-.01,.5,d)*.55+.42+foam*.2,0.,.97));}`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(-2 * X0, -2 * Z0).rotateX(-PI / 2), mat);
  return mesh;
}

// Things that move are drawn over the finished picture, so they test its depth themselves.
const live = { uTime: { value: 0 }, uPx: { value: 20 }, uRes: { value: new THREE.Vector2() }, tD: { value: null }, uEps: { value: 0.0004 } }; // uEps: a hair in front, as a share of the depth of the view
const HIDE = 'uniform sampler2D tD;uniform vec2 uRes;uniform float uEps;void hide(){if(gl_FragCoord.z>texture2D(tD,gl_FragCoord.xy/uRes).r+uEps)discard;}';
const over = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
function sprites(items, uniforms, options, vertex, fragment) { // camera-facing squares; aS is size and seed
  const g = new THREE.BufferGeometry();
  for (const [name, n, f] of [['position', 3, (i) => i.p.toArray()], ['aC', 3, (i) => i.c], ['aS', 2, (i) => [i.s, i.k ?? 0]]]) g.setAttribute(name, new THREE.Float32BufferAttribute(items.flatMap(f), n));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ ...options, uniforms, vertexShader: `attribute vec3 aC;attribute vec2 aS;varying vec3 vC;varying float vA,vS;uniform float uTime,uPx,uEps;void main(){vec3 p=position;float size=aS.x;vC=aC;vA=1.;vS=aS.y;${vertex}gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_Position.z-=uEps*25.;gl_PointSize=uPx*size;}`, fragmentShader: `varying vec3 vC;varying float vA,vS;uniform float uTime;${NOISE}${fragment}` }));
  pts.frustumCulled = false; return pts;
}
const FLAME = `${HIDE}void main(){hide();vec2 u=vec2(gl_PointCoord.x-.5,1.-gl_PointCoord.y);float t=uTime,puls=.85+.15*sin(t*7.+vS*40.);
if(vC.b>.5){float r=length(u-vec2(0,.5));gl_FragColor=vec4(vC*pow(max(0.,1.-r*2.),2.)*(.75+.25*sin(t*1.4)),0.);return;}
float y=(u.y-.1)/.74,x=u.x+(vn(vec2(vS*31.,y*2.2-t*1.9))-.5)*.3*max(y,0.),w=.23*pow(clamp(y*3.+.35,0.,1.),.6)*pow(clamp(1.-y,0.,1.),.85)+.001;
float n=vn(vec2(u.x*9.+vS*17.,y*4.-t*2.7))*.65+vn(vec2(u.x*19.+vS*9.,y*8.-t*4.))*.35,body=y<-.12?-1.:1.-abs(x)/w-(n-.3)*(.25+1.3*max(y,0.)),f=smoothstep(0.,.28,body),heat=clamp(body*.85+.3-.35*y,0.,1.);
vec3 c=mix(vec3(.72,.1,.015),vec3(1.,.42,.05),smoothstep(.05,.4,heat));c=mix(c,vec3(1.,.86,.45),smoothstep(.45,.95,heat));
float r=length((u-vec2(0,.36))*vec2(1.,.9)),halo=pow(max(0.,1.-r*2.),2.)*.42*puls;gl_FragColor=vec4(c*f+vec3(1.,.4,.1)*halo*(1.-f),f);}`;
const SMOKE = `${HIDE}void main(){hide();float d=length(gl_PointCoord-.5)*2.,a=vA*pow(max(0.,1.-d),1.4)*(.55+.9*vn(gl_PointCoord*4.+vS*20.));gl_FragColor=vec4(vC*a,a);}`;

// A golden line on the border and a soft glow inside it. Behind trees, hills and houses it stays faintly visible.
function marker(land, ex, ez) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ ...over, side: THREE.DoubleSide, uniforms: live, vertexShader: 'attribute float aD;varying float vD;varying vec2 vP;void main(){vD=aD;vP=position.xz;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: `varying float vD;varying vec2 vP;uniform sampler2D tD;uniform vec2 uRes;uniform float uEps;
void main(){float px=max(fwidth(vD),1e-4),a=.95*(1.-smoothstep(.8,2.2,abs(vD)/px))+step(0.,vD)*.38*exp(-vD*3.6)*(1.-smoothstep(.7,1.1,vD));
if(gl_FragCoord.z>texture2D(tD,gl_FragCoord.xy/uRes).r+uEps)a*=.4;
a=min(a,1.)*smoothstep(0.,2.,min(${ex.toFixed(3)}-abs(vP.x),${ez.toFixed(3)}-abs(vP.y))+2.);gl_FragColor=vec4(vec3(1.,.76,.32)*a,a*.8);}` }));
  mesh.visible = mesh.frustumCulled = false; mesh.renderOrder = -1; // under the flames and smoke
  const mark = (s) => { // s: the land to mark, or null
    mesh.visible = !!s; if (!s) return;
    const { position, distance, faces } = strip(land, land.sites.indexOf(s)), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(distance, 1)); g.setIndex(faces);
    mesh.geometry.dispose(); mesh.geometry = g;
  };
  return { mesh, mark };
}

export function build(scene, land) {
  const { X0, Z0, scale } = land.grid, ex = -X0 - 2, ez = -Z0 - 2; // ex, ez: beyond these the map fades to dark
  live.uEps.value = 0.0004 / scale;
  const rand = random(11), anim = [], fires = [], puffs = [], alive = new THREE.Scene(), homes = [];
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb04a').multiplyScalar(3) }), sails = new THREE.ShaderMaterial({ ...over, vertexColors: true, uniforms: live, vertexShader: 'varying vec3 vC;void main(){vC=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 vC;${HIDE}void main(){hide();gl_FragColor=vec4(pow(vC*vec3(.62,.46,.32),vec3(1./2.2)),1.);}` });
  const mesh = (geo, mat = built) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  land.sites.forEach((s, index) => {
    const turn = s.turn ?? 0.35, k = new Kit(); k.base = s.y; k.wet = (x, z) => { const c = Math.cos(turn), n = Math.sin(turn), wx = s.x + x * c + z * n, wz = s.z - x * n + z * c; return land.at(land.shore, wx, wz) < -0.3 && Math.abs(wx) < ex && Math.abs(wz) < ez; }; LANDMARKS[s.landmark](k); s.burning = s.e.left !== null && s.e.left <= 30;
    if (s.burning) for (let i = 0; i < 6; i++) { const a = i * PI / 3 + 0.5, x = cos(a) * 1.4, z = sin(a) * 1.3; for (let q = 0; q < 3; q++) k.add(new THREE.CylinderGeometry(0.025, 0.03, 0.36, 5), '#33241c', x, 0.06, z, q * 1.05 + i, 0, 1.25); k.fires.push([x, 0.03, z, 0.95]); if (i % 2) k.smoke.push([x, 0.6, z, 1]); } // a domain about to expire is on fire
    const m4 = new THREE.Matrix4().makeRotationY(turn).setPosition(s.x, s.y, s.z), to = (p) => new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(m4);
    if (k.parts.length) mesh(mergeGeometries(k.parts).applyMatrix4(m4)); if (k.lit.length) mesh(mergeGeometries(k.lit).applyMatrix4(m4), lamp).castShadow = false;
    k.fires.forEach((f) => { const p = to(f); p.y += f[3] * 0.4; fires.push({ p, s: f[3], c: [1, 0.5, 0.1], k: rand() }); }); k.smoke.forEach((p) => puffs.push({ p: to(p), dark: s.landmark === 'volcano' || p[3] }));
    if (k.portal) fires.push({ p: to(k.portal), s: 1.5, c: [0.3, 0.5, 0.9] });
    k.spin.forEach(({ geo, at }) => { const m = new THREE.Mesh(geo, sails), a = rand() * 6; m.position.copy(to(at)); m.rotation.y = turn; alive.add(m); anim.push((t) => { m.rotation.z = a - t * 0.5; }); });
    s.lit = s.burning ? 0.9 : ['volcano', 'throne', 'stones'].includes(s.landmark) ? 0 : 0.45;
    if (['volcano', 'throne', 'stones', 'wreck'].includes(s.landmark)) return;
    const want = s.e.pages === null ? 2 : round(2 + 6.5 * log10(s.e.pages + 1)); // more pages, bigger town
    s.lit = min(1, 0.4 + want / 40);
    const hamlets = [[s.x, s.z]]; // big lands get outlying villages too
    for (let i = 0, tries = 0; i < max(0, (s.reach - 4) * 0.9) && tries < 300; tries++) { const a = rand() * PI * 2, r = s.reach * (0.45 + rand() * 0.75), x = s.x + cos(a) * r, z = s.z + sin(a) * r; if (land.at(land.owner, x, z) === index && Math.abs(x) < ex && Math.abs(z) < ez && land.at(land.edge, x, z) > 1.2 && land.at(land.shore, x, z) > 1.5 && hamlets.every((h) => hypot(h[0] - x, h[1] - z) > 3.2)) { hamlets.push([x, z]); i++; } }
    const total = want + (hamlets.length - 1) * 6;
    for (let i = 0, tries = 0; i < total && tries < 900; tries++) {
      const [hx, hz] = i < want ? hamlets[0] : hamlets[1 + ((i - want) / 6 | 0)], a = rand() * PI * 2, r = i < want ? 1.6 + rand() * (0.7 + want * 0.075) : 0.25 + rand() * 1.05, x = hx + cos(a) * r * 1.1, z = hz + sin(a) * r;
      if (land.at(land.owner, x, z) !== index || land.at(land.shore, x, z) < 0.9 || land.at(land.river, x, z) < 0.75 || land.at(land.road, x, z) < 0.26 || homes.some((h) => hypot(h.x - x, h.z - z) < 0.56)) continue;
      homes.push({ x, z, y: land.at(land.height, x, z), a: (rand() - 0.5) * 2.6 + (rand() < 0.3 ? PI / 2 : 0), s: 0.8 + rand() * 0.4, roof: rand(), wall: rand() }); i++;
    }
  });

  const yard = new Map(), plot = (x, z) => Math.floor(x) * 4096 + Math.floor(z); // houses by square, so a tree asks only its neighbours
  for (const h of homes) for (const key of new Set([-0.42, 0.42].flatMap((dx) => [-0.42, 0.42].map((dz) => plot(h.x + dx, h.z + dz))))) yard.set(key, [...(yard.get(key) ?? []), h]);
  const place = new THREE.Object3D(), tone = new THREE.Color();
  const tiled = (all) => { // a big map is cut in tiles: those out of view are not drawn
    if (scale === 1) return [all];
    const tiles = new Map();
    for (const it of all) { const key = Math.floor(it.x / 15) * 4096 + Math.floor(it.z / 15); if (!tiles.has(key)) tiles.set(key, []); tiles.get(key).push(it); }
    return [...tiles.values()];
  };
  const scatter = (geo, all, mat = built, shadow = true) => { for (const items of tiled(all)) { const m = new THREE.InstancedMesh(geo, mat, items.length); items.forEach((it, i) => { place.position.set(it.x, it.y, it.z); place.rotation.set(0, it.a, 0); place.scale.set(it.s, it.s * (it.h ?? 1), it.s); place.updateMatrix(); m.setMatrixAt(i, place.matrix); if (it.c) m.setColorAt(i, tone.setRGB(...it.c)); }); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = scale > 1; scene.add(m); } };
  const ROOFS = ['#80493a', '#6f4c38', '#55525a', '#86583c', '#8d7748'].map(rgb), one = cottage(0.32, 0.23, 0.42, '#c6b792'), sink = (g) => g.translate(0, -0.03, 0);
  scatter(sink(mergeGeometries(one.body.map(([g, hex]) => paint(g, hex)))), homes.map((h) => { const v = 0.82 + h.wall * 0.3; return { ...h, c: [v, v * (0.94 + h.roof * 0.08), v * 0.95] }; }));
  scatter(sink(mergeGeometries(one.roof.map((g) => paint(g, '#ffffff', 0.72)))), homes.map((h) => ({ ...h, c: ROOFS[Math.floor(h.roof * 5)] })));
  scatter(sink(mergeGeometries(one.lit)), homes, lamp, false);

  const pines = [], oaks = [], rocks = [];
  for (let z = Z0 + 0.3; z < -Z0; z += 0.36) for (let x0 = X0 + 0.3; x0 < -X0; x0 += 0.36) {
    const x = x0 + (rand() - 0.5) * 0.36, zz = z + (rand() - 0.5) * 0.36, y = land.at(land.height, x, zz), s = land.sites[land.at(land.owner, x, zz)], b = BIOMES[s.biome], gap = hypot(x - s.x, zz - s.z), roll = rand();
    if (y < 0.13 || land.at(land.road, x, zz) < 0.28 || land.at(land.river, x, zz) < 0.5) continue;
    if (gap < (s.landmark === 'volcano' ? 2.6 : 1.75) || yard.get(plot(x, zz))?.some((h) => Math.abs(h.x - x) < 0.42 && Math.abs(h.z - zz) < 0.42)) continue;
    const slope = Math.abs(land.at(land.height, x + 0.2, zz) - y) + Math.abs(land.at(land.height, x, zz + 0.2) - y), clump = smooth(0.62 - b.tree * 0.5, 0.78 - b.tree * 0.5, fbm(x * 0.42 + 80, zz * 0.42));
    if (slope > 0.34) { if (roll < 0.2) rocks.push({ x, y, z: zz, a: roll * 60, s: 0.5 + rand() }); continue; }
    if (roll > clump * (0.35 + b.tree * 0.6)) { if (b.ridge && roll > 0.965) rocks.push({ x, y, z: zz, a: roll * 60, s: 0.4 + rand() * 0.8 }); continue; }
    const age = 0.75 + min(s.e.age ?? 3, 15) / 15 * 0.45, v = 0.75 + rand() * 0.5, tree = { x, y: y - 0.03, z: zz, a: rand() * 6, s: (0.72 + rand() * 0.5) * age, h: 0.85 + rand() * 0.4 }; // old domains have old trees
    if (rand() < b.pine) pines.push({ ...tree, c: [v, v * (0.95 + rand() * 0.12), v] }); else oaks.push({ ...tree, c: s.biome === 'marsh' ? [v * 1.1, v * 0.85, v * 0.7] : [v * (0.9 + rand() * 0.5), v, v * 0.8] });
  }
  scatter(pine(), pines, leafy); scatter(oak(), oaks, leafy);
  const stone = new THREE.IcosahedronGeometry(0.16, 1), p = stone.attributes.position; // no two sides alike
  for (let i = 0; i < p.count; i++) { const n = 0.7 + 0.6 * noise(p.getX(i) * 14 + 5, p.getZ(i) * 14 + p.getY(i) * 9); p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * 0.8, p.getZ(i) * n); }
  stone.computeVertexNormals(); scatter(paint(stone, '#837c70', 0.6), rocks);

  // A slow site lives under a storm; the cloud hangs still, as part of the picture.
  const storm = land.sites.filter((s) => s.e.ttfb > 400).flatMap((s) => Array.from({ length: 16 }, (_, i) => ({ p: new THREE.Vector3(s.x + cos(i * 2.4) * 0.45 * Math.sqrt(i), s.y + 2.5 + (i % 3) * 0.16, s.z + sin(i * 2.4) * 0.3 * Math.sqrt(i)), c: i % 4 ? [0.12, 0.13, 0.16] : [0.22, 0.24, 0.29], s: 1.7 })));
  if (storm.length) scene.add(sprites(storm, live, { transparent: true, depthWrite: false }, '', 'void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC,.8*pow(max(0.,1.-d),1.7));}'));
  alive.add(sprites(puffs.flatMap((f) => [0, 1, 2, 3, 4].map((q) => ({ p: f.p, c: f.dark ? [0.12, 0.11, 0.11] : [0.4, 0.38, 0.36], s: f.dark ? 1.4 : 0.8, k: q / 5 }))), live, over, 'float k=fract(uTime*.07+aS.y);p+=vec3(k*1.1,k*1.8,-k*.4);p.x+=sin(k*7.+p.z)*.1;vA=.5*sin(k*3.14);size*=.3+k*1.2;', SMOKE));
  alive.add(sprites(fires, live, over, '', FLAME));
  const border = marker(land, ex, ez); alive.add(border.mesh);
  return { anim, alive, mark: border.mark, live, counts: { trees: pines.length + oaks.length, homes: homes.length } };
}
