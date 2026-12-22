// Vertex colours and the two materials that carry the fine detail: masonry and shingles, leaves.
import * as THREE from 'three';
import { NOISE } from './noise.js';

export const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export function paint(geo, hex, dark = 0.75) { // darker towards the ground
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, c = rgb(hex), out = new Float32Array(p.count * 3);
  g.computeBoundingBox(); const { min: a, max: b } = g.boundingBox;
  for (let i = 0; i < p.count; i++) { const k = dark + (1 - dark) * ((p.getY(i) - a.y) / (b.y - a.y || 1)); out.set(c.map((v) => v * k), i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3)); g.deleteAttribute('uv');
  return g;
}

// Rows of stone on walls and shingles on slopes are drawn in the shader and fade out before they would flicker.
export const built = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
built.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vO=normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP,vO;${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
float up=abs(vO.y),wall=1.-step(.3,up),slope=step(.3,up)*(1.-step(.93,up)),row=vP.y*(wall>.5?21.:30.),along=dot(vP.xz,normalize(vec2(-vO.z,vO.x)+1e-4))*(wall>.5?10.:22.)+.5*mod(floor(row),2.);
float lines=max(smoothstep(.34,.5,abs(fract(row)-.5)),smoothstep(.38,.5,abs(fract(along)-.5))*.8)*(wall*.3+slope*.42),each=(h21(vec2(floor(along),floor(row)))-.5)*(wall*.22+slope*.42);
float near=1.-smoothstep(.25,.7,max(fwidth(row),fwidth(vP.x+vP.z)*16.));
diffuseColor.rgb*=(.84+.32*vn(vP.xz*31.+vP.y*43.))*(1.-lines*near)*(1.+each*near);`);
};

// Leaves are loose triangles lit as one round crown, so both sides use the same normal.
export const leafy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
leafy.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); };
