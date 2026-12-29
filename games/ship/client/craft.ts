import * as THREE from "three";
import { software } from "../../../core/client/device.ts";

// Everything on a ship looks as if somebody made it by hand. One shader knows all the surfaces, and one map from above knows all the lamps,
// so a whole ship is a handful of materials, however much is in it.

/** What a surface is made of. The number goes along with every point of a shape. */
export const FAB = { plain: 0, felt: 1, card: 2, cloth: 3, painted: 4, wood: 5, metal: 6, rubber: 7, china: 8, hull: 9, stone: 10, shag: 11, tile: 12 } as const;
export type Fab = keyof typeof FAB;
/** The same number also says from which side the pattern lies on a triangle: this much for y and twice as much for z. */
export const SIDEWAYS = 16;
export const kindOf = (w: number): number => w % SIDEWAYS;

const lite = matchMedia("(pointer: coarse)").matches;
const NOISE = `float h2(vec2 p, vec2 e) { p = mod(p, e); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p, vec2 e) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i, e), h2(i + vec2(1, 0), e), f.x), mix(h2(i + vec2(0, 1), e), h2(i + vec2(1, 1), e), f.x), f.y); }
  float fb(vec2 u, vec2 n) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * vn(u * n + float(i) * 3., n); n *= 2.; a *= .5; } return v; }`;
/** Surfaces to look things up in, drawn once. They repeat without a seam. */
const BAKE = [`varying vec2 u; ${NOISE} void main() {
  float w = fb(u, vec2(6.)), fuzz = .5 * (1. - abs(2. * vn(u * 70. + w * 9., vec2(70.)) - 1.)) + .5 * (1. - abs(2. * vn(u.yx * 90. + w * 12., vec2(90.)) - 1.));
  float bend = fb(u, vec2(3., 1.)) * 1.3, rings = .5 + .5 * sin((u.x * 7. + bend) * 6.2832 * 2.), pores = vn(vec2(u.x * 150., u.y * 9.), vec2(150., 9.));
  float streak = .5 * vn(vec2(u.x * 220., u.y * 3.), vec2(220., 3.)) + .5 * vn(vec2(u.x * 90., u.y * 2.), vec2(90., 2.));
  gl_FragColor = vec4(fuzz, rings * .62 + pores * .38, streak, fb(u, vec2(4.))); }`,
`varying vec2 u; ${NOISE} void main() {
  vec2 p = u * vec2(18., 22.), f = vec2(fract(p.x), 0.); float x = abs(f.x - .5) * 2.; f.y = fract(p.y + x * .55); float knit = (1. - pow(abs(f.y - .5) * 2., 2.)) * (1. - pow(abs(x * 2. - 1.), 3.));
  float card = fb(u, vec2(40.)) * .7 + .3 * step(.93, vn(u * 120., vec2(120.)));
  vec2 q = u * 9., i = floor(q), g = fract(q); float d = 1., e = 1.; for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) { vec2 o = vec2(a, b), c = o + vec2(h2(i + o, vec2(9.)), h2(i + o + 40., vec2(9.))) - g; float l = length(c); if (l < d) { e = d; d = l; } else e = min(e, l); }
  float scratch = smoothstep(.965, 1., 1. - abs(2. * fb(u, vec2(5., 2.)) - 1.)) + smoothstep(.975, 1., 1. - abs(2. * fb(u.yx + .4, vec2(4., 3.)) - 1.));
  gl_FragColor = vec4(knit, card, smoothstep(0., .22, e - d) * .8 + .2 * fb(u, vec2(24.)), scratch); }`];
const pixel = (): THREE.Texture => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1); t.needsUpdate = true; return t; };
const dark = (): THREE.Texture => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; };
const A = { value: pixel() as THREE.Texture }, B = { value: pixel() as THREE.Texture };
/** Draws the surfaces. Call it once, before the first picture. */
export function weave(renderer: THREE.WebGLRenderer): void {
  if (software) return;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), old = renderer.getRenderTarget(), size = lite ? 512 : 1024;
  [A, B].forEach((to, i) => {
    const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false });
    const m = (quad.material = new THREE.ShaderMaterial({ vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: BAKE[i], depthTest: false, toneMapped: false }));
    renderer.setRenderTarget(t); renderer.render(quad, new THREE.Camera());
    // Read back, because the renderer that makes the little pictures needs them too.
    const data = new Uint8Array(size * size * 4); renderer.readRenderTargetPixels(t, 0, 0, size, size, data);
    const map = new THREE.DataTexture(data, size, size); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = lite ? 2 : 8; map.needsUpdate = true;
    m.dispose(); t.dispose(); to.value = map;
  });
  renderer.setRenderTarget(old); quad.geometry.dispose();
}

// ---------------------------------------------------------------- the shader

/** Seen from above: the light of all lamps and what stands on the floor, and then where the light comes from, how open it is here, and what is inside. */
export const LAMPS = { map: { value: pixel() as THREE.Texture }, way: { value: pixel() as THREE.Texture }, at: { value: new THREE.Matrix4() }, box: { value: new THREE.Vector4(1e6, 1e6, 0, 0) }, call: { value: new THREE.Color(0, 0, 0) }, dim: { value: 1 }, /** Where it is dark because something stands there: right under it, and behind it. See floor.ts. */ foot: { value: dark() }, move: { value: dark() }, /** What is closer to the camera than this fades, while you make something. */ near: { value: 0 }, /** Rooms with a glass ball: where each hangs, and whether it is there. */ balls: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) }, time: { value: 0 }, /** A new look rolls over a room: its middle, how far, and whether it does. */ wipe: { value: new THREE.Vector4(0, 0, 0, 0) } };

const table = (f: (k: number[]) => string, rows: number[][]) => rows.map(f).join(","), n = (v: number) => v.toFixed(4);
/** size, how much the relief shows as light and dark, how deep it is in millimetres, how rough, how much metal, and which channels it takes. */
const KINDS: number[][] = [
  [2.4, 0.05, 0.35, 0.5, 0.02, 0, 0, 0, 1, 0, 0, 0, 0], [3.2, 0.42, 5, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], [2.2, 0.26, 1.3, 0.94, 0, 0, 0, 0, 0.3, 0, 0.7, 0, 0], [2.6, 0.5, 5, 0.96, 0, 0.25, 0, 0, 0, 0.75, 0, 0, 0],
  [1.1, 0.06, 0.6, 0.5, 0, 0, 0.8, 0, 0.2, 0, 0, 0, 0], [0.62, 0.34, 0.8, 0.55, 0, 0, 0.85, 0, 0.15, 0, 0, 0, 0], [1.6, 0.16, 0.25, 0.34, 0.85, 0, 0, 0.9, 0.1, 0, 0, 0, 0], [3, 0.12, 0.9, 0.82, 0, 0.5, 0, 0, 0.5, 0, 0, 0, 0],
  [1.2, 0.03, 0.1, 0.1, 0.02, 0, 0, 0, 1, 0, 0, 0, 0], [0.9, 0.1, 0.4, 0.4, 0.12, 0, 0, 0, 1, 0, 0, 0, 0], [0.5, 0.5, 12, 0.92, 0, 0, 0, 0, 0.2, 0, 0, 0.8, 0], [1.3, 0.55, 14, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], [1.6, 0.05, 0.25, 0.24, 0.02, 0, 0, 0, 1, 0, 0, 0, 0],
];
const PARS = `
varying vec3 vShip, vShipN;
uniform sampler2D lampMap, lampWay, lampFoot, lampMove; uniform vec4 lampBox; uniform vec3 lampCall; uniform float lampDim, lampNear, lampTime; uniform vec4 lampBalls[4], lampWipe; uniform mat4 lampAt;
#ifdef CRAFT
varying vec3 vRest; flat varying float vKind; uniform sampler2D craftA, craftB;
const vec4 KA[13] = vec4[13](${table((k) => `vec4(${k.slice(5, 9).map(n)})`, KINDS)});
const vec4 KB[13] = vec4[13](${table((k) => `vec4(${k.slice(9, 13).map(n)})`, KINDS)});
const vec4 KM[13] = vec4[13](${table((k) => `vec4(${[k[1], k[2] / 1000, k[3], k[4]].map(n)})`, KINDS)});
const float KS[13] = float[13](${table((k) => n(k[0]), KINDS)});
vec2 craftD; float craftH, craftWear; int ck;
#endif
`;
const COLOR = `
#ifdef CRAFT
  if (lampWipe.w > 0.) { vec3 wp = vShip - vec3(lampWipe.x, 1.1, lampWipe.y); if (max(abs(wp.x), abs(wp.z)) < 1.66) { float e = lampWipe.z - length(wp) - sin(atan(wp.z, wp.x) * 7.) * .05; diffuseColor.rgb = mix(vec3(.93, .87, .76), diffuseColor.rgb, smoothstep(-.02, .02, e)) + vec3(1., .72, .3) * smoothstep(.2, 0., abs(e)) * .7; } }
  // Things in front of your nose fade, and walls, floors and ceilings stay.
  if (lampNear > .01 && vViewPosition.z < lampNear && vShip.y > .06 && vShip.y < 2.62) {
    vec2 wall = abs(fract(vShip.xz / 3.) - .5) * 3.; if (min(wall.x, wall.y) > .1) { vec2 dp = mod(gl_FragCoord.xy, 4.); float di = mod(dp.x * 2. + dp.y * 3. + floor(dp.x / 2.) * 5., 8.) / 8.; if (di + .06 > smoothstep(lampNear * .55, lampNear, vViewPosition.z)) discard; }
  }
  int kw = int(vKind + .5); ck = kw % ${SIDEWAYS};
  vec3 rx = dFdx(vRest), ry = dFdy(vRest);
  bool cX = kw < ${SIDEWAYS}, cY = !cX && kw < ${SIDEWAYS * 2};
  float cs = KS[ck];
  vec2 cuv = (cX ? vRest.zy : cY ? vRest.xz : vRest.xy) * cs, gx = (cX ? rx.zy : cY ? rx.xz : rx.xy) * cs, gy = (cX ? ry.zy : cY ? ry.xz : ry.xy) * cs;
  vec4 tA = textureGrad(craftA, cuv, gx, gy), tB = textureGrad(craftB, cuv, gx, gy);
  craftH = dot(tA, KA[ck]) + dot(tB, KB[ck]);
  #ifdef FINE
    craftD = vec2(dot(textureGrad(craftA, cuv + gx, gx, gy), KA[ck]) + dot(textureGrad(craftB, cuv + gx, gx, gy), KB[ck]), dot(textureGrad(craftA, cuv + gy, gx, gy), KA[ck]) + dot(textureGrad(craftB, cuv + gy, gx, gy), KB[ck])) - craftH;
  #else
    craftD = vec2(dFdx(craftH), dFdy(craftH));
  #endif
  craftD *= KM[ck].y;
  // Paint wears off where a shape bends sharply.
  float bend = length(fwidth(normalize(vNormal))) / max(1e-5, length(fwidth(vViewPosition)));
  craftWear = smoothstep(14., 46., bend) * smoothstep(.38, .62, tA.a + tB.a * .3) * smoothstep(9., 3., length(vViewPosition));
  diffuseColor.rgb *= 1. + (craftH - .5) * KM[ck].x * 2.;
  diffuseColor.rgb *= .93 + .14 * tA.a;
  #ifdef SEAM
    // A soft doll: one seam down the middle, pulled in a little, with thick thread across it.
    { float sx = abs(vRest.x), sy = fract(vRest.y * 26.), fx = fwidth(vRest.x) + 1e-5; diffuseColor.rgb *= 1. - .4 * smoothstep(.012, .0, sx); float thread = smoothstep(.0225 + fx, .0225 - fx, sx) * smoothstep(.2, .3, sy) * smoothstep(.62, .52, sy); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .87, .74), thread * smoothstep(7., 3., length(vViewPosition))); }
  #endif
  if (ck == 4) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .25, .13) * (.6 + .8 * tA.g), craftWear * .75);
  if (ck == 5) diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.9, .84, .78), diffuseColor.rgb * vec3(1.06, 1.03, 1.), tA.g) * (1. + craftWear * .25);
  if (ck == 6) diffuseColor.rgb *= 1. + craftWear * .5;
  if (ck == 0 || ck == 7 || ck == 12) diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(1.), diffuseColor.rgb * 1.35 + .04), craftWear * .5);
  if (ck == 2) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .6, .4), craftWear * .6);
  if (ck == 9) {
    // A few large plates, one per room, with a deep round seam and a row of fat rivets on both sides of it.
    vec2 hp = (cX ? vRest.zy : cY ? vRest.xz : vRest.xy) + 1.5, hq = abs(fract(hp / 3. + .5) - .5) * 3.; if (!cY) hq.y = 9.; float fw = max(length(fwidth(hp)), 1e-5), near = min(hq.x, hq.y), along = hq.x < hq.y ? hp.y : hp.x;
    float seam = 1. - smoothstep(.012, .03 + fw, near); float rivet = smoothstep(.03 + fw, .03 - fw, length(vec2(near - .13, (fract(along / .3) - .5) * .3))) * smoothstep(34., 14., length(vViewPosition));
    diffuseColor.rgb *= (1. - .5 * seam) * (1. + rivet * .2) * (1. - .16 * smoothstep(.05, .03, abs(length(vec2(near - .13, (fract(along / .3) - .5) * .3)) - .04)) * step(near, .3) * smoothstep(20., 8., length(vViewPosition)));
    diffuseColor.rgb *= 1. - .1 * smoothstep(.55, .8, tA.a) - .1 * tB.a * .6;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .57, .6), craftWear * .6);
    craftD += vec2(dFdx(rivet), dFdy(rivet)) * .012 - vec2(dFdx(seam), dFdy(seam)) * .012;
  }
#endif
`;
const NORMAL = `
#ifdef CRAFT
{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * (gl_FrontFacing ? 1. : -1.); normal = normalize(abs(det) * normal - sign(det) * (craftD.x * r1 + craftD.y * r2)); }
#endif
`;
const LIGHT = `
float lampDark = 1.;
#ifdef STANDARD
// Soft spots from a glass ball that turns. They bend over walls, furniture and people by themselves.
for (int i = 0; i < 4; i++) {
  vec4 D = lampBalls[i]; if (D.w <= 0.) break; vec3 b = vShip - D.xyz; if (max(abs(b.x), abs(b.z)) > 1.56) continue;
  float far = length(b), up = acos(clamp(b.y / far, -1., 1.)), row = up / .36, ri = floor(row), mid = (ri + .5) * .36, cnt = max(3., floor(sin(mid) * 15.)), az = (atan(b.z, b.x) + lampTime * (mod(ri, 2.) < .5 ? .2 : .26)) / 6.2832 * cnt + ri * .37, id = mod(floor(az), cnt) + ri * 2.;
  vec2 f = vec2((fract(az) - .5) * 6.2832 / cnt * sin(up), (fract(row) - .5) * .36); float s = smoothstep(.115, .02, length(f)) * smoothstep(.05, .5, far) * (.7 + .3 * max(0., dot(normalize(vShipN), -b / far)));
  float h = mod(id, 5.); vec3 tint = h < 1. ? vec3(1., .3, .62) : h < 2. ? vec3(1., .78, .32) : h < 3. ? vec3(.25, .75, 1.) : h < 4. ? vec3(.42, 1., .6) : vec3(.72, .42, 1.);
  reflectedLight.directDiffuse += tint * s * (diffuseColor.rgb * 1.5 + .16);
}
#endif
{
  vec3 sn = normalize(vShipN) * (gl_FrontFacing ? 1. : -1.), sp = vShip + sn * .14; vec2 lu = (sp.xz - lampBox.xy) * lampBox.zw;
  vec4 lw = texture2D(lampWay, lu); bool there = lu.x > 0. && lu.y > 0. && lu.x < 1. && lu.y < 1.;
  float inn = there ? smoothstep(.3, .7, lw.a) * smoothstep(-.12, -.02, sp.y) * (1. - smoothstep(4.6, 5.2, sp.y)) : 0.;
  if (inn > .001) {
    vec4 lm = texture2D(lampMap, lu); vec2 to = (lw.xy - .5) * 8.;
    vec3 L = normalize(vec3(to.x, 2.35 - min(vShip.y, 2.), to.y));
    float low = exp(-max(0., vShip.y) * 4.), high = exp(-max(0., 2.7 - vShip.y) * 4.) * step(vShip.y, 2.75), side = 1. - abs(sn.y);
    float shut = mix(.2, 1., smoothstep(.25, .9, lw.b)) * (1. - side * (.55 * low + .5 * high));
    vec2 foot = texture2D(lampFoot, lu).rg, moves = texture2D(lampMove, lu).rg; float floorly = exp(-max(0., vShip.y) * 6.), flatly = max(0., sn.y);
    float under = max(foot.r, moves.r) * floorly * (.35 + .65 * flatly), behind = max(foot.g, moves.g) * floorly * flatly;
    lampDark = mix(1., (1. - .78 * under) * (1. - .5 * behind), inn); shut *= 1. - .3 * under;
    #ifdef STANDARD
      irradiance *= mix(1., .3 * shut, inn); radiance *= mix(1., .5 * mix(.4, 1., shut), inn);
      // Right under a lamp the light bends off, or felt would burn out to one flat colour.
      vec3 lit = lm.rgb; float strong = max(lit.r, max(lit.g, lit.b)); lit *= lampDim / (1. + max(0., strong - .7) * .75);
      IncidentLight lampLight; lampLight.color = lit * 3.4 * inn * mix(.35, 1., shut); lampLight.direction = normalize((viewMatrix * vec4((vec4(L, 0.) * lampAt).xyz, 0.)).xyz); lampLight.visible = true;
      RE_Direct(lampLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      irradiance += (lit * (.62 + .3 * max(0., -sn.y) + .15 * sn.y) + lampCall * 1.4) * inn * shut;
    #else
      irradiance *= mix(1., .4 * shut, inn); irradiance += lm.rgb * lampDim * 2.2 * inn * shut;
    #endif
  }
  irradiance *= lampDark; reflectedLight.directDiffuse *= lampDark; reflectedLight.directSpecular *= lampDark;\n  #ifdef STANDARD\n    radiance *= lampDark;\n  #endif
  #ifdef CRAFT
    if (ck == 1 || ck == 3 || ck == 11) { float rim = 1. - saturate(dot(normal, geometryViewDir)); reflectedLight.indirectDiffuse += diffuseColor.rgb * irradiance * rim * rim * .16; }
  #endif
}
`;
/** Lets the lamps of a ship shine on a material. `craft`: its shape says for every point what it is made of. */
export function dress<M extends THREE.Material>(m: M, craft = false, seam = false): M {
  if (software || m.userData.dressed || !((m as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial)) return m;
  m.userData.dressed = true;
  const defines = `${craft ? "#define CRAFT\n" : ""}${seam ? "#define SEAM\n" : ""}${lite ? "" : "#define FINE\n"}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { lampMap: LAMPS.map, lampWay: LAMPS.way, lampAt: LAMPS.at, lampBox: LAMPS.box, lampCall: LAMPS.call, lampDim: LAMPS.dim, lampFoot: LAMPS.foot, lampMove: LAMPS.move, lampNear: LAMPS.near, lampBalls: LAMPS.balls, lampTime: LAMPS.time, lampWipe: LAMPS.wipe, craftA: A, craftB: B });
    s.vertexShader = `${defines}varying vec3 vShip, vShipN; uniform mat4 lampAt;\n#ifdef CRAFT\nattribute vec4 craft; varying vec3 vRest; flat varying float vKind;\n#endif\n${s.vertexShader}`
      .replace("#include <project_vertex>", `#include <project_vertex>
        { vec4 w = vec4(transformed, 1.); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          w = instanceMatrix * w; wn = mat3(instanceMatrix) * wn;
        #endif
        vShip = (lampAt * modelMatrix * w).xyz; vShipN = mat3(lampAt) * mat3(modelMatrix) * wn; }
        #ifdef CRAFT
          vRest = craft.xyz; vKind = craft.w;
        #endif`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `${defines}#include <common>${PARS}`).replace("#include <color_fragment>", `#include <color_fragment>${COLOR}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n#ifdef CRAFT\nroughnessFactor = clamp(KM[ck].z * (.82 + .36 * tA.a) + craftWear * .12, .05, 1.);\n#endif`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\n#ifdef CRAFT\nmetalnessFactor = KM[ck].w + (ck == 9 ? craftWear * .5 : 0.);\n#endif`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>${NORMAL}`).replace("#include <lights_fragment_maps>", `#include <lights_fragment_maps>${LIGHT}`);
  };
  m.customProgramCacheKey = () => `dressed${craft}${lite}${seam}`;
  return m;
}
/** Draws something without the lamps of the ship, such as a little picture for a button. */
export function plainly(draw: () => void): void { const b = LAMPS.box.value, x = b.x; b.x = 1e6; draw(); b.x = x; }
/** The same for everything in a model that somebody else made. */
export function dressAll(o: THREE.Object3D): void { o.traverse((q) => { const m = (q as THREE.Mesh).material; if (m) for (const k of Array.isArray(m) ? m : [m]) dress(k); }); }

/** Somebody who walks here is a doll of felt. Glass and metal stay what they are. */
export function felted(o: THREE.Object3D): void {
  if (software) return dressAll(o);
  o.traverse((q) => {
    const w = q as THREE.Mesh, m = w.material as THREE.MeshStandardMaterial | undefined;
    if (!w.isMesh || !m || Array.isArray(m)) return;
    if (!m.isMeshStandardMaterial || m.transparent || m.metalness > 0.3 || m.roughness < 0.3 || m.emissiveIntensity > 0.95 && m.emissive.getHex() || m.userData.dressed) { dress(m); return; }
    const g = w.geometry, P = g.attributes.position, N = g.attributes.normal;
    if (!g.attributes.craft) {
      const a = new Float32Array(P.count * 4);
      for (let i = 0; i < P.count; i++) { const x = Math.abs(N.getX(i)), y = Math.abs(N.getY(i)), z = Math.abs(N.getZ(i)); a.set([P.getX(i), P.getY(i), P.getZ(i), FAB.felt + (x > y && x > z ? 0 : y > z ? SIDEWAYS : SIDEWAYS * 2)], i * 4); }
      g.setAttribute("craft", new THREE.BufferAttribute(a, 4));
    }
    dress(m, true, (w as THREE.SkinnedMesh).isSkinnedMesh && /Body/.test(w.name));
  });
}

// ---------------------------------------------------------------- the lamps

/** A lamp, in metres on the ship. `reach` is how far away half of it is left. */
export interface Lamp { x: number; z: number; color: THREE.ColorRepresentation; power: number; reach: number }
const STEP = 0.1, MARGIN = 0.8;
/** Works out how the lamps light up a whole ship. The light goes from room to room, but not through walls. */
export class LightMap {
  private light: THREE.DataTexture | null = null;
  private way: THREE.DataTexture | null = null;
  /** Where the light comes from at this place: the way to the lamps, in metres. */
  private to: Float32Array = new Float32Array(0); private wide = 0;
  toward = (x: number, z: number, out: THREE.Vector2): THREE.Vector2 => { const b = LAMPS.box.value, i = Math.floor((x - b.x) / STEP), j = Math.floor((z - b.y) / STEP), q = (j * this.wide + i) * 2; return i < 0 || i >= this.wide || j < 0 || q + 1 >= this.to.length ? out.set(0, 0) : out.set(this.to[q], this.to[q + 1]); };
  build(rooms: readonly { x: number; y: number }[], C: number, lamps: readonly Lamp[]): void {
    if (software || !rooms.length) return;
    const at = new Set(rooms.map((r) => (r.x + 50) * 100 + r.y + 50)), has = (x: number, z: number) => at.has((Math.round(x / C) + 50) * 100 + Math.round(z / C) + 50);
    const x0 = (Math.min(...rooms.map((r) => r.x)) - 0.5) * C - MARGIN, z0 = (Math.min(...rooms.map((r) => r.y)) - 0.5) * C - MARGIN, W = Math.ceil(((Math.max(...rooms.map((r) => r.x)) + 0.5) * C + MARGIN - x0) / STEP), D = Math.ceil(((Math.max(...rooms.map((r) => r.y)) + 0.5) * C + MARGIN - z0) / STEP), n = W * D;
    const rgb = new Float32Array(n * 3), to = new Float32Array(n * 2), inn = new Float32Array(n), cols = lamps.map((l) => new THREE.Color(l.color));
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) * STEP, z = z0 + (j + 0.5) * STEP, q = j * W + i;
      if (!has(x, z)) continue;
      inn[q] = 1;
      let sum = 0;
      lamps.forEach((l, k) => {
        const dx = l.x - x, dz = l.z - z, d = Math.hypot(dx, dz), far = d / l.reach;
        if (far > 4.5) return;
        for (let s = 0.35; s < d; s += 0.35) if (!has(x + (dx / d) * s, z + (dz / d) * s)) return;
        const p = (l.power / (1 + far * far)) * (1 - Math.max(0, far - 3.5)), c = cols[k];
        rgb[q * 3] += c.r * p; rgb[q * 3 + 1] += c.g * p; rgb[q * 3 + 2] += c.b * p;
        const w = p * p; to[q * 2] += dx * w; to[q * 2 + 1] += dz * w; sum += w;
      });
      if (sum) { to[q * 2] /= sum; to[q * 2 + 1] /= sum; }
    }
    const open = blur(blur(inn, W, D, 1, 3), W, D, 1, 4), soft = blur(inn, W, D, 1, 1);
    // Light and directions run on a little outside the walls, so nothing goes dark at the edge.
    for (const [a, c] of [[rgb, 3], [to, 2]] as const) spread(a, inn, W, D, c);
    const L = blur(rgb, W, D, 3, 2), T = blur(to, W, D, 2, 2), half = new Uint16Array(n * 4), byte = new Uint8Array(n * 4), F = THREE.DataUtils.toHalfFloat, b8 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
    for (let q = 0; q < n; q++) {
      half[q * 4] = F(L[q * 3]); half[q * 4 + 1] = F(L[q * 3 + 1]); half[q * 4 + 2] = F(L[q * 3 + 2]); half[q * 4 + 3] = F(0);
      byte[q * 4] = b8(T[q * 2] / 8 + 0.5); byte[q * 4 + 1] = b8(T[q * 2 + 1] / 8 + 0.5); byte[q * 4 + 2] = b8(open[q]); byte[q * 4 + 3] = b8(soft[q]);
    }
    this.to = T; this.wide = W;
    this.light?.dispose(); this.way?.dispose();
    const tex = (d: Uint16Array | Uint8Array, type: THREE.TextureDataType) => { const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, W, D, THREE.RGBAFormat, type); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    LAMPS.map.value = this.light = tex(half, THREE.HalfFloatType); LAMPS.way.value = this.way = tex(byte, THREE.UnsignedByteType);
    LAMPS.box.value.set(x0, z0, 1 / (W * STEP), 1 / (D * STEP));
  }
}
function blur(a: Float32Array, W: number, D: number, c: number, r: number): Float32Array {
  const pass = (from: Float32Array, step: number, len: number, lines: number, next: number) => {
    const out = new Float32Array(from.length), k = 1 / (2 * r + 1);
    for (let l = 0; l < lines; l++) for (let ch = 0; ch < c; ch++) {
      const o = l * next * c + ch, at = (i: number) => from[o + Math.max(0, Math.min(len - 1, i)) * step * c];
      let s = 0;
      for (let i = -r; i <= r; i++) s += at(i);
      for (let i = 0; i < len; i++) { out[o + i * step * c] = s * k; s += at(i + r + 1) - at(i - r); }
    }
    return out;
  };
  return pass(pass(a, 1, W, D, W), W, D, W, 1);
}
function spread(a: Float32Array, inn: Float32Array, W: number, D: number, c: number): void {
  let has = Uint8Array.from(inn);
  for (let n = 0; n < 5; n++) {
    const next = has.slice();
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
      const q = j * W + i;
      if (has[q]) continue;
      let k = 0;
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const p = i + x, o = j + y, w = o * W + p;
        if (p < 0 || o < 0 || p >= W || o >= D || !has[w]) continue;
        for (let ch = 0; ch < c; ch++) a[q * c + ch] = k ? Math.max(a[q * c + ch], a[w * c + ch]) : a[w * c + ch];
        k++;
      }
      if (k) next[q] = 1;
    }
    has = next;
  }
}
