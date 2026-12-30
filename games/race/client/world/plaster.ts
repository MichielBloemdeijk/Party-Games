import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { Kit, lamplit, type Light, type Paint, type V3 } from "./kit.ts";

// What makes the village of siesta.ts more than white blocks: plaster, tiles and slats that are painted by the shader, dry terraces on the hill,
// arches, balconies and gulls. On Low none of it is there.

/** The grain of the village. No other place has this number, so that its shader can be added to. */
const GRAIN = 0.601;

/** Everything of this kit gets a warm side to the sun and a blue one away from it where it is white, tiles in rows where it is clay, and slats where it is blue. */
export function dress(k: Kit, light: Light): void {
  if (software) return; k.grain = GRAIN;
  // The material is made with the first shape that asks for it.
  const one = new Kit(light); one.grain = GRAIN; one.put(0, 0, 0).box(0, 0, 0, 1, 1, 1, { color: "#ffffff" });
  for (const o of one.meshes()) o.traverse((m) => { if (!(m instanceof THREE.Mesh)) return; m.geometry.dispose(); patch(m.material as THREE.Material, { key: "plaster", head: "varying vec3 vFace;", vertex: "vFace = normal;",
    color: `vec3 c = diffuseColor.rgb, N = normalize(vFace); float low = min(c.r, min(c.g, c.b)), pale = smoothstep(.1, .3, low), wall = 1. - smoothstep(.5, .8, abs(N.y)), e = fwidth(vSpot.x) + fwidth(vSpot.y) + fwidth(vSpot.z), fade = 1. - smoothstep(.08, .4, e);
      float sunny = smoothstep(-.35, .6, dot(N.xz, vec2(.8, .6)));
      diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.66, .86, 1.3), vec3(1.02, 1.05, 1.16), sunny), pale * wall);
      float soft = texture2D(noise, vec2(vSpot.x + vSpot.z, vSpot.y * 1.6) * .09).r; diffuseColor.rgb *= 1. + (soft - .5) * .14 * pale * wall;
      if (c.r > .35 && c.g > .07 && c.g < .27 && c.b < .1 && N.y > .2) { vec2 way = abs(N.y) > .97 ? vec2(1., 0.) : normalize(vec2(-N.z, N.x)); float row = (abs(N.y) > .97 ? vSpot.z : vSpot.y) * 2.3, u = dot(vSpot.xz, way) * 2.6 + step(1., mod(row, 2.)) * .5, tone = fract(sin(floor(u) * 12.9 + floor(row) * 78.2) * 437.5);
        diffuseColor.rgb *= mix(1., (.56 + .62 * fract(row)) * (.8 + .34 * sin(fract(u) * 3.14)) * (.82 + .36 * tone), 1. - smoothstep(.15, .7, e)); }
      if (c.b > .28 && c.r < .12 && wall > .5) diffuseColor.rgb *= 1. - .34 * step(.6, fract(vSpot.y * 6.5)) * fade;`,
    // The sunny ground throws warm light back at a wall in the shade.
    light: "vec3 N = normalize(vFace); totalEmissiveRadiance += diffuseColor.rgb * vec3(.17, .11, .07) * (1. - smoothstep(-.35, .6, dot(N.xz, vec2(.8, .6)))) * (1. - smoothstep(.5, .8, abs(N.y)));" }); });
}

/** The hill: dry grass in spots, low bushes, and on the slopes terraces with walls of loose stones. Replaces the material of the shapes of `landOf`. */
export function terraces(meshes: readonly THREE.Mesh[], from: number): void {
  if (software) return;
  const m = lamplit(patch(solid({ vertexColors: true, roughness: 0.95 }), { key: "siestahill", uniforms: { noise: noiseUniform, lowest: { value: from } }, head: "varying vec3 vAt, vUp; uniform sampler2D noise; uniform float lowest;", vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = normal;",
    color: `vec2 q = vAt.xz; vec4 n = texture2D(noise, q * .012), m = texture2D(noise, q * .075), g = texture2D(noise, q * .5); float e = fwidth(q.x) + fwidth(q.y), fade = 1. - smoothstep(.2, 1.6, e), slope = smoothstep(.012, .06, 1. - normalize(vUp).y), land = smoothstep(lowest, lowest + 1.5, vAt.y);
      vec3 c = diffuseColor.rgb * mix(vec3(.74, .86, .74), vec3(1.14, 1.02, .8), smoothstep(.34, .66, n.r * .5 + m.g * .5)); c *= mix(1., .76 + .48 * g.b, fade);
      float bush = smoothstep(.6, .66, m.r * .55 + g.r * .45) * land; c = mix(c, vec3(.09, .17, .045) * (.7 + 1.1 * g.g), bush * .85);
      float y = vAt.y / 2.8 + (m.b - .5) * .35, f = fract(y), w = max(fwidth(y), .001), on = slope * land, far = 1. - smoothstep(.15, .5, w);
      float stone = smoothstep(.7 - w, .7 + w, f), lip = smoothstep(.1, .04, f); float st = texture2D(noise, vec2(q.x + q.y, vAt.y * 2.2) * .22).g;
      c = mix(c, vec3(.36, .27, .17) * (.55 + 1.1 * st), stone * on * far * .9); c = mix(c, vec3(.82, .66, .36), lip * on * far * .8); c *= 1. - .3 * on * far * smoothstep(.5, .7, f) * (1. - stone);
      diffuseColor.rgb = mix(diffuseColor.rgb, c, land);` }));
  for (const mesh of meshes) mesh.material = m;
}

/** Half a circle above a door or a window, that looks towards +z. */
export function arch(k: Kit, x: number, y: number, z: number, r: number, q: Paint, parts = 5): void {
  for (let i = 0; i < parts; i++) { const a = (i / parts) * Math.PI, b = ((i + 1) / parts) * Math.PI; k.tri([x, y, z], [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(b) * r, y + Math.sin(b) * r, z], q); }
}
/** A balcony with a rail and pots with flowers, against a wall that looks towards +z. */
export function balcony(k: Kit, x: number, y: number, z: number, w: number, color: string, rnd: () => number): void {
  const rail: Paint = { color, foot: 1 }; k.box(x, y - 0.18, z + 0.42, w, 0.18, 0.84, { color: "#f0dcbc" }, { under: true }); k.box(x, y + 0.82, z + 0.8, w, 0.09, 0.09, rail);
  for (let u = -w / 2 + 0.08; u <= w / 2; u += 0.45) k.quad([x + u - 0.04, y, z + 0.8], [x + u + 0.04, y, z + 0.8], [x + u + 0.04, y + 0.84, z + 0.8], [x + u - 0.04, y + 0.84, z + 0.8], rail);
  for (const e of [-0.3, 0.3]) { k.box(x + e * w, y, z + 0.55, 0.34, 0.32, 0.34, { color: "#c85a34" }, { tip: 1.3 }); k.ball(x + e * w, y + 0.55, z + 0.55, 0.3, { color: rnd() < 0.5 ? "#e8356f" : "#ff9f45" }, 0.8, 0, 0.6); }
}

/** A small cat that is rolled up on something. */
export function kitten(k: Kit, x: number, y: number, z: number, turn: number, color: string): void {
  const fur: Paint = { color, foot: 0.75 }; k.put(x, y, z, turn); k.ball(0, 0.26, 0, 0.46, fur, 0.62, 1); k.ball(0.38, 0.36, 0.2, 0.24, fur, 0.95, 1); for (const e of [-0.13, 0.13]) k.box(0.4 + e * 0.4, 0.52, 0.2 + e, 0.1, 0.16, 0.1, fur, { tip: 0.1 }); k.beam([-0.4, 0.14, 0.06], [-0.05, 0.1, 0.5], 0.12, fur); k.beam([-0.05, 0.1, 0.5], [0.34, 0.1, 0.48], 0.11, fur);
}

/** Gulls that circle around a few places. All of them are one shape, and the shader moves them. */
export function gulls(places: readonly V3[], each = 5): THREE.Mesh {
  const rnd = dice(41), at: number[] = [], home: number[] = [], fly: number[] = [], index: number[] = [];
  for (const p of places) for (let i = 0; i < each; i++) {
    const first = at.length / 3, r = 7 + rnd() * 16, phase = rnd() * 6.3, speed = (0.16 + rnd() * 0.16) * (rnd() < 0.5 ? -1 : 1), up = (rnd() - 0.5) * 7;
    for (const [x, z] of [[0.55, 0], [-0.3, 0.17], [-0.3, -0.17], [0.12, 1.5], [-0.22, 1.5], [0.12, -1.5], [-0.22, -1.5]]) { at.push(x, 0, z); home.push(p[0], p[1] + up, p[2], r); fly.push(phase, speed); }
    index.push(first, first + 1, first + 2, first, first + 3, first + 1, first + 3, first + 4, first + 1, first, first + 2, first + 5, first + 5, first + 2, first + 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("home", new THREE.Float32BufferAttribute(home, 4)); g.setAttribute("fly", new THREE.Float32BufferAttribute(fly, 2)); g.setIndex(index);
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: clock },
    vertexShader: "attribute vec4 home; attribute vec2 fly; uniform float time; varying float wing; void main() { float a = fly.x + time * fly.y, way = sign(fly.y); vec3 fwd = vec3(-sin(a), 0., cos(a)) * way, side = vec3(-fwd.z, 0., fwd.x), p = home.xyz + vec3(cos(a) * home.w, sin(time * .4 + fly.x) * 1.5, sin(a) * home.w); wing = abs(position.z) / 1.5; float flap = sin(time * 5. + fly.x * 9.) * smoothstep(-.3, .5, sin(time * .7 + fly.x * 3.)) * .55 + .12; p += fwd * position.x + side * position.z + vec3(0., wing * flap, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }",
    fragmentShader: "varying float wing; void main() { gl_FragColor = vec4(mix(vec3(.93, .95, 1.), vec3(.08, .09, .14), smoothstep(.72, .8, wing)), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.userData.free = () => { g.dispose(); m.dispose(); }; return mesh;
}

/** Makes a sea of `water` finer near the coast, where the colour changes: the same number of triangles, further apart where it is deep anyway. */
export function finer(sea: THREE.Mesh, mid: readonly [number, number], deep: (x: number, z: number) => number): THREE.Mesh {
  if (software) return sea;
  const g = sea.geometry, p = g.getAttribute("position"), d = g.getAttribute("deep"); g.computeBoundingBox(); const b = g.boundingBox!;
  const warp = (v: number, c: number, from: number, to: number) => { const end = v < c ? from : to, u = Math.abs((v - c) / (end - c)); return c + (end - c) * (0.34 * u + 0.66 * u * u * u); };
  for (let i = 0; i < p.count; i++) { const x = warp(p.getX(i), mid[0], b.min.x, b.max.x), z = warp(p.getZ(i), mid[1], b.min.z, b.max.z); p.setX(i, x); p.setZ(i, z); d.setX(i, deep(x, z)); }
  g.computeBoundingSphere(); return sea;
}

/** Boats that lie at the quay, in one shape, and rock each in their own time. `apart` is how far they lie from each other along z. */
export function rocking(k: Kit): THREE.Mesh {
  k.grain = 0.602; const m = k.whole();
  patch(m.material as THREE.Material, { key: "rocking", uniforms: { time: clock }, head: "uniform float time;", move: "float own = floor((transformed.z - 268. + 8.75) / 17.5); transformed.y += sin(time * 1.4 + own * 2.3) * .16 + sin(time * 1.1 + own) * (transformed.x - 24.) * .03;" });
  m.matrixAutoUpdate = false; return m;
}
