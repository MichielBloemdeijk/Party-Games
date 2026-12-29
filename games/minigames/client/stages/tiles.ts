import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import { buzz } from "../../../../core/client/feel.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS, Lamps } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { Town, Traffic, streets } from "../../../../core/client/town.ts";
import { ACROSS, aimed, ASK, colAt, COUNT, DARK, fakes, gateOf, kindOf, learning, middle, rowAt, safeRow, sizeOf, TILE, wild } from "../../rules/tiles.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { drawn, G, mat, put, sign, sprite, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { CROWD, Fans, noise, type Fan } from "./fans.ts";
import { Board, clean, Ending, head, steady } from "./show.ts";

/** Where number 1, 2, 3 and so on stand at the end, seen from the finish. */
const PLACES: [number, number][] = [[0, -5.6], [-1.9, -6.2], [1.9, -6.2], [-3.6, -6.5], [3.6, -6.5], [-1, -7.9], [1, -7.9], [-2.8, -8], [2.8, -8], [-4.7, -8], [4.7, -8], [0, -9.4]];
/** How far down the street is. */
const STREET = -27;
const W = ACROSS * TILE, SHARDS = software ? 60 : 420, HANG = 0.3;
/** What every kind of run is called, and what it is about. */
const RUNS: Record<number, [name: string, why: string, color: string]> = { [COUNT]: ["COUNT", "Friends see your trap. You don't!", "#5fd0ff"], [ASK]: ["ASK A FRIEND", "Only the others know. Ask!", "#ff6fb0"], [DARK]: ["REMEMBER", "The faces go out!", "#ffc94d"] };
const RED = new THREE.Color("#ff2f4a").multiplyScalar(2.2);
const smooth = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/** Glass that you can see the street through. `pane` = how cracked it is, how much it is there, and a number to make it different. */
function glass(): THREE.Material {
  return patch(solid({ color: "#8fc4ff", roughness: 0.12, metalness: 0, transparent: true, opacity: software ? 0.55 : 1 }), {
    key: "tilesglass", uniforms: { time: clock }, attributes: "attribute vec4 pane;", head: "float vPaneA = 0.; varying vec4 vPane; varying vec2 vQ; varying vec3 vN2; uniform float time; float hs(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
    vertex: "vPane = pane; vQ = position.xz; vN2 = normal;",
    color: `float up = step(.5, vN2.y); vec2 b = abs(vQ) - ${(TILE * 0.46).toFixed(3)}; float e = max(b.x, b.y), edge = smoothstep(-.16, -.02, e); vec3 c = mix(vec3(.16, .3, .62), vec3(.55, .85, 1.), edge);
      float shine = smoothstep(.12, .0, abs(fract((vQ.x + vQ.y) * .36 + vPane.z) - .5) - .07) * .22; c += shine; if (up < .5) c = vec3(.6, .95, 1.);
      float k = vPane.x; if (k > 0.) { vec2 o = (vec2(hs(vec2(vPane.z, 1.)), hs(vec2(vPane.z, 2.))) - .5) * .5; vec2 q = vQ - o; float r = length(q), a = atan(q.y, q.x) / 6.2832 * 11. + vPane.z * 7., id = floor(a), f = abs(fract(a) - .5);
        float bend_ = (hs(vec2(id, floor(r * 3.))) - .5) * .3, line = smoothstep(.06 / (r + .15), .0, abs(f - .5 + bend_ * .4)), web = smoothstep(.05, .0, abs(fract(r * 2.6 + hs(vec2(id, 5.)) * .5) - .5) * .38);
        c = mix(c, vec3(1.35), clamp(max(line, web) * step(r, k * 1.7), 0., 1.)); vPaneA = max(line, web) * step(r, k * 1.7); }
      // The panel ahead gets a white rim behind the faces. It never gives away a trap.
      c = mix(c, vec3(1.7), smoothstep(-.13, -.06, e) * (vPane.y - 1.));
      diffuseColor.rgb = mix(c, vec3(1., .13, .2) * (.55 + .6 * edge) + max(0., c.r - 1.), vPane.w);`,
    light: "totalEmissiveRadiance += diffuseColor.rgb * (.3 + .5 * vPane.w);",
    last: `vec2 b = abs(vQ) - ${(TILE * 0.46).toFixed(3)}; float edge = smoothstep(-.2, -.02, max(b.x, b.y)); gl_FragColor.a = clamp(.3 + .55 * edge + vPaneA + .25 * vPane.w, 0., .96) * min(1., vPane.y);`,
  });
}
/** A coin with the face of somebody: their colour, a visor and two eyes. */
const coin = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: clock }, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  vertexShader: "attribute vec3 tint; varying vec2 p; varying vec3 c; varying float s; void main() { p = position.xz; c = tint; s = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }",
  fragmentShader: `varying vec2 p; varying vec3 c; varying float s; uniform float time; float box(vec2 q, vec2 b, float r) { q = abs(q) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
    void main() { float r = length(p), e = fwidth(r) * 1.2; if (r > 1.) discard; vec3 k = mix(c * 1.12 + .05, c * .8, smoothstep(-.7, .9, p.y)); float visor = box(p - vec2(0., .06), vec2(.62, .36), .3); k = mix(k, vec3(.03, .035, .1), smoothstep(e, -e, visor));
      float blink = step(.04, fract(time * .23 + s)); vec2 q = vec2(abs(p.x) - .26, p.y - .06); k = mix(k, vec3(1.), smoothstep(e, -e, box(q, vec2(.1, mix(.03, .19, blink)), .1)));
      float ring = smoothstep(.8 - e, .8 + e, r); k = mix(k, vec3(.02, .025, .09), ring); gl_FragColor = vec4(k, smoothstep(1., 1. - e * 1.5, r));
      // Somebody is missing here: a ring of dashes with a question mark.
      if (c.r < 0.) { float a = atan(p.y, p.x), d = abs(r - .8) - .09, dash = abs(fract(a / 6.2832 * 9. + time * .12) - .5) - .3; vec2 u = p * vec2(1., -1.) * 1.15; float h = max(abs(length(u - vec2(0., .24)) - .24) - .085, min(-(u.y - .24), -(u.x + .02)) > 0. ? 1. : -1.);
        h = min(h, max(max(abs(u.x) - .085, u.y - .02), -.24 - u.y)); h = min(h, length(u - vec2(0., -.42)) - .11); float in_ = max(smoothstep(e, -e, d) * smoothstep(.03, -.03, dash), smoothstep(e, -e, h)), back = max(smoothstep(e, -e, abs(r - .8) - .15) * smoothstep(.09, .03, dash), smoothstep(e, -e, h - .07)); gl_FragColor = vec4(mix(vec3(.02, .025, .09), vec3(1.), in_), max(in_, back * .8)); }
      #include <colorspace_fragment>
    }`,
});

/** What a run is about, as a drawing. `many` = how many faces a tile has when nobody is missing. */
function lesson(kind: number, me: string, others: string[], many: number): string {
  const tile = (x: number, inside: string) => `<rect x="${x}" y="4" width="104" height="104" rx="13" fill="#2a4fa0" stroke="#0b1030" stroke-width="5"/><rect x="${x + 6}" y="10" width="92" height="92" rx="9" fill="none" stroke="#8fd2ff" stroke-width="5"/>${inside}`;
  const n = Math.max(1, Math.min(4, many)), at = (i: number, x: number): [number, number] => n === 1 ? [x + 52, 56] : [x + 31 + (i % 2) * 42, n < 3 ? 56 : 35 + Math.floor(i / 2) * 42], size = n === 1 ? 26 : 17, face = (i: number, x: number) => head(...at(i, x), size, others[i % Math.max(1, others.length)] ?? "#9aa3b8");
  const gap = (x: number) => { const [a, b] = at(n - 1, x); return `<circle cx="${a}" cy="${b}" r="${size}" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="9 7"/><text x="${a}" y="${b + size * 0.45}" text-anchor="middle" font-size="${size * 1.3}" font-weight="900" fill="#fff">?</text>`; };
  const arrow = (x: number) => `<path d="M${x} 56h26m-13-15 15 15-15 15" fill="none" stroke="#ffc94d" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`, all = (k: number, x: number) => Array.from({ length: k }, (_, i) => face(i, x)).join("");
  // The same tile twice: your own face is on their screen, and not on yours.
  const word = (x: number, text: string) => `<text x="${x}" y="134" text-anchor="middle" font-size="24" font-weight="900" fill="#fff">${text}</text>`, tall = kind === COUNT ? 142 : 114;
  const body = kind === COUNT ? tile(4, all(n - 1, 4) + head(...at(n - 1, 4), size, me)) + word(56, "THEY SEE") + `<g transform="translate(132 0)">${tile(4, all(n - 1, 4) + gap(4))}</g>` + word(188, "YOU SEE")
    : kind === ASK ? tile(4, `<circle cx="56" cy="56" r="26" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="11 8"/><text x="56" y="70" text-anchor="middle" font-size="40" font-weight="900" fill="#fff">?</text>`) + `<path d="M132 14h86q12 0 12 12v30q0 12-12 12h-34l-16 16 2-16h-38q-12 0-12-12V26q0-12 12-12z" fill="#fff" stroke="#0b1030" stroke-width="5"/><text x="175" y="54" text-anchor="middle" font-size="36" font-weight="900" fill="#e0244f">NO!</text>` + head(210, 92, 16, others[0] ?? "#9aa3b8")
      : tile(4, all(n, 4)) + arrow(124) + `<g transform="translate(152 0)">${tile(4, "")}</g>`;
  return `<svg viewBox="0 0 ${kind === DARK ? 264 : 244} ${tall}" style="height:calc(${(innerHeight < 500 ? 62 : 84) * (tall / 114)} * var(--u));width:auto;font-family:var(--title)">${body}</svg>`;
}

/** A bridge of glass between two towers, high above a city at night. On every tile you see who would fall there, but never that it is you. */
export class TileStage extends Stage {
  override readonly mood: [Mood, StudioOptions] = ["night", { look: { key: "#cfd6ff", power: 2.7, from: [-0.5, 0.9, 0.12], sky: "#8d97e8", ground: "#a05a72", fill: 1.35, haze: "#3c3078", hazeFrom: 34, hazeTo: 130, edgePower: 1.6 } }];
  override readonly together = false;
  private panes?: THREE.InstancedMesh; private pane!: THREE.InstancedBufferAttribute;
  private bars?: THREE.InstancedMesh; private neon?: THREE.InstancedMesh; private plates?: THREE.InstancedMesh;
  private coins?: THREE.InstancedMesh; private coinRow: number[][] = []; private coinAt: { x: number; z: number; r: number; row: number; col: number; /** Its larger footprint when the player approaches. */ sx: number; sz: number; sr: number }[] = [];
  /** For every tile how much its faces have grown, and for every row how much they are lit. */
  private stand: number[] = []; private lit: number[] = [];
  private gates!: THREE.InstancedMesh; private wide: number[] = []; private openedAt = new Map<number, number>(); private sign = new THREE.Group(); private signText = ""; private board!: Board; private told = -2; private finish = new THREE.Group();
  private shards!: THREE.InstancedMesh; private bits: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; s: number; t: number }[] = []; private nextBit = 0;
  private more = new THREE.Group(); private far = new THREE.Group();
  private made = ""; private rows = 0;
  /** Seconds since all of it began to come down, or -1. */
  private crash = -1; private ending = new Ending(); private names: THREE.Mesh[] = []; private red = 0; private doom = 0;
  /** Seconds since a row began to fall. */
  private down: number[] = [];
  /** Open tiles: seconds since they broke, and how long they stay open. */
  private open = new Map<number, { t: number; end: number; burst: boolean }>();
  private dirty = new Set<number>();
  private traffic!: Traffic; private lamps!: Lamps; private fans?: Fans; private ship = new THREE.Group(); private beams: THREE.Mesh[] = []; private cannons: [number, number][] = [];
  private o = new THREE.Object3D(); private c = new THREE.Color(); private low = 0; private wind = 0; private party = 0; private crosses: { s: THREE.Sprite; t: number }[] = []; private done = 0;

  build(): void {
    this.root.add(this.more, this.far);
    const shard = new THREE.BufferGeometry(); shard.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0.4, 0.55, 0, 0.3, -0.05, 0, -0.6, -0.5, 0.06, 0.4, 0.55, 0.06, 0.3, -0.05, 0.06, -0.6], 3)); shard.setIndex([0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 2, 0, 3, 2, 3, 5]); const flat = shard.toNonIndexed(); shard.dispose(); flat.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: "#bfe6ff", emissive: "#5fa8e8", emissiveIntensity: 0.55, roughness: 0.1, transparent: true, opacity: 0.82, side: THREE.DoubleSide });
    this.shards = new THREE.InstancedMesh(flat, m, SHARDS); this.shards.frustumCulled = false; this.shards.count = 0; this.shards.userData.free = () => { flat.dispose(); m.dispose(); this.shards.dispose(); }; this.root.add(this.shards);
    this.board = new Board("flag", "24%"); this.root.add(this.sign);
    const map = drawn(256, () => {}), sm = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, toneMapped: false }), sg = new THREE.PlaneGeometry(1.7, 1.7);
    for (const x of [-1, 1]) { const o = new THREE.Mesh(sg, sm); o.position.set(x * (W / 2 + 1.1), 1.95, 0); o.rotation.x = -0.45; this.sign.add(o); }
    this.sign.userData.free = () => { map.dispose(); sm.dispose(); sg.dispose(); }; this.sign.userData.map = map;
    this.lay();
  }
  /** What the gate says: how long it is still closed, and who is there. */
  private write(big: string, small: string, color: string): void {
    const key = big + small + color; if (key === this.signText) return; this.signText = key;
    const map = this.sign.userData.map as THREE.CanvasTexture, g = (map.image as HTMLCanvasElement).getContext("2d")!, s = 256;
    g.clearRect(0, 0, s, s); g.fillStyle = "#140f33"; g.strokeStyle = color; g.lineWidth = 14; g.beginPath(); g.roundRect(12, 12, s - 24, s - 24, 46); g.fill(); g.stroke();
    g.fillStyle = "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 ${big.length > 2 ? 92 : 138}px system-ui, sans-serif`; g.fillText(big, s / 2, small ? s * 0.42 : s * 0.52); g.fillStyle = color; g.font = "900 46px system-ui, sans-serif"; g.fillText(small, s / 2, s * 0.79); map.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the city

  private city(end: number): void {
    const far = this.far, light = this.k.mobile || software, rnd = dice(23), XS = [0, -31, 31, -62, 62], ZS = [21, -21, -63, -105], wide = 8;
    const town = new Town({ street: STREET, lit: 0.46, haze: "#c2566a", seed: 5, walls: ["#5a4f8e", "#6b4a80", "#46568f", "#7a4f74", "#4d6a94", "#5e4a94"], roofs: ["#4c3f7c", "#5b4076"] });
    const stage = new THREE.Group(), stone = surface("paint", { color: "#8d86b8", wear: 1 }), dark = surface("metal", { color: "#4a5280" });
    const solid_ = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number, turn = 0) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.rotation.y = turn; o.castShadow = o.receiveShadow = true; stage.add(o); return o; };
    // The two towers that the bridge hangs between.
    for (const [z, d, w, color] of [[7.5, 15, 17, "#5d5196"], [end - 9, 18, 19, "#6a4a86"]] as const) {
      town.walls(0, z, w, d, STREET, -0.9, color); town.box(0, -0.75, z, w + 0.8, 0.4, d + 0.8 - (z > 0 ? 0.8 : 0.8), "#a79fd0");
      solid_(bevel(w, 0.6, d, 0.05), surface("tiles", { color: z > 0 ? "#6f78b8" : "#7a6bb0", second: z > 0 ? "#666fae" : "#7263a6", size: 1.5 }), 0, -0.3, z);
      for (const s of [-1, 1]) solid_(bevel(0.4, 0.75, d, 0.06), stone, s * (w / 2 - 0.2), 0.36, z);
      for (const s of [-1, 1]) solid_(bevel((w - W) / 2 - 0.2, 0.75, 0.4, 0.06), stone, s * (W / 4 + w / 4 + 0.1), 0.36, z > 0 ? 0.2 : end - 0.2);
      solid_(bevel(w, 0.75, 0.4, 0.06), stone, 0, 0.36, z > 0 ? z + d / 2 - 0.2 : z - d / 2 + 0.2);
    }
    // Things on the first roof: machines, a hatch with light, plants.
    for (const [x, z] of [[-7, 4], [-7, 6.4], [7.1, 8]]) { solid_(bevel(1.1, 0.9, 1.5, 0.06), dark, x, 0.45, z); solid_(puck(0.4, 0.08, 0.02, 20), mat("#1f2342"), x, 0.94, z); }
    solid_(bevel(1.5, 0.5, 2, 0.05), stone, 7, 0.25, 3.6); solid_(bevel(1.2, 0.08, 1.7, 0.02), mat("#ffc46a", { glow: 1.6 }), 7, 0.53, 3.6);
    // The avenue goes below the bridge. Towers stand along it, low next to the bridge and high further away.
    const blocks: [number, number][] = [[-22, 22], [-64, 20], [20, 22]];
    for (const side of [-1, 1]) for (const [mid] of [[0], [-42], [-84], [42]] as const) for (const [x, w] of [[9.6, 8.6], [18.6, 8.2], [40, 8.6], [49, 8.2]] as const) for (const k of [-1, 0, 1]) {
      const z = mid + k * 11 + (rnd() - 0.5), d = 10 - rnd() * 1.4; if (z > 24 || (light && x > 30 && k === 0)) continue;
      const beyond = z < end - 22, h = x < 12 ? -13 + rnd() * 7 : x < 25 ? -10 + rnd() * 10 : -6 + rnd() * 15;
      if (x < 12 && ((z > -4 && z < 20) || (z < end + 6 && z > end - 20))) continue;
      town.house({ x: side * x, z, w: w - rnd(), d, top: beyond ? h + 5 + rnd() * 9 : h, roof: "flat" });
    }
    for (const x of [-9, 0, 9]) town.house({ x, z: end - 34 - rnd() * 4, w: 8, d: 9, top: -6 + rnd() * 13, roof: "flat" });
    void blocks;
    far.add(town.mesh(), streets(STREET, XS, ZS, wide, "#3a3066", "#ffab5e", 150), skyline("city", { ...LOOKS.night, haze: "#4a3888" }, { near: 105, far: 170, layers: 3, high: 13, foot: STREET, color: "#231e58" }));
    this.traffic = new Traffic(STREET, [0, 0, -31, 31], ZS, wide, light ? 40 : 110, 90); far.add(this.traffic.obj);
    this.lamps = new Lamps(96); far.add(this.lamps.obj);
    this.lamps.add({ x: 7, y: 0.7, z: 3.6, color: "#ffb45e", size: 2.4, pool: 4, power: 0.8 });
    for (const s of [-1, 1]) for (const z of [-0.2, end + 0.2]) { solid_(bevel(0.34, 5, 0.34, 0.05), dark, s * (W / 2 + 0.45), 2.4, z + (z < -1 ? -0.5 : 0.5)); solid_(G.ball, mat("#ffd98a", { glow: 2.4 }), s * (W / 2 + 0.45), 5.05, z + (z < -1 ? -0.5 : 0.5)).scale.setScalar(0.24); this.lamps.add({ x: s * (W / 2 + 0.45), y: 5.05, z: z + (z < -1 ? -0.5 : 0.5), color: "#ffc070", size: 1.8, pool: 5, power: 0.75 }); }
    // Street lamps, right below the glass. They are what you see when you look down.
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) this.lamps.add({ x: s * 3.4, y: STREET + 3, z: 4 - i * 9 + s * 2, floor: STREET, color: i % 3 === 2 ? "#ff8f6a" : "#ffb45a", size: 3.4, pool: 9, power: 1.15 });
    // Cables from tower to tower, with bulbs. They stay when the bridge does not.
    for (const s of [-1, 1]) {
      const x = s * (W / 2 + 0.45), sag = (z: number) => 1.15 + 3.7 * ((z - end / 2) / (end / 2)) ** 2, pts = Array.from({ length: 30 }, (_, i) => { const z = 0.5 + ((end - 1) * i) / 29; return new THREE.Vector3(x, sag(Math.max(end, Math.min(0, z))), z); }), g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.06, 6);
      const o = solid_(g, mat("#b9c2f0"), 0, 0, 0); o.userData.own = g; this.trash.push(g);
      for (let i = 1; i < 20; i++) { const z = (end * i) / 20, h = sag(z); solid_(G.box, mat("#8f98cf"), x, h / 2 - 0.1, z).scale.set(0.035, h, 0.035); if (i % 2) { const color = i % 4 === 1 ? "#ffcf7a" : "#ff9fc8"; solid_(G.low, mat(color, { glow: 2.4 }), x, h - 0.12, z).scale.setScalar(0.1); this.lamps.add({ x, y: h - 0.12, z, color, size: 0.8, pool: 0, power: 0.55 }); } }
    }
    // The finish: a gate of light, a landing place, people who came to watch, and cannons.
    const pad = drawn(512, (g, s) => { g.clearRect(0, 0, s, s); g.strokeStyle = "#ffe9a8"; g.lineWidth = s * 0.035; g.beginPath(); g.arc(s / 2, s / 2, s * 0.44, 0, 7); g.stroke(); g.fillStyle = "#ffe9a8"; g.font = `900 ${s * 0.5}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("1", s / 2, s * 0.53); });
    const padM = new THREE.MeshBasicMaterial({ map: pad, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), padO = new THREE.Mesh(G.plane, padM); padO.position.set(0, 0.02, end - 5.6); padO.scale.set(6.4, 1, 6.4); far.add(padO); this.trash.push(pad, padM);
    const board = drawn(1024, (g, s) => { g.fillStyle = "#1a1140"; g.fillRect(0, 0, s, s); g.fillStyle = "#ffd95e"; g.font = `900 ${s * 0.2}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 10; g.fillText("FINISH", s / 2, s * 0.11); g.strokeStyle = "#ff6fae"; g.lineWidth = 12; g.strokeRect(12, 12, s - 24, s * 0.2 - 12); });
    board.repeat.set(1, 0.215); board.offset.set(0, 0.785); const boardM = new THREE.MeshBasicMaterial({ map: board, color: new THREE.Color(1.5, 1.5, 1.5) }), boardG = new THREE.PlaneGeometry(8.6, 1.85), boardO = new THREE.Mesh(boardG, boardM); boardO.position.set(0, 0, 0.27); this.finish = new THREE.Group(); this.finish.position.set(0, 3.2, end - 1.3); this.finish.add(boardO, new THREE.Mesh(bevel(9, 2.1, 0.4, 0.08), dark)); far.add(this.finish); this.trash.push(board, boardM, boardG);
    for (const s of [-1, 1]) { solid_(bevel(0.42, 3.6, 0.42, 0.06), dark, s * 4.2, 1.7, end - 1.3); solid_(bevel(0.1, 3.2, 0.1, 0.02), mat("#ff6fae", { glow: 2.2 }), s * 3.95, 1.7, end - 1.05); this.lamps.add({ x: s * 3.9, y: 2, z: end - 0.9, color: "#ff5fa8", size: 2, pool: 4, power: 0.7 }); }
    const spots: Fan[] = []; for (let row = 0; row < 3; row++) { solid_(bevel(15, 0.55 * (row + 1), 1.3, 0.05), stone, 0, 0.275 * (row + 1), end - 11.4 - row * 1.3); for (let i = 0; i < 15; i++) spots.push({ x: (i - 7) * 0.96 + (rnd() - 0.5) * 0.3, y: 0.55 * (row + 1), z: end - 11.4 - row * 1.3, turn: (rnd() - 0.5) * 0.4, size: 0.95 + rnd() * 0.2, color: CROWD[Math.floor(rnd() * CROWD.length)], ...(rnd() < 0.3 ? { foam: ["#ffd95e", "#ff8fb8", "#8fe0ff"][i % 3] } : {}) }); }
    this.fans = new Fans(spots); far.add(this.fans.obj);
    this.cannons = [[-6.6, end - 3], [6.6, end - 3]]; for (const [x, z] of this.cannons) { const o = solid_(puck(0.34, 1.3, 0.05, 16, 0.26), mat("#ff5f86"), x, 0.75, z); o.rotation.z = x > 0 ? 0.4 : -0.4; solid_(bevel(0.8, 0.3, 0.8, 0.05), dark, x, 0.15, z); }
    // Lights that search the sky.
    const cone = new THREE.ConeGeometry(4.5, 60, 24, 1, true).translate(0, -30, 0).rotateX(Math.PI), beam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: "varying float h; varying vec3 n, v; void main() { h = position.y / 60.; vec4 m = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-m.xyz); gl_Position = projectionMatrix * m; }", fragmentShader: "varying float h; varying vec3 n, v; void main() { float k = pow(abs(dot(n, v)), 2.) * pow(1. - h, 1.6) * .3; gl_FragColor = vec4(vec3(.75, .85, 1.) * k, 0.); }" }); this.trash.push(cone, beam);
    if (!software) for (const x of [-8.6, 8.6]) { const b = new THREE.Mesh(cone, beam); b.position.set(x, 0.6, end - 15); b.frustumCulled = false; far.add(b); this.beams.push(b); }
    // An airship that has something to say.
    const S = this.ship, hull = new THREE.Group(), skin = surface("paint", { color: "#ff7f9f", own: true }); const g = new THREE.SphereGeometry(1, 32, 20); this.trash.push(g);
    put(hull, g, skin, 0, 0, 0, [6.2, 2, 2], false); put(hull, G.ball, mat("#ffe2b0"), 5.75, 0, 0, [0.6, 0.75, 0.75], false); put(hull, G.box, mat("#5a3f86"), 0, -2.15, 0, [2.6, 0.7, 0.9], false); for (const [y, z] of [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]]) put(hull, G.box, mat("#ffd95e"), -5, y, z, [1.7, y ? 1.7 : 0.12, z ? 1.7 : 0.12], false); put(hull, G.box, mat("#ffcf7a", { glow: 1.8 }), 0, -2.1, 0.47, [2.2, 0.24, 0.02], false); S.add(still(hull));
    const text = drawn(1024, (c, s) => { c.fillStyle = "#17103a"; c.fillRect(0, 0, s, s); c.fillStyle = "#7dffd0"; c.font = `900 ${s * 0.105}px ui-monospace, monospace`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("DON'T LOOK DOWN", s / 2, s * 0.085); }); text.repeat.set(1, 0.17); text.offset.set(0, 0.83); const textM = new THREE.MeshBasicMaterial({ map: text, color: new THREE.Color(1.6, 1.6, 1.6) }), textG = new THREE.PlaneGeometry(7.4, 1.25); this.trash.push(text, textM, textG);
    const led = new THREE.Mesh(textG, textM); led.position.set(0, 0, 2.02); S.add(led); far.add(S);
    far.add(still(stage));
  }
  private trash: { dispose(): void }[] = [];

  // ---------------------------------------------------------------- the bridge

  /** Lays the tiles of this round. */
  private lay(): void {
    const s = this.k.state(), size = sizeOf(s), key = `${s.beat}:${size?.n}:${size?.a}:${this.k.me}:${[...s.players.values()].map((p) => p.tag + p.name).join()}`;
    if (!size || key === this.made) return;
    const again = this.rows === size.n; this.made = key; this.clear(!again);
    const rows = (this.rows = size.n), end = -rows * TILE;
    if (!again) this.city(end);
    this.down = Array.from({ length: rows }, () => -1); this.open.clear(); this.stand = Array.from({ length: rows * ACROSS }, () => 0); this.lit = this.down.map(() => 1); this.openedAt.clear(); this.told = -2;
    const inst = (geo: THREE.BufferGeometry, m: THREE.Material, n: number, free = false) => { const o = new THREE.InstancedMesh(geo, m, n); o.frustumCulled = false; o.receiveShadow = true; o.userData.free = () => { o.dispose(); if (free) { geo.dispose(); m.dispose(); } }; this.more.add(o); return o; };
    const paneG = bevel(TILE * 0.92, 0.14, TILE * 0.92, 0.03).clone(); this.pane = new THREE.InstancedBufferAttribute(new Float32Array(rows * ACROSS * 4), 4); paneG.setAttribute("pane", this.pane);
    this.panes = inst(paneG, glass(), rows * ACROSS, true); this.panes.renderOrder = 1;
    this.bars = inst(G.box, surface("metal", { color: "#4c5a9c", rough: 0.4 }), rows * (ACROSS + 2)); this.bars.castShadow = true;
    this.neon = inst(G.box, new THREE.MeshBasicMaterial({ color: "#ffffff" }), rows * 2);
    this.plates = inst(bevel(W + 0.3, 0.3, TILE * 0.97, 0.05), surface("metal", { color: "#46b58c", second: "#3fa982", size: 1.05 }), Math.ceil(rows / 5)); this.plates.castShadow = true;
    const own = s.players.get(this.k.me)?.tag ?? 0, colors = new Map([...s.players].map(([id, p]) => [p.tag, this.k.color(id)])), tint: string[] = []; this.coinAt = [];
    for (let r = 0; r < rows; r++) {
      const odd = wild(r, rows);
      for (const k of [0, 1]) this.neon.setColorAt(r * 2 + k, this.c.set(safeRow(r, rows) ? "#5dffb4" : odd ? "#ff4f9a" : "#4fc3ff").multiplyScalar(1.9));
      for (let c = 0; c < ACROSS; c++) {
        const { x, y } = middle(r, c), i = r * ACROSS + c; this.pane.setXYZW(i, 0, safeRow(r, rows) ? 0 : 1, (i * 0.377) % 1, 0);
        // Faces belong on individual screens only. TV shows the glass and actual breaks.
        if (safeRow(r, rows) || this.k.watch) continue;
        const seen = fakes(s.beat, r, c, size.a, size.v, odd).filter((t) => t !== own), most = size.v + (odd ? 1 : 0), per = Math.ceil(Math.sqrt(most)), lines = Math.ceil(most / per);
        const rad = Math.min(most < 2 ? 0.6 : 0.44, 0.88 / per), gap = rad * 2.1, big = Math.min(rad * 1.24, 0.92 / per);
        // A hole in the row of faces would give it away, so they always start at the same corner.
        // In the very first row you also see that somebody is missing. After that you have to count.
        if (r === 0 && !odd && seen.length < most) seen.push(-1);
        seen.forEach((t, k) => {
          const dx = (k % per) - (per - 1) / 2, dz = Math.floor(k / per) - (lines - 1) / 2;
          this.coinAt.push({ x: x + dx * gap, z: y + dz * gap, r: rad, row: r, col: c, sx: x + dx * big * 2.1, sz: y + dz * big * 2.1, sr: big });
          tint.push(t < 0 ? "" : colors.get(t) ?? "#9aa3b8");
        });
      }
    }
    const n = Math.max(1, this.coinAt.length), g = G.spot.clone(), at = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); tint.forEach((t, i) => { if (t) this.c.set(t).toArray(at.array as Float32Array, i * 3); else at.setXYZ(i, -1, -1, -1); }); this.coinRow = this.down.map(() => []); this.coinAt.forEach((d, i) => this.coinRow[d.row].push(i)); g.setAttribute("tint", at);
    this.coins = inst(g, coin(), n, true); this.coins.count = this.coinAt.length; this.coins.renderOrder = 2;
    for (let r = 0; r < rows; r++) this.row(r);
    // What the next run is about and how far it still is, painted on the safe rows.
    this.names = []; for (let r = 4; r < rows - 1; r += 5) {
      const [name, , color] = RUNS[kindOf(r + 1, rows)], map = drawn(1024, (c, s2) => { c.clearRect(0, 0, s2, s2); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#0f2f33"; c.beginPath(); c.roundRect(4, 4, s2 - 8, s2 * 0.2 - 8, 60); c.fill(); c.fillStyle = color; c.font = `900 ${s2 * 0.125}px system-ui, sans-serif`; c.fillText(`NEXT   ›   ${name}`, s2 / 2, s2 * 0.107, s2 * 0.92); }); map.repeat.set(1, 0.2); map.offset.set(0, 0.8);
      const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -2 }), o = new THREE.Mesh(G.plane, m), { y } = middle(r, 2); o.scale.set(8, 1, 1.6); o.position.set(0, 0.012, y); o.userData.row = r; o.userData.free = () => { map.dispose(); m.dispose(); }; this.names.push(o); this.more.add(o);
    }
    // The gates: a post at both sides, and three beams of light that slide away.
    const n5 = Math.max(1, Math.ceil(rows / 5) - 1); this.gates = inst(G.box, new THREE.MeshBasicMaterial({ color: "#ffffff" }), n5 * 6); this.gates.receiveShadow = false; this.wide = Array.from({ length: n5 }, () => 1);
    const posts = inst(bevel(0.36, 1.9, 0.36, 0.05), surface("metal", { color: "#39406e" }), n5 * 2); posts.castShadow = true;
    for (let i = 0; i < n5; i++) for (const k of [0, 1]) { this.o.position.set((k ? 1 : -1) * (W / 2 + 0.42), 0.55, -(i + 1) * 5 * TILE); this.o.rotation.set(0, 0, 0); this.o.scale.setScalar(1); this.o.updateMatrix(); posts.setMatrixAt(i * 2 + k, this.o.matrix); }
    this.bar();
  }
  /** The beams of all gates, as wide as they are now. */
  private bar(): void {
    const g = gateOf(this.k.state()), v = g?.v ?? 9;
    this.wide.forEach((w, i) => { const now = !!g && g.n === (i + 1) * 5, color = w < 0.99 ? "#5dffa0" : now && v <= 3 ? "#ffb53d" : "#ff3d64"; for (let b = 0; b < 3; b++) for (const k of [0, 1]) { const long = (W / 2) * w, x = (k ? 1 : -1) * (W / 2 - long / 2); this.o.position.set(x, 0.3 + b * 0.36, -(i + 1) * 5 * TILE); this.o.rotation.set(0, 0, 0); this.o.scale.set(w < 0.02 ? 0 : long, 0.075, 0.075); this.o.updateMatrix(); const n = i * 6 + b * 2 + k; this.gates.setMatrixAt(n, this.o.matrix); this.gates.setColorAt(n, this.c.set(color).multiplyScalar(1.7)); } });
    this.gates.instanceMatrix.needsUpdate = true; if (this.gates.instanceColor) this.gates.instanceColor.needsUpdate = true;
  }
  private clear(all: boolean): void {
    const empty = (g: THREE.Group) => { for (const o of [...g.children]) { o.traverse((c) => c.userData.free?.()); o.removeFromParent(); } };
    this.crosses.length = 0; empty(this.more); if (!all) return;
    empty(this.far); this.ship.clear(); this.beams = []; for (const t of this.trash) t.dispose(); this.trash = [];
  }
  override dispose(): void { this.clear(true); this.board.dispose(); this.sign.userData.free(); }

  private base = new THREE.Matrix4(); private now = new THREE.Matrix4(); private turn = new THREE.Euler(); private hid = false;
  private set(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, hide = false): void {
    const o = this.o; o.position.set(x, y, z); o.rotation.set(0, 0, 0); if (hide || this.hid) o.scale.setScalar(0); else o.scale.set(sx, sy, sz);
    o.updateMatrix(); mesh.setMatrixAt(i, this.now.multiplyMatrices(this.base, o.matrix)); mesh.instanceMatrix.needsUpdate = true;
  }
  /** Puts everything of one row where it belongs: in place, shaking, or on its way down. */
  private row(r: number): void {
    const o = this.o, t = this.down[r], rows = this.rows, size = sizeOf(this.k.state()), next = t < 0 && size && size.r > 0 && r < this.doom && this.k.state().phase === "playing" ? Math.max(0, 1 - Math.max(0, r - size.r) / 2.5) : 0;
    // Before it goes, everything that is lost shakes and gets red.
    const alarm = t < 0 && r < this.doom ? this.red : 0, wob = Math.max(next, alarm * 0.55);
    const drop = t < 0 ? 0 : 12 * t * t, roll = t < 0 ? 0 : t * (r % 2 ? 0.9 : -0.8), pitch = t < 0 ? 0 : t * (0.5 + (r % 3) * 0.35), z0 = -(r + 0.5) * TILE, jig = wob ? Math.sin(this.time * 47 + r * 1.9) * 0.04 * wob : 0; this.hid = t > 2.2;
    this.base.makeRotationFromEuler(this.turn.set(pitch, 0, roll + jig * 0.3)).setPosition(jig, -drop - wob * 0.06, z0);
    const safe = safeRow(r, rows), hot = t < 0 ? Math.max(next, alarm * (0.62 + 0.38 * Math.sin(this.time * 13 - r * 0.9))) : 0.8;
    for (let c = 0; c < ACROSS; c++) {
      const x = (c - 2) * TILE, i = r * ACROSS + c, hole = this.open.get(i), back = hole ? smooth((hole.t - hole.end + 0.4) / 0.4) : 1, gone = !!hole && hole.t > HANG && back <= 0;
      this.pane.setY(i, 1 + this.stand[i]);
      this.pane.setX(i, hole && hole.t < HANG ? 0.25 + (hole.t / HANG) * 0.75 : next * 0.55 + alarm * 0.3); this.pane.setW(i, hot); this.set(this.panes!, i, x, -0.07 - (hole && hole.t > HANG ? (1 - back) * 0.5 : 0), 0, hole && hole.t > HANG ? back : 1, 1, hole && hole.t > HANG ? back : 1, safe || gone || t > 0.12);
    }
    this.pane.needsUpdate = true;
    if (safe) this.set(this.plates!, Math.floor(r / 5), 0, -0.15, 0, 1, 1, 1);
    const B = ACROSS + 2; this.set(this.bars!, r * B, 0, -0.13, -TILE / 2, W + 0.24, 0.2, 0.13, false);
    for (let i = 0; i <= ACROSS; i++) this.set(this.bars!, r * B + 1 + i, (i - ACROSS / 2) * TILE, -0.13, 0, i % ACROSS ? 0.12 : 0.22, i % ACROSS ? 0.18 : 0.3, TILE, safe && i % ACROSS > 0);
    this.c.set(safe ? "#5dffb4" : wild(r, rows) ? "#ff4f9a" : "#4fc3ff").multiplyScalar(1.9); if (hot > 0) this.c.lerp(RED, Math.min(1, hot * 1.3));
    for (const k of [0, 1]) { this.set(this.neon!, r * 2 + k, (k ? 1 : -1) * (W / 2 + 0.13), 0.02, 0, 0.07, 0.07, TILE * 0.9); this.neon!.setColorAt(r * 2 + k, this.c); } this.neon!.instanceColor!.needsUpdate = true;
    const on = this.lit[r];
    for (const i of this.coinRow[r]) {
      const d = this.coinAt[i], up = smooth(this.stand[r * ACROSS + d.col]), h = this.open.get(r * ACROSS + d.col), k = (h && h.t > HANG ? smooth((h.t - h.end + 0.4) / 0.4) : 1) * on * (t > 0.12 ? 0 : 1), size = d.r + (d.sr - d.r) * up;
      o.position.set(d.x + (d.sx - d.x) * up, 0.015 + 0.035 * up, d.z - z0 + (d.sz - d.z) * up);
      o.rotation.set(0, 0, 0); if (k <= 0.01 || this.hid) o.scale.setScalar(0); else o.scale.set(size * k, 1, size * k); o.updateMatrix(); this.coins!.setMatrixAt(i, this.now.multiplyMatrices(this.base, o.matrix)); this.coins!.instanceMatrix.needsUpdate = true;
    }
    if (safe && t >= 0) for (const p of this.names) if (p.userData.row === r) p.visible = false;
  }
  private shatter(x: number, z: number, n: number, v = 1): void {
    for (let i = 0; i < n; i++) {
      const k = this.nextBit++ % SHARDS, a = ((i * 2.4) % 6.28), d = Math.sqrt((i + 0.5) / n) * TILE * 0.52, b = (this.bits[k] ??= { p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1, t: 0 });
      b.p.set(x + Math.cos(a) * d, -0.05, z + Math.sin(a) * d); b.v.set(Math.cos(a) * d * 2.2 * v, (Math.random() * 4.5 - 0.5) * v, Math.sin(a) * d * 2.2 * v); b.r.set(0, a, 0); b.w.set((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 11); b.s = 0.28 + Math.random() * 0.5; b.t = 2.6;
    }
  }

  // ---------------------------------------------------------------- every frame

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind !== "no") return null;
    const g = new THREE.Group(), s = sprite(1), m = bubble().clone(); m.color.set(this.k.color(t.owner)).lerp(this.c.set("#ffffff"), 0.12); s.material = m; g.userData.free = () => m.dispose(); s.center.set(0.5, 0.06); g.add(s); g.userData.t = 0;
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const s = o.children[0] as THREE.Sprite, k = (o.userData.t += dt), pop = Math.min(1, k * 5), end = Math.min(1, t.v * 4);
    o.position.y = 0.15; s.scale.setScalar(1.75 * (pop < 1 ? 1.3 * pop : 1 + 0.3 * Math.exp(-(k - 0.2) * 9)) * end); s.material.rotation = Math.sin(k * 14) * 0.13 * Math.exp(-k * 2.2);
  }
  override player(a: Actor, p: Player, pose: HeroPose): void {
    const s = this.k.state(), own = a.own, o = a.hero.obj, over = s.phase === "results", crash = this.crash >= 0;
    if (s.phase === "countdown") own.lost = false;
    if (p.z < 0) {
      // First the glass cracks and you look at it. Then you go. When everything comes down there is no time to look.
      const wait = crash ? 0 : HANG + 0.06, t = (own.air = (own.air ?? 0) + pose.dt), late = Math.max(0, t - wait), k = p.tag * 2.4;
      if (!late) { pose.body = t > 0.12 ? "cheer" : "stand"; pose.speed = 0; pose.arms = "up"; pose.spin = Math.sin(t * 90) * 0.07; o.position.set(own.fx ?? a.x, 0, own.fy ?? a.y); }
      else if (crash) { pose.body = "fall"; pose.spin = late * (4 + Math.sin(k) * 3); pose.lean = late * (3 + Math.cos(k) * 1.5); o.position.set((own.fx ?? a.x) + Math.sin(k) * 1.6 * late, 3.6 * late - 8.5 * late * late, (own.fy ?? a.y) + Math.cos(k) * late); own.lost = true; }
      else { pose.body = "fall"; pose.spin = late * 7; pose.lean = late * 2.2; o.position.set(own.fx ?? a.x, -13 * late * late - 2 * late, own.fy ?? a.y); }
      own.deep = o.position.y;
    } else { own.air = 0; own.deep = 0; own.fx = a.x; own.fy = a.y; }
    if (p.hold === "lift") { pose.body = "fall"; pose.speed = 0; pose.aim = Math.PI / 2 + Math.sin(this.time * 2 + p.tag) * 0.5; pose.lean = Math.sin(this.time * 4 + p.tag) * 0.16; }
    else if (p.hold) { pose.body = "cheer"; pose.aim = Math.PI / 2; if (p.hold === "late") { pose.body = "stand"; pose.arms = "up"; } }
    this.balloon(a, p, pose.dt);
    // Names of who falls or is far away only hide the bridge.
    const mine = a.id === this.k.me, eye = this.k.actor(this.k.me);
    own.head = over || crash || (!mine && p.z < 0) ? null : !mine && eye && Math.hypot(a.x - eye.x, a.y - eye.y) > 13 ? [-999, 0] : undefined;
    if (!over) return;
    // First the last moment stands still. Then everybody stands around the winner, behind the gate.
    if (!this.ending.cut) { if (own.lost) o.visible = false; return; }
    const n = Math.min(11, Math.max(0, p.place - 1)), t = this.ending.t, end = -this.rows * TILE, [x, z] = PLACES[n], q = (t / (n ? 0.5 + n * 0.03 : 0.62)) % 1;
    o.visible = true; o.position.set(x, 4 * q * (1 - q) * (n ? 0.14 : 0.7), end + z); pose.body = n ? "stand" : "cheer"; pose.arms = n ? "up" : undefined; pose.speed = 0; pose.lean = 0; pose.spin = 0; pose.aim = Math.PI / 2 + Math.atan2(x, 9);
  }
  /** What carries you: three balloons in your colour. They let go when you stand, and fly away. */
  private balloon(a: Actor, p: Player, dt: number): void {
    const own = a.own, up = p.hold === "lift"; let b = own.balloon as THREE.Group | undefined;
    if (!up && !b?.visible) return;
    if (!b) {
      b = own.balloon = new THREE.Group(); const skin = surface("paint", { color: this.k.color(a.id), own: true }), light = mat("#fff3d6"), rope = mat("#e9ecff"), g = new THREE.Group();
      for (const [x, y, z, s, m] of [[-0.27, 2.62, 0.08, 0.31, skin], [0.28, 2.7, 0, 0.33, skin], [0, 3.1, -0.08, 0.36, light]] as const) { put(g, G.ball, m, x, y, z, [s, s * 1.18, s]); put(g, G.cone, m, x * 0.95, y - s * 1.22, z, [0.06, 0.09, 0.06], false); const l = y - s * 1.2 - 1.75, r = put(g, G.tube, rope, x * 0.5, 1.75 + l / 2, z / 2, [0.012, Math.hypot(l, x), 0.012], false); r.rotation.z = -Math.atan2(x * 0.95, l); }
      for (const s of [-1, 1]) { const r = put(g, G.tube, rope, s * 0.17, 1.45, 0, [0.016, 0.7, 0.016], false); r.rotation.z = s * 0.5; }
      b.add(still(g)); this.root.add(b); b.visible = false;
    }
    if (up) { const k = b.visible && !own.free ? 1 : 0; b.visible = true; own.free = 0; b.position.copy(a.hero.obj.position); b.scale.setScalar(k ? Math.min(1, b.scale.x + dt * 6) : 0.2); b.rotation.set(0, 0, Math.sin(this.time * 2.6 + p.tag) * 0.09); }
    else { own.free = (own.free ?? 0) + dt; b.position.y += dt * (2 + own.free * 7); b.scale.setScalar(Math.max(0.05, 1 - own.free)); b.position.x += Math.sin(own.free * 3 + p.tag) * dt; if (own.free > 0.95) { b.visible = false; own.free = 0; b.scale.setScalar(0.2); } }
  }
  override away(a: Actor): void { if (a.own.balloon) a.own.balloon.visible = false; }
  override update(dt: number): void {
    super.update(dt);
    this.lay();
    const s = this.k.state(), size = sizeOf(s), over = s.phase === "results"; this.ending.step(s.phase);
    if (!this.panes || !size) return;
    if (this.crash >= 0 && !over) this.crash += dt; else if (s.phase === "playing" && size.z < 0) { this.crash = -size.z; this.board.hush(); } if (s.phase === "countdown" || s.phase === "lobby") this.crash = -1;
    // Which tiles are open.
    const pause = this.k.content().tiles.main.open; this.dirty.clear();
    // Only the server knows whether a hole has actually closed.
    for (const h of this.open.values()) h.t = h.end;
    for (const t of s.things.values()) if (t.kind === "hole") { const r = rowAt(t.y), c = Math.round(t.x / TILE + 2), i = r * ACROSS + c, h = this.open.get(i); if (h) h.t = pause - t.v; else this.open.set(i, { t: Math.max(0, pause - t.v), end: pause, burst: false }); }
    for (const [i, h] of this.open) {
      const r = Math.floor(i / ACROSS), { x, y } = middle(r, i % ACROSS);
      this.dirty.add(r);
      if (h.t >= h.end) { this.open.delete(i); continue; }
      // A broken tile can look like an empty one from above. The inner ring
      // shrinks until the glass can carry someone again.
      if (this.down[r] < 0 && !over && this.crash < 0) {
        this.k.marks.ring(x, y, TILE * 0.4, "#ff465d", { width: 0.14 });
        this.k.marks.ring(x, y, TILE * 0.34 * (1 - h.t / h.end), "#ffde8a", { width: 0.075 });
      }
      if (!h.burst && h.t > HANG) { h.burst = true; if (this.down[r] < 0) { this.shatter(x, y, this.k.mobile ? 14 : 26); const near = this.k.near(x, y); noise("shatter", near * 0.8); this.k.fx.sparks(x, 0, y, 12, "#dff4ff", { speed: 5, up: 4, life: 0.5, size: 0.05 }); } }
    }
    // What falls down behind everybody.
    // From the moment that a gate opens, everybody sees what is going to be lost.
    const gone = Math.floor(size.r), T0 = this.k.content().tiles.main; let doom = 0, opened = 0; for (const [n, at] of this.openedAt) if (n > doom) { doom = n; opened = this.time - at; }
    this.doom = this.crash >= 0 ? this.rows : doom - 1; this.red = over ? 0 : this.crash >= 0 ? Math.min(1, 0.3 + this.crash * 2) : doom ? Math.min(1, opened / Math.max(0.1, T0.breakAfter)) : 0;
    if (this.red > 0) for (let r = gone; r < this.doom; r++) this.dirty.add(r);
    for (let r = 0; r < this.rows; r++) {
      if (r < gone && this.down[r] < 0 && gone > 0) { this.down[r] = 0; const z = -(r + 0.5) * TILE, all = this.crash >= 0; if (all || this.k.near(0, z) > 0.3) for (let c = 0; c < ACROSS; c += all ? 1 : 2) { this.shatter((c - 2) * TILE, z, all ? (this.k.mobile ? 8 : 15) : 9, all ? 1.15 : 0.6); if (all) this.k.fx.smoke((c - 2) * TILE, 0, z, 2, "#a9b4e8", { speed: 1.6, up: 1.4, size: 0.9, life: 0.8, alpha: 0.4 }); } }
      if (this.down[r] >= 0 && this.down[r] < 2.4) { this.down[r] += dt; this.dirty.add(r); }
      if (r === gone && size.r > 0 && s.phase === "playing") this.dirty.add(r);
    }
    const me = s.players.get(this.k.me), live = s.phase === "playing", here = me && me.inGame && live && me.z >= 0 && !me.hold ? rowAt(me.y) + 1 : -9, mine = me ? Math.max(0, Math.min(ACROSS - 1, colAt(me.x))) : -1, T_ = this.k.content().tiles.main;
    // The faces just ahead grow to fill their panel without covering the next one. In the dark run they are only there now and then.
    for (const t of s.things.values()) if (t.kind === "gate" && t.a && !this.openedAt.has(t.n)) this.openedAt.set(t.n, this.time);
    for (let r = 0; r < this.rows; r++) {
      let on = 1; if (kindOf(r, this.rows) === DARK) { const at = this.openedAt.get(Math.floor(r / 5) * 5), t = at === undefined ? 0 : this.time - at - T_.dark; if (t > 0 && live && me?.inGame) on = t % T_.every > T_.every - T_.glimpse ? 1 : 0; }
      for (let c = 0, i = r * ACROSS; c < ACROSS; c++, i++) { const up = r === here && c === mine && on > 0 ? 1 : 0, a = this.stand[i]; if (a !== up) { this.stand[i] = up > a ? Math.min(1, a + dt * 7) : Math.max(0, a - dt * 9); this.dirty.add(r); } }
      const b = this.lit[r]; if (b !== on) { this.lit[r] = on > b ? Math.min(1, b + dt * 9) : Math.max(0, b - dt * 5); this.dirty.add(r); }
    }
    for (const r of this.dirty) this.row(r);
    this.gate(dt, me);
    // Nothing of the game is in the last pictures.
    if (over || this.crash >= 0) clean(this.k.marks);
    // Where your NO is going to land.
    if (me && live && me.inGame && me.barrierCd <= 0 && this.crash < 0) { const to = aimed(s, this.k.me); if (to) { const m = middle(to.row, to.col); this.k.marks.ring(m.x, m.y, TILE * 0.43, this.k.color(this.k.me), { alpha: to.who ? 1 : 0.75, width: 0.07 }); } }
    // Pieces of glass, all the way down to the street.
    let n = 0; const o = this.o;
    for (const b of this.bits) { if (!b || b.t <= 0) continue; b.t -= dt; b.v.y -= 19 * dt; b.p.addScaledVector(b.v, dt); b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt; o.position.copy(b.p); o.rotation.copy(b.r); o.scale.setScalar(b.s); o.updateMatrix(); this.shards.setMatrixAt(n++, o.matrix); }
    this.shards.count = n; if (n) this.shards.instanceMatrix.needsUpdate = true; this.shards.visible = n > 0;
    // At the end the sign goes up, to make room for the winner.
    this.finish.position.y += ((over || this.crash >= 0 ? (innerHeight > innerWidth ? 18 : over && this.ending.cut ? 5.7 : 9.5) : 3.2) - this.finish.position.y) * Math.min(1, dt * 7);
    // The city lives.
    this.traffic?.update(dt); this.fans?.update(dt);
    const T = this.time, end = -this.rows * TILE; this.ship.position.set(-9 + Math.sin(T * 0.05) * 9, 8.4 + Math.sin(T * 0.4) * 0.4, end - 26); this.ship.rotation.set(0, Math.sin(T * 0.05 + 1.2) * 0.12, Math.sin(T * 0.5) * 0.03);
    this.beams.forEach((b, i) => { b.rotation.set(-0.5 + Math.sin(T * 0.31 + i * 2) * 0.25, 0, Math.sin(T * 0.43 + i * 2.6) * 0.5); });
    this.crosses = this.crosses.filter((c) => {
      if (this.down[c.s.userData.row] >= 0) { c.s.removeFromParent(); return false; }
      c.s.visible = (c.t -= dt) <= 0;
      return true;
    });
    this.done = me?.hold === "done" ? this.done + dt : 0;
    if (this.party > 0) { this.party -= dt; for (const [x, z] of this.cannons) if (Math.random() < dt * 9) this.k.fx.confetti(x, 1.6, z, 14, { speed: 8, up: 11 }); }
  }
  /** The gate that everybody waits for, the time, and the words that say what comes next. */
  private gate(dt: number, me: Player | undefined): void {
    const s = this.k.state(), g = gateOf(s), size = sizeOf(s)!, live = s.phase === "playing", T = this.k.content().tiles.main; let move = !!g && g.v < T.gate;
    this.wide.forEach((w, i) => { if (this.openedAt.has((i + 1) * 5) && w > 0) { this.wide[i] = Math.max(0, w - dt * 3); move = true; } });
    if (move || this.time < 0.5) this.bar();
    // Nobody has to know about the gate before somebody stands there.
    this.sign.visible = !!g && g.r > 0; const n = [...s.players.values()].filter((p) => p.inGame).length, runs = !!g && g.v < T.gate;
    if (g) { this.sign.position.z = -g.n * TILE; const beat = runs && g.v < 3.05 ? 1 + 0.18 * Math.max(0, (g.v % 1) - 0.6) / 0.4 : 1; for (const o of this.sign.children) o.scale.setScalar(beat); this.write(runs ? String(Math.ceil(g.v)) : `${Math.round(g.r)}/${n}`, runs ? `${Math.round(g.r)}/${n}` : "", runs && g.v < 3 ? "#ffb53d" : "#ff5a7c"); }
    // The clock is about what happens next: the gate that opens, or the bridge that comes down.
    const here = me && me.meter >= (g ? g.n - 1 : 1e9), left = !live || this.crash >= 0 ? null : size.z > 0 ? size.z : runs ? g!.v : null;
    this.board.clock(left === null ? null : String(Math.ceil(left)), left === null ? 0 : Math.ceil(left), size.z > 0 && size.z < 10 || (!!left && !size.z && left < 3.01)); this.board.update(dt);
    // What the next run is about: the steel that you stand on lights up, and a drawing says it.
    const soon = s.phase === "countdown" && s.timer < 3.2, run = !(live || soon) || !me?.inGame || this.crash >= 0 ? -1 : here ? g!.n : me.meter <= 0 && s.timer < 3 ? 0 : -1, runOf = run < 0 ? -1 : run - 1;
    // In the practice round there is only one lesson.
    for (const o of this.names) { o.visible = !this.k.practice() && this.down[o.userData.row] < 0 && !!me && (me.meter >= o.userData.row - 1 || !me.inGame); const at = o.userData.at = (o.userData.at ?? 0) + ((o.userData.row === runOf ? 1 : 0) - (o.userData.at ?? 0)) * Math.min(1, dt * 7), k = at * (0.5 + 0.5 * Math.sin(this.time * 7)); (o.material as THREE.MeshBasicMaterial).color.setScalar(1 + at * 0.5 + k * 0.9); o.scale.set(8 * (1 + k * 0.05), 1, 1.6 * (1 + k * 0.09)); }
    if (run >= 0 && run !== this.told) { this.told = run; const kind = kindOf(run, this.rows); this.board.show(lesson(kind, this.k.color(this.k.me), [...s.players.keys()].filter((id) => id !== this.k.me && s.players.get(id)!.inGame).map((id) => this.k.color(id)), Math.round(size.v)), RUNS[kind][1], run ? 4.6 : 5.5); }
    if (!live && !soon) { this.board.hush(); this.told = -2; }
  }
  override camera(at: Place, _self: Player | undefined, overview: boolean): Shot {
    // At the very end everybody looks at the winner.
    const s = this.k.state(), over = s.phase === "results", up = innerHeight > innerWidth, y = overview ? 1 : at.y, me = this.k.actor(this.k.me), deep = !overview && !over ? Math.min(0, me?.own.deep ?? 0) : 0, end = -this.rows * TILE;
    // Look after yourself when you fall.
    this.low += (Math.max(-6, deep * 0.45) - this.low) * 0.14;
    if (over && this.ending.cut) return steady(up ? { from: [0, 5, end + 11], to: [0, 0.8, end - 6.5] } : { from: [0, 2.6, end + 1.6], to: [0, 1.6, end - 6.5] }, this.ending);
    // Everything comes down, and everybody sees the same: from the other side, back along the bridge.
    if (this.crash >= 0) { const t = Math.min(3.4, this.crash); return steady(up ? { from: [4.4 - t * 0.4, 13.5 - t * 0.5, end - 11.5 + t * 0.5], to: [0, -1.6, end + 5.4] } : { from: [3.4 - t * 0.5, 7.2 - t * 0.25, end - 8 + t * 0.5], to: [-0.3, -1.4, end + 6] }, this.ending); }
    // First everybody cheers for you, in front of the gate. Then you see the others, who are still out there.
    if (this.done > 0 && this.done < 2.1) return { from: [at.x * 0.6, up ? 2.7 : 2.2, end + (up ? 9.4 : 6.4)], to: [at.x * 0.85, up ? 1.7 : 1.9, end - 2] };
    if (this.done) return up ? { from: [7, 20, end + 1], to: [0, 0, end + 7] } : { from: [10.6, 8.2, end + 1.8], to: [0.6, 0, end + 6.4] };
    const x = at.x * (up ? 0.6 : 0.4);
    return up ? { from: [x, 17, y + 11.2], to: [x, this.low, y - 1.7 - this.low * 0.3] } : { from: [x, 10.4, y + 8.8], to: [x, this.low, y - 3.7 - this.low * 0.5] };
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, me = this.k.state().players.get(this.k.me), mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.45;
    if (f.what === "push") { play("dash", near, 0.8); this.k.actor(f.id)?.hero.act("throw"); const c = Math.cos(f.a), d = Math.sin(f.a); F.smoke(f.x + c * 0.7, 0.7, f.y + d * 0.7, 3, "#ffffff", { a: f.a, cone: 0.7, speed: 3, up: 0.6, size: 0.26, life: 0.3, alpha: 0.6 }); }
    if (f.what === "tick") sound("tick", 0.8, f.n === 1 ? 1.5 : 1.1);
    if (f.what === "gate") { play("dash", 0.8, 0.6); sound("ding", 0.6, 1.4); this.board.close(); for (const x of [-1, 1]) F.sparks(x * W * 0.45, 0.8, f.y, 8, "#8dffb8", { speed: 4, up: 3, life: 0.4 }); }
    if (f.what === "there" && mine) { sound("ding", 0.7); F.ring(f.x, f.y, 1.5, "#8dffb8", 0.4); }
    if (f.what === "fooled" && mine) { play("win", 0.35, 1.3); }
    if (f.what === "collapse") { noise("groan", 1, 0.7); noise("ooh", 0.8); F.shake(0.4); }
    if (f.what === "lift" && mine) sound("ding", 0.6, 1.2);
    if (f.what === "landed") { F.dust(f.x, f.y, 5, { color: "#cfe6ff" }); play("wall", near * 0.6); }
    if (f.what === "no") { sound("honk", mine ? 0.5 : near * 0.8, 1.5); this.k.actor(f.id)?.hero.act("throw"); }
    if (f.what === "fall" || f.what === "drop") {
      noise("crack", near * 1.3); setTimeout(() => sound("whistle", near, 1.1), 380);
      if (mine) { F.shake(0.25); buzz([40, 200, 160]); }
      // What you found out yourself, you keep seeing.
      if (mine && f.what === "fall" && !this.crosses.some(({ s }) => s.position.x === f.x && s.position.z === f.y)) { const s = sprite(1.25); s.material = sign("✕", "#ff5a5a"); s.position.set(f.x, 0.25, f.y); s.userData.row = rowAt(f.y); s.visible = false; this.more.add(s); this.crosses.push({ s, t: 1.3 }); }
    }
    if (f.what === "break") { const n = this.k.near(0, f.y); noise(this.crash >= 0 ? "shatter" : "groan", this.crash >= 0 ? 0.9 : n * 0.9, this.crash >= 0 ? 0.8 + (f.n % 5) * 0.07 : 1); if (this.crash >= 0) F.shake(0.42); else if (n > 0.55) F.shake(0.12 + (n - 0.55) * 0.5); }
    if (f.what === "finish") {
      play(mine ? "win" : "ko", mine ? 1 : 0.5); this.fans?.cheer(1); noise("roar", mine ? 1 : 0.5);
      if (f.n === 1) { this.party = 2.2; play("boom", 0.5); } for (const [x, z] of this.cannons) F.confetti(x, 1.6, z, f.n === 1 ? 50 : 20, { speed: 9, up: 12 });
    }
    return true;
  }
  override buttons(p: Player): [string, string] { if (this.crash >= 0) return ["", ""]; return p.hold || learning(p) ? ["", ""] : ["Push", "Shout NO"]; }
  override how(): [string, string] { return ["Push somebody", "Shout NO at a tile. Or lie"]; }
  override ready(p: Player, b: 0 | 1): number { const T = this.k.content().tiles.main; return 1 - (b ? p.barrierCd / Math.max(T.warnPause, 0.01) : p.dashCd / Math.max(T.pushPause, 0.01)); }
  override score(p: Player): string { return String(Math.round(p.score)); }
  /** Every hint is there for a while, and then it makes room for the view. */
  private hint = ""; private since = 0;
  override status(p?: Player): string { const text = this.advice(p); if (text !== this.hint) { this.hint = text; this.since = this.time; } return this.time - this.since < 5.5 ? text : ""; }
  private advice(p?: Player): string {
    const s = this.k.state(), size = sizeOf(s), row = p ? rowAt(p.y) : -1, g = gateOf(s);
    if (!p?.inGame || s.phase !== "playing" || p.hold || this.board.busy || this.crash >= 0) return "";
    if (size && size.r < Math.floor((row + 1) / 5) * 5 - 1 && size.r > 0 && row - size.r < 2.5) return "Run!";
    if (!size || p.z < 0) return "";
    const next = Math.max(0, row + (safeRow(row, size.n) ? 1 : 0));
    if (next >= size.n || g && next === g.n) return "";
    switch (kindOf(next, size.n)) {
      case COUNT: return "Face missing? Don't step there!";
      case DARK: return "Remember the missing faces";
      default: return "Ask your friends. Watch for lies!";
    }
  }
}
/** A shout, in the colour of whoever shouts. */
let shout: THREE.SpriteMaterial | null = null;
function bubble(): THREE.SpriteMaterial {
  return (shout ??= new THREE.SpriteMaterial({ depthTest: false, transparent: true, toneMapped: false, map: drawn(256, (g, s) => {
    g.lineJoin = "round"; g.beginPath(); const n = 11; for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 - 1.2, r = i % 2 ? 0.34 : 0.45; g.lineTo(s * (0.5 + Math.cos(a) * r), s * (0.42 + Math.sin(a) * r * 0.82)); } g.closePath();
    g.moveTo(s * 0.42, s * 0.7); g.lineTo(s * 0.5, s * 0.97); g.lineTo(s * 0.6, s * 0.7); g.strokeStyle = "#12102a"; g.lineWidth = s * 0.055; g.stroke(); g.fillStyle = "#ffffff"; g.fill();
    g.fillStyle = "#12102a"; g.font = `900 ${s * 0.32}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("NO!", s * 0.5, s * 0.44);
  }) }));
}
