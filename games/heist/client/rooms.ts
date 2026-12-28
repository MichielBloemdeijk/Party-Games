import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { clock, noiseUniform, patch } from "../../../core/client/shade.ts";
import { CELL, OUTSIDE, type Place, type Room } from "../place.ts";
import type { LevelDef } from "../spec.ts";
import { WALL, lit, sinks } from "./glow.ts";
import type { Mirror } from "./mirror.ts";
import { some } from "./shapes.ts";
import type { Tones } from "./furniture.ts";

/** Floors: planks, herringbone, marble in two colours, carpet, kitchen tiles, sandstone, steel, large marble. */
export const FLOOR = { planks: 0, bone: 1, checker: 2, carpet: 3, kitchen: 4, sand: 5, steel: 6, marble: 7 } as const;
/** Walls: painted with panels below, stripes, damask, wood, stone, tiles, steel. 7 and up are outside. */
export const PAPER = { paint: 0, stripes: 1, damask: 2, wood: 3, stone: 4, tiles: 5, steel: 6, brick: 7, ashlar: 8 } as const;
export type Art = "pictures" | "shelves" | "banners" | "screens" | "pipes" | "none";
export interface Theme extends Tones { name: string; floor: number; a: string; b: string; rug?: string; wall: number; wa: string; wb: string; trim: string; lamp: string; power: number; low: string[]; tall: string[]; art: Art }
const T = (name: string, floor: keyof typeof FLOOR, a: string, b: string, wall: keyof typeof PAPER, wa: string, wb: string, trim: string, lamp: string, low: string, tall: string, art: Art, tones: [string, string, string], rug = "", power = 1): Theme =>
  ({ name, floor: FLOOR[floor], a, b, wall: PAPER[wall], wa, wb, trim, lamp, low: low.split(" "), tall: tall.split(" "), art, wood: tones[0], cloth: tones[1], accent: tones[2], rug: rug || undefined, power });

/** Every building has rooms of its own, so that you know where you are. */
const ROOMS: Record<string, Theme[]> = {
  museum: [
    T("gallery", "bone", "#a8754a", "#8c5c38", "damask", "#8f2f3a", "#a8434a", "#e8d9b8", "#ffd9a0", "case chair", "bust column", "pictures", ["#6b3f28", "#8f2f3a", "#d9a441"], "#7a2432"),
    T("egypt", "sand", "#cfa873", "#b98f5b", "stone", "#c9a66e", "#b18b55", "#2b6a8a", "#ffc27a", "case crate", "mummy mummy column", "banners", ["#8a6238", "#2b5fa8", "#d8a53c"]),
    T("armoury", "marble", "#4d5468", "#39405a", "paint", "#3c5a86", "#2b3d63", "#cfd6e6", "#ffe2b4", "case chest", "knight knight column", "banners", ["#4a3528", "#a33b3f", "#c93b45"], "#7d2a38"),
    T("bones", "planks", "#8a6a4a", "#6f5338", "paint", "#3f7f6d", "#2c5a4e", "#e9dfc6", "#ffe3ae", "case planter", "palm globe", "pictures", ["#7a4a2c", "#2f6f5f", "#d98a3c"], "#2f5f55"),
    T("porcelain", "checker", "#eee9df", "#3f5f94", "stripes", "#dfe7f2", "#a9c0e2", "#ffffff", "#ffeccc", "case chest", "column palm", "shelves", ["#e4dccb", "#3f5f94", "#4f7fc4"]),
  ],
  villa: [
    T("salon", "bone", "#b5794a", "#955c35", "damask", "#2f6f6a", "#3f877f", "#f0e2c4", "#ffcf8e", "chair chest", "clock lamp palm", "pictures", ["#7a4428", "#c4693f", "#e0a63c"], "#8f3a3f"),
    T("library", "planks", "#7d5030", "#643d24", "wood", "#6b3f28", "#83502f", "#c99a5a", "#ffc276", "desk chair", "bookcase bookcase globe", "shelves", ["#6b3f28", "#2f5d4c", "#c39a3f"], "#5a2a2f"),
    T("kitchen", "kitchen", "#f0e9dc", "#c5533f", "tiles", "#f3ead8", "#e0c9a0", "#8fd0c8", "#fff0c9", "stove counter crate", "fridge barrel", "shelves", ["#d9a066", "#c8553d", "#8fd0c8"]),
    T("bedroom", "carpet", "#6f5a94", "#8a74ae", "stripes", "#c9b6dc", "#b09acb", "#fff4e0", "#ffd2a4", "bed chest", "wardrobe lamp", "pictures", ["#8a5638", "#7a5fa8", "#ff9fb0"], "#4f3f78"),
    T("garden", "sand", "#b9c2a4", "#96a383", "paint", "#8fbf8a", "#5f9a6a", "#f4f7e6", "#fff0b8", "planter planter chair", "palm palm", "none", ["#9a6a40", "#e8b84a", "#ff8a5c"]),
  ],
  hotel: [
    T("lobby", "marble", "#ecdcc6", "#d3bb9a", "damask", "#b8873a", "#cda055", "#fff0cf", "#ffcf86", "counter chair", "column palm", "pictures", ["#6b3a26", "#a33b3f", "#d9a441"], "#a2333f"),
    T("restaurant", "checker", "#f1e8da", "#2f3148", "wood", "#7a3f34", "#94503f", "#e9c27a", "#ffbe72", "table table table", "palm lamp", "pictures", ["#5f3226", "#b23a48", "#e9c27a"]),
    T("suite", "carpet", "#a8566a", "#c27384", "stripes", "#f0c9bd", "#e2aa9f", "#fff6e6", "#ffd0a0", "bed chest chair", "wardrobe lamp", "pictures", ["#8a5236", "#c05a70", "#4c9aa8"], "#7d3550"),
    T("bar", "planks", "#5f3f34", "#4a2f28", "paint", "#24506a", "#193a50", "#e0ae4e", "#ff9f5e", "counter table chair", "barrel lamp", "shelves", ["#5a3020", "#c8553d", "#e0ae4e"], "#27465e"),
    T("laundry", "kitchen", "#e6eef2", "#8ec3cf", "tiles", "#f2f6f6", "#9fd0d8", "#ff9f7a", "#f4fbff", "crate chest", "fridge barrel", "pipes", ["#c9a06a", "#5fa8b8", "#ff9f7a"]),
  ],
  bank: [
    T("hall", "marble", "#dfe3ea", "#b7c0ce", "stone", "#cdd3de", "#b3bccb", "#d9a94a", "#ffe6ba", "counter counter chair", "column column palm", "banners", ["#5a3a28", "#2f5f8f", "#d9a94a"], "#2f4f84"),
    T("office", "carpet", "#3f6a72", "#4f7f86", "paint", "#8fb0b4", "#5f858c", "#f0ead8", "#ffe9c4", "desk desk computer", "bookcase palm", "pictures", ["#8a5a38", "#2f6a5a", "#e0783f"]),
    T("security", "steel", "#56607a", "#454e66", "paint", "#4a5878", "#333e5c", "#ffb347", "#a8dcff", "computer computer crate", "server server", "screens", ["#5b6478", "#31508a", "#ffb347"]),
    T("board", "bone", "#9a6238", "#7d4c2a", "wood", "#7a4a2c", "#935c38", "#dcb06a", "#ffd294", "table chair desk", "clock globe bookcase", "pictures", ["#5f3522", "#8f2f3a", "#d9a441"], "#23406b"),
    T("archive", "planks", "#93805f", "#7a694c", "paint", "#a89a78", "#7f7458", "#e8dcbc", "#fff0c4", "crate crate desk", "bookcase server barrel", "pipes", ["#8a6a42", "#5f7a5a", "#c8553d"]),
  ],
};
const SAFE = T("vault", "steel", "#77859c", "#5f6c84", "steel", "#8c9ab0", "#6f7d95", "#f0b83c", "#ffd36a", "gold gold", "boxes boxes", "none", ["#6f7c92", "#b08a3c", "#ffc83d"], "", 1.25);

/** Which kind of room each room is. Everybody works out the same, because it only depends on the building. */
export function themesOf(p: Place, building: string, level: LevelDef): Theme[] {
  const all = ROOMS[building] ?? ROOMS[["museum", "villa", "hotel", "bank"][Math.floor(some(level.name.length + level.rooms) * 4)]], used = new Map<Theme, number>();
  return p.rooms.map((r, n) => {
    if (r.vault) return SAFE;
    // Another one than the neighbours, and all of them before one comes again.
    const seed = r.x * 3 + r.y * 7 + p.cars[0].x, list = [...all].sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0) || some(seed + all.indexOf(a) * 5) - some(seed + all.indexOf(b) * 5)), t = n === 0 && r.w * r.h > 40 ? list.find((x) => x === all[0]) ?? list[0] : list[0];
    used.set(t, (used.get(t) ?? 0) + 1);
    return t;
  });
}

const PATTERN = `float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float line(float d, float w, float e) { return smoothstep(w + e, w - e * .5, abs(d)); }`;
/** All floors in one draw call: every kind of floor is a pattern in the shader, in metres. */
export function floors(p: Place, themes: Theme[], mirror: Mirror): { mesh: THREE.Mesh; free: () => void } {
  const at: number[] = [], kind: number[] = [], a: number[] = [], b: number[] = [], rug: number[] = [], room: number[] = [], c = new THREE.Color();
  const quad = (x: number, y: number, w: number, h: number, t: Theme, r: Room, rugs: boolean) => {
    for (const [u, v] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) {
      at.push(x + u * w, 0.012, y + v * h); room.push(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2); kind.push(t.floor, rugs ? 1 : 0);
      c.set(t.a); a.push(c.r, c.g, c.b); c.set(t.b); b.push(c.r, c.g, c.b); c.set(t.rug ?? t.a); rug.push(c.r, c.g, c.b);
    }
  };
  p.rooms.forEach((r, i) => quad(r.x, r.y, r.w, r.h, themes[i], r, !!themes[i].rug && r.w >= 5 && r.h >= 5));
  // The floor goes on under the doors.
  for (const d of p.doors) { const i = d.rooms[0], r = p.rooms[i]; quad(d.x, d.y, d.flat ? 2 : 1, d.flat ? 1 : 2, { ...themes[i], floor: FLOOR.marble, a: "#8d8794", b: "#6f6a78" }, { x: d.x - 9, y: d.y - 9, w: 20, h: 20, vault: r.vault }, false); }
  const g = new THREE.BufferGeometry(), F = (v: number[], n: number) => new THREE.Float32BufferAttribute(v, n);
  g.setAttribute("position", F(at, 3)); g.setAttribute("normal", F(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute("kind", F(kind, 2)); g.setAttribute("fa", F(a, 3)); g.setAttribute("fb", F(b, 3)); g.setAttribute("rug", F(rug, 3)); g.setAttribute("room", F(room, 4));
  if (software) g.setAttribute("color", F(a, 3));
  const m = solid({ color: "#ffffff", roughness: 0.5, vertexColors: software });
  if (!software) patch(m, {
    key: "floors", uniforms: { noise: noiseUniform }, attributes: "attribute vec2 kind; attribute vec3 fa, fb, rug; attribute vec4 room;",
    head: `varying vec3 vAt, vA, vB, vRug; varying vec4 vRoom; varying vec2 vKind; uniform sampler2D noise; float fR, fH, fShine; ${PATTERN}`,
    vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vA = fa; vB = fb; vRug = rug; vRoom = room; vKind = kind;",
    color: `vec2 p = vAt.xz; int k = int(vKind.x + .5); float e = length(fwidth(p)) + .003, far = 1. - smoothstep(.02, .08, e); vec4 n = texture2D(noise, p * .06), m = texture2D(noise, p * .4), s = texture2D(noise, p * 1.7); vec3 c = vA; fR = .5; fH = 0.; fShine = 0.;
      vec2 in_ = vRoom.zw - abs(p - vRoom.xy); float wall = min(in_.x, in_.y);
      if (k == 0) { // planks
        float row = floor(p.y / .26), off = hash(vec2(row, 3.)) * 7.; vec2 id = vec2(floor((p.x + off) / 1.9), row), f = vec2(fract((p.x + off) / 1.9) * 1.9, fract(p.y / .26) * .26); float t = hash(id), gap = min(min(f.x, 1.9 - f.x), min(f.y, .26 - f.y)); vec4 g = texture2D(noise, vec2(p.x * .1 + t * 7., p.y * 1.5 + t * 3.));
        c = mix(vA, vB, t) * (.78 + .42 * g.r) * (.94 + .12 * g.b); c *= mix(.5, 1., smoothstep(.0, .012 + e, gap)); fR = .34 + .2 * g.g; fH = smoothstep(0., .015, gap) * .006; fShine = .12;
      } else if (k == 1) { // herringbone
        vec2 q = mat2(.7071, -.7071, .7071, .7071) * p / .19; float w = 4.; vec2 z = floor(q); float r = mod(z.x + z.y, 2. * w), t; vec2 f, id; bool flat_ = mod(z.x - z.y, 2. * w) < w;
        if (flat_) { id = vec2(floor((z.x - z.y) / (2. * w)) + z.y * 7., z.y); float st = mod(z.x - z.y, 2. * w); f = vec2(st + fract(q.x), fract(q.y)); } else { id = vec2(z.x * 3. + 91., floor((z.y - z.x - 1.) / (2. * w)) + z.x * 5.); float st = mod(z.y - z.x - 1., 2. * w); f = vec2(st + fract(q.y), fract(q.x)); }
        t = hash(id); float gap = min(min(f.x, w - f.x), min(f.y, 1. - f.y)); vec2 along = flat_ ? q : q.yx; vec4 g = texture2D(noise, vec2(along.x * .03, along.y * .3) + t); c = mix(vA, vB, t * .8 + (flat_ ? .2 : 0.)) * (.78 + .42 * g.r); c *= mix(.5, 1., smoothstep(0., .05 + e * 4., gap)); fR = .26 + .2 * g.g; fH = smoothstep(0., .06, gap) * .004; fShine = .2;
      } else if (k == 2 || k == 4) { // two colours of tiles
        float z = k == 2 ? .96 : .5; vec2 q = k == 2 ? mat2(.7071, -.7071, .7071, .7071) * p : p, id = floor(q / z), f = (fract(q / z) - .5) * z; float t = hash(id), gap = z * .5 - max(abs(f.x), abs(f.y)), v = smoothstep(.03, .0, abs(texture2D(noise, q * .13 + t * 3.).r - .5)) + .5 * smoothstep(.02, .0, abs(texture2D(noise, q * .29 + t).g - .5));
        bool odd = mod(id.x + id.y, 2.) > .5; c = odd ? vB : vA; c *= .9 + .16 * t; c = mix(c, odd ? c * 1.9 + .06 : c * .68, v * (k == 2 ? .4 : .12)); c *= mix(.55, 1., smoothstep(0., .014 + e, gap)); fR = k == 2 ? .1 : .22; fH = smoothstep(0., .02, gap) * .006; fShine = k == 2 ? .62 : .3;
      } else if (k == 3) { // carpet with a pattern
        vec2 z = p / 1.05, w = abs(fract(vec2(z.x + z.y, z.x - z.y)) - .5); float l = smoothstep(.03, .015, abs(max(w.x, w.y) - .42)), o = smoothstep(.13, .1, length(w)); c = mix(vA, vB, max(l, o) * .8); c *= .82 + .34 * s.b * far + .1 * n.r; float bd = smoothstep(.36, .34, abs(wall - .75)) * step(.0, wall); c = mix(c, vB * .8, bd * .7); c = mix(c, vec3(.86, .66, .3), line(wall - .46, .025, e) + line(wall - 1.04, .025, e)); fR = .95; fH = s.b * .012 * far;
      } else if (k == 5) { // sandstone
        float row = floor(p.y / .8); vec2 q = vec2(p.x + mod(row, 2.) * .55, p.y), z = vec2(1.1, .8), id = floor(q / z), f = (fract(q / z) - .5) * z; float t = hash(id), gap = min(z.x * .5 - abs(f.x), z.y * .5 - abs(f.y)) + (m.r - .5) * .03; c = mix(vA, vB, t) * (.8 + .3 * m.g) * (.9 + .2 * s.b); c *= mix(.5, 1., smoothstep(.0, .03 + e, gap)); fR = .85; fH = smoothstep(0., .04, gap) * .018 + s.g * .004 * far;
      } else if (k == 6) { // steel plates
        vec2 id = floor(p / 1.), f = (fract(p) - .5); float t = hash(id), gap = .5 - max(abs(f.x), abs(f.y)); vec2 d = fract(p * 5.) - .5; d = mod(floor(p.x * 5.) + floor(p.y * 5.), 2.) > .5 ? vec2(d.x + d.y, d.x - d.y) : vec2(d.x - d.y, d.x + d.y); float bump_ = smoothstep(.1, .06, abs(d.x)) * smoothstep(.36, .3, abs(d.y)); c = mix(vA, vB, t * .6) * (.85 + .25 * n.r); c = mix(c, c * 1.4, bump_ * far * .6); c *= mix(.4, 1., smoothstep(.0, .015 + e, gap)); vec2 o = abs(f) - .42; c = mix(c, c * 1.6, smoothstep(.04, .03, length(o)) * far); fR = .3 + .15 * n.g; fH = bump_ * .012 * far; fShine = .35;
      } else { // large marble
        vec2 z = vec2(1.6), id = floor(p / z), f = (fract(p / z) - .5) * z; float t = hash(id), gap = .8 - max(abs(f.x), abs(f.y)); vec2 q = p + (n.rg - .5) * 1.4 + t * 5.; float v = smoothstep(.05, .0, abs(texture2D(noise, q * .11).r - .5)) + .6 * smoothstep(.03, .0, abs(texture2D(noise, q * .23).g - .5)); c = mix(vA, vB, .3 * t + .45 * v) * (.92 + .1 * m.g); float dia = abs(f.x) + abs(f.y); c = mix(c, vB * .7, smoothstep(.17 + e, .17 - e, abs(1.6 - dia) ) * step(1.4, dia)); c *= mix(.6, 1., smoothstep(0., .01 + e, gap)); fR = .08; fH = smoothstep(0., .012, gap) * .004; fShine = .75;
      }
      // A band of darker stone or wood along the walls.
      if (k != 3 && vKind.y > -.5) { float bd = line(wall - .3, .1, e); c = mix(c, vB * .55, bd * .75); c = mix(c, c * 1.3, line(wall - .2, .012, e) + line(wall - .4, .012, e)); }
      if (vKind.y > .5) { // A rug with a border, a medallion and fringes.
        vec2 half_ = min(vRoom.zw - 1.15, vec2(3.4, 2.6)), q = p - vRoom.xy, a = half_ - abs(q); float i = min(a.x, a.y), fr = step(-.1, a.x) * step(a.x, .0) * step(0., a.y) * step(.35, fract(q.y * 9.));
        if (i > 0. || fr > .5) { vec3 g = vRug, gold = vec3(.8, .6, .28), dk = vRug * .45; vec2 z = q / .52, w = abs(fract(vec2(z.x + z.y, z.x - z.y)) - .5); g = mix(g, g * 1.45, smoothstep(.1, .06, length(w)) * .8); g = mix(g, dk, smoothstep(.02, .01, abs(max(w.x, w.y) - .46)) * .5);
          float md = length(q / vec2(1.25, 1.)); float star_ = md + .07 * cos(atan(q.y, q.x) * 8.); if (half_.y > 1.2) { g = mix(g, dk, smoothstep(.86, .84, star_)); g = mix(g, gold, line(star_ - .85, .03, e)); g = mix(g, vRug * 1.5, smoothstep(.52, .5, star_)); g = mix(g, gold, line(star_ - .5, .025, e) + smoothstep(.17, .15, md)); }
          g = mix(g, dk, step(i, .42)); g = mix(g, gold, line(i - .42, .025, e) + line(i - .1, .025, e)); g = mix(g, vRug * 1.6, step(i, .4) * step(.13, i) * smoothstep(.09, .06, length(vec2(fract((abs(a.x - i) < .001 ? q.y : q.x) / .34) - .5, (i - .26) / .34)))); g = mix(g, vec3(.85, .78, .6), step(i, 0.));
          g *= .8 + .36 * mix(.5, s.b, far) + .08 * n.g; c = g; fR = .95; fH = .02 + s.b * .01 * far; fShine = 0.; } else c *= 1. - .35 * smoothstep(-.18, 0., i); }
      // Corners gather dust and shadow.
      c *= .62 + .38 * smoothstep(.0, .55, wall); diffuseColor.rgb = c;`,
    rough: "roughnessFactor = fR;",
    normal: "vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec2 dh = vec2(dFdx(fH), dFdy(fH)) * 1.5; normal = normalize(max(abs(det), 1e-9) * normal - sign(det) * (dh.x * a + dh.y * b));",
  });
  lit(m);
  if (!software) patch(m, {
    key: "floors-mirror", uniforms: { mirror: mirror.texture, mirrorAt: mirror.at, mirrorOn: mirror.on, time: clock }, head: "uniform mat4 mirrorAt; varying vec4 vMir; uniform sampler2D mirror; uniform float mirrorOn;",
    vertex: "vMir = mirrorAt * vec4((modelMatrix * vec4(transformed, 1.)).xyz, 1.);",
    end: `if (fShine > .01) { vec2 uv = vMir.xy / vMir.w + (texture2D(noise, vAt.xz * 1.1).rg - .5) * .006; float sm = .003 + fR * .03; vec3 r = vec3(0.); for (int i = 0; i < 4; i++) r += min(texture2D(mirror, uv + vec2(0., (float(i) - 1.5) * sm)).rgb, vec3(3.)); r *= .25; outgoingLight = outgoingLight * (1. - .25 * fShine) + r * mirrorOn * fShine * (.22 + .5 * (1. - abs(dot(normalize(vViewPosition), normal)))); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true;
  return { mesh, free: () => { g.dispose(); m.dispose(); } };
}

/** The cells of outside walls that have a window. */
export function windowsOf(p: Place): Set<number> {
  const out = new Set<number>(), at = (x: number, y: number) => p.cells[y * p.w + x], door = (x: number, y: number) => p.doors.some((d) => Math.hypot(d.x + (d.flat ? 1 : 0.5) - x - 0.5, d.y + (d.flat ? 0.5 : 1) - y - 0.5) < 2.3), a = OUTSIDE, x1 = p.w - OUTSIDE - 1, y1 = p.h - OUTSIDE - 1;
  const ok = (x: number, y: number, ix: number, iy: number, along: number) => at(x, y) === CELL.WALL && !door(x, y) && at(x + ix, y + iy) >= CELL.FLOOR && at(x + ix, y + iy) !== CELL.WALL && along % 3 === 1 && !p.rooms.some((r) => r.vault && x + ix >= r.x && x + ix < r.x + r.w && y + iy >= r.y && y + iy < r.y + r.h);
  for (let x = a + 1; x < x1; x++) { if (ok(x, a, 0, 1, x)) out.add(a * p.w + x); if (ok(x, y1, 0, -1, x)) out.add(y1 * p.w + x); }
  for (let y = a + 1; y < y1; y++) { if (ok(a, y, 1, 0, y)) out.add(y * p.w + a); if (ok(x1, y, -1, 0, y)) out.add(y * p.w + x1); }
  return out;
}

/** All walls in one draw call. Between you and the camera they sink. */
export function walls(p: Place, themes: Theme[], level: LevelDef, building: string, windows: Set<number>): { mesh: THREE.Mesh; free: () => void } {
  const at: number[] = [], up: number[] = [], kind: number[] = [], a: number[] = [], b: number[] = [], trim: number[] = [], across: number[] = [], edge: number[] = [], index: number[] = [], c = new THREE.Color(), rgb = (v: string) => { c.set(v); return [c.r, c.g, c.b]; };
  const cell = (x: number, y: number) => (x < 0 || y < 0 || x >= p.w || y >= p.h ? -1 : p.cells[y * p.w + x]), wall = (x: number, y: number) => cell(x, y) === CELL.WALL;
  const lies = (x: number, y: number) => (wall(x, y) && (wall(x - 1, y) || wall(x + 1, y)) ? 1 : 0);
  const roomAt = (x: number, y: number) => p.rooms.findIndex((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  const outside: Theme = { ...SAFE, wall: building === "villa" ? PAPER.brick : PAPER.ashlar, wa: level.wallColor, wb: building === "villa" ? "#b8694a" : level.wallColor, trim: "#f3ead8" };
  if (building === "villa") outside.wa = "#a4553f";
  const face = (q: number[][], n: number[], k: number, t: Theme, flag: number, cut: number, edges = [0, 0, 0, 0]) => {
    const i = at.length / 3;
    q.forEach((v) => { at.push(...v); up.push(...n); kind.push(k, flag); a.push(...rgb(t.wa)); b.push(...rgb(t.wb)); trim.push(...rgb(t.trim)); across.push(cut); edge.push(...edges); });
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (!wall(x, y)) continue;
    const cut = lies(x, y), win = windows.has(y * p.w + x) ? 1 : 0, own = roomAt(x, y);
    void own;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
      const X = x + dx, Y = y + dy, same = wall(X, Y);
      if (same && lies(X, Y) === cut) continue;
      const r = roomAt(X, Y), d = p.doors.find((o) => (o.flat ? (X === o.x || X === o.x + 1) && Y === o.y : X === o.x && (Y === o.y || Y === o.y + 1))), t = r >= 0 ? themes[r] : outside, k = same || d ? 9 : t.wall, fx = x + (dx > 0 ? 1 : 0), fy = y + (dy > 0 ? 1 : 0);
      const q = dx ? (dx > 0 ? [[fx, 0, y + 1], [fx, 0, y], [fx, WALL, y], [fx, WALL, y + 1]] : [[fx, 0, y], [fx, 0, y + 1], [fx, WALL, y + 1], [fx, WALL, y]]) : dy > 0 ? [[x, 0, fy], [x + 1, 0, fy], [x + 1, WALL, fy], [x, WALL, fy]] : [[x + 1, 0, fy], [x, 0, fy], [x, WALL, fy], [x + 1, WALL, fy]];
      face(q, [dx, 0, dy], k, t, win && !same ? (r >= 0 ? 2 : 1) : 0, cut);
    }
    // Which sides of the top are an edge.
    face([[x, WALL, y + 1], [x + 1, WALL, y + 1], [x + 1, WALL, y], [x, WALL, y]], [0, 1, 0], 10, outside, 0, cut, [wall(x - 1, y) ? 0 : 1, wall(x + 1, y) ? 0 : 1, wall(x, y - 1) ? 0 : 1, wall(x, y + 1) ? 0 : 1]);
  }
  const g = new THREE.BufferGeometry(), F = (v: number[], n: number) => new THREE.Float32BufferAttribute(v, n);
  g.setAttribute("position", F(at, 3)); g.setAttribute("normal", F(up, 3)); g.setAttribute("kind", F(kind, 2)); g.setAttribute("fa", F(a, 3)); g.setAttribute("fb", F(b, 3)); g.setAttribute("trim", F(trim, 3)); g.setAttribute("across", F(across, 1)); g.setAttribute("rims", F(edge, 4)); g.setIndex(index);
  if (software) g.setAttribute("color", F(a.map((v, i) => (kind[Math.floor(i / 3) * 2] === 10 ? 0.05 : v)), 3));
  const m = solid({ color: "#ffffff", roughness: 0.8, vertexColors: software });
  if (!software) patch(m, {
    key: "walls", uniforms: { noise: noiseUniform }, attributes: "attribute vec2 kind; attribute vec3 fa, fb, trim; attribute vec4 rims;",
    head: `varying vec3 vAt, vN, vA, vB, vTrim; varying vec4 vRims; varying vec2 vKind; varying float vY; uniform sampler2D noise; float fR, fH; vec3 fGlow; ${PATTERN}`,
    vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vN = objectNormal; vA = fa; vB = fb; vTrim = trim; vRims = rims; vKind = kind; vY = position.y;",
    color: `int k = int(vKind.x + .5); vec2 q = vec2(abs(vN.x) > .5 ? vAt.z : vAt.x, vY); float e = length(fwidth(q)) + .003, far = 1. - smoothstep(.02, .07, e), H = ${WALL.toFixed(2)}; vec4 n = texture2D(noise, q * .11), m = texture2D(noise, q * .7), s = texture2D(noise, q * 2.3); vec3 c = vA; fR = .8; fH = 0.; fGlow = vec3(0.);
      if (k == 10) { // the cut through the wall
        vec2 f = fract(vAt.xz); float d = 9.; if (vRims.x > .5) d = min(d, f.x); if (vRims.y > .5) d = min(d, 1. - f.x); if (vRims.z > .5) d = min(d, f.y); if (vRims.w > .5) d = min(d, 1. - f.y); vec2 br = vec2(vAt.x / .5 + .5 * mod(floor(vAt.z / .25), 2.), vAt.z / .25), bf = abs(fract(br) - .5); float bt = hash(floor(br)); c = mix(vec3(.12, .085, .13), vec3(.2, .125, .15), bt) * (.75 + .45 * m.r); c *= mix(.62, 1., smoothstep(.49, .49 - .05 - e * 2., max(bf.x + .03, bf.y))); c = mix(c, vTrim * .46, smoothstep(.12 + e, .12 - e, d)); c *= mix(.55, 1., smoothstep(.0, .025 + e, abs(d - .13))); fR = .6; }
      else if (k == 9) { c = vec3(.16, .13, .19) * (.8 + .4 * n.r); float t = smoothstep(.12, .1, min(fract(q.x), 1. - fract(q.x))); c = mix(c, vTrim * .75, .85 * t + .0); }
      else {
        float low = .0;
        if (k == 0) { float up = smoothstep(.86 - e, .86, vY); c = mix(vB, vA, up) * (.88 + .18 * n.r); if (vY < .82) { vec2 f = vec2(fract(q.x) - .5, vY - .46); vec2 b = abs(f) - vec2(.37, .24); float d = max(b.x, b.y); c *= 1. + .18 * line(d, .018, e) - .16 * line(d - .035, .012, e); fH = smoothstep(.02, -.02, d) * -.008; } }
        else if (k == 1) { float w = fract(q.x * 2.5); c = mix(vA, vB, smoothstep(.5 - e * 2., .5 + e * 2., abs(w - .5) * 2.)); c = mix(c, vTrim, line(abs(w - .5) - .25, .012, e * 2.5) * .6); c *= .93 + .1 * n.r; }
        else if (k == 2) { vec2 z = vec2(q.x / .62, vY / .78); z.y += .5 * mod(floor(z.x), 2.); vec2 f = fract(z) - .5; float r = length(f * vec2(1.5, 1.)), a = atan(f.x, f.y), o = r - .24 - .09 * cos(a * 5.) - .05 * cos(a * 2.); float d = smoothstep(.03 + e, .0, o) * smoothstep(-.12, -.08, o) + smoothstep(.09, .07, r) + smoothstep(.03, .01, abs(r - .43 + .05 * cos(a * 6.))) * .7; c = mix(vA, vB, clamp(d, 0., 1.) * .85) * (.9 + .14 * n.r); fR = .7 - .25 * d; }
        else if (k == 3) { float w = fract(q.x / .5) - .5; float t = hash(vec2(floor(q.x / .5), 4.)); vec4 g = texture2D(noise, vec2(q.x * 1.6 + t, vY * .12 + t)); c = mix(vA, vB, t * .6 + .4 * g.r) * (.76 + .4 * g.r); vec2 b = vec2(abs(w) - .19, abs(vY - 1.12) - .74); float d = max(b.x, b.y); c *= 1. + .3 * line(d, .012, e) - .35 * line(d - .025, .012, e); c *= mix(.6, 1., smoothstep(0., .014 + e, .5 - abs(w))); fR = .4; fH = smoothstep(.015, -.015, d) * -.01; }
        else if (k == 4 || k == 8) { float h = k == 8 ? .43 : .54, row = floor(vY / h), W = k == 8 ? 1. : .9; vec2 z = vec2(q.x + mod(row, 2.) * W * .5, vY), id = vec2(floor(z.x / W), row), f = vec2((fract(z.x / W) - .5) * W, (fract(vY / h) - .5) * h); float t = hash(id), gap = min(W * .5 - abs(f.x), h * .5 - abs(f.y)) + (m.r - .5) * .012; c = mix(vA, vB, .3 + .5 * t) * (.8 + .16 * t + .22 * m.g) * (.94 + .1 * s.b * far); c *= mix(.5, 1., smoothstep(0., .025 + e, gap)); c *= 1. + .12 * smoothstep(.06, .03, gap) * smoothstep(.0, .03, gap); fH = smoothstep(0., .035, gap) * .014 + s.g * .003 * far; if (k == 8) c = mix(c, c * vec3(.75, .8, .7), smoothstep(.55, .75, n.g) * .5); }
        else if (k == 5) { float up = step(1.25, vY); vec2 z = vec2(q.x / .25, vY / .25), f = abs(fract(z) - .5); float t = hash(floor(z)), gap = .5 - max(f.x, f.y); c = up > .5 ? vB * (.9 + .16 * n.r) : vA * (.9 + .1 * t) * mix(.62, 1., smoothstep(.0, .06 + e * 4., gap)); if (up < .5) { fR = .15; fH = smoothstep(0., .08, gap) * .006; } }
        else if (k == 6) { vec2 z = vec2(q.x / 1., vY / .72), f = (fract(z) - .5) * vec2(1., .72); float gap = min(.5 - abs(f.x), .36 - abs(f.y)); c = mix(vA, vB, hash(floor(z)) * .8) * (.85 + .25 * n.r); c *= mix(.4, 1., smoothstep(.0, .02 + e, gap)); vec2 o = abs(f) - vec2(.43, .29); c *= 1. + .5 * smoothstep(.03, .02, length(o)) * far; fR = .3; fH = smoothstep(0., .02, gap) * .01; }
        else if (k == 7) { float h = .13, row = floor(vY / h), W = .34; vec2 z = vec2(q.x + mod(row, 2.) * W * .5, vY), f = vec2((fract(z.x / W) - .5) * W, (fract(vY / h) - .5) * h); float t = hash(vec2(floor(z.x / W), row)), gap = min(W * .5 - abs(f.x), h * .5 - abs(f.y)); c = mix(vA, vB, t) * (.72 + .36 * m.g); c = mix(vec3(.5, .45, .42) * .6, c, smoothstep(.0, .012 + e, gap)); fH = smoothstep(0., .015, gap) * .01; }
        // Skirting, rail and a moulding at the top.
        if (k < 7 && k != 4 && k != 6) { float rail = k == 5 ? 1.25 : .86; float sk = step(vY, .17), rl = k == 3 ? 0. : line(vY - rail, .03, e), tp = step(H - .13, vY); float t = max(sk, max(rl, tp)); c = mix(c, vTrim * (.85 + .1 * n.r), t); c *= 1. - .4 * line(vY - .18, .012, e) - .35 * line(vY - rail + .042, .012, e) * (k == 3 ? 0. : 1.) - .4 * line(vY - H + .15, .015, e); fR = mix(fR, .4, t); fH += .01 * t; }
        if (k >= 7) { float base = step(vY, .42), top = step(H - .2, vY); c = mix(c, vTrim * .42 * (.75 + .4 * m.r), base); c = mix(c, vTrim * .8 * (.85 + .2 * n.r), top); c *= 1. - .45 * line(vY - .43, .018, e) - .5 * line(vY - H + .215, .02, e); }
        if (vKind.y > .5) { // A window: with light in it from outside, and the night in it from inside.
          vec2 f = vec2(fract(q.x) - .5, vY - 1.2), b = abs(f) - vec2(.4, .6); float d = max(b.x, b.y); vec3 frame = vTrim * .95; bool in_ = vKind.y > 1.5; if (d < .07) { float bars = max(line(f.x, .022, e), line(f.y - .15, .022, e)); vec3 glass = in_ ? mix(vec3(.03, .05, .12), vec3(.1, .15, .3), smoothstep(-.6, .6, f.y + f.x * .6)) : vec3(.1, .09, .1); c = mix(frame, glass, smoothstep(-.02 + e, -.02 - e, d) * (1. - bars)); fR = d < -.02 ? .08 : .4; if (!in_) { float cur = smoothstep(.24, .3, abs(f.x) + .06 * f.y); fGlow = mix(vec3(1.25, .78, .36), vec3(.55, .2, .16), cur * .75) * smoothstep(-.02 + e, -.02 - e, d) * (1. - bars) * (.75 + .3 * n.r) * (.7 + .5 * smoothstep(-.6, .5, f.y)); } } else c *= 1. - .4 * smoothstep(.16, .07, d); }
        // Darker at the foot, and in corners.
        c *= .72 + .28 * smoothstep(0., .5, vY);
      }
      diffuseColor.rgb = c;`,
    rough: "roughnessFactor = fR;", light: "totalEmissiveRadiance += fGlow;",
    normal: "if (vKind.x < 9.5) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec2 dh = vec2(dFdx(fH), dFdy(fH)) * 1.5; normal = normalize(max(abs(det), 1e-9) * normal - sign(det) * (dh.x * a + dh.y * b)); }",
  });
  sinks(m, true); lit(m, { glow: "1." });
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.layers.enable(1);
  return { mesh, free: () => { g.dispose(); m.dispose(); } };
}
