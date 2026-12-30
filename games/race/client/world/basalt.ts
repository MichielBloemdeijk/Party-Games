import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { Bag, lamplit, type Light, type RGB, type V3 } from "./kit.ts";
import { NZ } from "./glsl.ts";

// What makes a volcano live: rock in layers with cooled flows and light from below, mountains with streams of lava, the inside of a lava tube.
// None of it is for Low graphics: whoever calls this checks `software`.

const NOISE = "uniform sampler2D noise; uniform float time; " + NZ;

// ---------------------------------------------------------------- rock

const rocks = new Map<number, THREE.Material>();
/** Basalt: bands of old layers and gullies where it is steep, black ropes where lava cooled, and warm light from the lava below. `lava` is how high that lies. */
export function rock(lava: number): THREE.Material {
  let m = rocks.get(lava); if (m) return m;
  m = lamplit(patch(solid({ vertexColors: true, roughness: 0.9 }), {
    key: `basalt${lava}`, uniforms: { noise: noiseUniform, time: clock, sea: { value: lava } }, head: `varying vec3 vAt, vUp; uniform float sea; float rockR; vec3 rockE; ${NOISE}`,
    vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = normal;",
    color: `vec3 up = normalize(vUp); float fw = fwidth(vAt.x) + fwidth(vAt.y) + fwidth(vAt.z), fade = 1. - smoothstep(.3, 2.5, fw), steep = smoothstep(.93, .6, up.y);
      vec4 big = nz(vAt.xz * .011), mid = nz(vAt.xz * .047 + vAt.y * vec2(.031, .023)), fine = nz(vec2(vAt.x + vAt.y * .7, vAt.z - vAt.y * .4) * .23);
      float y = vAt.y + (big.g - .5) * 6. + (mid.r - .5) * 1.6, band = nz(vec2(y * .047, .31)).r, thin = nz(vec2(y * .19, .73)).g;
      float along = vAt.x * .8 + vAt.z * .6 + (mid.g - .5) * 5., gully = nz(vec2(along * .031, vAt.y * .006)).g;
      vec3 c = diffuseColor.rgb * (.8 + .4 * big.r) * mix(1., .72 + .56 * fine.b, fade);
      vec3 wall = c * mix(.55, 1.45, smoothstep(.3, .7, band)) * (.78 + .44 * thin) * mix(.6, 1.2, smoothstep(.28, .66, gully));
      wall = mix(wall, wall * vec3(1.45, .82, .7), smoothstep(.55, .75, nz(vec2(y * .09, .13)).r) * .7);
      // Ash on the flat: ripples, and plates of old crust with a dark joint.
      float joint = smoothstep(.045, .0, abs(nz(vAt.xz * .037).r - .5)) * fade;
      vec3 flat_ = c * (.92 + .16 * mix(.5, sin(vAt.x * 1.1 + vAt.z * 1.9 + mid.r * 11.) * .5 + .5, fade)) * (1. - .4 * joint);
      c = mix(flat_, wall, steep);
      // Tongues of lava that cooled long ago run down.
      float run = nz(vec2(along * .017 + (big.r - .5) * .4, vAt.y * .004 + (vAt.x - vAt.z) * .0022)).r, flow = smoothstep(.6, .66, run);
      float rope = sin((vAt.y * 2.4 + (vAt.x - vAt.z) * .9) + fine.r * 9.) * .5 + .5;
      c = mix(c, vec3(.028, .016, .034) * (.7 + .9 * mix(.5, rope, fade)), flow * .9);
      c += vec3(.05, .02, .03) * smoothstep(.04, .0, abs(run - .6)) * fade;
      rockR = -.42 * flow;
      // Light from the lava: strong just above it, and on everything that looks down or stands upright.
      float h = max(0., vAt.y - sea), near_ = smoothstep(4.5, .2, h), face = 1. - .75 * max(0., up.y);
      rockE = vec3(.9, .17, .015) * (near_ * near_ * (.25 + .75 * face) * .75 + exp(-h / 14.) * steep * .09);
      float seam = smoothstep(.035, .0, abs(nz(vAt.xz * .083 + vAt.y * vec2(.061, .047)).g - .5)) * smoothstep(.45, .65, mid.b) * fade;
      rockE += vec3(1.5, .38, .03) * seam * smoothstep(5.5, .8, h) * (.75 + .25 * sin(time * 1.7 + vAt.x * .3));
      diffuseColor.rgb = c;`,
    rough: "roughnessFactor = clamp(roughnessFactor + rockR, .3, 1.);",
    normal: "vec3 flatN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); normal = normalize(mix(normal, flatN * sign(dot(flatN, normal)), .45));",
    light: "totalEmissiveRadiance += rockE;",
  }));
  rocks.set(lava, m); return m;
}

/** A face of rock through a grid of points: `grid[i][j]`, turned the same way as a quad from (i,j) over (i+1,j) to (i+1,j+1). */
export function cliff(grid: readonly (readonly V3[])[], color: (i: number, j: number) => RGB, light: Light, lava: number, keep: (i: number, j: number) => boolean = () => true): THREE.Mesh {
  const b = new Bag(), I = grid.length, J = grid[0].length, a = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) {
    const p = grid[i][j], w = grid[Math.max(0, i - 1)][j], e = grid[Math.min(I - 1, i + 1)][j], s = grid[i][Math.max(0, j - 1)], t = grid[i][Math.min(J - 1, j + 1)];
    a.set(e[0] - w[0], e[1] - w[1], e[2] - w[2]); c.set(t[0] - s[0], t[1] - s[1], t[2] - s[2]); n.crossVectors(a, c).normalize();
    b.point(p[0], p[1], p[2], n.x, n.y, n.z, color(i, j), 1, 0, 0, 0);
  }
  for (let i = 0; i + 1 < I; i++) for (let j = 0; j + 1 < J; j++) { if (!keep(i, j)) continue; const p = i * J + j, q = p + J; b.index.push(p, q, q + 1, p, q + 1, p + 1); }
  const m = new THREE.Mesh(b.shape(light), rock(lava)); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
}

// ---------------------------------------------------------------- volcanoes far away

let cone: THREE.Material | null = null;
const coneMaterial = () => (cone ??= patch(solid({ roughness: 0.95, side: THREE.DoubleSide }), {
  key: "cone", uniforms: { noise: noiseUniform, time: clock }, attributes: "attribute vec3 place;", head: `varying vec3 vPlace, vAt, vUp; vec3 coneE; ${NOISE}`, vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = normal; vPlace = place;",
  // place: how high from 0 to 1 (above 1 inside the crater), how far out on a spur, and the angle around.
  color: `vec3 up = normalize(vUp); float h = vPlace.x, spur = vPlace.y, turn = vPlace.z, inside = step(1.001, h);
    vec4 big = nz(vec2(turn * 3., h * .8)), streak = nz(vec2(turn * 22., h * .7)), fine = nz(vAt.xz * .017 + vAt.y * vec2(.013, .019));
    float band = nz(vec2(h * 2.6 + (big.g - .5) * .5, .4)).r;
    vec3 c = mix(vec3(.028, .012, .04), vec3(.17, .075, .11), smoothstep(.3, .7, band)) * (.45 + 1.1 * streak.b) * (.75 + .5 * fine.r);
    float sun = dot(up, normalize(vec3(-.62, .5, .46)));
    c *= mix(vec3(.62, .62, 1.05), vec3(1.6, 1.05, .8), smoothstep(-.3, .7, sun)) * mix(.6, 1.25, smoothstep(.1, .9, spur));
    // Streams: narrow at the top, wider and darker further down, and they end somewhere.
    float way = turn * 5. + (nz(vec2(turn * 4., h * 1.7)).r - .5) * 1.1 + (nz(vec2(turn * 13., h * 4.)).g - .5) * .28, one = floor(way), d = abs(fract(way) - .5);
    float reach = .08 + .6 * fract(sin(one * 41.3 + 2.) * 917.7), on = step(.3, fract(sin(one * 12.99) * 437.58)) * smoothstep(reach, reach + .2, h) * (1. - inside);
    float wide = .025 + .085 * (1. - h), core = smoothstep(wide, wide * .3, d), halo = smoothstep(wide * 5., 0., d);
    float pulse = .6 + .8 * smoothstep(.35, .7, nz(vec2(one * .37, h * 2.2 + time * .07)).r);
    coneE = (vec3(1.5, .34, .02) * core * pulse * (.35 + .9 * h) + vec3(.35, .04, .01) * halo * halo) * on;
    coneE += vec3(.9, .17, .02) * (pow(smoothstep(.84, 1., h), 2.) * (.5 + streak.r) * (1. - inside) + inside * (.9 + .9 * big.r + .25 * sin(time * 1.1 + turn * 30.)));
    diffuseColor.rgb = mix(c, vec3(.02, .0, .0), inside);`,
  light: "totalEmissiveRadiance += coneE + diffuseColor.rgb * vec3(.08, .02, .03);",
}));
/** Volcanoes with gullies, a ragged crater and streams of lava, all in one shape. */
export class Cones {
  private at: number[] = []; private place: number[] = []; private index: number[] = [];
  add(seed: number, x: number, y: number, z: number, r: number, high: number, sides = 56): void {
    const rnd = dice(seed), p = rnd() * 6, spurs = 7 + Math.floor(rnd() * 4), RINGS = 11, first = this.at.length / 3;
    // Up the outside, then down into the crater.
    const rows: [number, number, number][] = Array.from({ length: RINGS + 1 }, (_, j) => { const u = j / RINGS; return [u, 0.2 + 0.95 * (1 - u) ** 1.7, u]; });
    rows.push([0.9, 0.12, 1.3], [0.82, 0.01, 1.6]);
    const lip = Array.from({ length: sides }, (_, i) => Math.sin((i / sides) * 6.2832 * 3 + p) * 0.045 + (rnd() - 0.5) * 0.06);
    rows.forEach(([u, wide, h], j) => {
      let start: [number, number, number, number] = [0, 0, 0, 0];
      for (let i = 0; i <= sides; i++) {
        if (i < sides) {
          const a = (i / sides) * 6.2832, spur = Math.abs(Math.sin((i / sides) * Math.PI * spurs + p + Math.sin(j * 0.7 + p) * 0.6)), lean = j > 0 && j < RINGS, R = r * wide * (0.84 + 0.26 * spur * (1 - u * 0.6) + rnd() * 0.1);
          const q: [number, number, number, number] = [x + Math.cos(a) * R, y + (u + (j >= RINGS - 1 && j <= RINGS ? lip[i] : 0) + (lean ? (spur - 0.5) * 0.04 : 0)) * high, z + Math.sin(a) * R, spur]; if (!i) start = q; this.at.push(q[0], q[1], q[2]); this.place.push(h, spur, i / sides);
        } else { this.at.push(start[0], start[1], start[2]); this.place.push(h, start[3], 1); }
      }
      if (j) for (let i = 0; i < sides; i++) { const a = first + (j - 1) * (sides + 1) + i, b = a + sides + 1; this.index.push(a, b, b + 1, a, b + 1, a + 1); }
    });
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute("place", new THREE.Float32BufferAttribute(this.place, 3)); g.setIndex(this.index); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, coneMaterial()); m.matrixAutoUpdate = false; return m;
  }
}

// ---------------------------------------------------------------- inside the tube

let pipeWall: THREE.Material | null = null;
/** The wall of a lava tube: benches where the river stood, a glow from the feet, and pools of light under the lamps (`lamp` + every 11 m, left and right in turn). */
const tubeMaterial = () => (pipeWall ??= patch(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), {
  key: "lavatube", uniforms: { noise: noiseUniform, time: clock }, attributes: "attribute vec3 wall;", head: `varying vec3 vAt, vUp; varying vec3 vWall; ${NOISE}`, vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = normal; vWall = wall;",
  // wall: metres along the road, from one foot over the top to the other from 0 to 1, and the length of the tube.
  color: `float s = vWall.x, a = vWall.y, foot = min(a, 1. - a); vec3 eye = normalize(vAt - cameraPosition);
    float warp = (nz(vec2(s * .019, a * 1.3)).r - .5) * .09 + (nz(vec2(s * .08, a * 4.)).g - .5) * .022;
    float lines_ = (foot + warp) * 17., bench = fract(lines_), lip = smoothstep(.0, .18, bench) * smoothstep(1., .55, bench);
    vec4 grit = nz(vec2(s * .09, a * 3.1)), big = nz(vec2(s * .016, a * .9) + 3.);
    vec3 rock = mix(vec3(.05, .018, .04), vec3(.2, .07, .085), smoothstep(.3, .7, nz(vec2(floor(lines_) * .173, s * .004)).r)) * (.55 + .9 * grit.b) * (.45 + .75 * lip) * (.7 + .6 * big.g);
    // Light that brushes the lumps.
    float bump = nz(vec2(s * .06, a * 2.2)).g - nz(vec2(s * .06 + .012, a * 2.2 + .02)).g; rock *= clamp(1. + bump * 6., .55, 1.6);
    float k = floor((s - 6.) / 11. + .5), ls = 6. + 11. * k, side = mod(k, 2.) < .5 ? .7 : .3;
    vec2 dl = vec2((s - ls) / 5.5, (a - side) / .17); float lamp = exp(-dot(dl, dl));
    vec3 c = rock * (.5 + lamp * vec3(3.2, 1.7, .9));
    // The floor is still hot: light climbs the wall.
    float heat = exp(-max(0., foot - .02) * 17.) * (.8 + .2 * sin(time * 1.6 + s * .21));
    c += vec3(.32, .045, .006) * heat * (.3 + .7 * lip) * (.4 + big.r);
    // A gutter with a slow river in it, and a few faint seams above it.
    float river = smoothstep(.074, .056, foot + warp * .35), flow = nz(vec2(s * .045 - time * .12, a * 6.)).r;
    float crust = smoothstep(.5, .66, nz(vec2(s * .13 - time * .14, foot * 26.)).g);
    c = mix(c, mix(mix(vec3(.3, .02, .006), vec3(1.35, .4, .025), smoothstep(.4, .68, flow)), vec3(.06, .008, .016), crust * .9), river);
    float seam = smoothstep(.03, .0, abs(nz(vec2(s * .031, a * 1.9) + 11.).r - .5)) * smoothstep(.3, .1, foot) * smoothstep(.45, .65, big.a);
    c += vec3(.55, .11, .01) * seam;
    float rim = pow(1. - abs(dot(normalize(vUp), eye)), 3.); c += vec3(.1, .025, .05) * rim;
    float ends = exp(-min(s, vWall.z - s) / 9.); c += rock * ends * vec3(1.6, .7, 1.1);
    diffuseColor.rgb = c;`,
}));
/** The inside of a tube through these rings, each from one foot to the other. */
export function bore(rings: readonly (readonly V3[])[], step: number): THREE.Mesh {
  const n = rings[0].length, at: number[] = [], wall: number[] = [], index: number[] = [];
  rings.forEach((ring, i) => ring.forEach((v, j) => { at.push(...v); wall.push(i * step, j / (n - 1), (rings.length - 1) * step); if (i && j) { const a = (i - 1) * n + j - 1, b = i * n + j - 1; index.push(a, b, b + 1, a, b + 1, a + 1); } }));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("wall", new THREE.Float32BufferAttribute(wall, 3)); g.setIndex(index); g.computeVertexNormals(); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, tubeMaterial()); m.matrixAutoUpdate = false; return m;
}
