import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software, solid } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { WORLD, WORLD_AT, clock, noiseUniform, patch, wind } from "../../../../core/client/shade.ts";
import { surface } from "../../../../core/client/surface.ts";
import { MAX_PLAYERS } from "../../../../core/shared/config.ts";
import { HIGH, LUMPS } from "../../rules/shade.ts";

// The parts of the beach in shade.ts: sand that shows the shadows of the game, the sea, and everything that lies around.

export const PEOPLE = MAX_PLAYERS, ROUND = 20;
/** What the sand, the sea and the footprints share. The stage fills it in every frame. */
export const sunny = {
  /** Which way the light comes from, and its colour times its strength. */
  sun: { value: new THREE.Vector3(0, 1, 0) }, glare: { value: new THREE.Color(1, 1, 1) },
  /** The coast: direction (cos, sin), how far away, and the size of the arena. */
  coast: { value: new THREE.Vector4(1, 0, 10, 8) },
  /** The same before the tide came in. The shape of the sand was made for that. */
  dry: { value: new THREE.Vector4(1, 0, 10, 8) },
  /** Shadows on the sand: which way they fall (cos, sin), how long and half how wide those of people are. */
  fall: { value: new THREE.Vector4(1, 0, 3, 0.5) },
  /** The water of the big wave: how far it is (z), how far the sand is wet, how wet, and how clearly to show how far it will come. */
  wash: { value: new THREE.Vector4(-99, -99, 0, 0) }, reach: { value: 0 },
  /** How much the hot air shimmers, 0..1. */
  shimmer: { value: 0 },
  /** 0 = noon, 1 = the sun is mad and everything is orange. */
  blaze: { value: 0 },
  /** People: x, z, size, and 1 when they are there. */
  folk: { value: Array.from({ length: PEOPLE }, () => new THREE.Vector4()) }, many: { value: 0 },
  /** Round shadows: x, z, radius, and the turn of the cloth. Clouds have a turn below -50. */
  tops: { value: Array.from({ length: ROUND }, () => new THREE.Vector4()) }, count: { value: 0 },
  /** The foot of the pole of each (x, z), a number, and what it does: 1 = it stands, 2 = it is in the air and the number is how high (0..1), 3 = the wind is about to take it and the number is how long that takes (1..0). */
  poles: { value: Array.from({ length: ROUND }, () => new THREE.Vector4()) },
  /** The two colours of the cloth. */
  dyes: { value: Array.from({ length: ROUND }, () => new THREE.Color()) },
  /** Where shadows will fall after the jump (cos, sin, distance of a parasol) and how clearly to show that. */
  next: { value: new THREE.Vector4() },
};

/** How far a place is into the sea, in metres. Below 0 is sand. The same sum is in COAST below. */
export function shore(x: number, z: number): number {
  const c = sunny.coast.value, u = x * c.x + z * c.y;
  return -z * c.x + x * c.y - c.z + Math.max(0, x - c.w + 1) * 0.55 - Math.max(0, -x - c.w) * 0.42 + Math.sin(u * 0.34 + 1) * 0.45 + Math.sin(u * 0.9) * 0.14;
}
const slope = (s: number) => (s < -1.7 ? 0 : -Math.min(2.4, (s + 1.7) * 0.085 + Math.max(0, s - 3) * 0.12));
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Height of the sand. */
export function ground(x: number, z: number): number {
  const s = shore(x, z), R = sunny.coast.value.w, d = Math.hypot(x, z);
  return slope(s) + smooth(R + 1.2, R + 9, d) * smooth(-1.5, -6, s) * (0.75 + 0.35 * Math.sin(x * 0.42 + 1) * Math.cos(z * 0.37) + 0.2 * Math.sin(x * 0.9 + z * 0.7));
}
/** Height of still water. */
const LEVEL = -0.145;
const COAST = `uniform vec4 coast; uniform float time; uniform sampler2D noise;
  float side(vec2 p) { return p.x * coast.x + p.y * coast.y; }
  float shore(vec2 p) { float u = side(p); return -p.y * coast.x + p.x * coast.y - coast.z + max(0., p.x - coast.w + 1.) * .55 - max(0., -p.x - coast.w) * .42 + sin(u * .34 + 1.) * .45 + sin(u * .9) * .14; }
  float sway(float u) { return sin(u * .19 + time * .09) * .9 + sin(u * .43 - time * .06 + 2.) * .5; }
  // Waves come in one after the other. 0 is the moment that one breaks on the sand, and then the water runs up and back.
  const float LONG = 6.2, EVERY = 4.6;
  float beat(float s, float u) { return (s + sway(u)) / LONG + time / EVERY; }
  float reach(float u) { float g = fract(beat(0., u)); return (1.25 + .4 * sin(u * .31 + time * .21)) * sin(3.1416 * pow(g, .52)); }
  float sand(float s) { return s < -1.7 ? 0. : -min(2.4, (s + 1.7) * .085 + max(0., s - 3.) * .12); }`;

// ---------------------------------------------------------------- sand

/** How tall somebody is. The light comes from just such a height that shadows are as long as the rules say. */
export const TALL = 1.73;
/** GLSL: the light that comes through all parasols and clouds, with the colours of the cloth. `p` is a place on the ground. Sand and people use the same one. */
const COVER = `uniform vec4 fall; uniform vec4 tops[${ROUND}], poles[${ROUND}]; uniform vec3 dyes[${ROUND}]; uniform int count;
  float lump(vec2 d, float r, float e) { return max(max(smoothstep(e, -e, length(d) - r), smoothstep(e, -e, length(d - vec2(${LUMPS[1][0]} * r, 0.)) - r * ${LUMPS[1][1]})), smoothstep(e, -e, length(d - vec2(${LUMPS[2][0]} * r, 0.)) - r * ${LUMPS[2][1]})); }
  vec3 cover(vec2 p, float e) {
    vec3 through = vec3(1.);
    for (int i = 0; i < count; i++) {
      vec4 t = tops[i], q = poles[i]; vec2 d = p - t.xy; float l = length(d);
      if (t.w < -50.) { if (l < t.z * 1.8) through = min(through, vec3(1. - lump(d, t.z, .09) * .94)); continue; }
      // High in the air its shadow is wide and soft and light. When it comes down it gets sharp.
      float fly = q.w > 1.5 && q.w < 2.5 ? q.z : 0., soft = e + fly * .75; if (l > t.z + .3 + fly) continue;
      // Light that falls through the cloth, in its own colours, with the ribs in between.
      float turn = atan(d.y, d.x) + t.w, part = turn * ${(8 / Math.PI / 2).toFixed(5)}, rib = abs(fract(part + .5) - .5), edge = t.z - .035 * t.z * (1. - pow(abs(sin(part * 3.1416)), .6));
      vec3 cloth = mix(dyes[i] * .11 + vec3(.05, .042, .035), dyes[i] * .36, step(.5, fract(part * .5))); cloth *= mix(.35, 1., smoothstep(.0, .04, rib * l)) * mix(.75, 1., smoothstep(.0, .5, l / t.z));
      if (q.w > 2.5) cloth *= 1. + .8 * smoothstep(-.4, .6, sin(time * (16. + 14. * (1. - q.z))));
      through = min(through, mix(vec3(1.), mix(cloth, vec3(1.), fly * .62), smoothstep(.045 + soft, -.03 - soft, l - edge)));
    }
    return through;
  }`;
let outsideMat: THREE.MeshDepthMaterial | null = null;
/** Things around the game throw their shadow up to the rope and not over it, because inside of it only shade that counts may be seen. */
export function outside(o: THREE.Object3D): void {
  if (software) return;
  if (!outsideMat) {
    outsideMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    outsideMat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { fall: sunny.fall, coast: sunny.coast });
      s.vertexShader = s.vertexShader.replace("void main() {", "varying vec3 vOut;\nvoid main() {").replace("#include <project_vertex>", "#include <project_vertex>\n{ vec4 a = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\na = instanceMatrix * a;\n#endif\nvOut = (modelMatrix * a).xyz; }");
      s.fragmentShader = s.fragmentShader.replace("void main() {", `uniform vec4 fall, coast; varying vec3 vOut;\nvoid main() { if (length(vOut.xz + fall.xy * max(0., vOut.y) * fall.z / ${TALL.toFixed(2)}) < coast.w + .38) discard;`);
    };
  }
  o.traverse((m) => { if (m instanceof THREE.Mesh && m.castShadow) m.customDepthMaterial = outsideMat!; });
}
/** What the sun does to somebody. `cool` = in the shade of somebody else, `burn` = up to where they are red (0..1), `glow` = about to go up in smoke, `soot` = what is left of it. */
export interface Skin { cool: { value: number }; burn: { value: number }; glow: { value: number }; soot: { value: number } }
/** People get the shade of the parasols exactly where it is, point by point. The heat climbs up their suit like in a thermometer. Helmet and hat keep their colour, so you always know who it is. */
export function sunburn(m: THREE.Material): Skin {
  const own = (m.userData.sunburn ??= { cool: { value: 0 }, burn: { value: 0 }, glow: { value: 0 }, soot: { value: 0 } } satisfies Skin) as Skin;
  patch(m, {
    key: "sunburn", uniforms: { fall: sunny.fall, tops: sunny.tops, poles: sunny.poles, dyes: sunny.dyes, count: sunny.count, blaze: sunny.blaze, time: clock, cool_: own.cool, burn_: own.burn, glow_: own.glow, soot_: own.soot },
    head: "varying vec3 vSun;", vertex: "vSun = (modelMatrix * vec4(transformed, 1.)).xyz;",
    end: `vec3 c = cover(vSun.xz + fall.xy * max(0., vSun.y) * fall.z / ${TALL.toFixed(2)}, .02); float lit = max(c.r, max(c.g, c.b));
      float grey = dot(outgoingLight, vec3(.3, .55, .15)), edge = 1. - abs(dot(normal, normalize(vViewPosition))), suit = vIs.x < .5 ? 1. : vIs.x > 2.5 && vIs.x < 3.5 ? .6 : 0.;
      // Up to a line that boils.
      float top = burn_ * (neck + .12) - .04 + sin(vB.x * 14. + time * 9.) * .018 + sin(vB.z * 11. - time * 7.) * .018, red = smoothstep(.03, -.03, vB.y - top) * suit * step(.02, burn_), line = smoothstep(.09, .0, abs(vB.y - top)) * suit * step(.02, burn_) * step(burn_, .97);
      outgoingLight = mix(outgoingLight, mix(vec3(1.5, .34, .06), vec3(1.5, .10, .05), smoothstep(0., .9, vB.y)) * (grey * 1.1 + .2), red * .92) + vec3(1.2, .62, .1) * line * .6;
      // Nearly done: white hot at the edges, and not redder.
      outgoingLight += vec3(1.7, 1.25, .7) * glow_ * (edge * edge * 1.1 + .06);
      float dirt = soot_ * smoothstep(.1, .75, sin(vB.x * 9. + 1.) * sin(vB.y * 8. + 2.) * sin(vB.z * 9.) * .5 + .5); outgoingLight = mix(outgoingLight, vec3(.05, .04, .045), dirt * .8 * step(vIs.x, 3.5));
      vec3 dim = mix(vec3(.40, .44, .66) + c * .35, vec3(1.), smoothstep(.1, .95, lit)); outgoingLight *= min(dim, mix(vec3(1.), vec3(.47, .50, .72), cool_)); outgoingLight *= mix(vec3(1.), vec3(1.1, .92, .78), blaze);`,
  });
  if (!m.userData.sunny && !software) {
    m.userData.sunny = true; const before = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.fragmentShader = s.fragmentShader.replace("void main() {", `uniform float time; ${COVER} uniform float cool_, burn_, glow_, soot_, blaze;\nvoid main() {`); };
    m.needsUpdate = true;
  }
  return own;
}
/** A dark line around yourself, so that you never lose who you are in a crowd: the same shape, a bit bigger and inside out. */
export function around(body: THREE.SkinnedMesh, color: string): THREE.SkinnedMesh {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, fog: false }), o = new THREE.SkinnedMesh(body.geometry, m);
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += normal * .046;"); };
  o.bind(body.skeleton, body.bindMatrix); o.bindMode = body.bindMode; o.frustumCulled = false; o.castShadow = false; o.renderOrder = 2; return o;
}
/** GLSL: hot air that rises, as a small shift of what you see on the ground. A few points on the screen, more the further away. */
const HAZE = "vec2 haze_(vec2 p) { if (shimmer < .01) return vec2(0.); float px = length(fwidth(p)) * .7; vec2 s = gl_FragCoord.xy * .0042; float a = texture2D(noise, vec2(s.x, s.y * .6 - time * .16)).r + texture2D(noise, vec2(s.x * 2.3 + .4, s.y * 1.3 - time * .27)).g - .9; return vec2(a, a * .5) * px * 7. * shimmer; }";
/** Sand with ripples of the wind, trodden flat in the middle, wet where the sea was, and all shadows of the game. */
function sandMaterial(light: boolean): THREE.Material {
  if (software) return new THREE.MeshLambertMaterial({ color: "#f0cd90" });
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
    key: `beach${light ? "-light" : ""}`,
    uniforms: { ...sunny, sunWay: sunny.sun, time: clock, noise: noiseUniform },
    head: WORLD,
    // Where the sea is now the sand goes down, also after the tide came closer.
    move: "vec2 q_ = position.xz; transformed.y += sand(shore(q_)) - sand(shore(q_) + coast.z - dry.z + max(0., q_.x - coast.w + 1.) * -.55 + max(0., q_.x - dry.w + 1.) * .55 + max(0., -q_.x - coast.w) * .42 - max(0., -q_.x - dry.w) * .42);",
    vertex: WORLD_AT,
    color: `vec2 q = vAt.xz + haze_(vAt.xz); float s = shore(q), u = side(q), r = length(q), px = length(fwidth(q)), fade = 1. - smoothstep(.012, .06, px), inside = smoothstep(coast.w + .3, coast.w - 1.4, r);
      vec4 n = nz(q * .037), m = nz(q * .17), k = nz(q * 1.9); float mx = nz((q + vec2(.12, 0.)) * .17).r - m.r, mz = nz((q + vec2(0., .12)) * .17).r - m.r;
      // Ripples of the wind: long soft ridges next to each other, that end and start again. Feet and water wipe them out.
      vec2 way = vec2(.42, .907), across = vec2(-way.y, way.x); float along = dot(q, across), phase = dot(q, way) * 9.5 + (n.r - .5) * 13. + (m.g - .5) * 3.4 + sin(along * .55 + n.g * 9.) * .7;
      float lean_ = phase + .5 * sin(phase), rip = .5 + .5 * sin(lean_), steep = cos(lean_) * (1. + .5 * cos(phase)), broken = nz(vec2(along * .10, dot(q, way) * .42)).b;
      float calm = mix(1., .62 * smoothstep(.36, .6, m.g), inside) * smoothstep(.22, .52, broken) * smoothstep(-1.2, -3., s) * (1. - smoothstep(.03, .11, px));
      // Dents of many feet.
      float dn = nz(q * .28 + .37).a, dx = nz((q + vec2(.05, 0.)) * .28 + .37).a - dn, dz = nz((q + vec2(0., .05)) * .28 + .37).a - dn, deep = mix(.25, .8, inside) * smoothstep(-1., -2., s), dent = smoothstep(.26, .02, dn) * deep;
      float run = reach(u), far = 1.9 + .3 * sin(u * .5); float wet = smoothstep(-far - .25, -far + .5, s + (m.r - .5) * .5), film_ = smoothstep(-run - .9, -run, s) * smoothstep(-far - .1, -far + .6, s);
      // The big wave leaves everything wet.
      float line = wash.y + sin(q.x * .8) * .35 + (m.r - .5) * 1.4, soak = smoothstep(.35, -.35, q.y - line) * wash.z; wet = max(wet, soak); film_ = max(film_, soak * wash.z * .8);
      vec3 c = mix(vec3(.84, .60, .34), vec3(.97, .77, .48), clamp(n.r * .75 + m.g * .35, 0., 1.)); c = mix(c, vec3(1., .87, .62), rip * calm * .22); c *= 1. - (1. - rip) * calm * .05 - dent * .09;
      // Where the game is the sand is paler and cooler, so that everybody stands out.
      c = mix(c, vec3(.93, .83, .66) * (.9 + .14 * m.g - dent * .1), inside * .62);
      c *= mix(1., .88 + .24 * k.b, fade * .8); float grain = rnd(floor(q * 34.)); c = mix(c, c * mix(vec3(.62, .5, .42), vec3(1.25), step(.5, fract(grain * 700.))), step(.95, grain) * fade * .5);
      c = mix(c, c * vec3(.52, .52, .58), wet * .85); diffuseColor.rgb = c; wet_ = max(film_, wet * .35);
      vec2 tilt = way * steep * calm * .15; tilt += vec2(mx, mz) * .8 + vec2(dx, dz) * -1.4 * smoothstep(.42, .1, dn) * deep; tilt += (k.rg - .5) * .2 * fade; hill_ = tilt * (1. - .85 * wet);`,
    rough: "roughnessFactor = mix(roughnessFactor, .13, wet_);",
    normal: `normal = normalize(normal - (viewMatrix * vec4(hill_.x, 0., hill_.y, 0.)).xyz);`,
    end: `// One shade for everything: the darkest wins, so that two shadows on top of each other are not darker than one.
      vec2 at_ = vAt.xz + haze_(vAt.xz); vec3 k = vec3(sun_); if (length(at_) < dry.w + 9.) k = min(k, cover(at_, max(.022, fwidth(at_.x) * .7 + fwidth(at_.y) * .4)));
      outgoingLight += (reflectedLight.directDiffuse + reflectedLight.directSpecular) * (k / max(sun_, .02) - 1.);
      // Shade is cool and blue, but below a cloth everything gets the colour of that cloth.
      float lit = max(k.r, max(k.g, k.b)), dye = (1. - min(k.r, min(k.g, k.b)) / max(lit, .001)) * smoothstep(.02, .1, lit) * step(lit, .97); vec3 hue = k / max(lit, .001);
      outgoingLight *= mix(mix(vec3(.46, .43, .64), hue * .8 + .1, dye * .85), vec3(1.), smoothstep(.12, 1., lit)); outgoingLight += diffuseColor.rgb * k * glare * 1.1 * step(lit, .97) * smoothstep(.02, .12, lit);
      for (int i = 0; i < count; i++) {
        float does = poles[i].w, show = does > 1.5 ? 1. : does > .5 ? next.w : 0.; if (show < .01 || tops[i].w < -50.) continue;
        bool air = does > 1.5 && does < 2.5, shakes = does > 2.5;
        vec2 d = at_ - (air ? poles[i].xy + fall.xy * fall.z * ${HIGH.toFixed(2)} : shakes ? tops[i].xy : poles[i].xy + next.xy * next.z); float l = length(d), on = step(.45, fract(atan(d.y, d.x) * 2.546 - time * 1.2));
        // A ring closes around the one that is about to go. When it touches, the shade is gone.
        if (shakes) { float r = tops[i].z * (1. + .75 * poles[i].z); outgoingLight = mix(outgoingLight, mix(vec3(1.), dyes[i], .25) * 1.15, smoothstep(.075, .045, abs(l - r)) * on * .95); continue; }
        outgoingLight = mix(outgoingLight, vec3(.05, .16, .42), (smoothstep(.075, .045, abs(l - tops[i].z + .06)) * on * .85 + step(l, tops[i].z) * .16) * show);
      }
      // How far the water will come.
      if (wash.w > 0.) { at_ = vAt.xz; float to = at_.y - reach_ - sin(at_.x * .8) * .3; outgoingLight = mix(outgoingLight, vec3(.03, .42, .75), (smoothstep(.12, .07, abs(to)) * step(.4, fract(at_.x * .55 - time * .8)) * .9 + step(to, 0.) * .2) * wash.w); }
      outgoingLight *= mix(vec3(1.), vec3(1.06, .95, .82), blaze);
      // Grains that catch the sun.
      vec2 g = floor(vAt.xz * 40.); float glint = step(.9965, rnd(g)) * step(.5, fract(rnd(g + 7.) * 5. + dot(vViewPosition, vec3(.6, .4, .1)))); outgoingLight += vec3(1., .93, .75) * glint * (1. - wet_) * 1.1 * (1. - smoothstep(.012, .05, length(fwidth(vAt.xz)))) * lit;`,
  });
  // People, poles and everything else throw their real shadow. Parasols and clouds are drawn by the sand itself, with their colours.
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.uniforms.reach_ = sunny.reach; s.vertexShader = s.vertexShader.replace("void main() {", `${COAST} uniform vec4 dry;\nvoid main() {`);
    s.fragmentShader = s.fragmentShader.replace("void main() {", `${COAST} ${COVER} uniform vec4 next, wash, dry; uniform vec3 sunWay, glare; uniform float reach_, blaze; float wet_, sun_ = 1.; vec2 hill_; uniform float shimmer; ${HAZE} vec4 nz(vec2 p) { return texture2D(noise, p); } float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nvoid main() {`).replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin.replace(/getShadow\( directionalShadowMap[^;]*?\) : 1\.0;/g, (t) => t.replace("getShadow(", "(sun_ = getShadow(").replace(" : 1.0;", ") : 1.0;")));
  };
  return m;
}
/** The beach with its slope into the sea and its low dunes. */
export function beach(R: number, light: boolean): THREE.Mesh {
  const W = 46, N = light ? 90 : 150, g = new THREE.PlaneGeometry(W * 2, 62, N, Math.round(N * 0.7)).rotateX(-Math.PI / 2).translate(0, 0, -5), p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.hypot(p.getX(i), p.getZ(i)) < R + 0.5 ? 0 : ground(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const mat = sandMaterial(light), m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.free = () => { g.dispose(); mat.dispose(); };
  return m;
}

// ---------------------------------------------------------------- sea

/** The sea: waves that roll in, break, run up the beach and slide back, with foam that falls apart. */
export function sea(light: boolean): THREE.Mesh {
  const nx = light ? 70 : 130, nz = light ? 80 : 170, at: number[] = [], index: number[] = [];
  // Many points near the beach, few far away.
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const a = (i / nx) * 2 - 1, b = j / nz; at.push(Math.sign(a) * (Math.abs(a) * 30 + Math.abs(a) ** 4 * 55), 0, 14 - b * 44 - b ** 5 * 90);
    if (i < nx && j < nz) { const k = j * (nx + 1) + i; index.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index);
  const wave = `${COAST}
    // How high the water is above its level: a round back, a steep front, highest just before it breaks.
    float wave(float s, float u) { if (s < 0.) return 0.; float f = fract(beat(s, u)), back = exp(-f * LONG / 1.15), front = exp(-(1. - f) * LONG / .34), big = .34 * smoothstep(0., 1.6, s) * (1. - smoothstep(3.2, 10., s) * .72) * (.75 + .35 * sin(u * .27 + time * .13)); return max(back, front) * big; }
    float top(vec2 p, float s, float u) { return ${LEVEL.toFixed(3)} + wave(s, u) + smoothstep(4., 12., s) * .07 * (sin(p.x * .7 + time * 1.1) + sin(p.y * .9 - p.x * .3 + time * 1.4)); }`;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, fog: true, defines: software ? { SOFT: 1 } : light ? { LIGHT: 1 } : {},
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { shallow: { value: new THREE.Color("#8df5df") }, middle: { value: new THREE.Color("#1fbfd2") }, deep: { value: new THREE.Color("#0b63ad") }, sky: { value: new THREE.Color("#9fdcf7") } }]),
    vertexShader: `${wave} varying vec3 w; varying float vS, vU;\n#include <fog_pars_vertex>
      void main() { w = position; float s = shore(w.xz), u = side(w.xz); vS = s; vU = u; w.y = max(top(w.xz, s, u), sand(s) + .035 - .02 * smoothstep(-1., 1., s)); vec4 mvPosition = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `${wave} varying vec3 w; varying float vS, vU; uniform vec3 shallow, middle, deep, sky, sun, glare;\n#include <fog_pars_fragment>
      vec4 nz(vec2 p) { return texture2D(noise, p); }
      void main() {
        float s = vS, u = vU, run = reach(u) + (nz(vec2(u * .13, time * .01)).r - .5) * .35; if (s < -run) discard;
        float f = fract(beat(s, u)), h = wave(s, u), d = max(0., ${LEVEL.toFixed(3)} + h - sand(s)); vec2 p = w.xz;
        vec3 c = mix(shallow, middle, smoothstep(.02, .62, d)); c = mix(c, deep, smoothstep(.55, 2.1, d)); float alpha = mix(.16, .95, smoothstep(.0, .5, d));
        vec4 n1 = nz(p * .085 + vec2(.011, .017) * time), n2 = nz(p * .21 - vec2(.019, .013) * time);
        #ifndef SOFT
        // The slope of the big waves, and small ripples on top of those.
        float e = .12, dh = (wave(s + e, u) - h) / e, a = .011; vec2 gs = vec2(coast.y, -coast.x);
        vec2 rip = vec2(nz(p * .085 + vec2(a, 0.) + vec2(.011, .017) * time).g - n1.g, nz(p * .085 + vec2(0., a) + vec2(.011, .017) * time).g - n1.g) * 1.1 + vec2(nz(p * .21 + vec2(a, 0.) - vec2(.019, .013) * time).r - n2.r, nz(p * .21 + vec2(0., a) - vec2(.019, .013) * time).r - n2.r) * .8;
        rip *= smoothstep(-.6, 1.5, s);
        vec3 v = normalize(cameraPosition - w), n = normalize(vec3(-gs.x * dh * 1.3 - rip.x, 1., -gs.y * dh * 1.3 - rip.y)), r = reflect(-v, n); float fres = .02 + .62 * pow(max(0., 1. - max(0., dot(v, n))), 4.);
        // Light goes through the top of a wave just before it breaks.
        float near_ = smoothstep(7., 3., s) * smoothstep(0., .8, s), thin = smoothstep(.12, .34, h) * smoothstep(9., 3., s); c = mix(c, vec3(.30, .95, .80), thin * .6); c *= 1. - .34 * smoothstep(.72, .93, f) * smoothstep(1., .94, f) * near_ ;
        c *= .8 + .32 * max(0., dot(n, sun)) + rip.y * .45 + (nz(p * .021 + time * .003).r - .5) * .35;
        // Nets of light on the bottom.
        float net = nz(p * .15 + (n1.rg - .5) * .2 + time * .014).a, net2 = nz(p * .18 - (n1.gr - .5) * .2 - time * .017).a; c += vec3(.75, 1., .8) * smoothstep(.5, .85, min(net, net2) + .2) * smoothstep(1.3, .12, d) * smoothstep(.02, .12, d) * .5;
        c = mix(c, sky, fres * .8); alpha = max(alpha, fres);
        // The road of the sun over the water, and stars in it.
        float look = max(0., dot(r, sun)); c += glare * (pow(look, 34.) * .13 + smoothstep(.72, .9, pow(look, 24.) * .5 + n2.b * .62 * smoothstep(.86, 1., look)) * 1.9);
        #endif
        // Foam: the lip of a breaking wave, what it leaves behind, and the edge that runs up the sand.
        float cell = nz(p * .3 + (n1.rg - .5) * .3 + vec2(u, 0.) * .002).a, cell2 = nz(p * .62 - (n2.rg - .5) * .2).a, near = smoothstep(6.2, 3., s), lace = max(smoothstep(.34, .78, cell), smoothstep(.45, .85, cell2) * .75);
        float lip = (smoothstep(.1, .0, f - (n2.r - .5) * .08) + smoothstep(.93, .985, f + (n2.g - .5) * .05)) * near * smoothstep(-.05, .5, s), trail = smoothstep(.0, .06, f) * pow(max(0., 1. - f), 1.6) * near;
        float foam = max(lip, smoothstep(1.02 - trail * .95, 1.25 - trail * .7, lace + .1));
        float in_ = s + run, g = fract(beat(0., u)), back = smoothstep(.35, .9, g); foam = max(foam, smoothstep(.34, .05, in_ - .06 + (n2.r - .5) * .25) * (1. - back * .55)); foam = max(foam, smoothstep(.72 + back * .16, 1.02, lace + smoothstep(1.7, .05, in_) * .42) * smoothstep(1.1, -.4, s) * .85);
        foam = max(foam, smoothstep(.7, .95, lace) * smoothstep(.6, .78, n1.r) * smoothstep(6., 12., s) * .4);
        foam = clamp(foam, 0., 1.); float shade = .86 + .16 * n2.g + .1 * lace; c = mix(c, vec3(.97, 1., 1.) * shade * (.82 + .12 * glare.r), foam); alpha = max(alpha * smoothstep(-.02, .25, in_), foam * .97);
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  Object.assign(mat.uniforms, { noise: noiseUniform, time: clock, coast: sunny.coast, sun: sunny.sun, glare: sunny.glare });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 1; m.userData.free = () => { g.dispose(); mat.dispose(); };
  return m;
}

// ---------------------------------------------------------------- footprints

const STEPS = 420;
/** Feet in the sand, that slowly fill up again. One draw call. */
export class Prints {
  readonly obj: THREE.Mesh;
  private at: THREE.InstancedBufferAttribute; private n = 0; private geo = new THREE.InstancedBufferGeometry();
  constructor() {
    const g = this.geo, quad = new THREE.PlaneGeometry(0.34, 0.5).rotateX(-Math.PI / 2); g.index = quad.index; for (const k of ["position", "uv"]) g.setAttribute(k, quad.getAttribute(k)); g.instanceCount = 0;
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(STEPS * 4), 4); this.at.setUsage(THREE.DynamicDrawUsage); g.setAttribute("at", this.at);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, uniforms: { time: clock, sun: sunny.sun },
      // `at` is x, z, the direction, and when it was made: below 0 stays for ever.
      vertexShader: "attribute vec4 at; uniform float time; uniform vec3 sun; varying vec2 p; varying vec2 way; varying float k; void main() { p = (uv - .5) * vec2(.34, .5); float c = cos(at.z), s = sin(at.z); vec3 q = vec3(position.x * -s + -position.z * c, 0., position.x * c + -position.z * s); way = vec2(dot(sun.xz, vec2(-s, c)), dot(sun.xz, vec2(c, s))); k = at.w < 0. ? .6 : at.w < .01 ? 0. : 1. - smoothstep(5., 13., time - at.w); gl_Position = projectionMatrix * viewMatrix * vec4(at.x + q.x, .008, at.y + q.z, 1.); if (k < .01) gl_Position = vec4(9.); }",
      // A sole and a heel with a rim of pushed up sand around it. The side towards the sun is dark, the far side is light.
      fragmentShader: `varying vec2 p, way; varying float k; float foot(vec2 q) { float sole = length((q - vec2(0., .055)) / vec2(1., 1.35)) - .078, heel = length(q + vec2(0., .1)) - .062; float d = min(sole, heel); return -smoothstep(.02, -.03, d) + .55 * smoothstep(.055, .02, d) * smoothstep(-.005, .02, d); }
        void main() { float e = .012, h = foot(p); vec2 g = vec2(foot(p + vec2(e, 0.)) - h, foot(p + vec2(0., e)) - h); float l = -dot(g, way) * 1.6, in_ = max(0., -h); float a = clamp(l > 0. ? l * .55 : -l * .75, 0., .6) + in_ * .2; gl_FragColor = vec4(l > 0. ? vec3(1., .87, .62) : vec3(.36, .2, .1), a * k);
        #include <colorspace_fragment>
        }` });
    this.obj = new THREE.Mesh(g, mat); this.obj.frustumCulled = false; this.obj.renderOrder = 0; this.obj.userData.free = () => { g.dispose(); quad.dispose(); mat.dispose(); };
  }
  /** Water takes away everything behind this line. */
  wipe(z: number): void { const a = this.at.array as Float32Array; for (let i = 0; i < Math.min(STEPS, this.n); i++) if (a[i * 4 + 1] < z) a[i * 4 + 3] = 0.001; this.at.clearUpdateRanges(); this.at.needsUpdate = true; }
  add(x: number, z: number, aim: number, old = false): void { const i = this.n++ % STEPS; this.at.setXYZW(i, x, z, aim, old ? -1 : clock.value); this.at.addUpdateRange(i * 4, 4); this.at.needsUpdate = true; this.geo.instanceCount = Math.min(STEPS, this.n); }
}

// ---------------------------------------------------------------- things

/** Many small shapes in their own colours that become one draw call. */
export class Pile {
  private parts: THREE.BufferGeometry[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private c = new THREE.Color();
  /** Everything after this is placed from here. */
  readonly base = new THREE.Matrix4();
  from(x: number, y: number, z: number, turn = 0, size = 1): this { this.base.compose(new THREE.Vector3(x, y, z), this.q.setFromEuler(this.e.set(0, turn, 0)), new THREE.Vector3(size, size, size)); return this; }
  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation | null, x = 0, y = 0, z = 0, turn: [number, number, number] = [0, 0, 0], size: [number, number, number] | number = 1): this {
    const g = new THREE.BufferGeometry(), n = geo.getAttribute("position").count, s = typeof size === "number" ? [size, size, size] : size;
    for (const k of ["position", "normal", "color", "edge"]) if (geo.getAttribute(k)) g.setAttribute(k, geo.getAttribute(k).clone());
    if (color !== null || !g.getAttribute("color")) { const c = this.c.set(color ?? "#ffffff"), rgb = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(rgb, i * 3); g.setAttribute("color", new THREE.BufferAttribute(rgb, 3)); }
    if (!g.getAttribute("edge")) g.setAttribute("edge", new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setIndex(geo.index ? geo.index.clone() : Array.from({ length: n }, (_, i) => i));
    g.applyMatrix4(this.m.compose(new THREE.Vector3(x, y, z), this.q.setFromEuler(this.e.set(...turn, "YXZ")), new THREE.Vector3(s[0], s[1], s[2]))).applyMatrix4(this.base);
    this.parts.push(g); return this;
  }
  mesh(material: THREE.Material = things(), shadow = true): THREE.Mesh {
    const g = mergeGeometries(this.parts)!; for (const p of this.parts) p.dispose(); this.parts = [];
    const m = new THREE.Mesh(g, material); m.castShadow = shadow; m.receiveShadow = true; m.userData.free = () => g.dispose();
    return m;
  }
}
/** Painted wood, plastic and stone. */
export const things = (own = false) => surface("paint", { color: "#ffffff", second: "#efe6e0", vertexColors: true, wear: 0.4, rough: 0.6, own });
let clothMat: THREE.Material | null = null;
/** The cloth of a parasol of the game. It has its own one, because all of it gets thin when somebody stands behind it, except for the rim. */
export function roof(): { material: THREE.Material; veil: { value: number } } {
  const veil = { value: 0 }, m = patch(weave(true), { key: "roof", uniforms: { veil }, head: "uniform float veil;", last: "float rim = smoothstep(.90, .93, length(vC.xz)); gl_FragColor.a = mix(1., mix(.24, .95, rim), veil);" });
  if (software) m.transparent = true;
  return { material: m, veil };
}
/** Cloth: light of the sun shines through it, so it glows when you look at the side in the shade. */
export function cloth(): THREE.Material { return (clothMat ??= weave(false)); }
function weave(clear: boolean): THREE.Material {
  return patch(solid({ color: "#ffffff", vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, ...(clear && !software ? { transparent: true } : {}) }), {
    key: "beachcloth", uniforms: { sunWay: sunny.sun, glare: sunny.glare, noise: noiseUniform }, head: "uniform vec3 sunWay, glare; uniform sampler2D noise; varying vec3 vC;", vertex: "vC = transformed;",
    color: "vec4 n = texture2D(noise, vC.xz * .35 + vC.y); diffuseColor.rgb *= .93 + .12 * n.g;",
    end: "float through = max(0., -dot(normal, normalize((viewMatrix * vec4(sunWay, 0.)).xyz))); outgoingLight += diffuseColor.rgb * glare * (through * .32 + .05);",
  });
}

/** The cloth of a parasol of radius 1: eight parts in two colours that sag between the ribs, and a frill. The middle of the rim is at y = 0. */
export function canopy(a: THREE.ColorRepresentation, b: THREE.ColorRepresentation): THREE.BufferGeometry {
  const P = 8, S = 6, N = 5, at: number[] = [], rgb: number[] = [], index: number[] = [], one = new THREE.Color(a), two = new THREE.Color(b), c = new THREE.Color();
  for (let p = 0; p < P; p++) {
    const first = at.length / 3; c.copy(p % 2 ? one : two);
    // Turned the other way than the angle in the picture, so that the colours on the sand are those of the cloth above it.
    for (let i = 0; i <= S; i++) for (let j = 0; j <= N + 1; j++) {
      const t = Math.min(1, j / N), sag = Math.sin((i / S) * Math.PI), ang = ((p + i / S) / P) * Math.PI * 2, r = t * (1 - 0.045 * t * sag), y = 0.42 * (1 - t ** 1.7) - 0.055 * sag * t * (1.4 - t), frill = j > N;
      at.push(Math.cos(ang) * r * (frill ? 1.012 : 1), y - (frill ? 0.1 + 0.035 * Math.cos((i / S) * Math.PI * 6) : 0), Math.sin(ang) * r * (frill ? 1.012 : 1));
      const e = (frill ? 0.86 : 0.92 + 0.12 * t) * (0.93 + 0.1 * sag); rgb.push(c.r * e, c.g * e, c.b * e);
      if (i < S && j < N + 1) { const k = first + i * (N + 2) + j; index.push(k, k + N + 2, k + 1, k + 1, k + N + 2, k + N + 3); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

let palmMat: THREE.Material | null = null;
/** Palm trees: a bent trunk with rings, long leaves cut into strips, and coconuts. They wave in the wind. */
export function palms(spots: readonly { x: number; z: number; size?: number; turn?: number }[], light = false): THREE.InstancedMesh {
  const at: number[] = [], up: number[] = [], rgb: number[] = [], sway: number[] = [], index: number[] = [], rnd = dice(17), c = new THREE.Color(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const curve = new THREE.CatmullRomCurve3([V(-0.7, -0.4, 0), V(-0.45, 1.2, 0.05), V(0.05, 3.2, 0.1), V(0.9, 5.3, 0)]), p = V(0, 0, 0), t = V(0, 0, 0), x = V(0, 0, 0), z = V(0, 0, 0), rings = 26, sides = 9;
  const put = (a: THREE.Vector3, n: THREE.Vector3, col: THREE.Color, k: number) => { at.push(a.x, a.y, a.z); up.push(n.x, n.y, n.z); rgb.push(col.r, col.g, col.b); sway.push(k); return at.length / 3 - 1; };
  const n = V(0, 0, 0), a = V(0, 0, 0);
  for (let i = 0; i <= rings; i++) {
    const v = i / rings; curve.getPoint(v, p); curve.getTangent(v, t); x.set(0, 0, 1).cross(t).normalize(); z.crossVectors(t, x);
    // Every ring sticks out a little over the one below it.
    const r = (0.17 + 0.17 * Math.exp(-v * 9) - 0.05 * v) * (i % 2 ? 1.12 : 0.94);
    for (let k = 0; k < sides; k++) { const w = (k / sides) * 6.283; n.copy(x).multiplyScalar(Math.cos(w)).addScaledVector(z, Math.sin(w)); c.set("#b98a5c").lerp(new THREE.Color("#7d5638"), i % 2 ? 0.1 + rnd() * 0.2 : 0.65); const j = put(a.copy(p).addScaledVector(n, r), n, c, v * v * 0.5); if (i) { const q = j - sides, o = k === sides - 1 ? 1 - sides : 1; index.push(q, j, q + o, q + o, j, j + o); } }
  }
  const crown = curve.getPoint(1), leaves = light ? 9 : 13, strips = light ? 9 : 15, dark = new THREE.Color("#1f7a3f"), bright = new THREE.Color("#a6d64a");
  for (let i = 0; i < leaves; i++) {
    const ring = i % 3, w = (i / leaves) * 6.283 * 3 + rnd() * 0.3, long = 2.5 + rnd() * 0.5 - ring * 0.25, rise = [0.15, 0.55, 0.95][ring] + rnd() * 0.12, C = Math.cos(w), S = Math.sin(w), tone = 0.25 + ring * 0.25 + rnd() * 0.2;
    const line = (u: number) => V(crown.x + C * long * u, crown.y + 0.1 + rise * u * 1.5 - (1.15 + rise * 0.9) * u ** 2.1 * (long / 2.6), crown.z + S * long * u), side = V(-S, 0, C);
    for (let j = 0; j < strips; j++) for (const s of [-1, 1]) {
      const u0 = 0.06 + (j / strips) * 0.92, u1 = u0 + 0.95 / strips, b0 = line(u0), b1 = line(u1), len = (0.75 * Math.sin(Math.min(1, u0 * 1.25 + 0.12) * Math.PI * 0.86) + 0.1) * (0.9 + rnd() * 0.2), tip = b1.clone().addScaledVector(side, s * len).add(V(C * len * 0.55, -len * (0.32 + rnd() * 0.18), S * len * 0.55));
      n.set(-C * 0.2, 1, -S * 0.2).addScaledVector(side, -s * 0.45).normalize(); c.copy(dark).lerp(bright, Math.min(1, tone * (0.7 + u0 * 0.6) + (rnd() - 0.5) * 0.18)); const k = 0.5 + u0 * 0.8;
      const q0 = put(b0, n, c, k), q1 = put(b1, n, c, k), q2 = put(tip, n, c.offsetHSL(0.01, 0, 0.05), k + 0.35); index.push(q0, q1, q2);
    }
  }
  for (let i = 0; i < 5; i++) { const ball = new THREE.IcosahedronGeometry(0.17, 1), bp = ball.getAttribute("position"), w = i * 1.3; for (let k = 0; k < bp.count; k++) { n.fromBufferAttribute(bp, k).normalize(); index.push(put(a.set(crown.x + Math.cos(w) * 0.2 + n.x * 0.17, crown.y - 0.12 + n.y * 0.17, crown.z + Math.sin(w) * 0.2 + n.z * 0.17), n, c.set("#6d4527"), 0.5)); } ball.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setAttribute("sway", new THREE.Float32BufferAttribute(sway, 1)); g.setIndex(index);
  palmMat ??= patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
    key: "palm", uniforms: { time: clock, wind, noise: noiseUniform, sunWay: sunny.sun, glare: sunny.glare }, attributes: "attribute float sway;", head: "uniform float time; uniform vec3 wind, sunWay, glare; uniform sampler2D noise; varying float vS;",
    move: "vS = sway; vec2 o = instanceMatrix[3].xz; float g = texture2D(noise, o * .02 - wind.xy * time * .04).r - .2; transformed.x += (g * .5 + sin(time * 1.3 + o.x) * .06) * sway * sway; transformed.z += sin(time * 1.7 + position.x * 1.4 + o.y) * .09 * sway; if (sway > .5) transformed.y += sin(time * 2.3 + position.x * 2.1 + position.z * 1.7) * .07 * (sway - .5) * (.6 + g);",
    normal: "normal = normalize(vNormal);", end: "float th = max(0., dot(normalize(-vViewPosition), normalize((viewMatrix * vec4(sunWay, 0.)).xyz)) * .5 + .5); outgoingLight += diffuseColor.rgb * vec3(1.1, 1., .3) * glare * (th * th * .22 + .05) * step(.5, vS);", last: "gl_FragColor.a = .5;",
  });
  const m = new THREE.InstancedMesh(g, palmMat, spots.length), o = new THREE.Object3D(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  spots.forEach((s, i) => { o.position.set(s.x, ground(s.x, s.z), s.z); o.rotation.set(0, s.turn ?? 0, 0); o.scale.setScalar(s.size ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.userData.free = () => { g.dispose(); m.dispose(); };
  return m;
}
