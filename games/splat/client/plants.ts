import * as THREE from "three";
import { software, solid, type Solid as Lit } from "../../../core/client/device.ts";
import { dice } from "../../../core/client/nature.ts";
import { WORLD, WORLD_AT, noiseUniform, patch } from "../../../core/client/shade.ts";
import { surface } from "../../../core/client/surface.ts";
import type { Solid } from "../solids.ts";

// Trees with real bark and branches of needles, and hedges full of leaves. The needles and leaves are small pictures with holes in them.

// ---------------------------------------------------------------- materials

/** Long plates of bark with deep, crooked grooves between them, and moss on the side without sun. Along is `uv.x`, up is `uv.y`, in metres. Once around is 2.55, so that it closes. */
export function bark(): Lit {
  return patch(surface("plaster", { color: "#ffffff", vertexColors: true, second: "#e8e0d8", wear: 0.2, relief: 0.2, rough: 0.95 }), {
    key: "bark", uniforms: { noise: noiseUniform }, head: `varying vec2 vBark; float barkH;`, vertex: "vBark = uv;",
    color: `vec2 b = vBark; vec4 bend_ = texture2D(noise, b * vec2(.39216, .1)), fine_ = texture2D(noise, b * vec2(2.7451, .22)), n_ = texture2D(noise, vAt.xz * .33 + vAt.y * .17);
      float x_ = b.x + (bend_.r - .5) * .24 + (bend_.g - .5) * .05, wide_ = .15, id_ = mod(floor(x_ / wide_), 17.), fx_ = (fract(x_ / wide_) - .5) * 2., r1_ = fract(sin(id_ * 91.7) * 437.5), long_ = .7 + r1_ * .9, y_ = b.y / long_ + r1_ * 7., iy_ = floor(y_), fy_ = (y_ - iy_ - .5) * 2., tone_ = fract(sin(id_ * 17.3 + iy_ * 53.1) * 231.7);
      float side_ = 1. - abs(fx_) + (fine_.g - .5) * .35, end_ = (1. - abs(fy_)) * long_ * 3.2 + (fine_.r - .5) * .6 - abs(fx_) * .3, plate_ = smoothstep(.06, .36, min(side_, end_)); barkH = plate_ * .022 + fine_.g * .006;
      diffuseColor.rgb *= mix(vec3(.3, .27, .28), vec3(.86 + .3 * tone_), plate_) * (.84 + .34 * fine_.g);
      float moss_ = smoothstep(.5, .72, dot(normalize(vUp), vec3(.55, .1, .62)) * .55 + n_.r * .55 + smoothstep(2.4, 0., b.y) * .22 - .05); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .33, .08) * (.7 + .7 * fine_.b), moss_ * .85); barkH += moss_ * .008;`,
    normal: `vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec3 g = sign(det) * (dFdx(barkH) * a + dFdy(barkH) * b); normal = normalize(max(abs(det), 1e-9) * normal - g);`,
  });
}
function picture(w: number, h: number, draw: (g: CanvasRenderingContext2D, rnd: () => number) => void, seed: number): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!; draw(g, dice(seed));
  // The colour also goes where nothing is drawn, so that no dark line comes around the edge.
  const under = document.createElement("canvas"); under.width = w; under.height = h; const u = under.getContext("2d")!; u.filter = "blur(6px)"; for (let i = 0; i < 6; i++) u.drawImage(c, 0, 0); u.filter = "none"; u.drawImage(c, 0, 0);
  const a = g.getImageData(0, 0, w, h).data, d = u.getImageData(0, 0, w, h); const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4; for (let k = 0; k < 3; k++) data[o + k] = d.data[i + 3] ? d.data[i + k] : 90; data[o + 3] = a[i + 3]; }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat) as unknown as THREE.CanvasTexture; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** A spray of needles that points up in the picture: a dark twig in the middle, and light tips. */
const needles = () => picture(256, 256, (g, rnd) => {
  g.lineCap = "round"; const twig = (x0: number, y0: number, x1: number, y1: number, l: number) => {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 3.4), a = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, len = l * (0.65 + rnd() * 0.5) * (1 - t * 0.55), b = a + s * (0.95 - t * 0.55 + (rnd() - 0.5) * 0.3), ex = x + Math.cos(b) * len, ey = y + Math.sin(b) * len, q = g.createLinearGradient(x, y, ex, ey), v = 0.82 + rnd() * 0.36; q.addColorStop(0, `rgb(${70 * v},${74 * v},${66 * v})`); q.addColorStop(1, `rgb(${225 * v},${232 * v},${190 * v})`); g.strokeStyle = q; g.lineWidth = 3.6; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke(); }
    g.strokeStyle = "#4a3a30"; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  };
  for (const [t, s, l] of [[0.12, -1, 84], [0.16, 1, 88], [0.34, -1, 76], [0.4, 1, 72], [0.58, -1, 54], [0.62, 1, 50]] as const) { const y = 250 - t * 226; twig(128, y, 128 + s * l, y - l * 0.62, 24); }
  twig(128, 254, 128, 22, 30);
}, 5);
/** A bunch of small leaves. */
const leaves = () => picture(256, 256, (g, rnd) => {
  for (let i = 0; i < 74; i++) { const a = rnd() * 6.283, r = Math.sqrt(1 - i / 78) * 98 * (0.55 + rnd() * 0.45), x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, v = 95 + (i / 74) * 105 + rnd() * 40, b = a + (rnd() - 0.5) * 1.6, l = 21 + rnd() * 9; g.save(); g.translate(x, y); g.rotate(b); g.fillStyle = `rgb(${v},${v},${v * 0.86})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.1, -l * 0.72, l, 0); g.quadraticCurveTo(-l * 0.1, l * 0.72, -l, 0); g.fill(); g.strokeStyle = `rgba(255,255,230,.35)`; g.lineWidth = 2; g.beginPath(); g.moveTo(-l * 0.8, 0); g.lineTo(l * 0.8, 0); g.stroke(); g.restore(); }
}, 9);
/** A material for pictures with holes: far away the holes stay, and what is behind the sun shines through. */
function holes(map: THREE.Texture, key: string): Lit {
  const m = solid({ map, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, alphaTest: 0.36 });
  return patch(m, { key, uniforms: { noise: noiseUniform }, head: WORLD, vertex: WORLD_AT, color: "vec2 sz_ = vec2(textureSize(map, 0)), dx_ = dFdx(vMapUv) * sz_, dy_ = dFdy(vMapUv) * sz_; diffuseColor.a *= 1. + max(0., .5 * log2(max(dot(dx_, dx_), dot(dy_, dy_)))) * .3;",
    // A leaf takes its light from the shape of the whole tree, from whichever side you see it.
    normal: "normal = normalize(mat3(viewMatrix) * vUp);", light: "totalEmissiveRadiance += diffuseColor.rgb * .07;" });
}
let leafy: Lit | null = null, spiky: Lit | null = null;
export const leafStuff = (): Lit => (leafy ??= holes(leaves(), "hedge-leaves"));

// ---------------------------------------------------------------- shapes

const cache = new Map<string, THREE.BufferGeometry>();
/** A trunk that stands on roots, gets thinner, leans a little and has stubs of broken branches. `r` is how thick it is at the height of your chest. */
export function trunkShape(r: number, high: number, seed: number): THREE.BufferGeometry {
  const key = [r, high, seed].join(); let g = cache.get(key); if (g) return g;
  const rnd = dice(seed * 7 + 3), at: number[] = [], uv: number[] = [], index: number[] = [], A = software ? 9 : 20, roots = 5 + (seed % 2), turn = rnd() * 6, bx = (rnd() - 0.5) * 0.3, bz = (rnd() - 0.5) * 0.3;
  const ys = [-0.05, 0.05, 0.14, 0.26, 0.42, 0.65, 1, 1.5, 2.1, 2.8, 3.6, 4.5, high * 0.8, high];
  ys.forEach((y, j) => { const u = Math.max(0, y) / high, lean = u * u; for (let i = 0; i <= A; i++) { const a = (i / A) * Math.PI * 2, foot = Math.exp(-Math.max(0, y) * 4.2), lobe = Math.max(0, Math.cos(a * roots + turn + Math.sin(a * 2) * 0.5)) ** 1.6, R = r * (1 - 0.42 * u) * (1 + 0.035 * Math.sin(a * 3 + y * 1.3 + seed) + 0.025 * Math.sin(a * 5 - y * 2.1)) + foot * (0.05 + 0.34 * lobe) * r; at.push(Math.cos(a) * R + bx * lean, y, Math.sin(a) * R + bz * lean); uv.push((i / A) * 2.55, y); if (i < A && j + 1 < ys.length) { const k = j * (A + 1) + i; index.push(k, k + A + 1, k + 1, k + 1, k + A + 1, k + A + 2); } } });
  // Broken branches.
  if (!software) for (let q = 0; q < 5; q++) {
    const y = 1.75 + q * 0.62 + rnd() * 0.3, a = rnd() * 6.283, l = 0.16 + rnd() * 0.3, up = 0.25 + rnd() * 0.3, w = 0.045 + rnd() * 0.025, u = y / high, R = r * (1 - 0.42 * u) * 0.92, c = Math.cos(a), s = Math.sin(a), k = at.length / 3, S = 6;
    for (const [d, t] of [[0, 1.5], [0.25, 1], [1, 0.72], [1.02, 0]]) for (let i = 0; i <= S; i++) { const e = (i / S) * 6.283, side = Math.cos(e) * w * t, v = Math.sin(e) * w * t; at.push(c * (R + d * l) - s * side + bx * u * u, y + d * l * up + v + (d >= 1 ? (i % 3) * 0.018 : 0), s * (R + d * l) + c * side + bz * u * u); uv.push(e * w + q * 0.31, d * l + y); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < S; i++) { const n = k + j * (S + 1) + i; index.push(n, n + 1, n + S + 1, n + 1, n + S + 2, n + S + 1); }
  }
  g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  const n = g.getAttribute("normal"); for (let j = 0; j < ys.length; j++) { const p = j * (A + 1), q = p + A, x = n.getX(p) + n.getX(q), y = n.getY(p) + n.getY(q), z = n.getZ(p) + n.getZ(q), l = Math.hypot(x, y, z); n.setXYZ(p, x / l, y / l, z / l); n.setXYZ(q, x / l, y / l, z / l); }
  cache.set(key, g); return g;
}

/** A round pole without bark: straight up, with a slanted edge on top. */
export function logShape(r: number, high: number, sides: number): THREE.BufferGeometry {
  const key = ["log", r, high, sides].join(); let g = cache.get(key); if (g) return g;
  const at: number[] = [], up: number[] = [], uv: number[] = [], index: number[] = [];
  for (const [y, q, ny, nr] of [[0, r, 0, 1], [high - 0.05, r, 0, 1], [high - 0.05, r, 0.7, 0.7], [high, r - 0.05, 0.7, 0.7]]) for (let i = 0; i <= sides; i++) { const a = (i / sides) * 6.2832, c = Math.cos(a), s = Math.sin(a); at.push(c * q, y, s * q); up.push(c * nr, ny, s * nr); uv.push(a * r, y); }
  for (const j of [0, 2]) for (let i = 0; i < sides; i++) { const k = j * (sides + 1) + i; index.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2); }
  const k = at.length / 3; for (let i = 0; i <= sides; i++) { const a = (i / sides) * 6.2832; at.push(Math.cos(a) * (r - 0.05), high, Math.sin(a) * (r - 0.05)); up.push(0, 1, 0); uv.push(Math.cos(a) * 0.02, 0); } for (let i = 1; i + 1 < sides; i++) index.push(k, k + i + 1, k + i);
  g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); cache.set(key, g); return g;
}
/** Wood that is not cut into planks: the grain goes up, with long dry cracks and here and there a knot.
 * `vPole` is one whole number per pole. Some cards make 6.9999 of 7 halfway a face, and without the extra half that gives specks. */
export function log(): Lit {
  return patch(surface("plaster", { color: "#ffffff", vertexColors: true, second: "#e6dccf", wear: 0.2, relief: 0.15, rough: 0.8 }), {
    key: "log", uniforms: { noise: noiseUniform }, head: `varying vec2 vLog; varying float vPole; float logH;`, vertex: "vLog = uv; vec4 pl_ = modelMatrix * vec4(transformed, 1.); vPole = floor(pl_.x * 1.7) + floor(pl_.z * 1.9) * 7.;",
    color: `vec2 b = vLog + fract(sin(floor(vPole + .5) * 12.9) * 43.7) * 9.; vec4 a_ = texture2D(noise, b * vec2(.7, .09)), g_ = texture2D(noise, b * vec2(3.4, .13));
      vec2 kc = vec2(.5, 1.3), ki = floor(b / kc), kf = (fract(b / kc) - .5) * kc - (vec2(fract(sin(ki.x * 7.1 + ki.y * 3.3) * 91.), fract(sin(ki.x * 3.7 + ki.y * 9.1) * 57.)) - .5) * vec2(.25, .8); float kd = length(kf * vec2(1., .62)), knot = smoothstep(.055, .03, kd) * step(.55, fract(sin(ki.x * 5.3 + ki.y * 1.9) * 77.));
      float line = smoothstep(.07, .0, abs(a_.g - .5 + (g_.r - .5) * .06)) * smoothstep(.5, .66, a_.r), grain = g_.g; float ring_ = .5 + .5 * sin(kd * 150.);
      diffuseColor.rgb *= (.8 + .36 * grain) * (.88 + .22 * a_.r); diffuseColor.rgb *= 1. - .62 * line; diffuseColor.rgb *= mix(vec3(1.), vec3(.52, .44, .4) * (.8 + .35 * ring_), knot); diffuseColor.rgb *= .8 + .2 * smoothstep(0., .5, vLog.y); logH = grain * .005 - line * .02 - knot * .004;`,
    normal: `vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec3 g = sign(det) * (dFdx(logH) * a + dFdy(logH) * b); normal = normalize(max(abs(det), 1e-9) * normal - g);`,
  });
}

export interface PineSpot { x: number; z: number; size: number; turn: number; /** How high the lowest branches are, in metres before `size`. */ y?: number }
/** The branches of a pine: rings of sprays that hang down at the end. It starts at y = 0 and is about 6 metres high. */
function crown(seed: number, fine: number): THREE.BufferGeometry {
  const rnd = dice(seed * 11 + 2), at: number[] = [], up: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [], RINGS = Math.round(13 * fine + 2), high = 6;
  // One spray: a strip of three pieces that bends down, folded a little along the middle.
  const spray = (x: number, y: number, z: number, a: number, l: number, w: number, tilt: number, roll: number, shade: number) => {
    const c = Math.cos(a), s = Math.sin(a), k = at.length / 3, cr = Math.cos(roll), sr = Math.sin(roll);
    for (let i = 0; i < 3; i++) for (const e of [-1, 1]) { const t = i / 2, d = l * t, h = tilt * d - 0.36 * d * d / l - 0.04 * w, o = e * w * 0.5; at.push(x + c * d - s * o * cr, y + h + o * sr, z + s * d + c * o * cr); const nx = c * (0.35 + t * 0.4) - s * e * 0.3, nz = s * (0.35 + t * 0.4) + c * e * 0.3, L = Math.hypot(nx, 0.85, nz); up.push(nx / L, 0.85 / L, nz / L); uv.push(0.5 + e * 0.5, t); const b = shade * (0.5 + 0.62 * t); col.push(b, b, b); }
    for (let i = 0; i < 2; i++) { const n = k + i * 2; index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); }
  };
  for (let j = 0; j < RINGS; j++) {
    const u = j / (RINGS - 1), y = high * 0.93 * u ** 0.92, R = 1.72 * (1 - u) ** 0.86 + 0.16, n = Math.max(4, Math.round((5 + 9 * (1 - u)) * (0.6 + 0.4 * fine))), off = rnd() * 6;
    for (let i = 0; i < n; i++) { const a = off + ((i + rnd() * 0.6) / n) * 6.283, l = R * (0.78 + rnd() * 0.36), r0 = l > 0.9 ? l * 0.26 : 0, tilt = 0.12 - 0.34 * (1 - u) + rnd() * 0.12, tone = 0.82 + rnd() * 0.36; spray(Math.cos(a) * r0, y + r0 * tilt + rnd() * 0.12, Math.sin(a) * r0, a, l - r0, Math.min(1.05, l * 0.78), tilt, (rnd() - 0.5) * 0.7, tone);
      // Smaller ones on both sides of the big ones, so that it gets full.
      if (l > 0.8 && fine > 0.5) for (const s of [-1, 1]) spray(Math.cos(a) * l * 0.42, y + l * 0.42 * tilt - 0.05, Math.sin(a) * l * 0.42, a + s * (0.62 + rnd() * 0.3), l * 0.5, l * 0.42, tilt - 0.1, s * 0.4, tone * 0.9); }
  }
  // The tip.
  for (let i = 0; i < 3; i++) spray(0, high * 0.9, 0, i * 2.1, 0.32, 0.4, 2.4, 0, 1.1);
  // A dark heart, so that you do not look through it.
  const k = at.length / 3, S = 8; for (let j = 0; j < 5; j++) for (let i = 0; i <= S; i++) { const t = j / 4, a = (i / S) * 6.283, r = (j ? 0.4 : 0.05) * (1 - t) ** 0.8 * (i % 2 ? 1 : 0.7), y = 0.5 + t * (high * 0.9 - 0.4) - (i % 2 ? 0.15 : 0); at.push(Math.cos(a) * r, y, Math.sin(a) * r); up.push(Math.cos(a), 0.2, Math.sin(a)); uv.push(0.5, 0.05); col.push(1.9, 1.9, 1.7); if (i < S && j < 4) { const q = k + j * (S + 1) + i; index.push(q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2); } }
  const g = new THREE.BufferGeometry(); for (const [name, a, n] of [["position", at, 3], ["normal", up, 3], ["uv", uv, 2], ["color", col, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  // Every second pair of triangles comes first, so that the first half of them is a thinner tree of the same shape.
  const pairs = Array.from({ length: index.length / 6 }, (_, i) => index.slice(i * 6, i * 6 + 6)); g.setIndex([...pairs.filter((_, i) => i % 2 === 0), ...pairs.filter((_, i) => i % 2)].flat()); return g;
}
/** Branches for many pines, in two shapes. */
export function pines(spots: readonly PineSpot[], dark: string, light: string, fine = 1, shadows = true): THREE.Group {
  const group = new THREE.Group(), d = new THREE.Object3D(), a = new THREE.Color(dark), b = new THREE.Color(light), c = new THREE.Color(); spiky ??= holes(needles(), "pine-needles");
  for (let k = 0; k < 2; k++) {
    const mine = spots.filter((_, i) => i % 2 === k); if (!mine.length) continue;
    const g = crown(k + 1, fine), o = new THREE.InstancedMesh(g, spiky, mine.length); o.castShadow = shadows; o.receiveShadow = true;
    // Half of the needles make the same shadow.
    const half = Math.floor(g.index!.count / 12) * 6; o.onBeforeShadow = () => g.setDrawRange(0, half); o.onAfterShadow = () => g.setDrawRange(0, Infinity);
    mine.forEach((s, i) => { d.position.set(s.x, (s.y ?? 0) * s.size, s.z); d.rotation.set(0, s.turn, 0); d.scale.set(s.size, s.size * (0.92 + ((i * 7) % 5) * 0.05), s.size); d.updateMatrix(); o.setMatrixAt(i, d.matrix); o.setColorAt(i, c.copy(a).lerp(b, 0.42 + (((i * 13) % 9) / 9) * 0.3)); });
    o.userData.free = () => { g.dispose(); o.dispose(); }; group.add(o);
  }
  return group;
}
/** A hedge: a round, lumpy body, and leaves all over it. Two shapes, both around the middle of the solid with the foot at y = 0. */
export function hedgeShapes(s: Solid, seed: number, dark: string, light: string, fine: number): [THREE.BufferGeometry, THREE.BufferGeometry | null] {
  const rnd = dice(seed * 5 + 1), w = s.w, h = s.z1, d = s.d, R = Math.min(0.42, w / 2.6, d / 2.6), nx = software ? 1 : Math.max(3, Math.round(w / 0.3)), ny = software ? 1 : Math.round(h / 0.28), nz = software ? 1 : Math.max(3, Math.round(d / 0.3)), body = new THREE.BoxGeometry(w - 0.16, h - 0.08, d - 0.16, nx, ny, nz), p = body.getAttribute("position"), v = new THREE.Vector3(), q = new THREE.Vector3(), nn = new THREE.Vector3();
  // Round corners, and it is wider at the foot than on top.
  const round = (o: THREE.Vector3, n: THREE.Vector3) => { const X = (w - 0.16) / 2, Y = (h - 0.08) / 2, Z = (d - 0.16) / 2; q.set(THREE.MathUtils.clamp(o.x, -X + R, X - R), Math.min(o.y, Y - R), THREE.MathUtils.clamp(o.z, -Z + R, Z - R)); n.copy(o).sub(q); if (o.y < Y - R) n.y = 0; if (n.lengthSq() < 1e-6) n.set(0, 1, 0); n.normalize(); o.copy(q).addScaledVector(n, R); };
  if (!software) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); round(v, nn); const l = 0.035 * (Math.sin(v.x * 5 + seed) + Math.sin(v.z * 5.7 + v.y * 4) + Math.sin(v.y * 6.3 + v.x * 3)); v.addScaledVector(nn, l - 0.05); p.setXYZ(i, v.x, v.y, v.z); }
  body.translate(0, h / 2, 0); body.computeVertexNormals(); if (software) return [body, null];
  const at: number[] = [], up: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [], A = new THREE.Color(dark), B = new THREE.Color(light), c = new THREE.Color(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), out = new THREE.Vector3(), sides: [number, number][] = [[w * h, 0], [w * h, 1], [d * h, 2], [d * h, 3], [w * d, 4]], all = sides.reduce((a, b) => a + b[0], 0), many = Math.round(all * 19 * fine);
  for (let i = 0; i < many; i++) {
    let k = rnd() * all, side = 0; for (const [area, n] of sides) { side = n; if ((k -= area) < 0) break; }
    const a = (rnd() - 0.5) * 0.98, e = (rnd() - 0.5) * 0.98; v.set(side < 2 ? a * w : side < 4 ? (side === 2 ? 0.5 : -0.5) * w : a * w, side < 4 ? e * h : 0.5 * h, side < 2 ? (side ? -0.5 : 0.5) * d : side < 4 ? a * d : e * d); v.x *= 1 - 0.16 / w; v.y *= 1 - 0.08 / h; v.z *= 1 - 0.16 / d; round(v, nn);
    // Every bunch leans out in its own way, so that the edge against the sky is made of leaves.
    out.copy(nn).add(t1.set(rnd() - 0.5, rnd() - 0.35, rnd() - 0.5).multiplyScalar(1.15)).normalize(); t1.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(out).normalize(); t2.crossVectors(out, t1); const z = 0.15 + rnd() * 0.075, n = at.length / 3, up_ = v.y / h + 0.5; v.addScaledVector(nn, -0.03 + rnd() * 0.045); v.y += h / 2; c.copy(A).lerp(B, Math.min(1, 0.12 + 0.62 * up_ * up_ + rnd() * 0.3)).multiplyScalar(0.62 + 0.45 * up_);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(v.x + (t1.x * x + t2.x * y) * z, Math.max(0.01, v.y + (t1.y * x + t2.y * y) * z), v.z + (t1.z * x + t2.z * y) * z); q.copy(nn).multiplyScalar(1.4).add(out).normalize(); up.push(q.x, q.y, q.z); uv.push((x + 1) / 2, (y + 1) / 2); col.push(c.r, c.g, c.b); } index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry(); for (const [name, a, n] of [["position", at, 3], ["normal", up, 3], ["uv", uv, 2], ["color", col, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n)); g.setIndex(index); g.userData.byNormal = true; return [body, g];
}
