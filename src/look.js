// Dusk light. The land is drawn once into a picture and redrawn only when the view moves;
// flames, smoke and mill sails are the only things drawn again while the map is idle.
import * as THREE from 'three';
import { NOISE } from './noise.js';

const SUN = '#ffab66', DIR = [-9, 7, 5], BACK = '#0d0f15';

const frag = ({ W, H, CELL, X0, Z0, scale }) => `
varying vec2 vUv;uniform sampler2D tC,tD,tM;uniform mat4 uInv;uniform vec2 uRes;uniform float uView;uniform vec3 uBack;${NOISE}
const float FAR=${(160 * scale).toFixed(3)};float dz(vec2 u){return texture2D(tD,u).r*FAR;}
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
 float raw=texture2D(tD,vUv).r,d=raw*FAR;vec4 w4=uInv*vec4(vUv*2.-1.,raw*2.-1.,1.);vec3 w=w4.xyz/w4.w,c=texture2D(tC,vUv).rgb;
 float occ=0.,rot=h21(gl_FragCoord.xy)*6.28;for(int i=0;i<14;i++){float a=rot+float(i)*2.4,r=.12+float(i)*.055;vec2 o=vec2(cos(a),sin(a))*r/uView*vec2(uRes.y/uRes.x,1.);float g=d-dz(vUv+o);occ+=smoothstep(.04,.5,g)*(1.-smoothstep(.9,2.2,g));}
 c*=1.-occ/14.*.95*(1.-smoothstep(.9,1.8,max(c.r,c.g))); // lit windows keep their colour in corners
 vec3 bl=vec3(0);for(int l=2;l<7;l++)bl+=max(textureLod(tC,vUv,float(l)).rgb-.55,0.);c+=bl*.22;
 vec2 mu=(w.xz-vec2(${X0.toFixed(3)},${Z0.toFixed(3)}))/vec2(${((W - 1) * CELL).toFixed(1)},${((H - 1) * CELL).toFixed(1)});
 float mist=texture2D(tM,mu).r*(.42+.75*fb(w.xz*.55))*(1.-smoothstep(1.2,4.,w.y)*.6);c=mix(c,vec3(.085,.11,.16),clamp(mist,0.,.66));
 float e=min(${(-X0).toFixed(3)}-abs(w.x),min(w.z+${(-Z0).toFixed(3)},${(-Z0).toFixed(3)}-w.z-max(0.,-w.y)*1.5)),ed=smoothstep(.1,4.2,e+(fb(w.xz*.5)-.5)*3.);if(d>FAR*.98)ed=0.;ed*=smoothstep(0.,.9,e);
 c=aces(mix(uBack,c,ed)*1.3);float g=dot(c,vec3(.3,.59,.11));c=mix(vec3(g),c,.92);c=mix(c,c*vec3(1.08,.98,.86),smoothstep(.1,.6,g));c+=vec3(0.,.004,.012)*(1.-g);
 c=pow(max(c,0.),vec3(1./2.2));c*=1.-.62*smoothstep(.36,.85,length((vUv-.5)*vec2(1.05,1.)));c+=(h21(gl_FragCoord.xy)-.5)*.028;
 gl_FragColor=vec4(c,1.);}`;

export function makeLook(renderer, scene, camera, land, world) {
  const { W, H, scale } = land.grid;
  const target = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const still = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const mw = Math.floor((W - 1) / 4), mh = Math.floor((H - 1) / 4), raw = new Uint8Array(mw * mh * 4); // fog of war where nothing is measured
  for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) { const k = j * 4 * W + i * 4, s = land.sites[land.owner[k]]; raw[(j * mw + i) * 4] = s.known || land.shore[k] < 0 ? 0 : (s.burning ? 70 : 255) * Math.min(1, land.edge[k] / 1.1 + 0.15); }
  const mask = new THREE.DataTexture(raw, mw, mh); mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;
  const eye = new THREE.Camera(), full = (fragmentShader, uniforms) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader, uniforms })); q.frustumCulled = false; return new THREE.Scene().add(q); };
  const u = { tC: { value: target.texture }, tD: { value: target.depthTexture }, tM: { value: mask }, uInv: { value: new THREE.Matrix4() }, uRes: world.live.uRes, uView: { value: 1 }, uBack: { value: new THREE.Color(BACK) } };
  const grade = full(frag(land.grid), u), copy = full('varying vec2 vUv;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,vUv);}', { t: { value: still.texture } });
  world.live.tD.value = target.depthTexture;

  const sun = new THREE.DirectionalLight(SUN, 3.1), hemi = new THREE.HemisphereLight('#7d98d6', '#3a3345', 1.35);
  const shade = Math.min(6144, Math.round(3072 * scale), renderer.capabilities.maxTextureSize), blur = scale * 3072 / shade; // blur: how much coarser the shadows are than on a normal map
  sun.position.set(...DIR).multiplyScalar(4.5 * scale); sun.castShadow = true; sun.shadow.mapSize.set(shade, shade);
  sun.shadow.map = new THREE.WebGLRenderTarget(shade, shade, { format: THREE.RedFormat, type: THREE.UnsignedByteType });
  sun.shadow.map.depthTexture = new THREE.DepthTexture(shade, shade, THREE.UnsignedIntType);
  sun.shadow.map.depthTexture.compareFunction = THREE.LessEqualCompare;
  sun.shadow.map.depthTexture.minFilter = sun.shadow.map.depthTexture.magFilter = THREE.LinearFilter;
  Object.assign(sun.shadow.camera, { left: -34 * scale, right: 34 * scale, top: 27 * scale, bottom: -27 * scale, near: 1, far: 120 * scale }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = 0.05 * blur; sun.shadow.bias = -0.0004;
  scene.add(sun, hemi); scene.background = new THREE.Color(BACK);
  world.sea.material.uniforms.uSun.value.set(...DIR).normalize(); world.sea.material.uniforms.uLight.value.set(SUN).multiplyScalar(0.4);
  renderer.autoClear = false; renderer.shadowMap.needsUpdate = true;
  return {
    size(w, h, ratio) { target.setSize(w * ratio, h * ratio); still.setSize(w * ratio, h * ratio); u.uRes.value.set(Math.floor(w * ratio), Math.floor(h * ratio)); },
    land() { // the expensive part: only after the view moved
      const view = (camera.top - camera.bottom) / camera.zoom;
      u.uInv.value.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).invert(); u.uView.value = view; world.live.uPx.value = u.uRes.value.y / view;
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera);
      renderer.setRenderTarget(still); renderer.render(grade, eye); renderer.setRenderTarget(null);
    },
    frame() { renderer.render(copy, eye); renderer.render(world.alive, camera); },
  };
}
