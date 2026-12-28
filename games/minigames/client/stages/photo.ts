import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import { el } from "../../../../core/client/dom.ts";
import type { Mood } from "../../../../core/client/film.ts";
import type { Sign } from "../../../../core/client/game-signs.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { ALONE, CLIMB, inFrame, judge, JUMP, MIDDLE } from "../../rules/photo.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { drawn, G, mat, paint, put, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { noise } from "./fans.ts";
import { HOLIDAYS, worn } from "./sets.ts";
import { Board } from "./show.ts";

/** The floor of the studio, below the stage. */
const LOW = -0.95, BACK = -2.3, WHITE = "#ffffff", FOV = 46, HALF = Math.tan((FOV * Math.PI) / 360);
/** What the photographer shouts, what that means, and what it says below the picture. */
const WISHES: Record<number, { shout: string; means: string; color: string; sign: Sign }> = {
  [CLIMB]: { shout: "Climb!", means: "Highest head wins. Get on each other!", color: "#ffcf4d", sign: "crown" },
  [JUMP]: { shout: "Jump!", means: "Be in the air at the flash", color: "#6fdcff", sign: "jump" },
  [ALONE]: { shout: "Just me!", means: "Everybody inside shares the points. Push!", color: "#ff8f7a", sign: "push" },
  [MIDDLE]: { shout: "Middle!", means: "Closest to the middle gets the most", color: "#a8f07a", sign: "aim" },
};
const TITLES = ["Best day ever", "Nobody was ready", "Granny will love this", "One for the wall", "We look normal", "Smile, they said", "Friends, still", "Take that back"];

/** A photo studio, with a photographer who doesn't wait and a new holiday on the wall for every picture. The pictures are real. */
export class PhotoStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["indoor", { look: { key: "#fff1dc", power: 3, from: [-0.42, 0.72, 0.72], sky: "#cfc4ff", ground: "#d08a5a", fill: 1.35, haze: "#3a2a52", hazeFrom: 26, hazeTo: 60, edgePower: 1.2 } }];
  private board!: Board; private lamps!: Lamps; private trash: { dispose(): void }[] = [];
  private corners = new THREE.Group(); private dim: THREE.Mesh[] = []; private glow!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private spot!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private man = new THREE.Group(); private arm = new THREE.Group(); private bulb!: THREE.Mesh; private boxes: THREE.MeshBasicMaterial[] = [];
  private crown!: THREE.Group;
  private cloth!: THREE.Mesh; private pen!: CanvasRenderingContext2D; private wall!: THREE.CanvasTexture; private floor!: THREE.MeshStandardMaterial;
  private cards: { o: THREE.Mesh; map: THREE.CanvasTexture; g: CanvasRenderingContext2D; t: number }[] = [];
  /** Which holiday hangs there, which one comes next, and how far the cloth has come down. */
  private place = -1; private next = -1; private down = 0; private start = 0;
  private prints: { o: THREE.Mesh; t: number; free(): void }[] = [];
  private album = el("div"); private big: HTMLElement | null = null; private shots: { url: HTMLCanvasElement; title: string }[] = [];
  private white = el("div"); private blink = 0; private kick = 0;
  private points = new Map<string, number>(); private top = ""; private ask = 0; private wish = -1;
  private eye = { x: 0, d: 12 }; private high = 4.8; private lens = new THREE.PerspectiveCamera(FOV); private pending = 0; private line = new THREE.Group(); private neon!: THREE.Mesh;

  private frame(): Thing | undefined { for (const t of this.k.state().things.values()) if (t.kind === "frame") return t; return undefined; }

  build(): void {
    this.board = new Board("photo", "12%");
    const root = this.root, R = this.k.state().r, g = new THREE.Group(), W = R * 2 + 1.9, H = 8.3, light = this.k.mobile || software; this.start = Math.abs(Math.round((this.frame()?.x ?? 0) * 100)) % HOLIDAYS.length;
    // ---- the studio
    put(g, G.plane, surface("wood", { color: "#8a5f46", size: 0.5 }), 0, LOW, 2, [60, 1, 34], false); put(g, bevel(60, 14, 0.3, 0.05), surface("bricks", { color: "#7d5a72", second: "#6d4e68" }), 0, 6.4, BACK - 2.6, 1, false); put(g, bevel(60, 0.5, 0.36, 0.05), surface("paint", { color: "#4e3a5e" }), 0, LOW + 0.24, BACK - 2.4, 1, false);
    put(g, bevel(W + 1.2, 0.14, 5.4, 0.05), surface("wood", { color: "#c08a5c", size: 0.4 }), 0, -0.09, 0.05); put(g, bevel(W + 0.9, 0.85, 5.1, 0.04), surface("wood", { color: "#8a5546", size: 0.6, turn: Math.PI / 2 }), 0, -0.55, 0.05);
    for (let i = 0; i < Math.floor(W); i++) put(g, G.ball, mat("#ffdf9a", { glow: 1.7 }), (i - Math.floor(W) / 2 + 0.5) * ((W + 0.6) / Math.floor(W)), -0.45, 2.63, 0.1, false);
    // A cloth on a roll. It comes all the way to the floor, and goes on under your feet.
    this.floor = solid({ color: "#e8c98a", roughness: 0.85 }) as THREE.MeshStandardMaterial; put(root, bevel(W - 0.3, 0.03, 4.9, 0.01), this.floor, 0, 0, 0.1, 1, false); this.trash.push(this.floor);
    const c = document.createElement("canvas"); c.width = light ? 1024 : 1600; c.height = Math.round((c.width * H) / W); this.pen = c.getContext("2d")!; this.wall = new THREE.CanvasTexture(c); this.wall.colorSpace = THREE.SRGBColorSpace; this.wall.anisotropy = 4;
    const cg = new THREE.PlaneGeometry(W - 0.3, H, 40, 6).translate(0, -H / 2, 0), cm = patch(solid({ map: this.wall, roughness: 0.92, side: THREE.DoubleSide }) as THREE.MeshStandardMaterial, { key: "photocloth", uniforms: { time: clock }, head: "uniform float time; varying float vFold;", move: "float f = sin(position.x * 1.7 + sin(position.y * .4 + time * .5) * .5) * .06 + sin(position.x * 4.1 + 1.) * .02; f *= smoothstep(0., -3., position.y); transformed.z += f; vFold = f;", color: "diffuseColor.rgb *= .97 + vFold * 1.6;" });
    this.cloth = new THREE.Mesh(cg, cm); this.cloth.position.set(0, H, BACK); this.cloth.receiveShadow = true; root.add(this.cloth); this.trash.push(cg, cm, this.wall);
    put(g, puck(0.24, W + 0.7, 0.03, 20), surface("wood", { color: "#d9a56a" }), 0, H + 0.05, BACK).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) { put(g, puck(0.09, H + 0.6, 0.02, 12), mat("#2f2a44"), s * (W / 2 + 0.25), H / 2, BACK); put(g, G.ball, mat("#ffcf5a", { metal: 0.4 }), s * (W / 2 + 0.38), H + 0.05, BACK, 0.27); for (const z of [-0.5, 0.5]) put(g, G.box, mat("#2f2a44"), s * (W / 2 + 0.25), -0.02, BACK + z * 0.7, [0.1, 0.1, 0.8]).rotation.x = z; }
    // Painted cardboard on both sides.
    for (const s of [-1, 1]) {
      const p = document.createElement("canvas"); p.width = 384; p.height = 768; const map = new THREE.CanvasTexture(p); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const cgeo = new THREE.PlaneGeometry(1.9, 3.8).translate(0, 1.9, 0), m = solid({ map, roughness: 0.9, alphaTest: 0.5, side: THREE.DoubleSide }), o = new THREE.Mesh(cgeo, m); o.position.set(s * (W / 2 - 1.15), 0, BACK + 0.55); o.rotation.y = -s * 0.22; o.castShadow = true; root.add(o); this.trash.push(map, m, cgeo); this.cards.push({ o, map, g: p.getContext("2d")!, t: 0 });
    }
    // What else stands around: big soft lamps, rolls with other holidays, a mirror with bulbs, clothes, a ladder.
    this.lamps = new Lamps(40); root.add(this.lamps.obj);
    for (const s of [-1, 1]) {
      const b = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: "#fff2d8" }); this.trash.push(m); this.boxes.push(m); b.position.set(s * (W / 2 + 1.75), 0, 1.3); b.rotation.y = -s * 0.75; root.add(b);
      const face = put(b, bevel(1.9, 2.5, 0.05, 0.02), m, 0, 4.6, 0.42, 1, false); face.receiveShadow = false; put(b, bevel(2.06, 2.66, 0.36, 0.08), mat("#1f1b30"), 0, 4.6, 0.2); put(b, puck(0.5, 0.6, 0.05, 12, 0.9), mat("#1f1b30"), 0, 4.6, -0.2).rotation.x = Math.PI / 2; put(b, puck(0.06, 4.9, 0.02, 10), mat("#59546f"), 0, 2, 0); for (let i = 0; i < 3; i++) { const l = put(b, puck(0.045, 1.5, 0.01, 8), mat("#59546f"), Math.cos(i * 2.1) * 0.42, 0.1, Math.sin(i * 2.1) * 0.42); l.rotation.set(Math.sin(i * 2.1) * -0.8, 0, Math.cos(i * 2.1) * 0.8); }
      this.lamps.add({ x: s * (W / 2 + 1.5), y: 4.6, z: 1.7, color: "#ffe0b0", size: 3, pool: 0, power: 0.3 });
    }
    const X = W / 2;
    for (let i = 0; i < 6; i++) { const o = put(g, puck(0.17 + (i % 3) * 0.03, 4.4 + (i % 4) * 0.5, 0.02, 14), mat(["#ff8f7a", "#7fd6ff", "#ffd36a", "#a8e07a", "#c9a0ff", "#ff9fc8"][i]), -X - 2 - i * 0.46, 1.9, BACK - 1.7 + (i % 2) * 0.3); o.rotation.set(-0.12, 0, (i % 3) * 0.04 - 0.04); }
    put(g, bevel(1.9, 2.7, 0.14, 0.05), surface("paint", { color: "#ff9fb8" }), X + 3.1, 1.7, BACK - 1.5); put(g, G.box, mat("#bcd6ee", { metal: 0.6, rough: 0.12 }), X + 3.1, 1.75, BACK - 1.42, [1.35, 2.1, 0.02], false); for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, y = 0.75 + Math.floor(i / 2) * 0.4; put(g, G.ball, mat("#ffe6b0", { glow: 2.2 }), X + 3.1 + s * 0.81, y, BACK - 1.38, 0.09, false); this.lamps.add({ x: X + 3.1 + s * 0.81, y, z: BACK - 1.3, color: "#ffc98a", size: 0.7, pool: 0, power: 0.4 }); }
    put(g, bevel(2, 0.1, 0.8, 0.03), surface("wood", { color: "#e0b080" }), X + 3.1, 0.5, BACK - 0.95); for (let i = 0; i < 5; i++) put(g, puck(0.07 + (i % 2) * 0.04, 0.3 + (i % 3) * 0.12, 0.02, 10), mat(["#7fd6ff", "#ffd36a", "#ff8f7a", "#a8e07a", "#c9a0ff"][i]), X + 2.4 + i * 0.32, 0.72, BACK - 0.95);
    for (const s of [-1, 1]) put(g, G.box, mat("#e0b34c"), -X - 1.9 + s * 0.4, 1.4, BACK + 0.9, [0.09, 3.9, 0.09]).rotation.z = -s * 0.08; for (let i = 0; i < 6; i++) put(g, G.box, mat("#e0b34c"), -X - 1.9, 0.1 + i * 0.52, BACK + 0.9, [0.86 - i * 0.07, 0.07, 0.12]);
    // SMILE, in red light on the wall. You see it in a wide window.
    const smile = drawn(512, (q, s) => { q.clearRect(0, 0, s, s); q.font = `900 italic ${s * 0.27}px system-ui, sans-serif`; q.textAlign = "center"; q.textBaseline = "middle"; q.lineJoin = "round"; q.shadowColor = "#ff5f9f"; q.shadowBlur = 40; q.strokeStyle = "#ff8fc0"; q.lineWidth = 13; for (let i = 0; i < 2; i++) q.strokeText("SMILE", s / 2, s / 2); q.shadowBlur = 0; q.strokeStyle = "#fff0f8"; q.lineWidth = 5; q.strokeText("SMILE", s / 2, s / 2); }), sm = new THREE.MeshBasicMaterial({ map: smile, transparent: true, depthWrite: false, color: new THREE.Color(1.6, 1.6, 1.6) }), sg = new THREE.PlaneGeometry(4.4, 4.4); this.trash.push(smile, sm, sg);
    for (const s of [-1, 1]) { const o = new THREE.Mesh(sg, sm); o.position.set(s * (X + 3), 5.4, BACK - 2.4); root.add(o); }
    this.neon = new THREE.Mesh(sg, sm); this.neon.scale.setScalar(1.5); this.neon.position.set(0, 10.95, BACK - 2.2); root.add(this.neon);
    // A line with pegs, for what comes out of the camera.
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => new THREE.Vector3((i / 11 - 0.5) * (W - 0.6), this.sag((i / 11) * 2 - 1), BACK + 0.45))), rope = new THREE.TubeGeometry(curve, 40, 0.025, 5); this.trash.push(rope); put(this.line, rope, mat("#fff4dc"), 0, 0, 0, 1, false); root.add(this.line);
    root.add(still(g));

    // ---- what is in the picture: bright inside, a bit darker outside
    for (const x of [-1, 1]) for (const y of [0, 1]) { const k = new THREE.Group(), m = mat(WHITE, { glow: 1.1 }); put(k, bevel(1.15, 0.13, 0.06, 0.03), m, -x * 0.51, 0, 0, 1, false); put(k, bevel(0.13, 1.15, 0.06, 0.03), m, 0, (y ? -1 : 1) * 0.51, 0, 1, false); const one = still(k); one.userData = { x, y }; this.corners.add(one); }
    const dark = new THREE.MeshBasicMaterial({ color: "#150c2c", transparent: true, opacity: 0.36, depthWrite: false }); this.trash.push(dark); for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(G.box, dark); o.renderOrder = 4; this.dim.push(o); root.add(o); }
    this.glow = new THREE.Mesh(G.plane, paint(WHITE, 0.3)); this.glow.position.y = 0.035; this.spot = new THREE.Mesh(G.box, paint("#a8f07a", 0.5)); root.add(this.glow, this.spot, this.corners);
    this.photographer();
    const k = new THREE.Group(), gold = mat("#ffd23e", { metal: 0.3, glow: 0.35 }); put(k, puck(0.33, 0.2, 0.03, 20, 0.38), gold); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; put(k, G.cone, gold, Math.cos(a) * 0.32, 0.22, Math.sin(a) * 0.32, [0.12, 0.3, 0.12]); put(k, G.ball, mat("#ff5f7a", { glow: 0.6 }), Math.cos(a) * 0.33, 0.4, Math.sin(a) * 0.33, 0.06); } this.crown = still(k) as THREE.Group; root.add(this.crown);
    this.white.style.cssText = "position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:3";
    this.album.style.cssText = "position:fixed;pointer-events:none;z-index:4;left:0;right:0;bottom:calc(10px + env(safe-area-inset-bottom));display:none";
    document.body.append(this.white, this.album);
    this.hang(this.start); this.down = 1;
  }
  private sag(k: number): number { return 5.75 - (1 - k * k) * 0.45; }
  /** From behind: a round person in a waistcoat and a beret, with a camera on three legs and a pan of light in one hand. */
  private photographer(): void {
    const m = this.man, body = new THREE.Group(), cam = new THREE.Group(), wood = surface("wood", { color: "#a8683c", own: true, size: 0.3 }), dark = mat("#26223c"), brass = mat("#ffcf5a", { metal: 0.5, rough: 0.3 });
    put(cam, bevel(0.95, 0.8, 0.5, 0.07), wood, 0, 1.2, -0.1); put(cam, bevel(0.8, 0.68, 0.4, 0.05), dark, 0, 1.2, -0.5); put(cam, puck(0.26, 0.4, 0.03, 20), brass, 0, 1.2, -0.85).rotation.x = Math.PI / 2; for (const x of [-0.4, 0.4]) for (const y of [0.88, 1.52]) put(cam, G.ball, brass, x, y, 0.15, 0.05, false);
    put(cam, bevel(0.7, 0.56, 0.02, 0.01), mat("#cfe8ff", { glow: 0.35 }), 0, 1.2, 0.17, 1, false); for (const [x, z] of [[-0.55, 0.35], [0.55, 0.35], [0, -0.7]]) { const l = put(cam, puck(0.05, 1.6, 0.01, 8), wood, x * 0.7, 0.2, z * 0.7 - 0.1); l.rotation.set(-z * 0.35, 0, x * 0.4); }
    const w = mat("#f6efe2"), vest = surface("fabric", { color: "#d8455a", own: true, size: 0.06 }), skin = mat("#ffb98a"); put(body, puck(0.44, 0.95, 0.16, 24, 0.34), vest, 0, 0.75, 0); put(body, G.ball, skin, 0, 1.55, 0, 0.4); put(body, G.ball, mat("#4a2f2a"), 0, 1.62, 0.09, [0.41, 0.38, 0.36]); const hat = put(body, G.ball, mat("#2f4fa8"), 0.06, 1.88, 0.02, [0.5, 0.17, 0.48]); hat.rotation.z = -0.22; put(body, G.ball, mat("#2f4fa8"), 0.1, 2.06, 0.02, 0.06); put(body, G.box, brass, 0, 0.72, 0.41, [0.34, 0.05, 0.05]);
    for (const s of [-1, 1]) put(body, G.ball, skin, s * 0.39, 1.52, 0, 0.09); put(body, new THREE.CapsuleGeometry(0.11, 0.5, 4, 10), w, 0.42, 0.95, -0.3).rotation.x = -1.2;
    put(this.arm, new THREE.CapsuleGeometry(0.11, 0.55, 4, 10), w, 0, 0.35, 0); put(this.arm, G.ball, skin, 0, 0.75, 0, 0.13); put(this.arm, puck(0.035, 0.7, 0.01, 8), dark, 0, 1.05, 0); put(this.arm, puck(0.2, 0.06, 0.02, 20, 0.34), brass, 0, 1.4, 0); this.bulb = put(this.arm, G.ball, mat("#fff2c0", { glow: 1.4 }), 0, 1.5, 0, [0.2, 0.1, 0.2], false); this.arm.position.set(-0.42, 1.05, 0); this.arm.rotation.z = 0.5; 
    const b = new THREE.Group(); b.add(still(body), this.arm); b.position.set(0.75, 0, 0.75); b.rotation.y = 0.25; m.userData.body = b; m.add(still(cam), b); m.position.set(0, LOW + 0.3, 3.7); m.scale.setScalar(0.88); this.root.add(m);
  }
  override dispose(): void { this.board.dispose(); this.white.remove(); this.album.remove(); this.big?.remove(); for (const p of this.prints) p.free(); for (const t of this.trash) t.dispose(); }

  /** Paints another holiday. */
  private hang(n: number): void {
    if (this.place === n) return; this.place = n; const h = HOLIDAYS[n], c = this.pen.canvas; this.pen.clearRect(0, 0, c.width, c.height); h.cloth(this.pen, c.width, c.height); worn(this.pen, c.width, c.height); this.wall.needsUpdate = true; this.floor.color.set(h.floor);
    this.cards.forEach((k, i) => { k.g.clearRect(0, 0, 384, 768); (i ? h.right : h.left)(k.g, 384, 768); k.map.needsUpdate = true; k.t = 0; });
  }
  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind !== "box") return null;
    // The box is a step. It stands behind the people, so that you see them.
    const g = new THREE.Group(), wood = surface("wood", { color: "#f0b45e", own: true, size: 0.28 }); put(g, bevel(t.r * 2, t.z, 1.2, 0.06), wood, 0, -t.z / 2, -1.05); for (const x of [-1, 1]) put(g, bevel(0.13, t.z + 0.02, 1.26, 0.03), surface("wood", { color: "#c9803c", own: true }), x * (t.r - 0.08), -t.z / 2, -1.05); put(g, bevel(t.r * 1.3, 0.24, 0.03, 0.01), mat("#fff4dc"), 0, -t.z * 0.5, -0.43, 1, false);
    return still(g);
  }

  override player(a: Actor, p: Player, pose: HeroPose): void {
    const s = this.k.state(), f = this.frame(), live = s.phase === "playing", look = s.clock < 0 && live, soon = s.clock < 1.1 && live && f && inFrame(p, f), down = Math.PI / 2;
    a.own.head = p.meter && !look ? [0.35, 0.4] : undefined;
    // Everybody smiles at the camera, and turns a little when walking.
    pose.aim = Math.abs(p.mx) > 0.8 && !look ? (p.mx > 0 ? 0.45 : Math.PI - 0.45) : down;
    if (!p.hold && p.stun <= 0) { pose.body = f?.v === JUMP || look ? "cheer" : "fall"; if (look || f?.v === JUMP) pose.spin = Math.sin(a.x * 3 + p.tag) * 0.35; }
    else if (look || soon) { if (p.meter) pose.arms = "up"; else pose.body = "cheer"; }
    if (p.stun > 0) { pose.lean = 0.7 * (p.vx * Math.cos(pose.aim) >= 0 ? 1 : -1); pose.body = "fall"; }
    // Whoever carries others has a hard time.
    if (p.meter && !look) pose.spin = Math.sin(this.time * 19 + a.x) * 0.07 * Math.min(4, p.meter);
    pose.flash = Math.max(pose.flash, Math.min(0.55, p.meter * 0.18)) * (look ? 0.4 : 1);
  }

  override update(dt: number): void {
    super.update(dt); this.board.update(dt);
    const s = this.k.state(), f = this.frame(), P = this.k.content().photo.main, me = s.players.get(this.k.me), size = this.k.content().world.main.size;
    if (!f) return;
    const live = s.phase === "playing", left = s.clock, look = live && left < 0, near = live && left < 3 && !look, w = WISHES[f.v] ?? WISHES[CLIMB];
    // What it would be worth right now. Ten times in a second is enough.
    if (live && !look && (this.ask -= dt) < 0) { this.ask = 0.1; const j = judge(s.players, f, P, size); this.points = j.points; this.top = j.top; }
    this.board.clock(live && !look ? (left <= 3 ? (Math.ceil(left * 10) / 10).toFixed(1) : `${Math.ceil(left)}`) : null, Math.ceil(left), near);
    this.board.say(live && !look && me?.inGame ? this.hint(me, f, w.means) : "");
    if (live && !look && this.wish !== s.beat) { this.wish = s.beat; if (s.beat === 0) this.shout(f); }

    // The frame, and the dark outside of it
    const e = Math.min(1, dt * 8), cx = this.corners.userData, r = (cx.r ??= f.r) as number; cx.r += (f.r - r) * e; cx.x = (cx.x ?? f.x) + (f.x - (cx.x ?? f.x)) * e; const x = cx.x as number, R = s.r + 6, beat = near ? Math.max(0, (left % 1) - 0.7) : 0;
    for (const c of this.corners.children) { const d = c.userData; c.position.set(x + d.x * cx.r * (1 + beat * 0.12), d.y ? this.high : 0.12, 0.95); c.scale.setScalar(1 + beat); }
    this.corners.visible = this.glow.visible = live && !look; const [l, m, t] = this.dim; for (const o of this.dim) o.visible = live && !look; l.position.set((x - cx.r - R) / 2, 4, 0.9); l.scale.set(Math.max(0.01, x - cx.r + R), 8, 0.02); m.position.set((x + cx.r + R) / 2, 4, 0.9); m.scale.set(Math.max(0.01, R - x - cx.r), 8, 0.02); t.position.set(x, this.high / 2 + 4, 0.9); t.scale.set(cx.r * 2, 8 - this.high, 0.02);
    this.glow.position.x = x; this.glow.position.z = 0.1; this.glow.scale.set(cx.r * 2, 1, 2.4); this.glow.material.color.set(w.color); this.glow.material.opacity = near ? 0.4 + 0.2 * Math.sin(this.time * 14) : 0.28;
    this.spot.visible = live && !look && f.v === MIDDLE; this.spot.position.set(x, this.high / 2, -0.8); this.spot.scale.set(0.16, this.high, 0.03); this.spot.material.opacity = 0.35 + 0.15 * Math.sin(this.time * 7);

    // The photographer runs along, dives behind the camera, and holds up the light.
    const man = this.man, body = man.userData.body as THREE.Group, was = man.position.x; man.position.x += (x - man.position.x) * Math.min(1, dt * 3.2); const run = Math.min(1, Math.abs(man.position.x - was) / Math.max(dt, 1e-3) / 3); this.kick = Math.max(0, this.kick - dt * 1.6);
    body.position.y = Math.abs(Math.sin(this.time * 11)) * 0.14 * run + this.kick * Math.abs(Math.sin(this.kick * 9)) * 0.5; body.rotation.z = Math.sin(this.time * 11) * 0.08 * run + Math.sin(this.time * 1.7) * 0.02; body.position.x = 0.78 - (near ? 0.12 : 0); body.rotation.x = near ? -0.1 : 0; this.arm.rotation.z = 0.5 - (near ? 0.35 : 0) + Math.sin(this.time * (near ? 24 : 2)) * (near ? 0.02 : 0.05);
    this.blink = Math.max(0, this.blink - dt * 3); this.bulb.scale.set(0.2 + this.blink * 0.3, 0.1 + this.blink * 0.4, 0.2 + this.blink * 0.3); for (const b of this.boxes) b.color.set("#fff2d8").multiplyScalar(1.15 + this.blink * 3 + (near ? 0.12 * Math.sin(this.time * 20) : 0));

    // The cloth goes up, and comes down as another place.
    if (this.next >= 0) { this.down -= dt * 4.5; if (this.down <= 0.02) { this.hang(this.next); this.next = -1; this.down = 0.02; sound("zip", 0.35, 0.7); } } else if (this.down < 1) this.down = Math.min(1, this.down + dt * 2.6);
    const d = this.down, drop = this.next >= 0 ? d * d : d < 0.75 ? (d / 0.75) ** 2 : 1 + Math.sin(((d - 0.75) / 0.25) * Math.PI) * 0.03; this.cloth.scale.y = Math.max(0.02, drop);
    for (const [i, c] of this.cards.entries()) { c.t += dt; const k = Math.min(1, Math.max(0, c.t - 0.35 - i * 0.12) * 3.2); c.o.visible = this.next < 0 && k > 0; c.o.rotation.x = -1.5 * (1 - k) ** 2 + Math.sin(k * Math.PI) * 0.12 * k; c.o.rotation.z = Math.sin(this.time * 1.3 + i * 2) * 0.012; }
    this.prints.forEach((p, i) => { p.t += dt; const k = Math.min(1, p.t * 2.4); p.o.scale.setScalar(k * (2 - k)); p.o.rotation.z = Math.sin(this.time * 1.1 + i * 1.9) * 0.05 + Math.sin(p.t * 7) * 0.4 * Math.exp(-p.t * 2.2); });

    const best = this.k.actor(look ? f.owner : this.top); this.crown.visible = live && !!best?.alive && (f.v !== ALONE || look || this.top !== ""); if (best) { this.crown.position.set(best.x, best.z + 2.32 * size + Math.sin(this.time * 4) * 0.05, best.y); this.crown.rotation.y = this.time * 1.5; }
    // At the end you get all of them.
    if (s.phase === "lobby" || s.phase === "countdown") { if (this.prints.length || this.shots.length) { for (const p of this.prints) { p.free(); p.o.removeFromParent(); } this.prints = []; this.shots = []; this.album.replaceChildren(); } this.wish = -1; }
    this.showAlbum(s.phase === "results");
    if (!look && this.big && s.phase === "playing") this.putAway();
  }
  private hint(p: Player, f: Thing, means: string): string {
    if (p.ghost) return "";
    if (!inFrame(p, f)) return p.x < f.x ? "Get in the picture  ▶" : "◀  Get in the picture";
    const s = this.k.state(), n = this.points.get(this.k.me) ?? 0;
    if (s.clock < 2.6 && f.v === CLIMB && !p.hold) return "Land before the flash!";
    if (s.clock < 2.6 && f.v === JUMP) return s.clock > 0.45 ? "Wait for it..." : "Now!";
    if (f.v === ALONE && s.clock < 4) { let many = 0; for (const q of s.players.values()) if (q.alive && q.inGame && inFrame(q, f)) many++; return many > 1 ? `${many} people inside. ${n} each!` : "Just you. Keep them out!"; }
    return s.beat < 4 || s.clock > 5 ? means : "";
  }
  /** Says what the next picture has to be. */
  private shout(f: Thing): void { const w = WISHES[f.v] ?? WISHES[CLIMB]; this.board.call(w.shout, f.n ? "Last one. Double points!" : w.means, w.color, 1.9, w.sign); sound("whistle", 0.25, 1.3); }

  // ---------------------------------------------------------------- real pictures

  /** The part of the screen inside the frame, right after it was drawn. Then it is printed, with what everybody got. */
  private snap(n: number): void {
    const game = document.getElementById("game") as HTMLCanvasElement | null, f = this.frame(); if (!game || !f) return;
    const cam = this.lens, s = this.k.state(), size = this.k.content().world.main.size, v = new THREE.Vector3(), at = (x: number, y: number) => { v.set(x, y, 0).project(cam); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight] as const; };
    let top_ = 2.4; for (const q of s.players.values()) if (q.alive && q.inGame && inFrame(q, f)) top_ = Math.max(top_, q.z + 2.1 * size);
    const r = f.r + 0.35, [l0, t0] = at(f.x - r, Math.max(top_ + 0.5, r * 1.35)), [r0, b0] = at(f.x + r, -0.5), l = Math.max(0, l0), t = Math.max(0, t0), w = Math.min(innerWidth, r0) - l, h = Math.min(innerHeight, b0) - t; if (w < 20 || h < 20) return;
    const people = [...s.players].filter(([, p]) => p.alive && p.inGame).map(([id, p]) => { const [x, y] = at(p.x, p.z + 1.95 * size); return { id, x: (x - l) / w, y: (y - t) / h, n: this.points.get(id) ?? 0 }; }).filter((q) => q.n > 0 && q.x > 0 && q.x < 1);
    const last = !!f.n, wish = f.v, top = f.owner;
    queueMicrotask(() => {
      this.man.visible = this.line.visible = true;
      const sx = game.width / innerWidth, W = 640, H = Math.round((W * h) / w), c = document.createElement("canvas"), edge = 26, foot = 92; c.width = W + edge * 2; c.height = H + edge + foot; const g = c.getContext("2d")!;
      g.fillStyle = "#fffaf0"; g.fillRect(0, 0, c.width, c.height); g.filter = "brightness(1.12) contrast(1.1) saturate(1.12)"; g.drawImage(game, l * sx, t * sx, w * sx, h * sx, edge, edge, W, H); g.filter = "none";
      const k = g.createRadialGradient(edge + W / 2, edge + H * 0.5, H * 0.35, edge + W / 2, edge + H * 0.5, W * 0.75); k.addColorStop(0, "#fff6d818"); k.addColorStop(1, "#2a103c70"); g.fillStyle = k; g.fillRect(edge, edge, W, H);
      g.lineJoin = "round"; g.textAlign = "center"; g.textBaseline = "middle"; const px = 46;
      for (const q of people) { const x = edge + Math.max(0.07, Math.min(0.93, q.x)) * W, y = edge + Math.max(0.07, q.y) * H, m = q.id === this.k.me; g.font = `900 ${q.id === top ? px * 1.45 : px}px system-ui, sans-serif`; g.lineWidth = 11; g.strokeStyle = "#0b1030"; g.strokeText(`+${q.n}`, x, y); g.fillStyle = q.id === top ? "#ffcf4d" : m ? "#7dff8f" : WHITE; g.fillText(`+${q.n}`, x, y); }
      const who = s.players.get(top)?.name, title = top === this.k.me ? "Look at me!" : who && n % 2 ? `${who}, of course` : people.length ? TITLES[(n * 3 + Math.round(Math.abs(f.x) * 10)) % TITLES.length] : wish === JUMP ? "Nobody jumped" : "Where is everybody?";
      g.fillStyle = "#3a2a4c"; g.font = `800 42px "Segoe Print", "Bradley Hand", "Comic Sans MS", ${"system-ui"}, sans-serif`; g.fillText(title, c.width / 2, edge + H + foot * 0.52, W);
      if (last) { g.save(); g.translate(edge + W - 78, edge + 62); g.rotate(0.2); g.fillStyle = "#ff4f64"; g.beginPath(); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832, q = i % 2 ? 50 : 66; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); g.fillStyle = WHITE; g.font = "900 46px system-ui, sans-serif"; g.fillText("x2", 0, 2); g.restore(); }
      this.shots.push({ url: c, title }); this.present(c);
    });
  }
  /** First everybody sees it, big. Then it goes to the line. */
  private present(c: HTMLCanvasElement): void {
    this.big?.remove(); const b = (this.big = el("div")), up = innerHeight > innerWidth, tall = c.height / c.width, w = Math.min(innerWidth * (up ? 0.88 : 0.5), (innerHeight * (up ? 0.55 : 0.74)) / tall), turn = ((this.shots.length * 37) % 9) - 4;
    b.style.cssText = `position:fixed;z-index:4;left:50%;top:${up ? 44 : 50}%;width:${w}px;pointer-events:none;translate:-50% -50%;rotate:${turn}deg`; c.style.cssText = "display:block;width:100%;border-radius:6px;box-shadow:0 14px 50px #0b0618b0, 0 2px 0 #00000030"; b.append(c); document.body.append(b);
    b.animate([{ transform: "translateY(75vh) rotate(26deg) scale(.5)" }, { transform: "translateY(-3vh) rotate(-4deg) scale(1.05)", offset: 0.7 }, { transform: "none" }], { duration: 480, easing: "cubic-bezier(.2, .8, .3, 1)", delay: 180, fill: "backwards" }); setTimeout(() => sound("zip", 0.4), 180);
  }
  private putAway(): void {
    const b = this.big; if (!b) return; this.big = null; const c = b.firstChild as HTMLCanvasElement, n = this.prints.length;
    const a = b.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(-34vh) scale(.16)", opacity: 0.9 }], { duration: 330, easing: "cubic-bezier(.5, 0, .9, .6)" }); a.onfinish = () => b.remove();
    // And there it hangs.
    const P = this.k.content().photo.main, map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const h = 1.45, w = (h * c.width) / c.height, g = new THREE.PlaneGeometry(w, h).translate(0, -h / 2 + 0.06, 0), m = solid({ map, roughness: 0.6, side: THREE.DoubleSide }), o = new THREE.Mesh(g, m), k = P.photos > 1 ? (n / (P.photos - 1)) * 2 - 1 : 0; o.position.set(k * (this.k.state().r - 0.6), this.sag(k * 0.9), BACK + 0.5); o.castShadow = true;
    put(o, bevel(0.1, 0.26, 0.09, 0.02), mat(["#ff8f7a", "#7fd6ff", "#ffd36a"][n % 3]), 0, 0.02, 0.03, 1, false); this.line.add(o); this.prints.push({ o, t: 0, free: () => { map.dispose(); g.dispose(); m.dispose(); } });
  }
  private albumFor = "";
  private showAlbum(on: boolean): void {
    this.album.style.display = on && this.shots.length ? "block" : "none"; if (!on) { this.albumFor = ""; return; }
    if (this.big) { this.big.remove(); this.big = null; }
    const up = innerHeight > innerWidth, n = this.shots.length, key = `${n}${innerWidth}`; if (!n || key === this.albumFor) return; this.albumFor = key;
    // A hand full of pictures, in the corner below the order of this round. Or above it, when that is long.
    let many = 0; for (const p of this.k.state().players.values()) if (p.inGame) many++;
    const w = up ? Math.min(96, innerWidth / 4.6) : Math.min(innerWidth * 0.115, innerHeight * 0.205) * (many > 6 ? 0.75 : 1), room = up ? innerWidth * 0.94 : innerWidth * 0.47, from = up ? innerWidth * 0.03 : innerWidth * 0.52, step = Math.min(w * 0.92, (room - w) / Math.max(1, n - 1)), high = many > 6 && !up;
    this.album.style.inset = high ? "8px 0 auto" : "auto 0 calc(12px + env(safe-area-inset-bottom))";
    this.album.replaceChildren(...this.shots.map((q, i) => { const d = el("div"), slim = Math.min(1, (0.86 * q.url.width) / q.url.height), k = n > 1 ? (i / (n - 1)) * 2 - 1 : 0; d.style.cssText = `position:absolute;${high ? "top" : "bottom"}:${(high ? k * k : 1 - k * k) * w * 0.12}px;left:${from + (room - w - step * (n - 1)) / 2 + i * step + (w * (1 - slim)) / 2}px;width:${w * slim}px;rotate:${(high ? -1 : 1) * k * 7 + ((i * 37) % 5) - 2}deg`; q.url.style.boxShadow = "0 6px 18px #0b061890"; d.append(q.url); d.animate([{ transform: "translateY(60vh) rotate(40deg)" }, { transform: "translateY(-14px)", offset: 0.75 }, { transform: "none" }], { duration: 520, delay: 1300 + i * 130, fill: "backwards", easing: "cubic-bezier(.2, .8, .3, 1)" }); return d; }));
  }

  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), f = this.frame(), up = innerHeight > innerWidth, R = s.r, aspect = innerWidth / innerHeight, fx = f?.x ?? 0, fr = f?.r ?? 3, size = this.k.content().world.main.size;
    // The higher they climb, the higher the picture.
    let head = 0; if (f) for (const q of s.players.values()) if (q.alive && q.inGame && Math.abs(q.x - f.x) < f.r + 1) head = Math.max(head, q.z + 2 * size); this.high += (Math.max(4.4, Math.min(7.6, head + 0.6)) - this.high) * 0.05;
    const tall = this.high + (up ? 2.1 : 2.75), d = overview ? 14 : up ? Math.min(22, Math.max(tall / 2 / HALF, (fr + 0.55) / HALF / aspect)) : Math.max(tall / 2 / HALF, (fr + 2.6) / HALF / aspect), see = HALF * aspect * d;
    let x = 0;
    if (!overview) {
      const room = Math.max(0, see * (up ? 1 : 0.62) - fr - 0.45); x = fx - Math.max(-room, Math.min(room, fx));
      if (s.clock > 1.3 && self?.inGame) { const reach = see * (up ? 0.77 : 0.72); x = Math.max(at.x - reach, Math.min(at.x + reach, x)); }
      const most = Math.max(0, R + 2.4 - see); if (!up) x = Math.max(-most, Math.min(most, x));
    }
    // On a phone held upright there is a lot of wall. That is where the prints hang.
    this.line.position.set(up ? fx * 0.6 : 0, up ? 3.9 : 0, 0); this.line.scale.setScalar(1); this.neon.position.x = this.eye.x; this.neon.visible = up;
    const e = this.eye; e.x += (x - e.x) * 0.07; e.d += (d - e.d) * 0.08; const y = HALF * e.d - (up ? 3.7 : 1.65), from: [number, number, number] = [e.x * 0.98, y + 0.95, e.d], to: [number, number, number] = [e.x, y, 0];
    const c = this.lens; if (c.aspect !== aspect) { c.aspect = aspect; c.updateProjectionMatrix(); } c.position.set(...from); c.lookAt(...to); c.updateMatrixWorld();
    if (this.pending && s.clock < 0 && this.pending === s.beat) { const n = this.pending; this.pending = 0; this.man.visible = this.line.visible = false; this.snap(n); }
    return { from, to };
  }

  override event(f: Fx): boolean {
    const F = this.k.fx, mine = "id" in f && f.id === this.k.me, near = mine ? 1 : 0.4, a = "id" in f ? this.k.actor(f.id) : undefined;
    if (f.k === "hit") {
      if (f.power < 1.2) { if (mine) play("hit", 0.15); return true; }
      if (a) { a.flash = 0.6; a.hero.act("hit"); } F.burst(f.x, f.y + 0.8, 0.5, 8, WHITE, { speed: 5, size: 0.2 }); F.burst(f.x, f.y + 0.8, 0.5, 5, "#ffcf5a", { speed: 6, up: 4 }); play("hit", near, 1); if (mine) { F.shake(0.25); navigator.vibrate?.(60); } return true;
    }
    if (f.k !== "do") return false;
    if (f.what === "push" || f.what === "miss") { a?.hero.act("throw"); play(f.what === "push" ? "dash" : "throw", near); }
    if (f.what === "step") { play("chip", near * 0.6); noise("boing", near * 0.35, 1.2 + Math.min(1, f.y * 0.15)); F.burst(f.x, f.y, 0.4, 5, "#ffe27a", { speed: 2.4, up: 2, size: 0.13 }); }
    if (f.what === "tick") { sound("tick", 1, f.n === 1 ? 1.4 : 1); if (f.n === 1) noise("charge", 0.8); }
    if (f.what === "aim" && this.k.state().phase === "playing" && this.k.state().beat > 0) { this.next = (this.start + this.k.state().beat) % HOLIDAYS.length; const q = this.frame(); if (q) { sound("zip", 0.3, 1.3); setTimeout(() => { const now = this.frame(); if (now && this.k.state().phase === "playing") this.shout(now); }, 60); } }
    if (f.what === "flash") {
      const j = this.frame(); if (j) { this.pending = f.n; }
      sound("shutter", 1); this.blink = 1; this.kick = 1; this.board.hush();
      // First the picture, then the light.
      requestAnimationFrame(() => requestAnimationFrame(() => { this.white.style.transition = "none"; this.white.style.opacity = "0.95"; requestAnimationFrame(() => { this.white.style.transition = "opacity .5s"; this.white.style.opacity = "0"; }); }));
      navigator.vibrate?.(40);
    }
    if (f.what === "top") { setTimeout(() => { play(mine ? "win" : "wall", mine ? 0.8 : 0.4); for (const c of ["#ffd23e", WHITE, "#ff6b6b"]) F.burst(f.x, f.y + 1.6, 0.5, 9, c, { speed: 5, up: 7, size: 0.2, life: 0.9 }); }, 250); }
    return true;
  }
  override buttons(p: Player): [string, string] { return this.k.state().clock < 0 || p.ghost ? ["", ""] : ["Jump", "Push"]; }
  override how(): [string, string] { return ["Jump. Also onto heads", "Push somebody"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 - p.dashCd / this.k.content().photo.main.pause : 1; }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override plate(p: Player): string {
    const s = this.k.state(), f = this.frame(); if (s.phase !== "playing" || s.clock < 0 || !f || !inFrame(p, f)) return "";
    for (const [id, q] of s.players) if (q === p) { const n = this.points.get(id) ?? 0; return n ? `+${n}` : ""; }
    return "";
  }
}
