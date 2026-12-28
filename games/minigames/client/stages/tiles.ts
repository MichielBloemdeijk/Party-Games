import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS, Lamps } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { Town, Traffic, streets } from "../../../../core/client/town.ts";
import { ACROSS, fakes, middle, rowAt, safeRow, sizeOf, TILE, wild } from "../../rules/tiles.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { drawn, G, mat, put, sign, sprite, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { CROWD, Fans, noise, type Fan } from "./fans.ts";

/** How far down the street is. */
const STREET = -27;
const W = ACROSS * TILE, SHARDS = software ? 60 : 220, HANG = 0.3;
const smooth = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/** Glass that you can see the street through. `pane` = how cracked it is, how much it is there, and a number to make it different. */
function glass(): THREE.Material {
  return patch(solid({ color: "#8fc4ff", roughness: 0.12, metalness: 0, transparent: true, opacity: software ? 0.55 : 1 }), {
    key: "tilesglass", uniforms: { time: clock }, attributes: "attribute vec3 pane;", head: "float vPaneA = 0.; varying vec3 vPane; varying vec2 vQ; varying vec3 vN2; uniform float time; float hs(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
    vertex: "vPane = pane; vQ = position.xz; vN2 = normal;",
    color: `float up = step(.5, vN2.y); vec2 b = abs(vQ) - ${(TILE * 0.46).toFixed(3)}; float e = max(b.x, b.y), edge = smoothstep(-.16, -.02, e); vec3 c = mix(vec3(.16, .3, .62), vec3(.55, .85, 1.), edge);
      float shine = smoothstep(.12, .0, abs(fract((vQ.x + vQ.y) * .36 + vPane.z) - .5) - .07) * .22; c += shine; if (up < .5) c = vec3(.6, .95, 1.);
      float k = vPane.x; if (k > 0.) { vec2 o = (vec2(hs(vec2(vPane.z, 1.)), hs(vec2(vPane.z, 2.))) - .5) * .5; vec2 q = vQ - o; float r = length(q), a = atan(q.y, q.x) / 6.2832 * 11. + vPane.z * 7., id = floor(a), f = abs(fract(a) - .5);
        float bend_ = (hs(vec2(id, floor(r * 3.))) - .5) * .3, line = smoothstep(.06 / (r + .15), .0, abs(f - .5 + bend_ * .4)), web = smoothstep(.05, .0, abs(fract(r * 2.6 + hs(vec2(id, 5.)) * .5) - .5) * .38);
        c = mix(c, vec3(1.35), clamp(max(line, web) * step(r, k * 1.7), 0., 1.)); vPaneA = max(line, web) * step(r, k * 1.7); }
      diffuseColor.rgb = c;`,
    light: "totalEmissiveRadiance += diffuseColor.rgb * .3;",
    last: `vec2 b = abs(vQ) - ${(TILE * 0.46).toFixed(3)}; float edge = smoothstep(-.2, -.02, max(b.x, b.y)); gl_FragColor.a = clamp(.3 + .55 * edge + vPaneA, 0., .96) * vPane.y;`,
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
      #include <colorspace_fragment>
    }`,
});

/** A bridge of glass between two towers, high above a city at night. On every tile you see who would fall there, but never that it is you. */
export class TileStage extends Stage {
  override readonly mood: [Mood, StudioOptions] = ["night", { look: { key: "#cfd6ff", power: 2.7, from: [-0.5, 0.9, 0.12], sky: "#8d97e8", ground: "#a05a72", fill: 1.35, haze: "#3c3078", hazeFrom: 34, hazeTo: 130, edgePower: 1.6 } }];
  private panes?: THREE.InstancedMesh; private pane!: THREE.InstancedBufferAttribute;
  private bars?: THREE.InstancedMesh; private neon?: THREE.InstancedMesh; private plates?: THREE.InstancedMesh;
  private coins?: THREE.InstancedMesh; private coinAt: { x: number; z: number; r: number; row: number; col: number }[] = [];
  private shards!: THREE.InstancedMesh; private bits: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; s: number; t: number }[] = []; private nextBit = 0;
  private more = new THREE.Group(); private far = new THREE.Group();
  private made = ""; private rows = 0;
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
    this.lay();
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
    board.repeat.set(1, 0.215); board.offset.set(0, 0.785); const boardM = new THREE.MeshBasicMaterial({ map: board, color: new THREE.Color(1.5, 1.5, 1.5) }), boardG = new THREE.PlaneGeometry(8.6, 1.85), boardO = new THREE.Mesh(boardG, boardM); boardO.position.set(0, 4.35, end - 1.03); far.add(boardO); this.trash.push(board, boardM, boardG);
    solid_(bevel(9, 2.1, 0.4, 0.08), dark, 0, 4.35, end - 1.3); for (const s of [-1, 1]) { solid_(bevel(0.42, 4.6, 0.42, 0.06), dark, s * 4.2, 2.2, end - 1.3); solid_(bevel(0.1, 4.2, 0.1, 0.02), mat("#ff6fae", { glow: 2.2 }), s * 3.95, 2.2, end - 1.05); this.lamps.add({ x: s * 3.9, y: 2, z: end - 0.9, color: "#ff5fa8", size: 2, pool: 4, power: 0.7 }); }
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
    this.down = Array.from({ length: rows }, () => -1); this.open.clear();
    const inst = (geo: THREE.BufferGeometry, m: THREE.Material, n: number, free = false) => { const o = new THREE.InstancedMesh(geo, m, n); o.frustumCulled = false; o.receiveShadow = true; o.userData.free = () => { o.dispose(); if (free) { geo.dispose(); m.dispose(); } }; this.more.add(o); return o; };
    const paneG = bevel(TILE * 0.92, 0.14, TILE * 0.92, 0.03).clone(); this.pane = new THREE.InstancedBufferAttribute(new Float32Array(rows * ACROSS * 3), 3); paneG.setAttribute("pane", this.pane);
    this.panes = inst(paneG, glass(), rows * ACROSS, true); this.panes.renderOrder = 1;
    this.bars = inst(G.box, surface("metal", { color: "#4c5a9c", rough: 0.4 }), rows * (ACROSS + 2)); this.bars.castShadow = true;
    this.neon = inst(G.box, new THREE.MeshBasicMaterial({ color: "#ffffff" }), rows * 2); 
    this.plates = inst(bevel(W + 0.3, 0.3, TILE * 0.97, 0.05), surface("metal", { color: "#46b58c", second: "#3fa982", size: 1.05 }), Math.ceil(rows / 5)); this.plates.castShadow = true;
    const own = s.players.get(this.k.me)?.tag ?? 0, colors = new Map([...s.players].map(([id, p]) => [p.tag, this.k.color(id)])), tint: string[] = []; this.coinAt = [];
    for (let r = 0; r < rows; r++) {
      const odd = wild(r, rows);
      for (const k of [0, 1]) this.neon.setColorAt(r * 2 + k, this.c.set(safeRow(r, rows) ? "#5dffb4" : odd ? "#ff4f9a" : "#4fc3ff").multiplyScalar(1.9));
      for (let c = 0; c < ACROSS; c++) {
        const { x, y } = middle(r, c), i = r * ACROSS + c; this.pane.setXYZ(i, 0, safeRow(r, rows) ? 0 : 1, (i * 0.377) % 1);
        if (safeRow(r, rows)) continue;
        const seen = fakes(s.beat, r, c, size.a, size.v, odd).filter((t) => t !== own), most = size.v + (odd ? 1 : 0), per = most <= 2 ? 2 : most <= 4 ? 2 : 3, lines = Math.ceil(most / per), rad = most <= 2 ? 0.42 : most <= 4 ? 0.37 : 0.29, gap = rad * 2.2;
        // A hole in the row of faces would give it away, so they always start at the same corner.
        seen.forEach((t, k) => { this.coinAt.push({ x: x + ((k % per) - (per - 1) / 2) * gap, z: y + (Math.floor(k / per) - (lines - 1) / 2) * gap, r: rad, row: r, col: c }); tint.push(colors.get(t) ?? "#9aa3b8"); });
      }
    }
    const n = Math.max(1, this.coinAt.length), g = G.spot.clone(), at = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); tint.forEach((t, i) => { this.c.set(t).toArray(at.array as Float32Array, i * 3); }); g.setAttribute("tint", at);
    this.coins = inst(g, coin(), n, true); this.coins.count = this.coinAt.length; this.coins.renderOrder = 2;
    for (let r = 0; r < rows; r++) this.row(r);
    // How far it still is, painted on the safe rows.
    for (let r = 4; r < rows - 1; r += 5) {
      const map = drawn(512, (c, s2) => { c.clearRect(0, 0, s2, s2); c.fillStyle = "#eafff4"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `900 ${s2 * 0.2}px system-ui, sans-serif`; c.fillText(wild(r + 1, rows) && !wild(r - 1, rows) ? "?  DON'T COUNT  ?" : `${rows - 1 - r} TO GO`, s2 / 2, s2 * 0.12, s2 * 0.94); }); map.repeat.set(1, 0.24); map.offset.set(0, 0.76);
      const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }), o = new THREE.Mesh(G.plane, m), { y } = middle(r, 2); o.scale.set(6.4, 1, 1.5); o.position.set(0, 0.012, y); o.userData.row = r; o.userData.free = () => { map.dispose(); m.dispose(); }; this.more.add(o);
    }
  }
  private clear(all: boolean): void {
    const empty = (g: THREE.Group) => { for (const o of [...g.children]) { o.traverse((c) => c.userData.free?.()); o.removeFromParent(); } };
    empty(this.more); if (!all) return;
    empty(this.far); this.ship.clear(); this.beams = []; for (const t of this.trash) t.dispose(); this.trash = [];
  }
  override dispose(): void { this.clear(true); }

  /** Puts everything of one row where it belongs: in place, shaking, or on its way down. */
  private row(r: number): void {
    const o = this.o, t = this.down[r], rows = this.rows, size = sizeOf(this.k.state()), soon = t < 0 && size && this.k.state().phase === "playing" ? Math.max(0, size.r - (r - 1)) : 0, wob = soon > 0 && soon < 1.01 && !safeRow(rows - 1 === r ? -1 : -2, rows) ? soon : 0;
    const drop = t < 0 ? 0 : 12 * t * t, roll = t < 0 ? 0 : t * (r % 2 ? 0.9 : -0.8), pitch = t < 0 ? 0 : t * (0.5 + (r % 3) * 0.35), z0 = -(r + 0.5) * TILE, jig = wob ? Math.sin(this.time * 47 + r) * 0.035 * wob : 0, hid = t > 2.2;
    const base = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, 0, roll + jig * 0.3)).setPosition(jig, -drop - wob * 0.06, z0), m = new THREE.Matrix4();
    const set = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, hide = false) => { o.position.set(x, y, z); o.rotation.set(0, 0, 0); if (hide || hid) o.scale.setScalar(0); else o.scale.set(sx, sy, sz); o.updateMatrix(); mesh.setMatrixAt(i, m.multiplyMatrices(base, o.matrix)); mesh.instanceMatrix.needsUpdate = true; };
    const safe = safeRow(r, rows);
    for (let c = 0; c < ACROSS; c++) {
      const x = (c - 2) * TILE, i = r * ACROSS + c, hole = this.open.get(i), back = hole ? smooth((hole.t - hole.end + 0.4) / 0.4) : 1, gone = !!hole && hole.t > HANG && back <= 0;
      this.pane.setX(i, hole && hole.t < HANG ? 0.25 + (hole.t / HANG) * 0.75 : wob * 0.55); set(this.panes!, i, x, -0.07 - (hole && hole.t > HANG ? (1 - back) * 0.5 : 0), 0, hole && hole.t > HANG ? back : 1, 1, hole && hole.t > HANG ? back : 1, safe || gone);
    }
    this.pane.needsUpdate = true;
    if (safe) set(this.plates!, Math.floor(r / 5), 0, -0.15, 0, 1, 1, 1);
    const B = ACROSS + 2; set(this.bars!, r * B, 0, -0.13, -TILE / 2, W + 0.24, 0.2, 0.13, false);
    for (let i = 0; i <= ACROSS; i++) set(this.bars!, r * B + 1 + i, (i - ACROSS / 2) * TILE, -0.13, 0, i % ACROSS ? 0.12 : 0.22, i % ACROSS ? 0.18 : 0.3, TILE, safe && i % ACROSS > 0);
    for (const k of [0, 1]) set(this.neon!, r * 2 + k, (k ? 1 : -1) * (W / 2 + 0.13), 0.02, 0, 0.07, 0.07, TILE * 0.9);
    this.coinAt.forEach((d, i) => { if (d.row !== r) return; const h = this.open.get(r * ACROSS + d.col), k = h && h.t > HANG ? smooth((h.t - h.end + 0.4) / 0.4) : 1; set(this.coins!, i, d.x, 0.015, d.z - z0, d.r * k, 1, d.r * k, k <= 0); });
    for (const p of this.more.children) if (p.userData.row === r && t >= 0) p.visible = false;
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
    if (p.z < 0) {
      // First the glass cracks and you look at it. Then you go.
      const t = (a.own.air = (a.own.air ?? 0) + pose.dt), late = Math.max(0, t - HANG - 0.06);
      if (!late) { pose.body = t > 0.12 ? "cheer" : "stand"; pose.speed = 0; pose.arms = "up"; pose.spin = Math.sin(t * 90) * 0.07; a.hero.obj.position.set(a.own.fx ?? a.x, 0, a.own.fy ?? a.y); }
      else { pose.body = "fall"; pose.spin = late * 7; pose.lean = late * 2.2; a.hero.obj.position.set(a.own.fx ?? a.x, -13 * late * late - 2 * late, a.own.fy ?? a.y); }
      a.own.deep = a.hero.obj.position.y;
    } else { a.own.air = 0; a.own.deep = 0; a.own.fx = a.x; a.own.fy = a.y; }
    if (p.hold) { pose.body = "cheer"; pose.aim = Math.PI / 2; }
  }
  override update(dt: number): void {
    super.update(dt);
    this.lay();
    const s = this.k.state(), size = sizeOf(s);
    if (!this.panes || !size) return;
    // Which tiles are open.
    const pause = this.k.content().tiles.main.open; this.dirty.clear();
    for (const t of s.things.values()) if (t.kind === "hole") { const r = rowAt(t.y), c = Math.round(t.x / TILE + 2), i = r * ACROSS + c, h = this.open.get(i); if (!h || h.t > h.end) this.open.set(i, { t: Math.max(0, pause - t.v), end: pause, burst: false }); }
    for (const [i, h] of this.open) {
      h.t += dt; const r = Math.floor(i / ACROSS), { x, y } = middle(r, i % ACROSS);
      if (!h.burst && h.t > HANG) { h.burst = true; if (this.down[r] < 0) { this.shatter(x, y, this.k.mobile ? 14 : 26); const near = this.k.near(x, y); noise("shatter", near * 0.8); this.k.fx.burst(x, 0, y, 8, "#e8f8ff", { speed: 5, up: 4, size: 0.12, life: 0.6, glow: 1.6 }); } }
      if (h.t < HANG || h.t > h.end - 0.45 || h.burst) this.dirty.add(r);
      if (h.t > h.end) this.open.delete(i);
    }
    // What falls down behind everybody.
    const gone = Math.floor(size.r);
    for (let r = 0; r < this.rows; r++) {
      if (r < gone && this.down[r] < 0 && gone > 0) { this.down[r] = 0; if (this.k.near(0, -(r + 0.5) * TILE) > 0.3) for (let c = 0; c < ACROSS; c += 2) this.shatter((c - 2) * TILE, -(r + 0.5) * TILE, 9, 0.6); }
      if (this.down[r] >= 0 && this.down[r] < 2.4) { this.down[r] += dt; this.dirty.add(r); }
      if (r === gone && size.r > 0 && s.phase === "playing") this.dirty.add(r);
    }
    for (const r of this.dirty) this.row(r);
    // Pieces of glass, all the way down to the street.
    let n = 0; const o = this.o;
    for (const b of this.bits) { if (!b || b.t <= 0) continue; b.t -= dt; b.v.y -= 19 * dt; b.p.addScaledVector(b.v, dt); b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt; o.position.copy(b.p); o.rotation.copy(b.r); o.scale.setScalar(b.s); o.updateMatrix(); this.shards.setMatrixAt(n++, o.matrix); }
    this.shards.count = n; if (n) this.shards.instanceMatrix.needsUpdate = true; this.shards.visible = n > 0;
    // The city lives.
    this.traffic?.update(dt); this.fans?.update(dt);
    const T = this.time, end = -this.rows * TILE; this.ship.position.set(-9 + Math.sin(T * 0.05) * 9, 8.4 + Math.sin(T * 0.4) * 0.4, end - 26); this.ship.rotation.set(0, Math.sin(T * 0.05 + 1.2) * 0.12, Math.sin(T * 0.5) * 0.03);
    this.beams.forEach((b, i) => { b.rotation.set(-0.5 + Math.sin(T * 0.31 + i * 2) * 0.25, 0, Math.sin(T * 0.43 + i * 2.6) * 0.5); });
    this.crosses = this.crosses.filter((c) => { if ((c.t -= dt) > 0) return true; c.s.visible = this.down[c.s.userData.row] < 0; return false; });
    this.done = s.players.get(this.k.me)?.hold ? this.done + dt : 0;
    if (this.party > 0) { this.party -= dt; for (const [x, z] of this.cannons) if (Math.random() < dt * 9) this.k.fx.confetti(x, 1.6, z, 14, { speed: 8, up: 11 }); }
  }
  override camera(at: Place, _self: Player | undefined, overview: boolean): Shot {
    // At the very end everybody looks at the winner.
    const s = this.k.state(), over = s.phase === "results"; if (over) at = [...s.players.values()].find((p) => p.place === 1 && p.alive) ?? at;
    const up = innerHeight > innerWidth, y = overview && !over ? 1 : at.y, me = this.k.actor(this.k.me), deep = !overview && !over ? Math.min(0, me?.own.deep ?? 0) : 0;
    // Look after yourself when you fall.
    this.low += (Math.max(-9, deep * 0.6) - this.low) * 0.14;
    const x = at.x * (up ? 0.36 : 0.4), end = -this.rows * TILE;
    if (over) return { from: [x * 0.5 + 2.6, 4.6, Math.max(y, end - 8) + 11.5], to: [x * 0.6, 1.5, Math.min(y, end - 2) - 1] };
    // First everybody cheers for you. Then you look back at the others, who are still out there.
    if (this.done > 0 && this.done < 2) return { from: [x * 1.25, 2.9, end + 4.2], to: [x * 2.1, 1.25, end - 3] };
    if (this.done) return { from: [x * 0.4, up ? 3.9 : 3.3, end - 9.6], to: [x * 0.3, 0.3, end + 7] };
    return up ? { from: [x, 15.6, y + 11.2], to: [x, this.low, y - 6.4 - this.low * 0.3] } : { from: [x, 7.1, y + 7.7], to: [x, this.low, y - 7.8 - this.low * 0.55] };
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.45;
    if (f.what === "push") { play("dash", near, 0.8); this.k.actor(f.id)?.hero.act("throw"); }
    if (f.what === "no") { sound("honk", mine ? 0.5 : near * 0.8, 1.5); this.k.actor(f.id)?.hero.act("throw"); }
    if (f.what === "fall" || f.what === "drop") {
      noise("crack", near * 1.3); setTimeout(() => sound("whistle", near, 1.1), 380);
      if (mine) { F.shake(0.25); navigator.vibrate?.([40, 200, 160]); }
      // What you found out yourself, you keep seeing.
      if (mine && f.what === "fall") { const s = sprite(1.25); s.material = sign("✕", "#ff5a5a"); s.position.set(f.x, 0.25, f.y); s.userData.row = rowAt(f.y); s.visible = false; this.more.add(s); this.crosses.push({ s, t: 1.3 }); }
    }
    if (f.what === "break") { const n = this.k.near(0, f.y); noise("groan", n * 0.9); if (n > 0.55) F.shake(0.12 + (n - 0.55) * 0.5); }
    if (f.what === "finish") {
      play(mine ? "win" : "ko", mine ? 1 : 0.5); this.fans?.cheer(1); noise("roar", mine ? 1 : 0.5);
      if (f.n === 1) { this.party = 2.2; play("boom", 0.5); } for (const [x, z] of this.cannons) F.confetti(x, 1.6, z, f.n === 1 ? 50 : 20, { speed: 9, up: 12 });
      for (const c of [this.k.color(f.id), "#ffffff"]) F.burst(f.x, 1.4, f.y, 12, c, { speed: 6, up: 8, size: 0.2, life: 1.1 });
    }
    return true;
  }
  override buttons(p: Player): [string, string] { return p.hold ? ["", ""] : ["Push", "Shout NO"]; }
  override how(): [string, string] { return ["Push", "Shout NO at a tile. Or lie"]; }
  override ready(p: Player, b: 0 | 1): number { const T = this.k.content().tiles.main; return 1 - (b ? p.barrierCd / T.warnPause : p.dashCd / T.pushPause); }
  override score(p: Player): string { return p.hold ? "there" : String(Math.round(p.score)); }
  /** Every hint is there for a while, and then it makes room for the view. */
  private hint = ""; private since = 0;
  override status(p?: Player): string { const text = this.advice(p); if (text !== this.hint) { this.hint = text; this.since = this.time; } return this.time - this.since < 5.5 ? text : ""; }
  private advice(p?: Player): string {
    const s = this.k.state(), size = sizeOf(s), v = Math.round(size?.v ?? 1), row = p ? rowAt(p.y) : -1;
    if (!p || s.phase !== "playing" || p.hold) return "";
    if (size && size.r > 0 && row - size.r < 2.5) return "Run! It breaks behind you";
    if (wild(row + 1, this.rows)) return "Don't count. Ask the others!";
    if (row < 9) return v === 1 ? "No face on it? Then it's YOUR trap" : `Always ${v} faces. Only ${v - 1}? It's YOUR trap`;
    return "";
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
