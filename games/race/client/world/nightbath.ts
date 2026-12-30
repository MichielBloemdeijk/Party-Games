import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { clock, noiseUniform, patch, WORLD, WORLD_AT } from "../../../../core/client/shade.ts";
import { FULL, RIM } from "../../tracks/bath.ts";
import { Kit, type Paint, type V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";
import { shine } from "./suds.ts";

// The bathroom at night: a big arched window with the moon in it, a wet road of mosaic, enamel and terry cloth that mirrors the room, water that glows
// from below, a thick stream from the tap, and somebody's washing over the road. Nearly all of it is paint in shaders, only for graphics on Max.

const WATER = RIM - FULL, f = (v: number) => v.toFixed(2);
/** The room, as in bath.ts, and the washing machine at its end. */
export const WASHER = software ? { x: -309, z: -66, size: 1 } : { x: -299, z: -66, size: 1.5 };
/** The duck, for its picture in the water. */
export const DUCK_AT = software ? { x: 84, z: -214, size: 1 } : { x: 84, z: -196, size: 1.35 };
/** The arched window in the wall at the end of the start straight: its middle, half its width, and how high its sill, the foot of its arch and its top are. */
const WIN = { z: 10, half: 72, sill: 45, arch: 98, top: 160 };

/** The window as a shape: below 0 is glass. `w` is along the wall and up. And the moonlight that falls through it on the floor. */
export const WINDOW = `
float pane(vec2 w) { vec2 q = vec2(abs(w.x - ${f(WIN.z)}), w.y); float up = q.y > ${f(WIN.arch)} ? length(vec2(q.x, (q.y - ${f(WIN.arch)}) * ${f(WIN.half / (WIN.top - WIN.arch))})) - ${f(WIN.half)} : q.x - ${f(WIN.half)}; return max(up, ${f(WIN.sill)} - q.y); }
float bars(vec2 w, float wide, float soft) { vec2 q = vec2(abs(w.x - ${f(WIN.z)}), w.y); float d = min(min(q.x, abs(q.x - 37.)), abs(q.y - ${f(WIN.arch)})); if (q.y > ${f(WIN.arch)}) d = min(min(q.x, abs(q.y - ${f(WIN.arch)})), abs(q.x * .62 - (q.y - ${f(WIN.arch)}) * .9)); return smoothstep(wide + soft, wide - soft, d); }
float moonPatch(vec3 p) { float go = 420. - p.x; vec2 w = vec2(p.z - go * .06, p.y + .35 + go * .5); return smoothstep(5., -5., pane(w)) * (1. - .75 * bars(w, 3., 2.2)); }`;

/** What stands outside: the sky, the moon and the roofs of the town, at their own distance, so that they move when you do. `p` is on the glass, `r` goes out of the room. */
export const OUTSIDE = `
float hashO(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
vec3 outside(vec3 p, vec3 r, float time) {
  vec2 k = r.zy / max(r.x, .08), a = vec2(p.z, p.y) + k * 520.; float m = length(a - vec2(34., 222.));
  vec3 c = mix(vec3(.13, .17, .62), vec3(.012, .02, .17), smoothstep(60., 480., a.y)) + vec3(.5, .2, .42) * exp(-max(a.y, 0.) / 85.);
  vec2 s = floor(a / 26.), o = fract(a / 26.) - .2 - .6 * vec2(hashO(s), hashO(s + 9.)); c += vec3(1.1, 1.1, 1.3) * smoothstep(.075, .02, length(o)) * step(.62, hashO(s + 4.)) * smoothstep(70., 130., m);
  c += vec3(.3, .38, .85) * exp(-m / 85.) + vec3(.5, .5, .6) * exp(-max(m - 58., 0.) / 14.) * .5;
  float sea = smoothstep(20., 15., length(a - vec2(14., 238.))) + smoothstep(13., 9., length(a - vec2(52., 204.))) + smoothstep(9., 6., length(a - vec2(26., 196.))) + smoothstep(11., 7., length(a - vec2(48., 246.)));
  c = mix(c, vec3(1.75, 1.62, 1.22) * (1. - .16 * sea) * (1. - .1 * m / 58.), smoothstep(59., 56.5, m));
  float puff = 0.; for (int i = 0; i < 4; i++) { float n = float(i); vec2 q = a - vec2(mod(n * 230. + time * (3. + n), 900.) - 450., 150. + n * 52.); puff = max(puff, exp(-dot(q * vec2(.011, .055), q * vec2(.011, .055)))); } c = mix(c, vec3(.3, .32, .72), puff * .55);
  vec2 b = vec2(p.z, p.y) + k * 150.; float house = floor(b.x / 54.), in_ = fract(b.x / 54.), high = 60. + 36. * hashO(vec2(house, 2.)) + 22. * (1. - abs(in_ - .5) * 2.) + 15. * step(.68, in_) * step(in_, .8);
  if (b.y < high) { c = mix(vec3(.05, .05, .2), vec3(.018, .02, .1), smoothstep(high - 34., high, b.y)); vec2 g = vec2(in_ * 54. / 13.5, b.y / 17.), id = floor(g), q = abs(fract(g) - .5); if (b.y < high - 24. && hashO(id + house * 7.) > .5) c = mix(c, vec3(1.35, .78, .26), smoothstep(.27, .23, max(q.x, q.y * .8)) * (1. - .7 * smoothstep(.05, .02, min(q.x, q.y)))); }
  return c;
}`;

/** The room as a wet floor shows it at `p` in the direction `r`: the walls with their lamps, the window, the washing machine, and the stream from the tap. */
const MIRROR = (lamps: readonly V3[]) => `${WINDOW}
uniform vec3 streamAt;
vec3 roomAt(vec3 p, vec3 r) {
  float tx = ((r.x > 0. ? 420. : -330.) - p.x) / (abs(r.x) < .001 ? .001 : r.x), tz = ((r.z > 0. ? 122. : -432.) - p.z) / (abs(r.z) < .001 ? .001 : r.z), ty = (177. - p.y) / max(r.y, .001), t = min(min(tx, tz), ty); vec3 h = p + r * t;
  vec3 c = mix(vec3(.012, .05, .12), vec3(.02, .2, .27), smoothstep(10., 100., h.y)); c = mix(c, vec3(.3, .1, .13), smoothstep(112., 122., h.y)); c = mix(c, vec3(.05, .055, .2), smoothstep(132., 145., h.y));
  vec3 L[${lamps.length}] = vec3[${lamps.length}](${lamps.map((l) => `vec3(${l.map(f).join(", ")})`).join(", ")}); for (int i = 0; i < ${lamps.length}; i++) { vec3 d = h - L[i]; float e = dot(d, d); c += vec3(1., .5, .17) * (1.5 * exp(-e / 260.) + .32 * exp(-e / 2200.)); }
  if (tx <= tz && tx <= ty) {
    if (r.x > 0.) { float glass = smoothstep(7., -7., pane(h.zy)); vec2 a = h.zy + r.zy / max(r.x, .08) * 520.; vec3 o = vec3(.2, .24, .75) + vec3(1.6, 1.45, 1.) * smoothstep(74., 48., length(a - vec2(34., 222.))); c = mix(c, o * (1. - .6 * bars(h.zy, 2., 2.)), glass); }
    else { float d = length(h.zy - vec2(${f(WASHER.z)}, ${f(35 * WASHER.size)})); vec2 q = abs(h.zy - vec2(${f(WASHER.z)}, ${f(39 * WASHER.size)})); c = mix(c, vec3(.36, .38, .5), smoothstep(53., 46., q.x) * smoothstep(64., 56., q.y)); c = mix(c, vec3(.16, .75, 1.25), smoothstep(34., 25., d)); }
  }
  vec2 way = normalize(r.xz + 1e-4), to = streamAt.xz - p.xz; float b = dot(to, way), high = p.y + r.y / max(length(r.xz), .001) * b; c = mix(c, vec3(.5, 1.15, 1.2), smoothstep(5.5, 1.5, length(to - way * b)) * step(1., b) * smoothstep(streamAt.y + 3., streamAt.y - 2., high));
  return c;
}`;

/** Where the road is made of what, in metres along the lap. */
export interface Parts { towel: number; rim: number; slide: number; end: number; length: number }

/** Repaints the road and makes it wet. The shared road has one material, so this looks for it once everything stands there. */
export function wetRoad(y: Yard, parts: Parts, lamps: readonly V3[], stream: V3): THREE.Object3D {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false;
  const head = `${WORLD}${MIRROR(lamps)}\nuniform float time; vec3 bend_ = vec3(0.); float wet_ = 0.; vec3 soap_ = vec3(0.);`;
  y.moving.push(() => {
    if (done || !mark.parent) return; done = true;
    mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((p) => p.startsWith("road0"))) patch(m, { key: "bathroad", uniforms: { time: clock, streamAt: { value: new THREE.Vector3(...stream) } }, head, vertex: WORLD_AT, rough: SURFACE(parts), end: SHINE }); });
  });
  return mark;
}
const SURFACE = (o: Parts) => `
  float s = vRoad.x < 0. ? vRoad.x + ${f(o.length)} : vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, side_ = abs(l); vec2 q = vec2(vRoad.x, l); float e = fwidth(vRoad.x) + fwidth(l) + .002; vec3 c = diffuseColor.rgb;
  if (kind < .5) {
    // How light the paint and the rubber below are: the new surface goes dark with them. Lines are left out by position.
    float light_ = min(dot(c, vec3(.3, .6, .1)), .3), edge_ = smoothstep(.12 + e * .5, .07, abs(side_ - half_ + .34)), dash = smoothstep(.13 + e * .5, .1, side_) * smoothstep(e, -e, abs(fract(vRoad.x / 9.) - .5) * 9. - 1.6), line_ = max(edge_, dash), far = 1. - smoothstep(.14, .8, e);
    float climb = smoothstep(${f(o.towel - 2)}, ${f(o.towel + 2)}, s) * smoothstep(${f(o.rim + 2)}, ${f(o.rim - 2)}, s), enamel = smoothstep(${f(o.rim - 2)}, ${f(o.rim + 2)}, s) * smoothstep(${f(o.slide + 7)}, ${f(o.slide + 5)}, s), chute = smoothstep(${f(o.slide + 5)}, ${f(o.slide + 7)}, s) * smoothstep(${f(o.end + 27)}, ${f(o.end + 25)}, s), floor_ = 1. - max(climb, max(enamel, chute));
    vec4 big = nz(q * .017 + .3), mid = nz(q * .07); float lane = smoothstep(.22, .04, abs(side_ / half_ - .36)), pool = 0.; vec3 k = c;
    if (floor_ > .01) {
      // Glazed mosaic, laid askew, blue as the night, with a gold tile now and then and a border of light ones.
      bool rim_ = side_ > half_ - 1.7; vec2 t = rim_ ? q / .85 : vec2(q.x + q.y, q.x - q.y) * .7071 / 1.2, id = floor(t), g = fract(t); float d = min(min(g.x, 1. - g.x), min(g.y, 1. - g.y)), tone = rnd(id), seam = smoothstep(.03 + e * .4, .012, d) * far;
      vec3 tile = mix(vec3(.24, .42, 1.2), mix(vec3(.13, .26, .92), vec3(.34, .62, 1.5), tone), far * .85); tile = mix(tile, vec3(.62, .36, 1.3), step(.86, rnd(id + 5.)) * far * .55); if (rim_) tile = mix(tile, vec3(1.3, 1.6, 2.1), .4);
      k = light_ * tile * (.85 + .3 * big.g); k *= 1. - .35 * seam; pool = smoothstep(.5, .57, big.r * .62 + mid.g * .38 - lane * .05); wet_ = mix(.62, 1., pool) * floor_;
      bend_ = vec3(rnd(id + 2.) - .5, 0., rnd(id + 8.) - .5) * mix(.055, .008, pool) * far * floor_;
      k += k * vec3(1.5, 1.9, 2.9) * moonPatch(vAt) * .8;
    }
    if (climb > .01) { float loop_ = nz(q * vec2(1.3, 1.7)).b - .5, band = smoothstep(.45, .55, abs(fract(s / 26.) - .5) * 2.); vec3 cloth = mix(.2, light_, .55) * mix(vec3(3.5, 1., .82), vec3(3.9, 2.2, 1.35), band * .75); cloth *= 1. + loop_ * .9 * far + .1 * sin(l * 9.) * far; k = mix(k, cloth, climb); }
    if (enamel > .01) { float worn = mix(.225, light_, .26); vec3 white_ = worn * mix(vec3(1.6, 1.95, 2.3), vec3(2.15, 2.15, 2.2), big.r); k = mix(k, white_, enamel);
      // Candle light from the tealights along the wall, one every 17 m.
      float next_ = (fract((s - ${f(o.towel + 26)}) / 17. + .5) - .5) * 17., off_ = half_ + 3. - l; k += k * vec3(1.5, .62, .12) * exp(-next_ * next_ / 26. - off_ * off_ / 34.) * enamel; wet_ += enamel * .85; bend_ += vec3(mid.r - .5, 0., mid.g - .5) * .022 * enamel; }
    if (chute > .01) { float run = nz(vec2(s * .035 - time * .55, l * .38)).r * .6 + nz(vec2(s * .09 - time * .9, l * .9)).g * .4; vec3 water_ = light_ * mix(vec3(.55, 1.3, 2.9), vec3(1.3, 2.3, 3.3), smoothstep(.45, .66, run)); k = mix(k, water_, chute); wet_ += chute; bend_ += vec3(run - .5, 0., .5 - run) * .1 * chute; }
    // Lines: white, but dark blue where the road is white itself.
    vec3 paint_ = mix(max(c, vec3(.62, .66, .74)), vec3(.03, .055, .3), enamel); k = mix(k, paint_, line_);
    // Soap: where the water stands it has a thin skin of rainbow.
    float film = pool * smoothstep(.5, .7, big.b + .1) * floor_; soap_ = (.5 + .5 * cos(6.283 * (mid.r * 2.2 + big.g * 2. + vec3(0., .33, .67)))) * film * .05;
    // The start line and the places on the grid stay as they are.\n    float lum = dot(c, vec3(.3, .6, .1)), start_ = step(0., vRoad.x) * step(vRoad.x, 2.4), grid = step(-92., vRoad.x) * step(vRoad.x, 0.) * smoothstep(.36, .5, lum); k = mix(k, c, max(start_, grid)); wet_ *= 1. - .7 * start_;\n    diffuseColor.rgb = k; roughnessFactor = mix(roughnessFactor, .5, wet_);
  }`;
const SHINE = `if (vRoad.w < .5 && wet_ > .01) { vec3 V = vAt - cameraPosition, N = normalize(vUp); float far = length(V); V /= far; vec3 R = reflect(V, normalize(N + bend_)); R.y = abs(R.y) + .004; float f = pow(clamp(1. - dot(-V, N), 0., 1.), 3.); outgoingLight = outgoingLight * (1. - .3 * f * wet_) + min(roomAt(vAt, R), vec3(1.5, 1.35, 1.25)) * (.07 + 1.15 * f) * wet_ + soap_; }`;

/** Lets the water of the bath glow from below, and mirror the room and the duck. */
export function lit(sea: THREE.Mesh, lamps: readonly V3[], stream: V3): THREE.Mesh {
  if (software) return sea; const m = sea.material as THREE.ShaderMaterial, D = DUCK_AT; m.uniforms.streamAt = { value: new THREE.Vector3(...stream) };
  const swap = (a: string, b: string) => { if (!m.fragmentShader.includes(a)) console.error("bath: the water has changed", a); m.fragmentShader = m.fragmentShader.replace(a, b); };
  swap("void main() {", `${MIRROR(lamps)}
    vec4 ball(vec3 p, vec3 r, vec3 at, float R, vec3 col) { vec3 o = p - at; float b = -dot(o, r), d = length(o + r * b); if (b < 0. || d > R) return vec4(0.); vec3 n = normalize(o + r * (b - sqrt(R * R - d * d))); return vec4(col * (.45 + .4 * n.y + .35 * max(0., n.x)), smoothstep(R, R - 1.5, d)); }
    void main() {`);
  swap("float f = .055 + .7 * pow(", "float f = .04 + .5 * pow(");
  // The lamps at the bottom of the bath stand along its sides and make it light from below.
  swap("c = mix(c, skyBand(abs(r.y), horizon, sky, high), f);", `
    float deep_ = 0.; for (int i = 0; i < 6; i++) { float n = float(i); vec2 at = vec2(-70. + n * 50., mod(n, 2.) < .5 ? -262. : -160.); vec2 q = (w.xz + (na.rg - .5) * 26. - at) * vec2(.8, 1.); deep_ += exp(-dot(q, q) / 900.); }
    c = mix(c, vec3(.02, .42, .55), .6) + vec3(.03, .72, .68) * min(deep_, 1.4) + vec3(.3, 1., .85) * pow(min(deep_, 1.2), 3.) * .4;
    vec3 rr = vec3(r.x, abs(r.y) + .004, r.z), seen = roomAt(w, rr); vec4 body = ball(w, rr, vec3(${f(D.x)}, ${f(WATER + 7 * D.size)}, ${f(D.z)}), ${f(18 * D.size)}, vec3(1.3, .85, .03)); seen = mix(seen, body.rgb, body.a);
    c = mix(c, min(seen, vec3(1.5)), f);`);
  swap("#include <fog_fragment>", "#ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFogDepth) * .35);\n#endif");
  return sea;
}

/** The water that somebody forgot to turn off: a thick stream of glass from the tap into the bath. `at` is the mouth of the tap. */
export function stream(y: Yard, [x, h, z]: V3): void {
  const high = h - WATER + 0.6, g = new THREE.CylinderGeometry(1, 1, 1, 20, 10, true).translate(0, -0.5, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock, noise: noiseUniform },
    vertexShader: "uniform float time; varying vec2 q; varying vec3 n, at; void main() { q = uv; float d = 1. - uv.y, r = mix(3.5, 2.5, smoothstep(0., .45, d)) + 2.6 * smoothstep(.93, 1., d) + .22 * sin(uv.y * 22. + time * 13. + position.x * 2.) * d; vec4 p = modelMatrix * vec4(position.x * r, position.y, position.z * r, 1.); n = normalize(vec3(position.x, 0., position.z)); at = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
    fragmentShader: `uniform float time; uniform sampler2D noise; varying vec2 q; varying vec3 n, at; void main() {
      vec3 v = normalize(cameraPosition - at); float side = 1. - abs(dot(normalize(vec3(v.x, 0., v.z)), n)), d = 1. - q.y;
      float a = texture2D(noise, vec2(q.x * 2., q.y * .55 + time * .85)).r, b = texture2D(noise, vec2(q.x * 5., q.y * .9 + time * 1.3)).g, streak = smoothstep(.5, .72, a * .6 + b * .4);
      vec3 c = mix(vec3(.12, .8, .95), vec3(.02, .3, .6), side); c += vec3(.75, 1., 1.05) * (streak * .9 + smoothstep(.72, .95, side) * .75) + vec3(1.2, .75, .35) * smoothstep(.12, .0, abs(dot(n.xz, normalize(vec2(v.x - v.z * .8, v.z + v.x * .8))) - .93)) * .6;
      float foam = smoothstep(.86, 1., d); c = mix(c, vec3(.95, 1.1, 1.15), foam * .8); gl_FragColor = vec4(c, clamp(.62 + .3 * streak + .3 * side + foam, 0., .97)); }` });
  const mesh = new THREE.Mesh(g, m); mesh.position.set(x, h, z); mesh.scale.y = high; mesh.renderOrder = 3; mesh.frustumCulled = false; mesh.userData.free = () => { g.dispose(); m.dispose(); }; y.extra.push(mesh);
}

/** Candles in little boats of wax, on the water. One mesh. */
export function floating(y: Yard, at: readonly (readonly [number, number])[]): void {
  if (software || !at.length) return;
  const m = new Kit(y.light, true); m.put(0, 0, 0); m.round(0, -0.6, 0, [[1.2, 0], [2.6, 0.8], [2.8, 2], [2.4, 2.1], [2.2, 1.6], [0, 1.6]], 12, (j) => (j < 3 ? { color: "#ff9fb0", glow: 0.25 } : { color: "#ffb765", glow: 1.1 })); for (let i = 0; i < 7; i++) { const a = i * 0.898; m.ball(Math.cos(a) * 3.3, 0.4, Math.sin(a) * 3.3, 1.5, { color: "#ffd3dc", glow: 0.12 }, 0.6, 0); } m.round(0, 1.3, 0, [[0.35, 0], [0.85, 1.1], [0.4, 2.4], [0, 3.8]], 7, { color: "#ffc35a", glow: 3.4 });
  const one = m.whole(false), all = new THREE.InstancedMesh(one.geometry, one.material as THREE.Material, at.length), o = new THREE.Object3D(); all.frustumCulled = false; y.extra.push(all);
  for (const [x, z] of at) y.glows.push({ x, y: WATER + 3.4, z, color: "#ffac4a", size: 9, power: 0.5, floor: -400 });
  y.moving.push((time) => { at.forEach(([x, z], i) => { o.position.set(x, WATER + 0.15 * Math.sin(time * 1.1 + i * 2), z); o.rotation.set(0.05 * Math.sin(time + i), i, 0.05 * Math.sin(time * 1.3 + i * 3)); o.scale.setScalar(1.25); o.updateMatrix(); all.setMatrixAt(i, o.matrix); }); all.instanceMatrix.needsUpdate = true; });
}

/** Somebody's washing on a line, high over the road: a shirt, shorts with hearts and two socks that are no pair. */
export function washing(y: Yard, s: number): void {
  if (software) return;
  const { kit: k } = y, HIGH = 27, a = y.wall(s, -1) + 4, b = y.wall(s, 1) + 4, q = y.at(s, 0); k.put(q.x, q.y, q.z, q.turn);
  for (const z of [-a, b]) { k.pole(0, -3, z, 0.55, HIGH + 4.5, { color: "#fff1e2" }, 8); k.ball(0, HIGH + 1.8, z, 1.2, { color: "#ff7f6b" }, 1, 1); } k.beam([0, HIGH, -a], [0, HIGH, b], 0.2, { color: "#fff1e2" });
  const m = new Kit(y.light, true); m.put(0, 0, 0);
  const cloth = (z: number, points: readonly (readonly [number, number])[], mid: readonly [number, number], paint: (i: number) => Paint) => points.forEach((p, i) => { const n = points[(i + 1) % points.length], P: V3 = [0, p[1], z + p[0]], N: V3 = [0, n[1], z + n[0]], c = paint(i); m.tri([-0.15, mid[1], z + mid[0]], P, N, c); m.tri([0.15, mid[1], z + mid[0]], N, P, c); for (const e of [P, N]) if (e[1] > -0.2) m.box(e[0], -0.9, e[2], 0.5, 1.9, 0.5, { color: "#ffd60a" }); });
  const sock = (z: number, one: string, two: string) => cloth(z, [[-1.7, 0], [1.7, 0], [1.7, -2.2], [1.6, -7], [2.4, -8.6], [5, -9.4], [5.6, -11], [4.6, -12.2], [0, -12], [-1.8, -10.4], [-1.7, -2.2]], [0, -8.4], (i) => ({ color: i < 2 || i === 9 || i === 10 || i === 5 || i === 6 ? two : one, glow: 0.06 }));
  sock(-a + 5.4, "#ff8fc0", "#ffffff"); sock(b - 6.5, "#54cfd2", "#ffd23a");
  cloth(-3.6, [[-2.2, 0], [2.2, 0], [4, -0.4], [7, -4.2], [4.8, -6], [3.7, -4.8], [3.9, -13], [-3.9, -13], [-3.7, -4.8], [-4.8, -6], [-7, -4.2], [-4, -0.4]], [0, -4.4], (i) => ({ color: i === 0 ? "#ffd60a" : "#ff7f6b", glow: 0.06 }));
  cloth(6.2, [[-3.6, 0], [3.6, 0], [4.6, -8], [0.7, -8], [0, -4.6], [-0.7, -8], [-4.6, -8]], [0, -2.4], (i) => ({ color: i === 0 ? "#ff7f6b" : "#f4f0ff", glow: 0.06 }));
  for (const [z, h] of [[3.6, -2.6], [8.6, -2.4], [3.4, -5.8], [9, -5.6], [6.2, -2.8]] as const) for (const e of [-1, 1]) { const X = e * 0.3; m.ball(X, h, z - 0.45, 0.62, { color: "#e8434f" }, 1, 0); m.ball(X, h, z + 0.45, 0.62, { color: "#e8434f" }, 1, 0); m.ball(X, h - 0.55, z, 0.55, { color: "#e8434f" }, 1.2, 0); }
  const all = shine(m.whole(), "terry"); all.position.set(q.x, q.y + HIGH, q.z); all.rotation.order = "YXZ"; all.rotation.y = -q.turn; y.extra.push(all); y.moving.push((time) => { all.rotation.z = 0.1 * Math.sin(time * 1.1) + 0.05 * Math.sin(time * 2.3); });
}
