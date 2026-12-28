import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software } from "../../../core/client/device.ts";
import { fine } from "./kit.ts";

// What the two races are made of: a quilted road with edges of light, planets that somebody made by hand, and a fat bumper around the yard.

const NOISE = `
float h1(vec3 p) { p = fract(p * .3183099 + vec3(.71, .113, .419)); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 h3(vec3 p) { return vec3(h1(p), h1(p + 17.3), h1(p + 41.9)); }
float soft(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h1(i), h1(i + vec3(1, 0, 0)), f.x), mix(h1(i + vec3(0, 1, 0)), h1(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h1(i + vec3(0, 0, 1)), h1(i + vec3(1, 0, 1)), f.x), mix(h1(i + vec3(0, 1, 1)), h1(i + 1.), f.x), f.y), f.z); }`;

/** One material for all planets and rocks. The number in the instance says how one was made: with bowls pressed in, wound from wool, or sewn from patches. */
export function planetMat(rim = 1): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  if (software) return m;
  m.onBeforeCompile = (s) => {
    s.vertexShader = `attribute float make; flat varying float vMake; varying vec3 vUnit;\n${s.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvMake = make; vUnit = mat3(instanceMatrix) * position / length(instanceMatrix[0].xyz);");
    s.fragmentShader = `flat varying float vMake; varying vec3 vUnit;${NOISE}
      // Bowls with a soft edge. Gives how deep, and which way it slopes.
      vec4 bowls(vec3 p, float much) {
        vec3 b = floor(p - .5); vec4 o = vec4(0.);
        for (int i = 0; i < 8; i++) { vec3 c = b + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1), q = h3(c); if (q.x > much) continue; vec3 at = c + .5 + (q - .5) * .5, d = p - at; float r = .2 + q.y * .26, l = length(d) / r; if (l > 1.35) continue;
          float in1 = smoothstep(1.02, .55, l), up = smoothstep(.3, .0, abs(l - 1.08)); o.w = max(o.w, in1); o.xyz += normalize(d) * (smoothstep(.45, .8, l) * smoothstep(1.06, .85, l) * -1.1 + smoothstep(1.02, 1.12, l) * smoothstep(1.35, 1.15, l) * .6); o.w -= up * .25; }
        return o;
      }
      ${s.fragmentShader}`
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 U = normalize(vUnit), bend = vec3(0.); float seed = floor(vMake / 4.), kind = mod(vMake, 4.); vec3 P = U + seed * 3.7;
        float cloud = soft(P * 2.4) * .6 + soft(P * 5.) * .4;
        if (kind < .5) { vec4 a = bowls(P * 1.7, .75), c = bowls(P * 4.3 + 9., .42); bend = a.xyz * .8 + c.xyz * .45; diffuseColor.rgb *= (.82 + .36 * cloud) * (1. - .3 * max(a.w, 0.) - .22 * max(c.w, 0.)) * (1. - min(a.w, 0.) * .5); }
        else if (kind < 1.5) {
          // Wool, wound around and around.
          float lean = U.y * 6. + (soft(P * 1.6) - .5) * 1.6, i = floor(lean), f = fract(lean), t = h1(vec3(i, seed, 3.)); diffuseColor.rgb = mix(diffuseColor.rgb, t < .33 ? vec3(1., .86, .66) : diffuseColor.rgb * .55, t < .33 ? .75 : t < .6 ? .8 : 0.);
          float line = sin(lean * 44.), hair = soft(P * 60.); diffuseColor.rgb *= .84 + .12 * line + .16 * hair; bend = vec3(0., cos(lean * 44.) * .22 - smoothstep(.12, 0., f) * .6 + smoothstep(.88, 1., f) * .6, 0.);
        } else {
          // Patches with a seam between them, and stitches over it.
          vec3 A = abs(U), q = A.x > A.y && A.x > A.z ? vec3(U.yz / A.x, sign(U.x) + 2.) : A.y > A.z ? vec3(U.xz / A.y, sign(U.y) + 6.) : vec3(U.xy / A.z, sign(U.z) + 10.); vec2 g = q.xy * 1.5, i = floor(g + .5), f = g + .5 - i - .5; float t = h1(vec3(i, q.z + seed));
          diffuseColor.rgb = t < .3 ? mix(diffuseColor.rgb, vec3(1., .93, .8), .75) : t < .55 ? diffuseColor.rgb * vec3(.5, .55, .75) : t < .7 ? mix(diffuseColor.rgb, vec3(1., .62, .35), .6) : diffuseColor.rgb;
          float side = .5 - max(abs(f.x), abs(f.y)), edge = min(side, (1. - max(abs(q.x), abs(q.y))) * 1.5), run = abs(f.x) > abs(f.y) ? f.y : f.x;
          diffuseColor.rgb *= (.55 + .45 * smoothstep(0., .035, edge)) * (.9 + .2 * soft(P * 48.)); float st = smoothstep(.014, .006, abs(side - .075)) * step(.4, fract(run * 11.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .96, .86), st * .9);
          bend = vec3(soft(P * 48.) - .5) * .12;
        }`)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * bend);")
      .replace("#include <opaque_fragment>", `{ float r = 1. - saturate(dot(normal, geometryViewDir)); outgoingLight += diffuseColor.rgb * vec3(.75, .85, 1.25) * r * r * r * ${rim.toFixed(2)}; }\n#include <opaque_fragment>`);
  };
  return m;
}
export interface Orb { x: number; y: number; z: number; size: number; color: string; make: number; a?: number; tilt?: number }
/** Many of them at once. `make` = 4 times any number, plus how it was made. */
export function orbs(geo: THREE.BufferGeometry, m: THREE.Material, list: Orb[]) {
  const mesh = new THREE.InstancedMesh(geo, m, Math.max(1, list.length)), d = new THREE.Object3D();
  const make = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count), 1);
  geo.setAttribute("make", make);
  geo.computeBoundingSphere();
  mesh.frustumCulled = false;
  d.rotation.order = "YXZ";
  const all = list.map((p) => {
    d.position.set(p.x, p.z, p.y); d.rotation.set(p.tilt ?? 0, p.a ?? 0, 0); d.scale.setScalar(p.size); d.updateMatrix();
    return { bounds: geo.boundingSphere!.clone().applyMatrix4(d.matrix), matrix: d.matrix.clone(), color: new THREE.Color(p.color), make: p.make };
  });
  // Only a few of the hundreds of rocks are in view. Keep those together at the front of the buffer.
  const visible: typeof all = [];
  function show(view: THREE.Frustum): void {
    let n = 0, changed = false;
    for (const q of all) if (view.intersectsSphere(q.bounds)) {
      if (visible[n] !== q) {
        visible[n] = q; changed = true;
        mesh.setMatrixAt(n, q.matrix); mesh.setColorAt(n, q.color); make.setX(n, q.make);
      }
      n++;
    }
    mesh.count = n;
    if (changed) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = make.needsUpdate = true;
  }
  return { mesh, show };
}
/** A round lump, for rocks. */
export function lump(seed = 1): THREE.BufferGeometry {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, fine.k < 1 ? 5 : 8).deleteAttribute("uv").deleteAttribute("normal"), 1e-4), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + 0.12 * Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 2) + 0.09 * Math.sin(v.z * 4.3 + v.x * 2 + seed) + 0.03 * Math.sin(v.y * 9 + v.z * 7); p.setXYZ(i, v.x * k, v.y * k, v.z * k); }
  g.computeVertexNormals(); return g;
}

export interface Road { obj: THREE.Mesh; time: { value: number }; go: { value: number } }
/** The road: quilted paper with a dotted line between the sheets, arrows that light up one after the other, sides that go down, and light along the edges. */
export function road(points: { x: number; y: number; a: number }[], step: number, wide: number, z: number): Road {
  const g = new THREE.BufferGeometry(), at: number[] = [], uv: number[] = [], index: number[] = [], HALO = 11, DEEP = 7;
  // From left to right: light, side, top, side, light. The last number says which.
  const cut: [side: number, up: number, part: number][] = [[-wide - HALO, 0, 2], [-wide, 0, 2], [-wide + 1.5, -DEEP, 1], [-wide, 0, 1], [-wide, 0, 0], [wide, 0, 0], [wide, 0, 1], [wide - 1.5, -DEEP, 1], [wide, 0, 2], [wide + HALO, 0, 2]], n = cut.length;
  points.forEach((p, i) => { for (const [s, up, part] of cut) { at.push(p.x + Math.cos(p.a) * s, z + up, p.y - Math.sin(p.a) * s); uv.push(s, i * step, part); } });
  for (const pair of [[2, 3], [6, 7], [4, 5], [0, 1], [8, 9]]) for (let i = 1; i < points.length; i++) { const a = (i - 1) * n + pair[0], b = (i - 1) * n + pair[1], c = i * n + pair[0], d = i * n + pair[1]; index.push(a, c, b, b, c, d); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("way", new THREE.Float32BufferAttribute(uv, 3)); g.setIndex(index);
  const time = { value: 0 }, go = { value: 0 };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { time, go, wide: { value: wide } },
    vertexShader: "attribute vec3 way; varying vec3 vWay; void main() { vWay = way; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform float time, go, wide; varying vec3 vWay;
      void main() {
        float s = vWay.x, l = vWay.y, part = vWay.z, in1 = wide - abs(s); vec3 gold = vec3(1., .69, .3), c; float a = 1.;
        if (part > 1.5) { float k = clamp(-in1 / ${HALO.toFixed(1)}, 0., 1.); float w = pow(1. - k, 3.2); c = mix(gold, vec3(1., .4, .55), k) * w * .5; a = 0.; }
        else if (part > .5) { float down = clamp(in1 / 1.5, 0., 1.); c = mix(vec3(.62, .42, .5), vec3(.05, .05, .14), pow(down, .45)); }
        else {
          // Pillows in the paper, with light from one side.
          vec2 q = vec2(s + l, s - l) * .62; vec2 d = vec2(cos(q.x) * sin(q.y), sin(q.x) * cos(q.y)); float puff = sin(q.x) * sin(q.y), away = 1. - smoothstep(0., 14., in1);
          c = mix(vec3(.15, .15, .35), vec3(.225, .19, .4), away) * (.94 + .1 * puff + .2 * dot(d, vec2(.6, .35)));
          float sheet = abs(fract(l / 60. + .5) - .5) * 60.; c = mix(c, vec3(.62, .62, .85), smoothstep(.5, .3, sheet) * step(.45, fract(s / 3.4)) * .75); c *= 1. - .18 * smoothstep(3., .4, sheet);
          // Arrows: every one lights up when the wave comes by.
          float n = floor(l / 30.), f = fract(l / 30.) * 30. - 15., v = f + abs(s) * .78, on = smoothstep(9.2, 8.6, abs(s)) * smoothstep(1.75, 1.35, abs(v - 3.)), wave = fract(n / 5. - time * .9); wave = pow(1. - wave, 3.) * go;
          float glowing = smoothstep(9., 0., abs(v - 3.)) * smoothstep(17., 5., abs(s)); c += gold * (on * (.32 + wave * 1.25) + glowing * wave * .13);
          // A dark ribbon down either side. Chasing lights still point forward when the pack hides the middle.
          float edge = abs(in1 - 5.5);
          c = mix(c, vec3(.035, .047, .16), 1. - smoothstep(2.8, 3.2, edge));
          float dash = abs(fract((l + edge * .85) / 9.) - .5) * 9.;
          float pulse = .5 + .5 * cos(l * .105 - time * 3.8);
          c += vec3(.12, .68, .84) * (1. - smoothstep(1., 1.5, dash)) * (1. - smoothstep(1.7, 2.2, edge)) * (.35 + pulse * pulse * go);
          c += vec3(.3, .46, .74) * (1. - smoothstep(.1, .4, abs(in1 - 9.))) * step(.32, fract(l / 2.4));
          // The edge: a thick cord of light, with knots.
          float rope = smoothstep(2.1, 1.5, in1), hot = smoothstep(1.1, .25, abs(in1 - .95)); c = mix(c, gold * (.75 + .25 * sin(l * 1.4 + s)), rope); c += (gold * .9 + .35) * hot * (.75 + .5 * pow(.5 + .5 * sin(l * .05 - time * 3.), 4.) * go); c += gold * .2 * exp(-in1 * .28);
        }
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const obj = new THREE.Mesh(g, m); obj.frustumCulled = false; obj.renderOrder = -1; return { obj, time, go };
}

/** One fat bumper around the yard, that gets smaller with it. */
export class Bumper {
  readonly obj: THREE.Mesh;
  private r = 0;
  private n = 144;
  private cut: [number, number, number][];
  constructor(map: THREE.Texture, wide = 2.6) {
    const around = 16; this.cut = Array.from({ length: around + 1 }, (_, i) => { const a = (i / around) * Math.PI * 2; return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.8 * wide, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.8 * wide * 1.1, i / around]; });
    const g = new THREE.BufferGeometry(), uv: number[] = [], index: number[] = [], k = around + 1;
    for (let i = 0; i <= this.n; i++) for (let j = 0; j < k; j++) { uv.push((i / this.n) * 30, this.cut[j][2] * 2); if (i && j) index.push((i - 1) * k + j - 1, (i - 1) * k + j, i * k + j - 1, i * k + j - 1, (i - 1) * k + j, i * k + j); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((this.n + 1) * k * 3), 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array((this.n + 1) * k * 3), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    this.obj = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.42, side: THREE.DoubleSide })); this.obj.frustumCulled = false;
  }
  /** `r`: the inside. */
  size(r: number): void {
    if (Math.abs(r - this.r) < 0.004) return; this.r = r;
    const p = this.obj.geometry.attributes.position as THREE.BufferAttribute, q = this.obj.geometry.attributes.normal as THREE.BufferAttribute, k = this.cut.length, out = r + this.cut[0][0];
    for (let i = 0; i <= this.n; i++) { const a = (i / this.n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); for (let j = 0; j < k; j++) { const [x, y] = this.cut[j], l = Math.hypot(x, y); p.setXYZ(i * k + j, s * (out + x), y, c * (out + x)); q.setXYZ(i * k + j, (s * x) / l, y / l, (c * x) / l); } }
    p.needsUpdate = q.needsUpdate = true;
  }
}
