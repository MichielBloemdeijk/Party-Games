import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock, noiseUniform, patch, WORLD, WORLD_AT } from "../../../../core/client/shade.ts";
import { Kit, Light, rgb } from "./kit.ts";
import { dot, paper, poly, type Cell, type Draw } from "./paper.ts";
import type { Glow, Yard } from "./parts.ts";

// What makes Pea Soup warm against cool: steam that drifts beside the road and takes the colour of the lamps in it, halos and cones of light,
// houses with tiles, stone, ivy and somebody at the window, soup that swirls, and ghosts that you see through. None of it is there on Low,
// except the pictures in the windows, which cost nothing.

// ---------------------------------------------------------------- windows

/** Four lit windows of 128 wide on one board: curtains, somebody, a cat, a blind with a lamp. */
export const WINDOWS: Draw = (g) => {
  for (let i = 0; i < 4; i++) {
    const x = i * 128, sky = g.createRadialGradient(x + 64, 50, 6, x + 64, 64, 92); sky.addColorStop(0, "#ffd27a"); sky.addColorStop(0.55, i === 3 ? "#e8782f" : "#f09a36"); sky.addColorStop(1, "#8a3f22"); g.fillStyle = sky; g.fillRect(x, 0, 128, 128);
    const cloth = i === 2 ? "#3f7f78" : "#a8303c";
    if (i === 0) { poly(g, cloth, x, 0, x + 56, 0, x + 40, 50, x + 14, 82, x + 24, 128, x, 128); poly(g, cloth, x + 128, 0, x + 72, 0, x + 88, 50, x + 114, 82, x + 104, 128, x + 128, 128); }
    if (i === 1) { dot(g, x + 72, 66, 19, "#4a2418"); dot(g, x + 72, 44, 9, "#4a2418"); poly(g, "#4a2418", x + 38, 128, x + 48, 94, x + 72, 82, x + 96, 94, x + 108, 128); poly(g, cloth, x, 0, x + 42, 0, x + 26, 70, x + 30, 128, x, 128); }
    if (i === 2) { dot(g, x + 46, 98, 22, "#2a1712"); dot(g, x + 62, 74, 14, "#2a1712"); poly(g, "#2a1712", x + 50, 68, x + 52, 52, x + 61, 62); poly(g, "#2a1712", x + 66, 61, x + 75, 52, x + 75, 70); poly(g, "#2a1712", x + 28, 102, x + 8, 78, x + 16, 74, x + 36, 92); dot(g, x + 100, 90, 14, "#2f6b3a"); dot(g, x + 90, 100, 10, "#3f8a46"); poly(g, "#8a3f22", x + 86, 106, x + 114, 106, x + 108, 124, x + 92, 124); poly(g, cloth, x, 0, x + 128, 0, x + 128, 22, x + 64, 34, x, 22); }
    if (i === 3) { g.fillStyle = "#c8552f"; g.fillRect(x, 0, 128, 40); g.fillStyle = "#8a3426"; for (let j = 0; j < 4; j++) g.fillRect(x, 6 + j * 10, 128, 3); poly(g, "#fff0b0", x + 40, 92, x + 52, 64, x + 78, 64, x + 90, 92); g.fillStyle = "#5a2c1c"; g.fillRect(x + 62, 92, 6, 36); }
    g.fillStyle = "#4a2c20"; g.fillRect(x + 60, 0, 8, 128); g.fillRect(x, 54, 128, 7); g.fillRect(x, 118, 128, 10); g.fillRect(x, 0, 7, 128); g.fillRect(x + 121, 0, 7, 128); g.fillRect(x, 0, 128, 7);
  }
};
export const pane = (c: Cell, i: number): Cell => { const w = (c[2] - c[0]) / 4; return [c[0] + w * i + w * 0.03, c[1], c[0] + w * (i + 1) - w * 0.03, c[3]]; };

// ---------------------------------------------------------------- houses

/** A grain that no other place has, so that the kit with it gets a material of its own. */
export const HOUSE = 0.6011, SOUP = 0.6012;
const HASH = "float hh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }";

/** Tiles on the roofs, blocks in the stone, patches in the plaster and ivy that climbs, all painted: not one triangle more. */
export function dressHouses(light: Light): void {
  if (software) return;
  const k = new Kit(light); k.grain = HOUSE; k.put(0, -500, 0).box(0, 0, 0, 2, 2, 2, { color: "#000000" });
  const m = (k.meshes(false)[0] as THREE.Mesh), [u, v] = paper().blank; m.geometry.dispose();
  patch(m.material as THREE.MeshStandardMaterial, { key: "peahouse", uniforms: { noise: noiseUniform, white: { value: new THREE.Vector2(u, v) } }, head: `${WORLD} uniform vec2 white; ${HASH}`, vertex: WORLD_AT,
    color: `vec2 off_ = abs(vMapUv - white);
    if (off_.x + off_.y < .0005 && vLit.r < 1.3) {
      vec3 base = diffuseColor.rgb; float hi = max(base.r, max(base.g, base.b)), lo = min(base.r, min(base.g, base.b));
      vec2 side = normalize(vec2(-vUp.z, vUp.x) + vec2(1e-4, 0.)); float along = dot(vAt.xz, side);
      float blot = texture2D(noise, vec2(along, vAt.y) * .045).r, fine = texture2D(noise, vec2(along, vAt.y) * .23).g;
      if (vUp.y > .25 && vUp.y < .97) {
        float h = vAt.y / .62, row = floor(h), a = along / .8 + mod(row, 2.) * .5, x = fract(a) * 2. - 1., y = fract(h), edge = .42 * x * x, soft = 1. - smoothstep(.25, .8, fwidth(h));
        float tile = hh(vec2(floor(a), row)), lip = smoothstep(edge + .22, edge, y), shine = smoothstep(.3, .05, abs(y - edge - .34)) * (1. - x * x);
        diffuseColor.rgb *= mix(1., (.72 + .55 * tile) * (1. - .55 * lip) + .3 * shine, soft);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .2, .08), smoothstep(.56, .72, blot + fine * .18) * .75);
        diffuseColor.rgb += vec3(.0, .018, .03);
      } else if (abs(vUp.y) <= .25) {
        if (hi < .16) diffuseColor.rgb *= .75 + .6 * texture2D(noise, vec2(along * .9 + vAt.y * .06, vAt.y * .11)).g;
        else if (hi - lo < .075) {
          float row = floor(vAt.y / .7), a = along / 1.3 + mod(row, 2.) * .5, soft = 1. - smoothstep(.15, .5, fwidth(vAt.y / .7));
          float joint = max(smoothstep(.1, .03, fract(vAt.y / .7)), smoothstep(.06, .02, fract(a)));
          diffuseColor.rgb *= mix(vec3(1.), (.68 + .65 * hh(vec2(floor(a), row))) * vec3(.94, 1., 1.08) * (1. - .5 * joint), soft);
        } else diffuseColor.rgb *= (.74 + .5 * blot) * mix(vec3(.82, .9, 1.06), vec3(1.07, 1., .9), smoothstep(.35, .65, blot));
        float where_ = texture2D(noise, vAt.xz * .021).r, climb = smoothstep(.5, .62, where_) * smoothstep(0., .14, texture2D(noise, vec2(along, vAt.y * .6) * .09).r - .34 - vAt.y * .03);
        if (climb > 0.) {
          vec2 q = vec2(along, vAt.y) * 3.3 + texture2D(noise, vec2(along, vAt.y) * .37).rg * 1.7; q.x += mod(floor(q.y), 2.) * .5;
          float leaf = hh(floor(q)), d = length((fract(q) - .5) * vec2(1., 1.2) - vec2(leaf - .5, fract(leaf * 7.) - .5) * .25), far_ = smoothstep(.2, .8, fwidth(q.x)), one = smoothstep(.62, .48, d);
          vec3 green = mix(vec3(.02, .07, .035), mix(vec3(.05, .17, .06), vec3(.16, .3, .06), leaf), one * (.6 + .8 * smoothstep(.7, .2, fract(q.y))));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(green, vec3(.06, .15, .05), far_), mix(max(one * smoothstep(0., .3, climb), smoothstep(.55, 1., climb)), climb * .85, far_)); }
      }
    }`,
    light: "if (abs(vUp.y) < .3 && vLit.r < 1.3) totalEmissiveRadiance += diffuseColor.rgb * vec3(.34, .2, .07) * smoothstep(7., 0., vAt.y);",
  });
}

/** Thick soup: swirls of dark and light green with a skin that shines. */
export function dressSoup(light: Light): void {
  if (software) return;
  const k = new Kit(light, true); k.grain = SOUP; k.put(0, 0, 0).box(0, 0, 0, 2, 2, 2, { color: "#000000" });
  const m = k.whole(false); m.geometry.dispose();
  patch(m.material as THREE.MeshStandardMaterial, { key: "peasoup", uniforms: { noise: noiseUniform, time: clock }, head: "varying vec3 vPot; uniform float time;", vertex: "vPot = transformed;",
    color: `float r = length(vPot.xz), turn = r * .085 - time * .05, c = cos(turn), s = sin(turn); vec2 q = mat2(c, -s, s, c) * vPot.xz;
      float a = texture2D(noise, q * .011 + vec2(time * .004, 0.)).r, b = texture2D(noise, q * .034 - a * .5).g, w = smoothstep(.34, .66, a * .7 + b * .3);
      diffuseColor.rgb *= mix(vec3(.16, .28, .24), vec3(.78, .76, .46), w);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .56, .2), smoothstep(.07, .0, abs(a - .5 + (b - .5) * .25)) * .6);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .15, .03), step(.83, texture2D(noise, q * .21).g) * .8);` });
}

// ---------------------------------------------------------------- the air

const FOGGY = "#include <fog_pars_vertex>\n", SEEN = "#include <fog_pars_fragment>\n";
const air = (o: THREE.ShaderMaterialParameters & { uniforms?: Record<string, THREE.IUniform> }) => {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, ...o, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]) });
  Object.assign(m.uniforms, o.uniforms, { time: clock }); return m;
};

/** Sprites that look at the camera: where, how wide and high, and in which colour. */
function sprites(list: { x: number; y: number; z: number; w: number; h: number; c: readonly number[] }[], m: THREE.ShaderMaterial, order: number): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), at = new Float32Array(list.length * 3), size = new Float32Array(list.length * 3), tint = new Float32Array(list.length * 3);
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  list.forEach((l, i) => { at.set([l.x, l.y, l.z], i * 3); size.set([l.w, l.h, (i * 0.618) % 1], i * 3); tint.set(l.c, i * 3); });
  g.setAttribute("at", new THREE.InstancedBufferAttribute(at, 3)); g.setAttribute("size", new THREE.InstancedBufferAttribute(size, 3)); g.setAttribute("tint", new THREE.InstancedBufferAttribute(tint, 3)); g.instanceCount = list.length;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.matrixAutoUpdate = false; return mesh;
}

type Pot = { x: number; z: number; r: number; soup: number };

/** Low steam beside the road, warm where a lamp stands in it and cool elsewhere. */
function wisps(y: Yard, free: (x: number, z: number) => boolean, pot: Pot): THREE.Mesh {
  const rnd = dice(91), list: Parameters<typeof sprites>[0] = [], cool = [rgb("#9fd8c8"), rgb("#b4e0a8"), rgb("#8fc4d4")], lit = [0, 0, 0];
  for (let s = 0; s < y.main.length; s += 7) for (const side of [-1, 1]) {
    const lat = y.wall(s, side) + 4.5 + rnd() * 7, q = y.at(s + rnd() * 6, side * lat), w = 5 + rnd() * 4, h = 1.8 + rnd() * 1.6, tone = cool[Math.floor(rnd() * 3)];
    if (y.free(q.x, q.z) < 3 || !free(q.x, q.z)) continue;
    y.light.on(q.x, q.y + 1.5, q.z, 0, 1, 0, lit, 0);
    list.push({ x: q.x, y: q.y + h - 1, z: q.z, w, h, c: [tone[0] * 0.8 + lit[0] * 1.2, tone[1] * 0.8 + lit[1] * 1.05, tone[2] * 0.8 + lit[2] * 0.8] });
  }
  // And low over the soup, below the road: steam is thickest where it comes from.
  for (let i = 0; i < 70; i++) { const a = rnd() * 6.283, l = Math.sqrt(rnd()) * (pot.r - 4), w = 7 + rnd() * 6, h = 1.3 + rnd() * 1.2, tone = cool[i % 3]; list.push({ x: pot.x + Math.cos(a) * l, y: pot.soup + h * 0.8, z: pot.z + Math.sin(a) * l, w, h, c: i % 4 ? [tone[0], tone[1], tone[2]] : [0.9, 0.62, 0.3] }); }
  return sprites(list, air({ uniforms: { noise: noiseUniform },
    vertexShader: `attribute vec3 at, size, tint; uniform float time; varying vec2 p; varying vec3 c; varying float k, who;\n${FOGGY}void main() { p = position.xy; c = tint; who = size.z; vec3 o = at; o.x += sin(time * .17 + who * 40.) * 2.2; o.z += cos(time * .13 + who * 23.) * 2.2; vec4 mvPosition = viewMatrix * vec4(o, 1.); mvPosition.xy += position.xy * size.xy; k = smoothstep(6., 24., -mvPosition.z); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `uniform sampler2D noise; uniform float time; varying vec2 p; varying vec3 c; varying float k, who;\n${SEEN}void main() { float n = texture2D(noise, p * vec2(.19, .12) + vec2(who * 7. + time * .016, who * 3.)).r, m = texture2D(noise, p * vec2(.46, .3) - vec2(time * .024, time * .008) + who).g; float a = max(0., 1. - dot(p, p)) * smoothstep(.3, .72, n * .65 + m * .35) * smoothstep(-1., -.35, p.y) * k; gl_FragColor = vec4(c, a * .75);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` }), 4);
}

/** The steam around a lamp lights up, and under a street lamp you see the beam. */
function halos(y: Yard, posts: readonly Glow[], lanterns: readonly Glow[]): THREE.Object3D[] {
  const list: Parameters<typeof sprites>[0] = [], c = new THREE.Color(), add = (g: { x: number; y: number; z: number }, color: string, size: number, power: number) => { c.set(color).multiplyScalar(power); list.push({ ...g, w: size, h: size, c: [c.r, c.g, c.b] }); };
  for (const g of posts) add(g, "#ffb04a", 5.5, 0.34);
  for (const g of lanterns) add(g, "#ff9c30", 2.6, 0.3);
  const glow = sprites(list, air({ blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 at, size, tint; uniform float time; varying vec2 p; varying vec3 c;\n${FOGGY}void main() { p = position.xy; c = tint * (1. + .1 * sin(time * 3. + size.z * 40.)); vec4 mvPosition = viewMatrix * vec4(at, 1.); mvPosition.xy += p * size.xy; c *= smoothstep(4., 16., -mvPosition.z); mvPosition.z = min(-.3, mvPosition.z + size.x * .5); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `varying vec2 p; varying vec3 c;\n${SEEN}void main() { float a = pow(max(0., 1. - length(p)), 2.); gl_FragColor = vec4(c * a * (1. - smoothstep(fogNear, fogFar, vFogDepth)), 1.);\n#include <colorspace_fragment>\n}` }), 6);
  const at: number[] = [], down: number[] = [], out: number[] = [], index: number[] = [], N = 12;
  for (const g of posts) { const base = at.length / 3, deep = g.y - g.floor; for (let i = 0; i <= N; i++) { const a = (i / N) * 6.2832, x = Math.cos(a), z = Math.sin(a); at.push(g.x + x * 0.3, g.y, g.z + z * 0.3, g.x + x * 3.4, g.y - deep, g.z + z * 3.4); down.push(0, 1); out.push(x, 0.4, z, x, 0.4, z); if (i < N) { const j = base + i * 2; index.push(j, j + 1, j + 3, j, j + 3, j + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(out, 3)); g.setAttribute("down", new THREE.Float32BufferAttribute(down, 1)); g.setIndex(index); g.computeBoundingSphere();
  const cones = new THREE.Mesh(g, air({ blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute float down; varying float d, face;\n${FOGGY}void main() { d = down; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); face = abs(dot(normalize(normalMatrix * normal), normalize(mvPosition.xyz))); face *= smoothstep(5., 18., -mvPosition.z); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `varying float d, face;\n${SEEN}void main() { float a = face * face * (1. - d) * (1. - d * .5) * (1. - smoothstep(fogNear, fogFar, vFogDepth)); gl_FragColor = vec4(vec3(1., .55, .18) * a * .2, 1.);\n#include <colorspace_fragment>\n}` }));
  cones.renderOrder = 5; cones.matrixAutoUpdate = false; return [glow, cones];
}

/** Everything in the air. `posts` and `lanterns` are the lamps of the road, and `free` says where steam may lie. */
export function steam(y: Yard, posts: readonly Glow[], lanterns: readonly Glow[], free: (x: number, z: number) => boolean, pot: Pot): void {
  if (software) return;
  y.extra.push(wisps(y, free, pot), ...halos(y, posts, lanterns));
}

// ---------------------------------------------------------------- ghosts

/** A ghost that you see through, with a bright edge and a hem that waves. Its eyes and its bowl stay solid. */
export function ghostly(): THREE.ShaderMaterial {
  return air({ vertexColors: true, depthWrite: true,
    vertexShader: `uniform float time; varying vec3 c, n, v;\n${FOGGY}void main() { c = color; vec3 p = position; float hem = smoothstep(1.1, 0., p.y), who = 0.;
      #ifdef USE_INSTANCING
      who = instanceMatrix[3].x + instanceMatrix[3].z;
      #endif
      p.x += sin(time * 3.2 + p.y * 3. + p.z * 3. + who) * .22 * hem - hem * hem * .35; p.z += cos(time * 2.6 + p.y * 3. + p.x * 3. + who) * .18 * hem;
      vec4 mvPosition = vec4(p, 1.); vec3 m = normal;
      #ifdef USE_INSTANCING
      mvPosition = instanceMatrix * mvPosition; m = mat3(instanceMatrix) * m;
      #endif
      mvPosition = modelViewMatrix * mvPosition; n = normalize(normalMatrix * m); v = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `varying vec3 c, n, v;\n${SEEN}void main() { float body = smoothstep(.3, .55, c.g), rim = pow(1. - abs(dot(normalize(n), normalize(v))), 1.6);
      vec3 col = mix(c, mix(vec3(.36, .72, .66), vec3(.8, 1., .95), rim) * (1. + rim * .9), body);
      gl_FragColor = vec4(col, mix(.95, .34 + .62 * rim, body));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
}
