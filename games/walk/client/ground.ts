import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { WORLD, WORLD_AT, clock, noiseUniform, patch } from "../../../core/client/shade.ts";
import type { Entry } from "../spec.ts";
import { AIR } from "./air.ts";
import { SEA } from "./path.ts";
import { drawn } from "./shapes.ts";
import { ROAD } from "./road.ts";

/** Colours of the land that all pieces of it share. */
export const LAND = { grass: { value: new THREE.Color() }, dry: { value: new THREE.Color() }, bloom: { value: new THREE.Color() }, crop: { value: new THREE.Color() }, road: { value: new THREE.Color() }, half: { value: 3.5 }, /** 1 where the land goes down to the sea. */ beach: { value: 0 }, /** How much of the land is in bloom, and whether there are fields. */ much: { value: new THREE.Vector2(1, 1) } };
/** How high the trees on the other side of the canal are, in steps of half a metre. The water draws them upside down. */
export const BANK = 256;
export const bank = { value: new THREE.DataTexture(new Uint8Array(BANK * 2 * 4), BANK * 2, 1) };
bank.value.wrapS = THREE.RepeatWrapping; bank.value.magFilter = bank.value.minFilter = THREE.LinearFilter;

/** The lamps that light the ground: the nearest ones to you, each with where it hangs, how wide its light falls (w) and its colour times its strength. One list for every piece of land, so their light never stops at a seam. */
export const POOLS = 12;
export const pools = { at: { value: Array.from({ length: POOLS }, () => new THREE.Vector4(0, -99, 0, 1)) }, tint: { value: Array.from({ length: POOLS }, () => new THREE.Vector3()) } };
const POOL = `uniform vec4 poolAt[${POOLS}]; uniform vec3 poolTint[${POOLS}]; vec3 pool(vec3 p) { vec3 c = vec3(0.); for (int i = 0; i < ${POOLS}; i++) { vec3 d = p - poolAt[i].xyz; float w = poolAt[i].w, r = dot(d.xz, d.xz) / (w * w), k = max(0., 1. - r); c += poolTint[i] * k * k * (.35 + .65 / (1. + r * 6.)); } return c; }`;
/** For any other floor that lamps shine on. */
export const pooled = <M extends THREE.Material>(m: M): M => patch(m, { key: "pools", uniforms: { poolAt: pools.at, poolTint: pools.tint }, head: `${WORLD} ${POOL}`, vertex: WORLD_AT, end: "outgoingLight += diffuseColor.rgb * pool(vAt);" });
const NOISE = `uniform sampler2D noise; uniform float time; vec4 nz(vec2 p) { return texture2D(noise, p); } float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;
const SKY = "uniform vec3 aTop, aMid, aHorizon, aHaze, aSun, aWay; uniform float aNight, aWet; vec3 sky(vec3 r) { float y = max(r.y, 0.); vec3 c = mix(mix(aHorizon, aMid, smoothstep(0., .28, y)), aTop, smoothstep(.2, .85, y)); float s = max(0., dot(r, aWay)); return c + aSun * (pow(s, 6.) * .3 + pow(s, 60.) * 1.2 + pow(s, 900.) * 14.); }";
const sky = { aTop: AIR.top, aMid: AIR.mid, aHorizon: AIR.horizon, aHaze: AIR.haze, aSun: AIR.sun, aWay: AIR.way, aNight: AIR.night, aWet: AIR.wet };
const HEAD = `${WORLD} ${NOISE} ${POOL} ${SKY} varying vec2 vWay; varying float vWild; uniform vec3 grass, dry, bloom, crop, tarmac; uniform float half_, beach; uniform vec2 much; float gH, gR, gW;

#ifdef gl_FragColor
  /** What the land looks like. \`w\` is metres along the road and to the right of it. */
  vec3 soil(vec2 at, vec2 w, float wild) {
    vec4 n = nz(at * .013), m = nz(at * .071), k = nz(at * .37), f = nz(at * 1.7); float far = abs(w.y), fade = 1. - smoothstep(.02, .12, length(fwidth(at)));
    vec3 c = mix(grass, dry, smoothstep(.36, .72, n.r * .5 + m.g * .5)); c *= .74 + .5 * mix(.5, k.b, fade * .7) * (.7 + .6 * m.r); c = mix(c, bloom, smoothstep(.5, .62, n.g * .62 + m.r * .38) * much.x * (.55 + .45 * k.r) * smoothstep(6., 10., far));
    // Fields with rows, and a dark ditch around each of them.
    float in_ = smoothstep(26.5, 27.5, far) * much.y; if (in_ > 0.) { vec2 z = vec2(52., 26.), q = vec2(w.x + step(0., w.y) * 23., far - 27.), id = floor(q / z), e = abs(fract(q / z) - .5) * z; float h = rnd(id + step(0., w.y) * 31. + 2.), ditch = smoothstep(z.y * .5 - 1.1, z.y * .5 - .3, e.y) + smoothstep(z.x * .5 - 1., z.x * .5 - .3, e.x); float u = h > .5 ? q.x : q.y, r = sin(u * 3.9) * .5 + .5, px = fwidth(u); r = mix(r, .5, smoothstep(.25, .9, px));
      vec3 a = h < .28 ? mix(crop * .7, crop * 1.12, r) : h < .46 ? mix(vec3(.13, .075, .05), vec3(.27, .16, .1), r) : h < .72 ? mix(grass * .7, mix(bloom, bloom * 1.5, .5), r * much.x) : c * (.86 + .2 * r); a *= .85 + .3 * k.b; c = mix(c, a, in_ * .92); c = mix(c, grass * .28, clamp(ditch, 0., 1.) * in_ * .8); }
    // Sand, with ripples, and dark where the sea just was.
    if (beach > 0. && w.y > 7.) { float low = vAt.y - ${SEA.toFixed(1)}, sand = smoothstep(1.75, .95, low + (m.g - .5) * .9 + (k.r - .5) * .3), wet = smoothstep(.62, .2, low + (m.r - .5) * .2); vec3 s = mix(vec3(.74, .58, .4), vec3(.92, .78, .56), k.b * .6 + n.r * .4) * (.86 + .2 * f.g * fade); s *= 1. - .12 * smoothstep(.6, .8, sin(low * 34. + m.b * 9.) * .5 + .5) * fade; c = mix(c, mix(s, s * vec3(.42, .42, .5), wet), sand); }
    c = mix(c, vec3(.2, .17, .19) * (.7 + .8 * k.r), wild * .8);
    // Where it is steep you see the stone: in layers, with cracks, dark where the water comes.
    vec3 up = cross(dFdx(vAt), dFdy(vAt)); float steep = smoothstep(.8, .5, abs(up.y) / max(1e-7, length(up))) * step(.02, wild);
    if (steep > 0.) { float along = w.y + w.x * .4, y = vAt.y * 1.15 + (nz(vec2(along * .021, .3)).r - .5) * 5., id = floor(y), f_ = fract(y), wide = 1.6 + 2. * rnd(vec2(id, 4.)), u = along / wide + rnd(vec2(id, 7.)) * 9. + (nz(vec2(along * .1, y * .2)).g - .5) * .5, cell = floor(u), e = min(min(f_, 1. - f_), min(fract(u), 1. - fract(u)) * wide);
      vec3 s = mix(vec3(.3, .23, .25), vec3(.52, .41, .38), rnd(vec2(cell, id))) * (.8 + .4 * nz(vec2(along, vAt.y) * .3).b); s *= .5 + .5 * smoothstep(.0, .13, e); s = mix(s, s * 1.3, smoothstep(.75, .95, f_)); s = mix(s, grass * .9, smoothstep(.56, .66, nz(vec2(along, vAt.y * 1.6) * .06).r) * .7); c = mix(c, s, steep); }
    return c; }
#endif
`;
const RELIEF = "vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec2 dh = vec2(dFdx(gH), dFdy(gH)) * 1.5; vec3 g = sign(det) * (dh.x * a + dh.y * b); normal = normalize(max(abs(det), 1e-9) * normal - g);";
const uniforms = { noise: noiseUniform, time: clock, ...sky, grass: LAND.grass, dry: LAND.dry, bloom: LAND.bloom, crop: LAND.crop, tarmac: LAND.road, half_: LAND.half, beach: LAND.beach, much: LAND.much, poolAt: pools.at, poolTint: pools.tint };
const WAY = "attribute vec2 way; attribute float wild;", PASS = `${WORLD_AT} vWay = way; vWild = wild;`, FLAT = "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = vec3(0., 1., 0.); vWay = way; vWild = wild;";

/** Everything next to the road. */
export const soil = patch(solid({ color: software ? "#7d7a55" : "#ffffff", roughness: 1 }), { key: "soil", uniforms, head: HEAD, attributes: WAY, vertex: PASS, color: "diffuseColor.rgb = soil(vAt.xz, vWay, vWild); gH = nz(vAt.xz * .3).r * .12 + nz(vAt.xz * 1.1).b * .05 * (1. - smoothstep(.02, .08, length(fwidth(vAt.xz))));", normal: RELIEF, end: "outgoingLight += diffuseColor.rgb * pool(vAt);" });

/**
 * The road: tarmac with old repairs, cracks with tar in them, worn lines, tracks of wheels, puddles that show the sky,
 * and an edge of gravel that grass grows into. It goes on a bit into the grass, so that no edge is straight.
 */
export const road = patch(solid({ color: software ? "#5b5763" : "#ffffff", roughness: 0.9 }), { key: "walkroad", uniforms, head: HEAD, attributes: WAY, vertex: PASS,
  color: `vec2 at = vAt.xz, w = vWay; vec4 n = nz(at * .045), m = nz(at * .23), k = nz(at * 1.3), g = nz(at * 3.7); float px = length(fwidth(at)), fade = 1. - smoothstep(.012, .06, px), side = abs(w.y), e = half_ + (m.r - .5) * .5 + (k.r - .5) * .22;
    vec3 c = tarmac * (.72 + .34 * n.r) * (.9 + .2 * m.g); c *= mix(1., .72 + .56 * g.b, fade); c = mix(c, vec3(.62, .58, .6) * (.8 + .4 * k.b), smoothstep(.2, .1, g.a) * step(.5, k.g) * fade * .35);
    // Where the wheels go it is smooth and dark.
    float track = smoothstep(.75, .1, abs(side - 1.75)); c *= 1. - .16 * track * (.6 + .6 * n.g); gR = -.16 * track;
    // Repairs: squares of newer tar with a shiny seam around them.
    vec2 z = vec2(9.3, 2.35), id = floor((w + vec2(0., 30.)) / z), f = (fract((w + vec2(0., 30.)) / z) - .5) * z; float t = rnd(id + 4.), b = max(abs(f.x + (t - .5) * 3.) - 1. - t * 1.6, abs(f.y) - .55 - t * .45) + (m.b - .5) * .16; if (t > .6) { c = mix(c, c * (t > .8 ? .62 : 1.24), smoothstep(.03, -.03, b)); float s = smoothstep(.07, .03, abs(b)); c = mix(c, vec3(.035), s * .8); gR -= s * .45; gH += smoothstep(.0, -.05, b) * .012; }
    // Cracks, some of them filled.
    float l = abs(nz(at * .031 + m.rg * .02).r - .5), l2 = abs(nz(at * .083 + 3.).g - .5), wide = .0035 + px * .03, crack = smoothstep(wide * 2.4, wide * .6, l) * smoothstep(.46, .56, n.g) + smoothstep(wide * 3., wide, l2) * smoothstep(.55, .7, m.g + n.b * .2) * .7; crack = clamp(crack, 0., 1.); c = mix(c, vec3(.03, .025, .035), crack * .85); gH -= crack * .02;
    // Lines, painted long ago.
    float old = smoothstep(.3, .52, k.b * .55 + m.r * .6), dash = step(fract(w.x / 6.6), .42) * smoothstep(.085 + px, .085 - px, side), edge = smoothstep(.06 + px, .06 - px, abs(side - half_ + .38)) * (.55 + .45 * step(.25, n.b)); float white = clamp(dash + edge * .8, 0., 1.) * old * (1. - crack); c = mix(c, vec3(.86, .82, .74), white * .88); gH += white * .004;
    // Low places stay wet.
    float low = n.r * .62 + m.r * .3 + track * .07, water = smoothstep(.735 - aWet * .22, .765 - aWet * .22, low) * smoothstep(half_ + .1, half_ - .5, side); gW = water; c = mix(c, c * .55, smoothstep(.62 - aWet * .22, .74 - aWet * .22, low) * .7); c *= 1. - water * .55; gR -= water * .86; gH += (g.b * .006 + k.b * .006) * fade * (1. - water);
    // Gravel, and then grass.
    float gravel = smoothstep(e - .16, e + .06, side), turf = smoothstep(e + .22, e + .75 + (k.g - .5) * .8, side); vec3 stones = mix(vec3(.36, .3, .26), vec3(.62, .55, .48), rnd(floor(at * 11.))) * (.65 + .6 * smoothstep(.34, .1, g.a)) * (.8 + .3 * m.r); c = mix(c, stones, gravel); gH += gravel * (1. - turf) * smoothstep(.34, .08, g.a) * .03 * fade; gR += gravel * .3; c = mix(c, soil(at, w, vWild) * mix(.62, 1., smoothstep(e + .3, e + 1.6, side)), turf); gW *= 1. - gravel; c = mix(c, vec3(.2, .17, .19) * (.7 + .8 * m.r), vWild * .8 * gravel); diffuseColor.rgb = c;`,
  rough: "roughnessFactor = clamp(roughnessFactor + gR, .05, 1.);", normal: `if (gW < .5) { ${RELIEF} } else { vec2 r = (nz(vAt.xz * .9 + time * .05).rg - .5) * .05 * aWet; normal = normalize((viewMatrix * vec4(r.x, 1., r.y, 0.)).xyz); }`,
  end: "outgoingLight += diffuseColor.rgb * pool(vAt); if (gW > .01) { vec3 v = normalize(vAt - cameraPosition), r = reflect(v, normalize(vec3((nz(vAt.xz * .5 + time * .02).rg - .5) * .06, 1.).xzy)); float fr = .25 + .75 * pow(1. - saturate(-v.y), 3.); outgoingLight = mix(outgoingLight, sky(r) * .9 + outgoingLight * .4, gW * fr); }",
});

/** Low graphics have no shader, so there the same road is a small picture: worn lines, tracks, some repairs, and gravel along the edge. In metres. */
export const PAINT = { long: 13.2, wide: 15 };
if (software) {
  const t = drawn(256, (g, s) => {
    const X = s / PAINT.long, Y = s / PAINT.wide, mid = s / 2, e = ROAD.half, box = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x * X, mid + y * Y, w * X, h * Y); };
    g.clearRect(0, 0, s, s); box(0, -e - 0.3, 99, e * 2 + 0.6, "#8d8078"); box(0, -e, 99, e * 2, "#5b5763");
    for (const y of [-2.2, 1.3]) box(0, y, 99, 0.9, "#524e5b"); box(2, -2.9, 2.6, 1.5, "#4b4754"); box(8.4, 0.5, 1.9, 2.1, "#676270"); box(5.6, 1.9, 1.2, 0.9, "#4b4754");
    for (const x of [0, 6.6]) box(x, -0.1, 2.8, 0.2, "#d8cfc0"); for (const y of [-e + 0.34, e - 0.46]) box(0, y, 99, 0.12, "#b9b0a6");
  });
  t.wrapS = THREE.RepeatWrapping; Object.assign(road, { map: t, alphaTest: 0.5 }); (road as unknown as { color: THREE.Color }).color.set("#ffffff");
}

/** Still water: the sky, the trees on the other side upside down, and long stripes of light. `way.y` runs across it and `far` is where the other side is. */
export const water = patch(new THREE.MeshBasicMaterial({ color: software ? "#5a6a9c" : "#ffffff" }), { key: "walkwater", uniforms: { ...uniforms, bank }, head: `${HEAD} varying vec4 vSide; uniform sampler2D bank;`, attributes: `${WAY} attribute vec4 side;`, vertex: `${FLAT} vSide = side;`,
  color: `vec3 v = normalize(vAt - cameraPosition); float d = distance(vAt, cameraPosition), calm = 1. / (1. + d * .03); vec2 at = vAt.xz; vec2 q = (nz(at * .05 + vec2(time * .006, 0.)).rg - .5) * .05 + (nz(at * vec2(.23, .23) - time * .012).gb - .5) * .05 * calm; vec3 r = reflect(v, normalize(vec3(q.x, 1., q.y))); r.y = abs(r.y); vec3 c = sky(r);
    vec2 l = vec2(dot(r.xz, vSide.xy), dot(r.xz, vec2(-vSide.y, vSide.x))); float go = l.y > 0. ? vSide.z - vWay.y : vWay.y - vSide.w; if (go < 60.) { float s = go / max(.02, abs(l.y)), h = r.y * s - .7, x = vWay.x + l.x * s, tall = l.y > 0. ? texture2D(bank, vec2(x / ${BANK}., .5)).r * 14. : .5; tall = max(tall, .55 + nz(vec2(x * .11, .3)).b * .8); vec3 dark = mix(grass * .2 + aHaze * .22, aHaze, clamp(s * .008, 0., .6)); c = mix(c, dark, smoothstep(tall + .5, tall - .5, h) * (h > 1.3 ? .62 : .8)); }
    float fr = .42 + .58 * pow(1. - saturate(-v.y), 2.); c = mix(vec3(.02, .035, .06) + mix(aHaze, aMid, .5) * .2, c, fr); float w0 = min(abs(vSide.z - vWay.y), abs(vWay.y - vSide.w)); c = mix(c, c * .4 + grass * .05, smoothstep(1.1, .1, w0)); c += aSun * smoothstep(.72, .8, nz(at * .4 + time * .03).b * .6 + nz(at * .11 - time * .01).r * .4) * .1 * (1. - aNight); if (vSide.z > 500.) { float far = 1. / (1. + d * .012), swell = nz(at * vec2(.021, .034) + time * .004).r * .6 + nz(at * vec2(.09, .13) - time * .012).g * .4; c *= mix(.62, 1.12, smoothstep(.3, .7, swell)) * mix(.8, 1., far); c = mix(c, vec3(.02, .1, .16) + aMid * .16, .34 * far); c += (aSun * .16 + .05) * smoothstep(.66, .74, nz(at * vec2(.17, .3) + time * .02).b * .7 + nz(at * .043 - time * .006).r * .3) * far; } diffuseColor.rgb = c;` });

/** The edge of the sea: two waves behind each other that run up the sand and leave a lace of foam. */
export const foam = patch(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false }), { key: "walkfoam", uniforms, head: HEAD, attributes: WAY, vertex: `${FLAT} vWild = uv.y;`,
  color: "vec2 at = vAt.xz; float y = vWild + (nz(at * .06).r - .5) * 1.4, lace = nz(at * .35 + time * .01).b * .6 + nz(at * .9 - time * .02).g * .4, a = 0.; for (int i = 0; i < 2; i++) { float t = fract(time * .11 + float(i) * .5 + nz(at * .008).g * .5), front = mix(6., -1.6, 1. - (1. - t) * (1. - t)), b = y - front; a = max(a, smoothstep(-.12, .05, b) * smoothstep(2.4 + 1.5 * t, .1, b) * smoothstep(.3 + b * .13, .5 + b * .16, lace) * smoothstep(0., .12, t) * smoothstep(1., .7, t)); } diffuseColor = vec4(mix(aHaze, vec3(1.), .55) * (1. - aNight * .45), a * .85 * smoothstep(-3.4, -2.6, vWild) * smoothstep(7., 5., vWild));" });

/** Mist that lies on the land: flat sheets with holes in them, that drift. */
export const mist = patch(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: software ? 0 : 1, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), { key: "walkmist", uniforms: { ...uniforms, much_: AIR.mist }, head: `${HEAD} uniform float much_;`, attributes: WAY, vertex: FLAT,
  color: "vec2 at = vAt.xz; float a = nz(at * .008 + vec2(time * .0032, time * .001)).r * .6 + nz(at * .027 - vec2(time * .005, 0.)).g * .4, d = distance(vAt, cameraPosition); a = smoothstep(.36, .74, a) * smoothstep(7.5, 15., abs(vWay.y)) * smoothstep(8., 30., d) * smoothstep(150., 80., d) * smoothstep(110., 60., abs(vWay.y)); diffuseColor = vec4(mix(aHaze, aHorizon, .35) * 1.08 + aSun * .05, a * much_ * .62);" });

export function colours(L: Entry<"levels">, half: number): void {
  const g = LAND.grass.value.set(L.grassColor), t = new THREE.Color(L.treeColor); LAND.half.value = half; LAND.beach.value = L.plants === "coast" ? 1 : 0;
  g.lerp(t, 0.42).offsetHSL(0.01, 0.1, -0.03); LAND.road.value.set(L.roadColor).multiplyScalar(0.82);
  if (L.plants === "field") { LAND.dry.value.set("#b08a4c"); LAND.bloom.value.set("#8a3f9a"); LAND.crop.value.set("#d9a446"); LAND.much.value.set(1, 1); }
  else if (L.plants === "forest") { LAND.dry.value.set("#7c6a34"); LAND.bloom.value.set("#4a5a24"); LAND.crop.value.set("#8a8a40"); LAND.much.value.set(0.7, 0); }
  else { LAND.dry.value.set("#d2b27a"); LAND.bloom.value.set("#c87a92"); LAND.crop.value.set("#c9b060"); LAND.much.value.set(0.35, 0.8); }
}
