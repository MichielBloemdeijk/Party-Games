import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software, solid } from "../../../core/client/device.ts";
import { heightOf, type PlaceDef } from "../places.ts";
import { FAB } from "./craft.ts";
import { rock } from "./kit.ts";

// Ground, grass, water, leaves and air for every small planet that you can walk on.

const lite = matchMedia("(pointer: coarse)").matches, UP = new THREE.Vector3(0, 1, 0);
/** What everything outside shares: the time for the wind, and where your feet are, so that the grass makes room for you. */
export const WIND = { time: { value: 0 }, foot: { value: new THREE.Vector3(1e5, 0, 0) }, sun: { value: new THREE.Vector3(0.6, 0.7, 0.4) }, /** You stand on a planet, 0 or 1. */ inside: { value: 0 }, /** Planets have a dark side, 0 or 1. */ night: { value: 1 }, /** The planets that hang in its sky: where, and how large. */ balls: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) } };
const NOISE = `float nh(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float nn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(nh(i), nh(i + vec3(1, 0, 0)), f.x), mix(nh(i + vec3(0, 1, 0)), nh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(nh(i + vec3(0, 0, 1)), nh(i + vec3(1, 0, 1)), f.x), mix(nh(i + vec3(0, 1, 1)), nh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float nf(vec3 p) { return nn(p) * .55 + nn(p * 2.1 + 3.) * .29 + nn(p * 4.3 + 7.) * .16; }`;
/** Any place on a ball. */
export const anywhere = (rnd: () => number): THREE.Vector3 => { const z = rnd() * 2 - 1, a = rnd() * 6.283, q = Math.sqrt(1 - z * z); return new THREE.Vector3(Math.cos(a) * q, z, Math.sin(a) * q); };
/** The grass of somebody: green, that leans to their own colour. */
export function meadow(color: string): THREE.Color {
  const h = { h: 0, s: 0, l: 0 }; new THREE.Color(color).getHSL(h);
  let d = h.h - 0.27; if (d > 0.5) d -= 1; if (d < -0.5) d += 1;
  return new THREE.Color().setHSL(0.275 + Math.max(-0.115, Math.min(0.2, d * 0.42)), 0.5, 0.25);
}

/** What the ground of a place is made of. Every place looks different from far away. */
export type Ground = "grass" | "stone" | "canyon" | "ice" | "candy" | "plates" | "patch" | "boxes" | "marble" | "pool" | "cobbles";
export interface Soil {
  /** Grass or stone, then what lies under it, and how far the bare place around the middle goes, in metres. */
  top: THREE.Color; under: THREE.Color; bare?: number; look?: THREE.Vector3; kind?: Ground;
}
/** A line where two pieces meet, on a ball: 1 in the middle of the line. `k` is how large the pieces are, in metres. */
const CELLS = `vec3 cellOf; const mat3 LOOSE = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6);
/** The same, but nobody measured it: the pieces lie crooked and are all a bit different. */
vec3 crooked(vec3 p, float k) { vec3 q = LOOSE * p; return q + (vec3(nn(q / k * .55 + 3.), nn(q / k * .55 + 17.), nn(q / k * .55 + 31.)) - .5) * k * 1.15; }
float cells(vec3 p, float k, float w) { vec3 q = p / k + .5; cellOf = floor(q); vec3 f = abs(fract(q) - .5), n = abs(normalize(p)), d = (.5 - f) * k / max(vec3(.12), sqrt(1. - n * n)); float m = min(d.x, min(d.y, d.z)), a = fwidth(m) + 1e-4; return 1. - smoothstep(w, w + max(a, w * .6), m); }
float cellR(float s) { return fract(sin(dot(cellOf, vec3(12.9, 78.2, 37.7)) + s) * 4375.85); }`;
/** Per kind: sets `col`, the relief `gH`, and may set `shiny` (0 to 1) and `lit` (light of its own). */
const KINDS: Record<Ground, string> = {
  grass: `float far = acos(clamp(dot(normalize(vG), look), -1., 1.)), soil = bare > 0. ? smoothstep(bare * 1.04, bare * .93, far + (mid - .5) * .16) : 0.;
    soil = max(soil, smoothstep(.71, .76, nf(vG * .8 + 20.)));
    vec3 grass = mix(top * .55, top, smoothstep(.3, .7, big)); grass = mix(grass, grass * vec3(1.3, 1.16, .72), smoothstep(.55, .75, mid) * .55); grass *= .82 + .36 * fine;
    float peb = smoothstep(.74, .84, nn(vG * 9.)); vec3 earth = under * (.78 + .34 * mid + .16 * fine); earth = mix(earth, vec3(.3, .28, .27) * (.7 + .5 * fine), peb * .7);
    float rim = soil * (1. - soil) * 4.; col = mix(grass, earth, soil) * (1. - .28 * rim); gH = mix(mid * .25 + fine * .07, mid * .14 + peb * .09, soil);`,
  stone: `float crack = smoothstep(.06, .0, abs(nn(vG * .9 + mid * .5) - .5)), pit = smoothstep(.34, .2, nn(vG * 1.4 + 9.)), dust = smoothstep(.45, .7, big);
    col = mix(under, top, smoothstep(.25, .7, mid)) * (.82 + .34 * fine); col = mix(col, top * 1.22, dust * .5); col *= 1. - .45 * crack - .3 * pit; gH = mid * .5 + fine * .07 - pit * .3 - crack * .16;`,
  canyon: `float h = vG.y * .9 + (big - .5) * 5.5 + (mid - .5) * 1.1, band = fract(h * .55), step_ = floor(h * .55), tone = fract(sin(step_ * 12.98) * 437.5);
    col = mix(vec3(.62, .22, .1), mix(vec3(.93, .58, .28), vec3(.98, .8, .55), tone), smoothstep(.1, .55, band) * (.45 + .55 * tone)); col *= .85 + .3 * fine; float cut = smoothstep(.09, .0, min(band, 1. - band)); col *= 1. - .45 * cut;
    float river = smoothstep(.05, .015, abs(nf(vG * .22 + 11.) - .5)); col = mix(col, vec3(.2, .08, .08), river * .85); gH = band * .5 - cut * .3 - river * .8 + fine * .06;`,
  ice: `float a = nn(vG * .55 + 3.), v = smoothstep(.045, .0, abs(nn(vG * .7 + mid * .35 + 5.) - .5)), w2 = smoothstep(.03, .0, abs(nn(vG * 1.9 + 8.) - .5)); vec3 deep = vec3(.16, .34, .66), pale = vec3(.86, .94, 1.);
    float snow = smoothstep(.46, .6, big + (mid - .5) * .25); col = mix(mix(deep, vec3(.42, .68, .92), a), pale, snow * .92); col = mix(col, vec3(.8, .95, 1.), (v * .8 + w2 * .4) * (1. - snow)); col *= .92 + .14 * fine; gH = snow * .35 + v * .12 * (1. - snow) + fine * .03; shiny = (1. - snow) * .9; lit = vec3(.05, .13, .24) * (1. - snow) * a;`,
  candy: `vec3 k = normalize(vG); float turn_ = atan(k.z, k.x) + k.y * 3.4 + (big - .5) * .5, s = sin(turn_ * 5.); float e = fwidth(turn_ * 5.) + .06; col = mix(vec3(.98, .9, .86), vec3(.93, .33, .52), smoothstep(-e, e, s)); col = mix(col, vec3(1., .72, .4), smoothstep(.985, 1., abs(k.y)));
    float sugar = step(.8, nn(vG * 22.)); col *= .94 + .1 * fine; col += sugar * .1; gH = smoothstep(-.25, .25, s) * .22 + sugar * .03; shiny = .7;`,
  plates: `float seam = cells(vG, 2.6, .035); float t2 = cellR(0.); col = mix(vec3(.93, .66, .13), vec3(.99, .82, .32), t2) * (.88 + .16 * fine); col = mix(col, vec3(.2, .22, .27), step(.82, t2) * .85);
    float rv = 1. - smoothstep(.0, .06, abs(length(fract(vG * .8) - .5) - .33)); float line = cells(vG, 2.6, .18) - seam; col *= 1. - .7 * seam; col *= 1. - .12 * line; float worn = smoothstep(.62, .72, mid); col = mix(col, vec3(.5, .4, .33), worn * .4); gH = -seam * .5 + rv * .02 + t2 * .02; shiny = .55;`,
  patch: `vec3 vC = crooked(vG, 3.1); float seam = cells(vC, 3.1, .03), id = floor(cellR(0.) * 6.); col = id < 1. ? vec3(.86, .36, .3) : id < 2. ? vec3(.95, .76, .4) : id < 3. ? vec3(.38, .55, .72) : id < 4. ? vec3(.93, .87, .76) : id < 5. ? vec3(.45, .64, .52) : vec3(.62, .47, .68);
    vec3 st = fract(vG * 1.4 + cellR(2.)); float kind_ = cellR(5.); if (kind_ < .35) col = mix(col, col * .62 + .3, smoothstep(.27, .22, length(st - .5))); else if (kind_ < .6) col *= 1. - .22 * step(.5, st.x) - .16 * step(.5, st.y);
    float edge = cells(vC, 3.1, .2) - cells(vC, 3.1, .13), dash = step(.45, fract((vG.x + vG.y * 1.3 + vG.z) * 2.2)); float weave = sin(vG.x * 38.) * sin(vG.y * 38.) * sin(vG.z * 38. + 1.); col *= .9 + .12 * fine + .05 * weave; col = mix(col, vec3(.98, .94, .84), edge * dash * .85); col *= 1. - .55 * seam; gH = -seam * .45 + edge * dash * .05 + weave * .02 + (1. - cells(vC, 3.1, .5)) * .14;`,
  boxes: `vec3 vC = crooked(vG, 2.9); float seam = cells(vC, 2.9, .03), id = cellR(0.); col = mix(vec3(.72, .5, .3), vec3(.86, .66, .43), id) * (.9 + .16 * fine); vec3 lines = abs(fract(vC / 2.9 + .5) - .5); float tape = smoothstep(.075, .065, lines.x) * step(.35, id) + smoothstep(.075, .065, lines.z) * step(id, .35); col = mix(col, vec3(.95, .86, .6), clamp(tape, 0., 1.) * .8);
    float rib = sin(vG.y * 46.) * .5; col *= 1. + rib * .035; col *= 1. - .62 * seam; gH = -seam * .5 + tape * .05 + rib * .008;`,
  marble: `vec3 vC = crooked(vG, 3.4); float v = smoothstep(.07, .0, abs(nf(vG * .5 + mid * .7) - .5)), v2 = smoothstep(.03, .0, abs(nf(vG * 1.3 + 9.) - .5)); float seam = cells(vC, 3.4, .02), id = cellR(0.); col = mix(vec3(.95, .92, .86), vec3(.87, .8, .7), smoothstep(.3, .8, big)); col = mix(col, vec3(.2, .27, .32), step(.72, id) * .85); col = mix(col, vec3(.72, .55, .3), v * .75); col = mix(col, vec3(.5, .5, .52), v2 * .35); col = mix(col, vec3(.8, .6, .25), seam); gH = -seam * .1; shiny = .85;`,
  pool: `float seam = cells(vG, .62, .02), id = cellR(0.); float wv = nn(vG * 1.3 + vec3(tm * .3, 0., tm * .2)), ca = pow(1. - abs(nn(vG * 2.1 + wv * 2. + vec3(0., tm * .25, 0.)) * 2. - 1.), 6.); col = mix(vec3(.05, .5, .68), vec3(.2, .74, .84), id); col = mix(col, vec3(.8, .95, .96), seam * .55); col += ca * vec3(.25, .4, .4) * .8; float foam = smoothstep(.6, .68, nf(vG * .6 + vec3(tm * .02, 3., 0.))); col = mix(col, vec3(.96, .99, 1.) * (.9 + .12 * nn(vG * 6.)), foam); gH = foam * (.3 + .2 * nn(vG * 5.)) - seam * .05; shiny = .9 * (1. - foam);`,
  cobbles: `vec3 vC = crooked(vG, 1.05); float seam = cells(vC, 1.05, .05), id = cellR(0.); col = mix(vec3(.45, .4, .37), vec3(.75, .68, .6), id) * (.8 + .35 * fine); vec3 k = normalize(vG); float road = smoothstep(.17, .15, abs(k.x)), mark = smoothstep(.022, .015, abs(k.x)) * step(.4, fract(atan(k.y, k.z) * 5.)); col *= 1. - .6 * seam; col = mix(col, vec3(.17, .17, .2) * (.8 + .4 * fine), road); col = mix(col, vec3(.98, .85, .4), mark); gH = (1. - cells(vC, 1.05, .3)) * .12 * (1. - road) - seam * .2 * (1. - road);`,
};
/** The ball itself. Smooth, with patches, paths and small stones in the shader. */
export function ground(place: PlaceDef, d: number, s: Soil): THREE.Mesh {
  const raw = rock(place.r, d); raw.deleteAttribute("uv"); raw.deleteAttribute("normal");
  const geo = mergeVertices(raw, 1e-3), q = geo.attributes.position, v = new THREE.Vector3(), kind = s.kind ?? "grass"; raw.dispose();
  for (let k = 0; k < q.count; k++) { v.fromBufferAttribute(q, k).normalize(); v.multiplyScalar(heightOf(place, v.x, v.z, v.y)); q.setXYZ(k, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  const m = solid({ color: software ? s.top : "#ffffff", roughness: 0.95, metalness: 0 }) as THREE.MeshStandardMaterial;
  if (!software) {
    m.onBeforeCompile = (p) => {
      Object.assign(p.uniforms, { top: { value: s.top }, under: { value: s.under }, look: { value: s.look ?? UP }, bare: { value: (s.bare ?? 0) / place.r }, sunW: WIND.sun, night: WIND.night, tm: WIND.time });
      p.vertexShader = `varying vec3 vG, vO;\n${p.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvG = position; vO = mat3(modelMatrix) * normalize(position);");
      p.fragmentShader = `varying vec3 vG, vO; uniform vec3 top, under, look, sunW; uniform float bare, night, tm; float gH = 0., shiny = 0.; vec3 lit = vec3(0.);\n${NOISE}\n${CELLS}\n${p.fragmentShader}`.replace("#include <map_fragment>", `
        float big = nf(vG * .55), mid = nf(vG * 1.9 + 4.), fine = nn(vG * 17.); vec3 col = top;
        ${KINDS[kind]}
        diffuseColor.rgb *= col;`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .22, shiny);")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1), k = ${kind === "grass" ? ".3" : "1."} * smoothstep(60., 8., length(vViewPosition)); normal = normalize(abs(det) * normal - sign(det) * k * (dFdx(gH) * r1 + dFdy(gH) * r2)); }`)
        .replace("#include <opaque_fragment>", `
        // From space one side has the sun and the other side has the night.
        { float face = dot(normalize(vO), sunW), day = smoothstep(-.16, .3, face), seen = night * smoothstep(9., 20., length(vViewPosition)), low = smoothstep(.34, .0, abs(face - .04)); outgoingLight = mix(outgoingLight, outgoingLight * (.92 * day + .035) * mix(vec3(1.), vec3(1.25, .82, .6), low * .55) + diffuseColor.rgb * vec3(.012, .02, .05) + lit * (1. - day * .6), seen);
        ${kind === "grass" || kind === "ice" || kind === "pool" ? "float air = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.); outgoingLight = mix(outgoingLight, vec3(.5, .74, .95), air * .5 * mix(1., day, night) * smoothstep(9., 22., length(vViewPosition)));" : ""} }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `ground ${kind}`;
  }
  const o = new THREE.Mesh(geo, m); o.receiveShadow = true; o.castShadow = false;
  return o;
}
/** Things that go round a place, low over its ground: they make it look different from far away. */
export function belt(r: number, make: (i: number, rnd: () => number) => THREE.BufferGeometry, n: number, m: THREE.Material, tilt: number, seed: number, wide = 1): THREE.Mesh {
  let s = seed * 77.7 + 3; const rnd = () => { s = (s * 16807 + 11.7) % 2147483; return (s % 1000) / 1000; }, list: THREE.BufferGeometry[] = [], q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) { const a = ((i + rnd() * 0.7) / n) * 6.283, R = r + (rnd() - 0.5) * wide, g = make(i, rnd); g.applyQuaternion(q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6))); g.translate(Math.cos(a) * R, (rnd() - 0.5) * 0.35 * wide, Math.sin(a) * R); for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "color") g.deleteAttribute(k); list.push(g.index ? g.toNonIndexed() : g); }
  const o = new THREE.Mesh(mergeGeometries(list)!, m); for (const g of list) g.dispose(); o.rotation.set(tilt, 0, tilt * 0.5); o.castShadow = o.receiveShadow = false; o.raycast = () => {}; return o;
}

// ---------------------------------------------------------------- what grows on it

/** One tuft: blades that lean out a little. */
function tuft(n: number, rnd: () => number): THREE.BufferGeometry {
  const at: number[] = [], up: number[] = [], ix: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rnd() * 1.3, x = Math.cos(a), z = Math.sin(a), r = 0.02 + rnd() * 0.17, h = 0.6 + rnd() * 0.4, lean = 0.1 + rnd() * 0.24, w = 0.011 + rnd() * 0.008, t = rnd() * 6.283, sx = Math.cos(t) * w, sz = Math.sin(t) * w, k = at.length / 3;
    for (const [u, wide] of [[0, 1], [0.55, 0.8]] as const) for (const s of [-1, 1]) { at.push(x * (r + lean * u * u) + sx * s * wide, h * u, z * (r + lean * u * u) + sz * s * wide); up.push(u); }
    at.push(x * (r + lean), h * (1 - lean * 0.4), z * (r + lean)); up.push(1);
    ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("tip", new THREE.Float32BufferAttribute(up, 1)); g.setIndex(ix);
  g.setAttribute("normal", new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}
/** A flower with five leaves, white, so that every one can have its own colour. */
function flower(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], tint = (g: THREE.BufferGeometry, c: string, tip: number) => { const n = g.attributes.position.count, k = new THREE.Color(c); g.deleteAttribute("uv"); g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => k.toArray()).flat(), 3)); g.setAttribute("tip", new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => (tip < 0 ? g.attributes.position.getY(i) * 2 : tip)), 1)); parts.push(g.index ? g.toNonIndexed() : g); };
  tint(new THREE.CylinderGeometry(0.008, 0.012, 0.5, 3).translate(0, 0.25, 0), "#2c6b2f", -1);
  for (let i = 0; i < 6; i++) tint(new THREE.CircleGeometry(0.062, 6).scale(0.75, 1.15, 1).translate(0, 0.075, 0).rotateX(-1.25).rotateY(i * 1.047).translate(0, 0.5, 0), "#ffffff", 1);
  tint(new THREE.IcosahedronGeometry(0.036, 1).scale(1, 0.7, 1).translate(0, 0.52, 0), "#ffb31a", 1);
  return mergeGeometries(parts)!;
}
function swaying(o: THREE.MeshLambertMaterialParameters, tall: number, blade: THREE.Color | null): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...o });
  m.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, { t: WIND.time, foot: WIND.foot }); if (blade) p.uniforms.blade = { value: blade };
    p.vertexShader = `attribute float tip; uniform float t; uniform vec3 foot; varying float vTip, vK;\n${p.vertexShader}`
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0., 1., 0.);")
      .replace("#include <begin_vertex>", `vec3 transformed = position; vTip = tip;
        vec3 W = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, L = instanceMatrix[3].xyz; vK = fract(sin(dot(L, vec3(12.9, 78.2, 37.7))) * 4375.85);
        float gust = sin(t * 1.3 + dot(L, vec3(.5, .4, .6))) * .5 + .5, s = tip * tip * ${tall.toFixed(2)}; transformed.x += s * (sin(t * 2.4 + vK * 5. + L.x) * .07 + gust * .16); transformed.z += s * cos(t * 1.9 + vK * 6. + L.z) * .07;
        vec3 aw = W - foot; float d = length(aw); if (d < .85) { vec3 q = normalize((inverse(mat3(modelMatrix * instanceMatrix))) * aw); transformed.xz += q.xz * s * (1. - d / .85) * .9; transformed.y *= 1. - .55 * tip * (1. - d / .85); }`);
    p.fragmentShader = `varying float vTip, vK; uniform vec3 blade;\n${p.fragmentShader}`.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;").replace("#include <color_fragment>", blade ? "diffuseColor.rgb = blade * mix(vec3(.72), vec3(1.32, 1.4, .98), vTip * vTip) * (.82 + .36 * vK);" : "#include <color_fragment>");
    if (!blade) p.fragmentShader = p.fragmentShader.replace("uniform vec3 blade;", "");
  };
  m.customProgramCacheKey = () => `sway${tall}${!!blade}`;
  return m;
}
export interface Spot { at: THREE.Vector3; r: number }
/** Grass and flowers all over a planet, except where something stands. */
/** Where the camera is. Grass on the other side of a planet, or far away, is not drawn. */
export const VIEWER = new THREE.Vector3();
/** Which of 24 parts of a ball this is on: the side of a cube that it is closest to, and a quarter of that. */
const pieceOf = (v: THREE.Vector3): number => { const [x, y, z] = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)], a = x > y && x > z ? [v.x, v.y, v.z] : y > z ? [v.y, v.z, v.x] : [v.z, v.x, v.y], side = x > y && x > z ? 0 : y > z ? 1 : 2; return side * 8 + (a[0] > 0 ? 4 : 0) + (a[1] > 0 ? 2 : 0) + (a[2] > 0 ? 1 : 0); };
export class Meadow {
  readonly obj = new THREE.Group();
  private all: { m: THREE.InstancedMesh; base: THREE.Matrix4[]; at: THREE.Vector3[]; own: number[]; mid: THREE.Vector3; wide: number }[] = [];
  private r: number;
  constructor(place: PlaceDef, color: THREE.Color, petals: string[], rnd: () => number, bare: Spot | null, thick = 1) {
    this.r = place.r;
    if (software) return;
    const deeper = this.obj.updateMatrixWorld.bind(this.obj); this.obj.updateMatrixWorld = (force) => { deeper(force); this.see(); };
    const area = (place.r / 10) ** 2 * thick, q = new THREE.Quaternion(), spin = new THREE.Quaternion(), size = new THREE.Vector3();
    const plant = (geo: THREE.BufferGeometry, m: THREE.Material, n: number, where: (i: number) => THREE.Vector3, tall: (i: number) => [number, number], tint?: (i: number) => THREE.Color) => {
      // In many parts, so that the parts behind the hill and behind your back cost nothing: four on every side of a cube, and for a few flowers eight in all.
      const fine = n > 1000, parts: { m: THREE.Matrix4[]; at: THREE.Vector3[]; own: number[]; c: THREE.Color[] }[] = Array.from({ length: fine ? 24 : 8 }, () => ({ m: [], at: [], own: [], c: [] }));
      for (let i = 0; i < n; i++) {
        const v = where(i), [w, h] = tall(i), edge = bare ? THREE.MathUtils.clamp((v.angleTo(bare.at) * place.r - bare.r) / 0.9, 0, 1) : 1, k = 0.45 + 0.55 * edge, e = parts[fine ? pieceOf(v) : (v.x > 0 ? 1 : 0) + (v.y > 0 ? 2 : 0) + (v.z > 0 ? 4 : 0)];
        q.setFromUnitVectors(UP, v).multiply(spin.setFromAxisAngle(UP, rnd() * 6.283));
        e.m.push(new THREE.Matrix4().compose(v.clone().multiplyScalar(heightOf(place, v.x, v.z, v.y) - 0.015), q, size.set(w, h * k, w))); e.at.push(v); e.own.push(edge > 0.02 ? 0 : 1);
        if (tint) e.c.push(tint(i));
      }
      parts.forEach((e) => {
        if (!e.m.length) return;
        const o = new THREE.InstancedMesh(geo, m, e.m.length); e.c.forEach((c, k) => o.setColorAt(k, c));
        o.receiveShadow = true; o.raycast = () => {};
        const mid = e.at.reduce((a, v) => a.add(v), new THREE.Vector3()).normalize(), wide = Math.max(...e.at.map((v) => v.angleTo(mid))), inner = Math.cos(wide), spot = new THREE.Vector3();
        // The ball around this part, with some room for grass that waves.
        o.boundingSphere = new THREE.Sphere(mid.clone().multiplyScalar(place.r * inner), 0); for (const m of e.m) o.boundingSphere.radius = Math.max(o.boundingSphere.radius, spot.setFromMatrixPosition(m).distanceTo(o.boundingSphere.center) + 0.5);
        this.all.push({ m: o, base: e.m, at: e.at, own: e.own, mid, wide }); this.obj.add(o);
      });
    };
    const n = Math.round((lite ? 3800 : 16500) * area), low = new THREE.Color(color).multiplyScalar(1.05);
    plant(tuft(lite ? 5 : 7, rnd), swaying({}, 1, low), n, () => anywhere(rnd), () => { const k = rnd(); return [0.85 + rnd() * 0.6, 0.075 + k * k * 0.13]; });
    const beds = Array.from({ length: 15 }, () => anywhere(rnd));
    let bed = 0;
    plant(flower(), swaying({ vertexColors: true }, 0.7, null), Math.round((lite ? 130 : 330) * area), (i) => { bed = i % beds.length; return rnd() < 0.2 ? anywhere(rnd) : beds[bed].clone().addScaledVector(anywhere(rnd), 0.13 * Math.sqrt(rnd()) + 0.02).normalize(); }, () => { const k = 0.4 + rnd() * 0.42; return [k * 1.05, k]; }, () => new THREE.Color(petals[(bed + (rnd() < 0.15 ? 1 : 0)) % petals.length]));
    this.trim([]);
  }
  private see(): void {
    if (!this.all.length) return;
    const e = this.obj.matrixWorld.elements, at = this.toEye.set(VIEWER.x - e[12], VIEWER.y - e[13], VIEWER.z - e[14]), d = at.length(), far = Math.max(0, d - this.r), hide = Math.acos(Math.min(1, this.r / Math.max(this.r, d))) + 0.12;
    // The planet can be turned: put the eye in its own directions.
    at.set(at.x * e[0] + at.y * e[1] + at.z * e[2], at.x * e[4] + at.y * e[5] + at.z * e[6], at.x * e[8] + at.y * e[9] + at.z * e[10]).normalize();
    const part = far < 5 ? 1 : far > 45 ? 0 : Math.max(0.12, 5 / far);
    for (const g of this.all) { g.m.count = Math.round(g.base.length * part); g.m.visible = part > 0 && Math.acos(Math.max(-1, Math.min(1, g.mid.dot(at)))) < g.wide + hide; }
  }
  private toEye = new THREE.Vector3();
  /** Takes the grass away under everything that stands here. */
  trim(spots: readonly Spot[]): void {
    const none = new THREE.Matrix4().makeScale(0, 0, 0), near = spots.map((s) => ({ at: s.at, c: Math.cos(Math.min(1.5, s.r / this.r)) }));
    for (const e of this.all) { e.base.forEach((b, i) => e.m.setMatrixAt(i, e.own[i] || near.some((s) => s.at.dot(e.at[i]) > s.c) ? none : b)); e.m.instanceMatrix.needsUpdate = true; }
  }
}

/** A round head of real leaves, light on top and dark below. */
export function fluff(r: number, color: THREE.ColorRepresentation, n = 150, seed = 1, o: { long?: number; wide?: number; flat?: number; lean?: number } = {}): THREE.BufferGeometry {
  const c = new THREE.Color(color), at: number[] = [], up: number[] = [], col: number[] = [], v = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), w = new THREE.Vector3(), flat = o.flat ?? 1, k = new THREE.Color(), warm = new THREE.Color(1.25, 1.12, 0.7);
  if (lite || software) n = Math.round(n * 0.6);
  let s = seed * 97.13; const rnd = () => { s = (s * 16807 + 11.7) % 2147483; return (s % 1000) / 1000; };
  const push = (p: THREE.Vector3, nx: THREE.Vector3, l: number, y: number) => { at.push(p.x, p.y * flat, p.z); up.push(nx.x, nx.y, nx.z); k.copy(c).multiplyScalar(l * (0.62 + 0.55 * THREE.MathUtils.smoothstep(y, -0.9, 0.9))); if (y > 0.2) k.lerp(k.clone().multiply(warm), (y - 0.2) * 0.8); col.push(k.r, k.g, k.b); };
  // A puffy ball of felt with soft bumps, and small leaves of felt sewn on it, most of them where you see the edge.
  const core = new THREE.IcosahedronGeometry(r * 0.94, lite || software ? 3 : 5), cp = core.attributes.position, lump = Array.from({ length: 13 }, (_, i) => { const y = 1 - ((i + 0.5) / 13) * 2, a = i * 2.39996 + seed, q = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q); });
  const swell = (d: THREE.Vector3): number => { let best = 0; for (const l of lump) best = Math.max(best, d.dot(l)); return 0.86 + 0.15 * THREE.MathUtils.smoothstep(best, 0.72, 1); };
  for (let i = 0; i < cp.count; i++) { v.fromBufferAttribute(cp, i); w.copy(v).normalize(); const f = swell(w); v.multiplyScalar(f); push(v, w, 0.55 + (f - 0.86) * 2.9, w.y); }
  core.dispose(); n = Math.round(n * 1.7);
  const long = (o.long ?? 0.24) * r, wide = (o.wide ?? 0.085) * r;
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2, a = i * 2.39996 + rnd() * 0.7, q = Math.sqrt(Math.max(0, 1 - y * y)); v.set(Math.cos(a) * q, y, Math.sin(a) * q);
    // Along the head and a bit away from it, hanging down.
    t.set(rnd() - 0.5, -0.55 + (rnd() - 0.5) * 0.7, rnd() - 0.5).addScaledVector(v, -v.dot(t)).normalize().addScaledVector(v, o.lean ?? 0.5).normalize(); b.crossVectors(t, v).normalize();
    const base = v.clone().multiplyScalar(r * swell(v) * (0.88 + rnd() * 0.08)), l = 0.84 + rnd() * 0.34, L = long * (0.8 + rnd() * 0.5), mid = base.clone().addScaledVector(t, L * 0.45).addScaledVector(v, L * 0.08), tip = base.clone().addScaledVector(t, L), n1 = v.clone().addScaledVector(b, 0.35).normalize(), n2 = v.clone().addScaledVector(b, -0.35).normalize();
    const A = mid.clone().addScaledVector(b, wide), B = mid.clone().addScaledVector(b, -wide);
    push(base, n1, l * 0.8, y); push(tip, n1, l * 1.12, y); push(A, n1, l, y); push(base, n2, l * 0.74, y); push(B, n2, l * 0.92, y); push(tip, n2, l * 1.05, y);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** A round skirt of needles, for a pine. */
export function skirt(r: number, h: number, color: THREE.ColorRepresentation, n = 26, seed = 1): THREE.BufferGeometry {
  const c = new THREE.Color(color), at: number[] = [], up: number[] = [], col: number[] = [], k = new THREE.Color();
  let s = seed * 31.7; const rnd = () => { s = (s * 16807 + 11.7) % 2147483; return (s % 1000) / 1000; };
  const push = (x: number, y: number, z: number, a: number, l: number) => { at.push(x, y, z); const e = 0.55, m = Math.hypot(1, e); up.push(Math.cos(a) / m, e / m, Math.sin(a) / m); k.copy(c).multiplyScalar(l); col.push(k.r, k.g, k.b); };
  for (const [lay, size, low] of [[0, 1, 0], [1, 0.72, 0.3]] as const) for (let i = 0; i < n; i++) {
    const a = ((i + lay * 0.5) / n) * 6.283 + rnd() * 0.12, w = (3.5 / n) * (0.9 + rnd() * 0.3), R = r * size * (0.86 + rnd() * 0.24), y0 = h * (0.62 + low * 0.8), y1 = h * low * 0.55 - rnd() * 0.08, l = 0.85 + rnd() * 0.3, rm = R * 0.55, ym = y0 * 0.52 + y1 * 0.48 + 0.05;
    push(0, y0, 0, a, 0.5 * l); push(Math.cos(a + w) * rm, ym, Math.sin(a + w) * rm, a + w, 0.8 * l); push(Math.cos(a - w) * rm, ym, Math.sin(a - w) * rm, a - w, 0.72 * l);
    push(Math.cos(a + w) * rm, ym, Math.sin(a + w) * rm, a + w, 0.8 * l); push(Math.cos(a) * R, y1, Math.sin(a) * R, a, 1.3 * l); push(Math.cos(a - w) * rm, ym, Math.sin(a - w) * rm, a - w, 0.72 * l);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** For shapes that have their colours in them. */
export const leaves = (g: THREE.BufferGeometry, at: [number, number, number] = [0, 0, 0], turn = 0): THREE.Mesh => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.98 })); (m.material as THREE.Material).userData.fab = FAB.felt; m.position.set(...at); m.rotation.y = turn; m.castShadow = m.receiveShadow = true; return m; };

// ---------------------------------------------------------------- water and air

/** Water that lies on the round ground. `r` is where the edge is. */
export function water(geo: THREE.BufferGeometry, r: number): THREE.Mesh {
  if (software) return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: "#4bb8ea" }));
  const m = new THREE.ShaderMaterial({
    transparent: true, uniforms: { t: WIND.time, sun: WIND.sun, r: { value: r } },
    vertexShader: "varying vec3 p, w, n; void main() { p = position; vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * q; }",
    fragmentShader: `uniform float t, r; uniform vec3 sun; varying vec3 p, w, n; ${NOISE}
      float wave(vec2 q) { return nn(vec3(q * 2.2 + vec2(t * .22, t * .13), t * .3)) * .6 + nn(vec3(q * 5.1 - vec2(t * .3, -t * .2), t * .5)) * .3 + .16 * sin(length(q - vec2(.3, -.2)) * 15. - t * 3.) * exp(-length(q - vec2(.3, -.2)) * 1.6); }
      void main() {
        vec2 q = p.xz; float e = .05, h = wave(q), d = length(q) / r + (nn(vec3(q * 2.4, 3.)) - .5) * .1; vec3 N = normalize(n + vec3(h - wave(q + vec2(e, 0.)), 0., h - wave(q + vec2(0., e))) * 1.7), V = normalize(cameraPosition - w);
        float f = .04 + .8 * pow(1. - clamp(dot(N, V), 0., 1.), 4.); vec3 deep = vec3(.01, .16, .26), low = vec3(.09, .5, .5), sky = mix(vec3(.62, .84, .98), vec3(.16, .4, .75), clamp(reflect(-V, N).y * .5 + .5, 0., 1.));
        float bed = nn(vec3(q * 7., 1.)); float caustic = pow(1. - abs(nn(vec3(q * 3.4 + h, t * .35)) * 2. - 1.), 7.);
        vec3 c = mix(deep, low, smoothstep(.35, 1., d)); c += low * (bed * .12 + caustic * .35) * smoothstep(.3, .95, d); c = mix(c, sky, f);
        c += vec3(1., .93, .78) * pow(max(0., dot(reflect(-sun, N), V)), 180.) * 2.2;
        float foam = smoothstep(.9, .96, d + .035 * sin(t * 1.1 + atan(q.y, q.x) * 6.) + (bed - .5) * .05); c = mix(c, vec3(.92, .98, 1.), foam * .8);
        gl_FragColor = vec4(c, mix(.95, .8, smoothstep(.7, 1., d)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(geo, m); o.renderOrder = 1; o.raycast = () => {}; return o;
}

/** The air around a small planet: a blue sky with stars behind it when you stand there, and a thin light edge from far away. With clouds of cotton wool. */
export function air(r: number, tint: THREE.Color, seed: number, clouds: boolean): THREE.Group {
  const g = new THREE.Group();
  if (software) return g;
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 2.1, 5), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { r: { value: r }, sun: WIND.sun, tint: { value: tint }, t: WIND.time, inside: WIND.inside, balls: WIND.balls },
    vertexShader: "varying vec3 w; varying vec3 mid; void main() { vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; mid = modelMatrix[3].xyz; gl_Position = projectionMatrix * viewMatrix * q; }",
    fragmentShader: `uniform float r, t, inside; uniform vec4 balls[8]; uniform vec3 sun, tint; varying vec3 w, mid; ${NOISE} void main() {
      vec3 o = cameraPosition - mid, d = normalize(w - cameraPosition); float far = length(o), in_ = smoothstep(r * 2.05, r * 1.5, far), b = length(o - d * dot(o, d)), s = max(0., dot(d, sun));
      vec3 up = o / far; float e = dot(d, up), low = -sqrt(max(0., 1. - r * r / (far * far))), h = clamp((e - low) / (1. - low), 0., 1.);
      vec3 sky = mix(vec3(.7, .88, .97), vec3(.16, .42, .86), smoothstep(0., .5, h)); sky = mix(sky, vec3(.09, .17, .5), smoothstep(.4, 1., h)); sky = mix(sky, sky * (.6 + tint * .9), .3); sky = mix(sky, vec3(1., .82, .58), pow(s, 5.) * .6); sky += vec3(1., .9, .7) * (pow(s, 60.) * .5 + smoothstep(.9975, .9985, s) * 3.);
      float wisp = in_ <= 0. ? 0. : smoothstep(.5, .85, nf(d * vec3(3.2, 9., 3.2) + t * .012)) * smoothstep(.05, .4, h) * .38; sky = mix(sky, vec3(1.), wisp);
      float a = mix(.97, .5, smoothstep(.12, .95, h)) + pow(s, 40.) * .4 + wisp * .4;
      // Other planets hang in this sky: solid, and a little blue because they are far.
      if (in_ > 0.) for (int i = 0; i < 8; i++) { vec4 q = balls[i]; if (q.w <= 0.) break; vec3 c = q.xyz - cameraPosition; float l = length(c), k = q.w / l, off = acos(clamp(dot(d, c / l), -1., 1.)) / asin(min(k, .99)); a = mix(a, clamp(.3 + l * .0016, .3, .7), smoothstep(.995, .955, off)); }
      else if (inside > .5) discard;
      vec3 side_ = normalize(o - d * dot(o, d)); float day = smoothstep(-.12, .55, dot(side_, sun)), edge = pow(clamp(1. - (b - r) / (r * .26), 0., 1.), 3.) * .62 * day; vec3 rim = mix(vec3(.45, .75, 1.), tint * 1.3, .25) * 1.05;
      gl_FragColor = vec4(mix(max(rim, 0.), sky, in_), clamp(mix(edge, a, in_), 0., 1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  shell.renderOrder = -2; shell.raycast = () => {}; g.add(shell);
  if (!clouds) return g;
  const list: THREE.BufferGeometry[] = []; let s = seed * 53.7 + 9; const rnd = () => { s = (s * 16807 + 11.7) % 2147483; return (s % 1000) / 1000; };
  for (let i = 0; i < 9; i++) {
    const v = anywhere(rnd), q = new THREE.Quaternion().setFromUnitVectors(UP, v), size = 0.75 + rnd() * 0.8, high = r + 4.6 + rnd() * 2.6;
    // A heap: large in the middle, smaller around it, flat below.
    for (let k = 0; k < 9; k++) { const a = k * 2.4 + rnd(), far = k ? 0.55 + (k / 9) * 1.15 : 0, b = rock((k ? 0.95 - (k / 9) * 0.5 : 1.15) * (0.85 + rnd() * 0.3), lite ? 1 : 2).scale(1.1, 0.72, 1.1); b.translate(Math.cos(a) * far * 1.25, (k ? 0.12 + rnd() * 0.25 : 0.4), Math.sin(a) * far * 0.85); b.scale(size, size, size).applyQuaternion(q).translate(v.x * high, v.y * high, v.z * high); b.deleteAttribute("uv"); list.push(b); }
  }
  const c = new THREE.Mesh(mergeGeometries(list)!, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: WIND.time, sun: WIND.sun }, vertexShader: `uniform float t; varying vec3 n, v, o; varying float k, out_; void main() { float a = t * .012, c = cos(a), s = sin(a); mat3 m = mat3(c, 0., -s, 0., 1., 0., s, 0., c); vec3 q = m * position; o = position; n = normalize(mat3(modelMatrix) * (m * normal)); vec4 w = modelMatrix * vec4(q, 1.); v = cameraPosition - w.xyz; k = dot(n, normalize(q)); vec3 cam = cameraPosition - modelMatrix[3].xyz; out_ = length(cam) > length(q) * 1.15 ? smoothstep(.55, .1, dot(normalize(cam), normalize(q))) : 1.; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 sun; varying vec3 n, v, o; varying float k, out_; ${NOISE} void main() { vec3 N = normalize(n); float f = clamp(dot(N, normalize(v)), 0., 1.), l = clamp(dot(N, sun) * .5 + .5, 0., 1.), w = nf(o * 2.6); vec3 c = mix(vec3(.6, .7, .88), vec3(1.04, 1., .95), l * .75 + k * .25); gl_FragColor = vec4(c * (.93 + .14 * w), smoothstep(.12, .75, f + (w - .5) * .5) * .8 * smoothstep(1., 5., length(v)) * out_);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  c.renderOrder = 2; c.raycast = () => {}; g.add(c);
  for (const b of list) b.dispose();
  return g;
}
/** A long leaf of a palm that bends down, with fringes on both sides. */
export function plume(long: number, color: THREE.ColorRepresentation, seed = 1): THREE.BufferGeometry {
  const c = new THREE.Color(color), at: number[] = [], up: number[] = [], col: number[] = [], k = new THREE.Color(), n = lite ? 9 : 14;
  let s = seed * 41.3; const rnd = () => { s = (s * 16807 + 11.7) % 2147483; return (s % 1000) / 1000; };
  const spine = (t: number): [number, number] => [Math.sin(t * 1.75) * long * 0.62 + t * long * 0.12, (Math.sin(t * 2.5) * 0.3 - t * t * 0.62) * long];
  const push = (x: number, y: number, z: number, side: number, l: number) => { at.push(x, y, z); const m = Math.hypot(side * 0.45, 1, 0.3); up.push((side * 0.45) / m, 1 / m, 0.3 / m); k.copy(c).multiplyScalar(l); col.push(k.r * (l > 1 ? 1.12 : 1), k.g, k.b); };
  for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
    const t = (i + 0.4) / n, [z, y] = spine(t), [z1, y1] = spine(t + 0.9 / n), w = long * 0.3 * Math.sin(Math.min(1, t * 1.25 + 0.24) * 2.6) * (0.9 + rnd() * 0.25), l = 0.8 + rnd() * 0.3;
    push(0, y, z, side, l * 0.7); push(0, y1, z1, side, l * 0.9); push(side * w, y - w * 0.42, z1 + w * 0.55, side, l * 1.3);
    if (side > 0) { push(0.018, y + 0.012, z, 0, 0.6); push(-0.018, y + 0.012, z, 0, 0.6); push(0, y1 + 0.012, z1, 0, 0.75); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}
