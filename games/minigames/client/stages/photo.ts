import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import { el } from "../../../../core/client/dom.ts";
import { buzz } from "../../../../core/client/feel.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { sign, type Sign } from "../../../../core/client/game-signs.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { ALBUM, ALONE, CLIMB, HIDE, inFrame, judge, JUMP, MIDDLE, TALL } from "../../rules/photo.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { drawn, G, mat, paint, put, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { noise } from "./fans.ts";
import { headOf, wear, type Mood as Look } from "./life.ts";
import { HOLIDAYS, worn } from "./sets.ts";
import { Album, caption, type Print } from "./album.ts";
import { Board } from "./show.ts";

/** The floor of the studio, below the stage. */
const LOW = -0.95, BACK = -2.3, WHITE = "#ffffff", FOV = 46, HALF = Math.tan((FOV * Math.PI) / 360);
/** What the photographer shouts, what that means, and what it says below the picture. */
export const WISHES: Record<number, { shout: string; means: string; color: string; sign: Sign }> = {
  [CLIMB]: { shout: "Climb!", means: "Highest head wins. Get on each other!", color: "#ffcf4d", sign: "crown" },
  [JUMP]: { shout: "Jump!", means: "Be in the air at the flash", color: "#6fdcff", sign: "jump" },
  [ALONE]: { shout: "Just me!", means: "Everybody inside shares the points. Push!", color: "#ff8f7a", sign: "push" },
  [MIDDLE]: { shout: "Middle!", means: "Closest to the middle gets the most", color: "#a8f07a", sign: "aim" },
  [HIDE]: { shout: "Hide!", means: "Get out of the picture. Push others in!", color: "#d9a8ff", sign: "boo" },
};
/** The row of people is three deep, so that nobody goes through anybody. The rules know nothing about that. */
const LANES = [0.72, 0, -0.72];
/** From the click: how many frames there are to get into a pose, and until when everybody stands still. */
const POSED = 3, FROZEN = 0.45;
/** A photo studio, with a photographer who doesn't wait and a new holiday on the wall for every picture. The pictures are real. */
export class PhotoStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["indoor", { look: { key: "#fff1dc", power: 3, from: [-0.42, 0.72, 0.72], sky: "#cfc4ff", ground: "#d08a5a", fill: 1.35, haze: "#3a2a52", hazeFrom: 50, hazeTo: 95, edgePower: 1.2 } }];
  override readonly together = false;
  private board!: Board; private lamps!: Lamps; private trash: { dispose(): void }[] = [];
  private corners = new THREE.Group(); private dim: THREE.Mesh[] = []; private glow!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private spot!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private man = new THREE.Group(); private arm = new THREE.Group(); private bulb!: THREE.Mesh; private boxes: THREE.MeshBasicMaterial[] = [];
  private crown!: THREE.Group;
  private cue = el("div", { className: "gh-line", hidden: true });
  /** What this picture has to be. It stays below the clock, because that is where you look. */
  private order = el("div", { className: "order", hidden: true }); private ordered = -1;
  private shutter = new THREE.Group();
  private countdown = new THREE.MeshBasicMaterial({ toneMapped: false });
  private cloth!: THREE.Mesh; private pen!: CanvasRenderingContext2D; private wall!: THREE.CanvasTexture; private floor!: THREE.MeshStandardMaterial;
  private cards: { o: THREE.Mesh; map: THREE.CanvasTexture; g: CanvasRenderingContext2D; t: number }[] = [];
  /** Which holiday hangs there, which one comes next, and how far the cloth has come down. */
  private place = -1; private next = -1; private down = 0; private start = 0;
  private prints: { o: THREE.Mesh; t: number; free(): void }[] = [];
  private book: Album | null = null; private big: HTMLElement | null = null; private shots: Print[] = []; private said = new Set<string>(); private seen = new Map<string, number>();
  /** The click: frames since then, seconds since then, and who gets rabbit ears from whom. */
  private click: { n: number; frames: number; t: number; ears: string } | null = null; private ears = new THREE.Group(); private wide = 9; private told = new Map<string, number>(); private keep: HTMLElement | null = null;
  private white = el("div"); private blink = 0; private kick = 0;
  private points = new Map<string, number>(); private top = ""; private ask = 0; private wish = -1; private first = true; private red = false; private quiet = 0;
  private eye = { x: 0, d: 12 }; private high = 4.8; private lens = new THREE.PerspectiveCamera(FOV); private line = new THREE.Group(); private neon!: THREE.Mesh;

  private frame(): Thing | undefined { for (const t of this.k.state().things.values()) if (t.kind === "frame") return t; return undefined; }

  build(): void {
    this.board = new Board("photo", innerHeight > innerWidth ? "19%" : "12%", true);
    this.cue.style.top = "calc(var(--safe-t) + 200 * var(--u))";
    (document.getElementById("gh") ?? document.body).append(this.cue, this.order);
    const root = this.root, R = this.k.state().r, g = new THREE.Group(), W = R * 2 + 1.9, H = 8.3, light = this.k.mobile || software; this.start = Math.abs(Math.round((this.frame()?.x ?? 0) * 100)) % HOLIDAYS.length;
    // ---- the studio
    put(g, G.plane, surface("wood", { color: "#8a5f46", size: 0.5 }), 0, LOW, 14, [70, 1, 58], false); put(g, bevel(60, 40, 0.3, 0.05), surface("bricks", { color: "#7d5a72", second: "#6d4e68" }), 0, 19.4, BACK - 2.6, 1, false); put(g, bevel(60, 0.5, 0.36, 0.05), surface("paint", { color: "#4e3a5e" }), 0, LOW + 0.24, BACK - 2.4, 1, false);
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
    // The two strips meet at the shutter click. Keep the centre of the frame clear.
    for (const side of [-1, 1]) {
      const strip = put(this.shutter, G.box, this.countdown, 0, 0, 0, 1, false);
      strip.userData.side = side;
    }
    this.trash.push(this.countdown);
    root.add(this.shutter);
    this.photographer();
    const k = new THREE.Group(), gold = mat("#ffd23e", { metal: 0.3, glow: 0.35 }); put(k, puck(0.33, 0.2, 0.03, 20, 0.38), gold); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; put(k, G.cone, gold, Math.cos(a) * 0.32, 0.22, Math.sin(a) * 0.32, [0.12, 0.3, 0.12]); put(k, G.ball, mat("#ff5f7a", { glow: 0.6 }), Math.cos(a) * 0.33, 0.4, Math.sin(a) * 0.33, 0.06); } this.crown = still(k) as THREE.Group; root.add(this.crown);
    this.white.style.cssText = "position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:3";
    document.body.append(this.white);
    // Two fingers behind the head of somebody who does not know.
    const glove = mat("#fffaf0"); for (const q of [-1, 1]) { const o = put(this.ears, new THREE.CapsuleGeometry(0.075, 0.36, 4, 10), glove, q * 0.12, 0.28, 0); o.rotation.z = -q * 0.3; } put(this.ears, G.ball, glove, 0, 0, 0, [0.19, 0.17, 0.13]); put(this.ears, new THREE.CapsuleGeometry(0.09, 0.5, 4, 8), mat("#2f4fa8"), 0, -0.38, -0.02); this.ears.visible = false; root.add(this.ears);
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
  override dispose(): void { this.board.dispose(); this.cue.remove(); this.order.remove(); this.white.remove(); this.book?.dispose(); this.big?.remove(); this.keep?.remove(); for (const p of this.prints) p.free(); for (const t of this.trash) t.dispose(); }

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

  /** Which of the three rows somebody stands in. You are in front when there is room, and whoever you stand on decides for you. */
  private lane(a: Actor, p: Player, dt: number): void {
    const s = this.k.state(), under = s.players.get(p.hold), own = a.own; let z: number;
    if (under) { const u = this.k.actor(p.hold); z = (u?.own.deep ?? 0) + 0.1; }
    else {
      if ((own.think = (own.think ?? 0) - dt) < 0 && this.k.state().clock > 0) {
        own.think = 0.12; const like = a.id === this.k.me ? 0 : p.tag % 3; let best = own.lane ?? like, low = 1e9;
        for (let i = 0; i < 3; i++) {
          let cost = (i === (own.lane ?? like) ? 0 : 0.5) + (i === like ? 0 : 0.2);
          for (const [id, q] of s.players) { const o = id !== a.id && q.inGame && q.alive && !s.players.has(q.hold) ? this.k.actor(id) : undefined; if (o && (o.own.lane ?? q.tag % 3) === i && Math.abs(q.z - p.z) < 1.3) cost += Math.max(0, 1.5 - Math.abs(q.x - p.x)) * 2; }
          if (cost < low) { low = cost; best = i; }
        }
        own.lane = best;
      }
      z = LANES[own.lane ?? 1];
    }
    own.deep = own.deep === undefined ? z : own.deep + (z - own.deep) * Math.min(1, dt * 9); a.hero.obj.position.z += own.deep;
  }
  override player(a: Actor, p: Player, pose: HeroPose): void {
    const s = this.k.state(), f = this.frame(), live = s.phase === "playing", look = s.clock < 0 && live, down = Math.PI / 2, own = a.own, over = s.phase === "results", click = this.click; if (!f) return;
    this.lane(a, p, pose.dt);
    const near = live && !look && s.clock < 1.1, inside = inFrame(p, f), air = !p.hold, mine = a.id === this.k.me;
    // Keep the stack readable. The print shows all scores after the flash.
    own.head = look || over || (!mine && live) ? null : p.meter ? [0.35, 0.4] : undefined;
    // Everybody looks at the camera, and turns a little when walking.
    pose.aim = Math.abs(p.mx) > 0.8 && !look ? (p.mx > 0 ? 0.45 : Math.PI - 0.45) : down;
    let face: Look | null = null; const turn = Math.sin(a.x * 3 + p.tag);
    if (air && p.stun <= 0) { pose.body = "fall"; if (f.v === JUMP) pose.body = "cheer"; }
    else if (look || (near && inside && f.v !== HIDE)) { if (p.meter) pose.arms = "up"; else pose.body = "cheer"; }
    if (p.stun > 0) { pose.lean = 0.7 * (p.vx * Math.cos(pose.aim) >= 0 ? 1 : -1); pose.body = "fall"; face = "shock"; }
    if (p.meter && !look) { pose.spin = Math.sin(this.time * 19 + a.x) * 0.07 * Math.min(4, p.meter); face = p.meter > 1 || near ? "squeeze" : null; }
    if (look) {
      // What everybody looks like in the picture depends on what happened to them.
      if (p.stun > 0) { face = "panic"; pose.lean = 0.9 * Math.sign(p.vx || 1); pose.spin = turn; }
      else if (!inside) { const to = f.x > p.x ? 1 : -1; face = "laugh"; pose.body = "stand"; if (Math.abs(p.x - f.x) < f.r + 1.3 && f.v !== HIDE) { pose.aim = to > 0 ? 0.5 : Math.PI - 0.5; pose.lean = 0.55; pose.arms = "up"; } else if (f.v === HIDE) pose.arms = "up"; else face = "sad"; }
      else if (f.v === HIDE) { face = p.tag % 2 ? "shock" : "panic"; pose.body = p.tag % 3 ? "stand" : "fall"; pose.arms = "up"; pose.aim = down + turn * 0.7; }
      else if (f.v === JUMP) { if (air) { face = (["laugh", "happy", "cool", "laugh"] as const)[p.tag % 4]; pose.body = p.tag % 2 ? "cheer" : "fall"; pose.spin = turn * 0.5; pose.lean = p.tag % 3 ? 0 : -0.4; } else { face = "shock"; pose.body = "stand"; } }
      else if (f.v === CLIMB) { if (air) { face = "panic"; pose.lean = 0.5 * Math.sign(p.mx || turn); } else if (p.meter) face = "squeeze"; else if (a.id === f.owner) face = "cool"; else face = s.players.has(p.hold) ? "happy" : "sad"; }
      else if (a.id === f.owner) face = f.v === ALONE ? "cool" : "happy";
      else { face = f.v === ALONE ? "squeeze" : "laugh"; pose.body = "stand"; pose.arms = "up"; pose.aim = p.x < f.x ? 0.7 : Math.PI - 0.7; pose.lean = 0.3; }
      if (click) pose.dt = click.frames < POSED ? 0.3 : click.t < FROZEN ? 0.0005 : pose.dt;
    }
    pose.flash = look ? 0 : Math.max(pose.flash, Math.min(0.2, p.meter * 0.07));
    if (over) face = p.place === 1 ? "laugh" : null;
    wear(a, p, this.k.content(), face);
  }

  override update(dt: number): void {
    super.update(dt); this.board.update(dt);
    const s = this.k.state(), f = this.frame(), P = this.k.content().photo.main, me = s.players.get(this.k.me), size = this.k.content().world.main.size;
    if (!f) return;
    const live = s.phase === "playing", left = s.clock, look = live && left < 0, album = live && left <= ALBUM, near = live && left < 3 && !look, w = WISHES[f.v] ?? WISHES[CLIMB];
    // What it would be worth right now. Ten times in a second is enough.
    if (live && !look && (this.ask -= dt) < 0) { this.ask = 0.1; const j = judge(s.players, f, P, size); this.points = j.points; this.top = j.top; }
    this.board.clock(live && !look ? (left <= 3 ? (Math.ceil(left * 10) / 10).toFixed(1) : `${Math.ceil(left)}`) : null, Math.ceil(left), near);
    const told = this.time > this.quiet - 0.5, asked = f.v + (f.n ? 100 : 0) + s.beat * 1000;
    if (this.ordered !== asked) { this.ordered = asked; this.order.style.setProperty("--c", w.color); this.order.replaceChildren(sign(w.sign), el("b", {}, w.shout), el("small", {}, `${s.beat >= P.photos ? "Tie" : `${s.beat + 1}/${P.photos}`}${f.n ? " ×2" : ""}`)); }
    this.order.hidden = !live || look || !told || this.first; this.order.classList.toggle("near", near);
    const cue = live && !look && told && !this.first && me?.inGame ? this.hint(me, f, dt) : "";
    // The second thumb button takes the lower part of an upright phone.
    const upright = innerWidth < innerHeight;
    this.board.say(upright ? "" : cue);
    this.cue.hidden = !upright || !cue || this.time < this.quiet;
    if (this.cue.textContent !== cue) this.cue.textContent = cue;
    // The word of the click can be here before the clock is.
    if (this.click) { const c = this.click; if (look) c.frames++; c.t += dt; if (c.t > 0.6 && (!look || c.n)) { if (c.n) this.bright(false); this.click = null; } }
    if (live && !look && this.wish !== s.beat) { this.wish = s.beat; }
    if (live && s.beat === 0 && this.first && s.timer > 1.15) { this.first = false; this.shout(f); }

    // The frame, and the dark outside of it
    const e = Math.min(1, dt * 8), cx = this.corners.userData, r = (cx.r ??= f.r) as number; cx.r += (f.r - r) * e; cx.x = (cx.x ?? f.x) + (f.x - (cx.x ?? f.x)) * e; const x = cx.x as number, R = s.r + 6, beat = near ? Math.max(0, (left % 1) - 0.7) : 0;
    for (const c of this.corners.children) { const d = c.userData; c.position.set(x + d.x * cx.r * (1 + beat * 0.12), d.y ? this.high : 0.12, 0.95); c.scale.setScalar(1 + beat); }
    this.corners.visible = this.glow.visible = live && !look; const hide = f.v === HIDE; if (this.red !== hide) { this.red = hide; const m = mat(hide ? "#ff6a7a" : WHITE, { glow: 1.1 }); this.corners.traverse((o) => { if (o instanceof THREE.Mesh) o.material = m; }); } const [l, m, t] = this.dim; for (const o of this.dim) o.visible = live && !look && !hide; l.position.set((x - cx.r - R) / 2, 4, 0.9); l.scale.set(Math.max(0.01, x - cx.r + R), 8, 0.02); m.position.set((x + cx.r + R) / 2, 4, 0.9); m.scale.set(Math.max(0.01, R - x - cx.r), 8, 0.02); t.position.set(x, this.high / 2 + 4, 0.9); t.scale.set(cx.r * 2, 8 - this.high, 0.02);
    this.glow.position.x = x; this.glow.position.z = 0.1; this.glow.scale.set(cx.r * 2, 1, 2.4); this.glow.material.color.set(hide ? "#ff4f64" : w.color); this.glow.material.opacity = near ? 0.4 + 0.2 * Math.sin(this.time * 14) : 0.28;
    this.spot.visible = live && !look && f.v === MIDDLE; this.spot.position.set(x, this.high / 2, -0.8); this.spot.scale.set(0.16, this.high, 0.03); this.spot.material.opacity = 0.35 + 0.15 * Math.sin(this.time * 7);

    // A precise last three seconds even when the photographer moves.
    this.shutter.visible = near;
    if (near) {
      this.countdown.color.set(hide ? "#ff586b" : w.color);
      const width = Math.max(0.01, cx.r * (1 - left / 3));
      for (const strip of this.shutter.children) {
        strip.position.set(x + strip.userData.side * (cx.r - width / 2), this.high, 1.01);
        strip.scale.set(width, 0.12, 0.04);
      }
    }

    // The photographer runs along, dives behind the camera, and holds up the light.
    const man = this.man, body = man.userData.body as THREE.Group, was = man.position.x; man.position.x += (x - man.position.x) * Math.min(1, dt * 3.2); const run = Math.min(1, Math.abs(man.position.x - was) / Math.max(dt, 1e-3) / 3); this.kick = Math.max(0, this.kick - dt * 1.6);
    body.position.y = Math.abs(Math.sin(this.time * 11)) * 0.14 * run + this.kick * Math.abs(Math.sin(this.kick * 9)) * 0.5; body.rotation.z = Math.sin(this.time * 11) * 0.08 * run + Math.sin(this.time * 1.7) * 0.02; body.position.x = 0.78 - (near ? 0.12 : 0); body.rotation.x = near ? -0.1 : 0; this.arm.rotation.z = 0.5 - (near ? 0.35 : 0) + Math.sin(this.time * (near ? 24 : 2)) * (near ? 0.02 : 0.05);
    this.blink = Math.max(0, this.blink - dt * 3); this.bulb.scale.set(0.2 + this.blink * 0.3, 0.1 + this.blink * 0.4, 0.2 + this.blink * 0.3); for (const b of this.boxes) b.color.set("#fff2d8").multiplyScalar(1.15 + this.blink * 3 + (near ? 0.12 * Math.sin(this.time * 20) : 0));

    // The cloth goes up, and comes down as another place.
    if (this.next >= 0) { this.down -= dt * 4.5; if (this.down <= 0.02) { this.hang(this.next); this.next = -1; this.down = 0.02; sound("zip", 0.35, 0.7); } } else if (this.down < 1) this.down = Math.min(1, this.down + dt * 2.6);
    const d = this.down, drop = this.next >= 0 ? d * d : d < 0.75 ? (d / 0.75) ** 2 : 1 + Math.sin(((d - 0.75) / 0.25) * Math.PI) * 0.03; this.cloth.scale.y = Math.max(0.02, drop);
    for (const [i, c] of this.cards.entries()) { c.t += dt; const k = Math.min(1, Math.max(0, c.t - 0.35 - i * 0.12) * 3.2); c.o.visible = this.next < 0 && k > 0; c.o.rotation.x = -1.5 * (1 - k) ** 2 + Math.sin(k * Math.PI) * 0.12 * k; c.o.rotation.z = Math.sin(this.time * 1.3 + i * 2) * 0.012; }
    this.prints.forEach((p, i) => { p.t += dt; const k = Math.min(1, p.t * 2.4); p.o.scale.setScalar(k * (2 - k)); p.o.rotation.z = Math.sin(this.time * 1.1 + i * 1.9) * 0.05 + Math.sin(p.t * 7) * 0.4 * Math.exp(-p.t * 2.2); });

    const best = this.k.actor(look ? f.owner : this.top); this.crown.visible = live && !!best?.alive && (look ? f.owner : this.top) !== ""; if (best) { this.crown.position.set(best.x, best.z + 2.36 * size + Math.sin(this.time * 4) * 0.05, best.y + (best.own.deep ?? 0)); this.crown.rotation.y = this.time * 1.5; }
    // Rabbit ears, only for the picture.
    const poor = look && this.click?.ears ? this.k.actor(this.click.ears) : undefined; this.ears.visible = !!poor && !album; if (poor) { const h = headOf(poor), v = this.at; if (h) { h.getWorldPosition(v); this.ears.position.set(v.x + 0.12, v.y + 0.86 * size, v.z - 0.3); this.ears.rotation.z = -0.12; } }
    // Whoever is not in the picture sees on the floor where it is.
    if (live && !look && me?.inGame && me.alive && !me.ghost) { const out = !inFrame(me, f), z = (this.k.actor(this.k.me)?.own.deep ?? 0) as number, y = Math.max(0, z);
      if (f.v !== HIDE ? out : !out) { const to = f.v === HIDE ? (me.x < f.x ? f.x - f.r - 0.6 : f.x + f.r + 0.6) : me.x < f.x ? f.x - f.r + 0.6 : f.x + f.r - 0.6, d = Math.sign(to - me.x), far = Math.abs(to - me.x); if (far > 1.2) this.k.marks.line(me.x + d * 0.8, y + 0.15, me.x + d * Math.min(far, 4.5), y + 0.15, w.color, { width: 0.42, urgent: 0.7, y: 0.05 }); } }
    if (s.phase === "lobby" || s.phase === "countdown") { this.told.clear(); if (this.prints.length || this.shots.length) { for (const p of this.prints) { p.free(); p.o.removeFromParent(); } this.prints = []; this.shots = []; this.seen.clear(); this.said.clear(); } this.wish = -1; this.first = true; }
    // At the end everybody looks at all of them, and the best one stays next to who won.
    if (album && !this.book && this.shots.length) { this.putAway(); this.book = new Album(this.shots, this.shy(), P.album, (x) => sound(x, 0.5)); } else if (!album && this.book) { this.book.dispose(); this.book = null; }
    this.book?.update(dt); this.winner(s.phase === "results");
    if (!look && this.big && live) this.putAway();
  }
  private bright(on: boolean): void { this.white.style.transition = on ? "none" : "opacity .28s"; this.white.style.opacity = on ? "1" : "0"; }
  private at = new THREE.Vector3();
  /** Who was in the fewest pictures, if that is really few. */
  private shy(): { name: string; color: string } | null {
    let who = "", low = 1e9, all = 0; for (const [id, p] of this.k.state().players) if (p.inGame && !p.ghost) { const n = this.seen.get(id) ?? 0; all++; if (n < low) { low = n; who = id; } }
    const p = this.k.state().players.get(who); return p && all > 2 && low < this.shots.length - 2 ? { name: p.name, color: this.k.color(who) } : null;
  }
  /** Every line helps you once, for a few seconds. After that you know it. */
  private hint(p: Player, f: Thing, dt: number): string {
    if (p.ghost) return "";
    const s = this.k.state(), inside = inFrame(p, f), say = (key: string, line: string, long = 4) => { const n = this.told.get(key) ?? 0; if (n > long) return ""; this.told.set(key, n + dt); return line; };
    if (f.v === HIDE) return inside ? say("hide", "Get out of the picture!") : "";
    if (!inside) return say("in", p.x < f.x ? `${WISHES[f.v].shout}  ▶` : `◀  ${WISHES[f.v].shout}`);
    if (s.clock < 2.6 && f.v === CLIMB && !p.hold) return say("land", "Land before the flash!");
    if (s.clock < 2.6 && f.v === JUMP) return s.clock > 0.55 ? say("wait", "Wait for the jump...") : say("now", "Jump now!", 2);
    if (f.v === ALONE && s.clock < 4) { let many = 0; for (const q of s.players.values()) if (q.alive && q.inGame && inFrame(q, f)) many++; return many > 1 ? say("many", `${many} people inside. Push!`) : ""; }
    return "";
  }
  /** Says what the next picture has to be. */
  private shout(f: Thing): void { this.quiet = this.time + 2.1; const w = WISHES[f.v] ?? WISHES[CLIMB]; this.board.call(w.shout, f.n ? "Last one. Double points!" : w.means, w.color, 1.9, w.sign); sound("whistle", 0.25, 1.3); }

  // ---------------------------------------------------------------- real pictures

  /** The part of the screen inside the frame, right after it was drawn. The points are not in it: those are only for the first look. */
  private snap(n: number): void {
    const game = document.getElementById("game") as HTMLCanvasElement | null, f = this.frame(); if (!game || !f) return;
    const cam = this.lens, s = this.k.state(), size = this.k.content().world.main.size, v = new THREE.Vector3(), at = (x: number, y: number) => { v.set(x, y, 0).project(cam); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight] as const; };
    let high = 2.4; for (const q of s.players.values()) if (q.alive && q.inGame && inFrame(q, f)) high = Math.max(high, q.z + 2.1 * size);
    const r = f.r + 0.35, [l0, t0] = at(f.x - r, Math.max(high + (f.owner ? 1 : 0.6), r * (f.v === HIDE ? 0.95 : 1.35))), [r0, b0] = at(f.x + r, f.v === HIDE ? -0.45 : -0.65), l = Math.max(0, l0), t = Math.max(0, t0), w = Math.min(innerWidth, r0) - l, h = Math.min(innerHeight, b0) - t; if (w < 20 || h < 20) return;
    const inside = [...s.players].filter(([, p]) => p.alive && p.inGame && inFrame(p, f)).sort(([, a], [, b]) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x)); for (const [id] of inside) this.seen.set(id, (this.seen.get(id) ?? 0) + 1);
    this.points = judge(s.players, f, this.k.content().photo.main, size).points;
    const people = inside.map(([id, p]) => { const [x, y] = at(p.x, p.z + 1.95 * size); return { id, x: (x - l) / w, y: (y - t) / h, n: this.points.get(id) ?? 0 }; }).filter((q) => q.n > 0 && q.x > 0 && q.x < 1);
    const last = !!f.n, wish = f.v, top = f.owner, name = (test: (p: Player) => boolean) => inside.filter(([, p]) => test(p)).map(([, p]) => p.name), tall = Math.round(Math.max(0, ...inside.map(([, p]) => (s.players.has(p.hold) ? p.z : 0))) / (TALL * size));
    const about = { wish, n, top: s.players.get(top)?.name ?? "", inside: name(() => true), air: name((p) => !p.hold), floor: name((p) => !!p.hold), low: name((p) => p.meter > 0 && !s.players.has(p.hold)), tall: inside.length ? tall : 0 };
    queueMicrotask(() => {
      this.man.visible = this.line.visible = true;
      const sx = game.width / innerWidth, W = 720, H = Math.round((W * h) / w), c = document.createElement("canvas"), edge = 26, foot = 96; c.width = W + edge * 2; c.height = H + edge + foot; const g = c.getContext("2d")!;
      g.fillStyle = "#fffaf0"; g.fillRect(0, 0, c.width, c.height); g.filter = "brightness(1.14) contrast(1.14) saturate(1.14)"; g.drawImage(game, l * sx, t * sx, w * sx, h * sx, edge, edge, W, H); g.filter = "none";
      const k = g.createRadialGradient(edge + W / 2, edge + H * 0.5, H * 0.35, edge + W / 2, edge + H * 0.5, W * 0.75); k.addColorStop(0, "#fff6d818"); k.addColorStop(1, "#2a103c70"); g.fillStyle = k; g.fillRect(edge, edge, W, H);
      g.lineJoin = "round"; g.textAlign = "center"; g.textBaseline = "middle"; const title = caption(about, this.said);
      g.fillStyle = "#3a2a4c"; g.font = `800 45px "Segoe Print", "Bradley Hand", "Comic Sans MS", ${"system-ui"}, sans-serif`; g.fillText(title, c.width / 2, edge + H + foot * 0.52, W);
      if (last) { g.save(); g.translate(edge + W - 78, edge + 62); g.rotate(0.2); g.fillStyle = "#ff4f64"; g.beginPath(); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832, q = i % 2 ? 50 : 66; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); g.fillStyle = WHITE; g.font = "900 46px system-ui, sans-serif"; g.fillText("x2", 0, 2); g.restore(); }
      this.shots.push({ pic: c, wish, tall: wish === CLIMB ? about.tall : 0, late: wish === JUMP && about.air.length ? about.floor[0] ?? "" : "", caught: wish === HIDE ? about.inside[0] ?? "" : "", people: inside.length });
      this.present(c, people.map((q) => ({ x: (edge + Math.max(0.07, Math.min(0.93, q.x)) * W) / c.width, y: (edge + Math.max(0.07, q.y) * H) / c.height, text: `+${q.n}`, color: q.id === top ? "#ffcf4d" : q.id === this.k.me ? "#7dff8f" : WHITE, big: q.id === top })));
    });
  }
  /** First everybody sees it, big, with the points. Then it goes to the line. */
  private present(c: HTMLCanvasElement, points: { x: number; y: number; text: string; color: string; big: boolean }[]): void {
    this.big?.remove(); const b = (this.big = el("div")), up = innerHeight > innerWidth, tall = c.height / c.width, w = Math.min(innerWidth * (up ? 0.9 : 0.6), (innerHeight * (up ? 0.55 : 0.76)) / tall), turn = ((this.shots.length * 37) % 7) - 3;
    b.style.cssText = `position:fixed;z-index:4;left:${up ? 50 : 46}%;top:${up ? 44 : 52}%;width:${w}px;pointer-events:none;translate:-50% -50%;rotate:${turn}deg`; c.style.cssText = "display:block;width:100%;border-radius:6px;box-shadow:0 14px 50px #0b0618b0, 0 2px 0 #00000030"; b.append(c); document.body.append(b);
    const labels: { x: number; y: number; width: number; height: number }[] = [];
    for (const [i, q] of points.entries()) {
      // A crowded print can turn two +1s into +11. Stagger close neighbours.
      const o = el("b", {}, q.text), s = Math.max(q.big ? 24 : 17, (w / 772) * (q.big ? 59 : 42));
      const width = (q.text.length * 0.58 + 0.22) * s, x = Math.min(w - width / 2, Math.max(width / 2, q.x * w));
      let y = q.y * w * tall;
      for (let tries = 0; tries < points.length; tries++) {
        const hit = labels.find((p) => Math.abs(p.x - x) < (p.width + width) / 2 && Math.abs(p.y - y) < (p.height + s) / 2);
        if (!hit) break;
        y = hit.y - (hit.height + s) * 0.55;
      }
      labels.push({ x, y, width, height: s });
      o.style.cssText = `position:absolute;left:${x}px;top:${y}px;translate:-50% -50%;font:900 ${s}px/1 var(--title);color:${q.color};-webkit-text-stroke:${s * 0.24}px #0b1030;paint-order:stroke fill`;
      b.append(o); o.animate([{ transform: "scale(0)" }, { transform: "scale(1.35)", offset: 0.6 }, { transform: "none" }], { duration: 260, delay: 780 + i * 45, fill: "backwards" });
    }
    // The people who hid successfully are absent from this print.
    if (this.shots.at(-1)?.wish === HIDE) {
      const n = this.points.get(this.k.me);
      if (n !== undefined) {
        const badge = el("b", {}, n ? `Hidden! +${n}` : "Caught!");
        badge.style.cssText = `position:absolute;left:50%;top:0;translate:-50% -50%;background:${n ? "#7dff8f" : "#ff8f7a"};color:var(--ink);border:3px solid var(--ink);border-radius:8px;padding:3px 14px;font:900 clamp(16px,3vw,26px)/1.1 var(--title);white-space:nowrap`;
        b.append(badge);
      }
    }
    b.animate([{ transform: "translateY(75vh) rotate(26deg) scale(.5)" }, { transform: "translateY(-3vh) rotate(-4deg) scale(1.05)", offset: 0.7 }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.2, .8, .3, 1)", delay: 380, fill: "backwards" }); setTimeout(() => sound("zip", 0.4), 380);
  }
  private putAway(): void {
    const b = this.big; if (!b) return; this.big = null; const c = b.firstChild as HTMLCanvasElement; for (const o of [...b.children].slice(1)) o.remove(); const n = this.prints.length;
    const a = b.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(-34vh) scale(.16)", opacity: 0.9 }], { duration: 330, easing: "cubic-bezier(.5, 0, .9, .6)" }); a.onfinish = () => b.remove();
    // And there it hangs.
    const P = this.k.content().photo.main, map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const h = 1.45, w = (h * c.width) / c.height, g = new THREE.PlaneGeometry(w, h).translate(0, -h / 2 + 0.06, 0), m = solid({ map, roughness: 0.6, side: THREE.DoubleSide }), o = new THREE.Mesh(g, m), k = P.photos > 1 ? (n / (P.photos - 1)) * 2 - 1 : 0; o.position.set(k * (this.k.state().r - 0.6), this.sag(k * 0.9), BACK + 0.5); o.castShadow = true;
    put(o, bevel(0.1, 0.26, 0.09, 0.02), mat(["#ff8f7a", "#7fd6ff", "#ffd36a"][n % 3]), 0, 0.02, 0.03, 1, false); this.line.add(o); this.prints.push({ o, t: 0, free: () => { map.dispose(); g.dispose(); m.dispose(); } });
  }
  /** One picture stays in view with the order of this round: on the side of the winner, never on top of the names. */
  private winner(on: boolean): void {
    if (!on) { this.keep?.remove(); this.keep = null; return; }
    this.big?.remove(); this.big = null; if (this.keep || !this.shots.length) return;
    const up = innerHeight > innerWidth, best = [...this.shots].sort((a, b) => b.tall + b.people * 0.3 - a.tall - a.people * 0.3)[0], b = (this.keep = el("div")), slim = Math.min(1, best.pic.width / best.pic.height); b.append(best.pic); best.pic.style.cssText = "display:block;width:100%;border-radius:5px;box-shadow:0 10px 30px #0b061890";
    b.style.cssText = `position:fixed;z-index:4;pointer-events:none;left:${up ? 4 : 1.8}%;top:${up ? 12 : 17}%;width:${(up ? 31 : 15.5) * (0.6 + 0.4 * slim)}%;rotate:-6deg`; document.body.append(b);
    b.animate([{ transform: "translateX(-60vw) rotate(-40deg)" }, { transform: "translateX(8px)", offset: 0.75 }, { transform: "none" }], { duration: 560, delay: 1500, fill: "backwards", easing: "cubic-bezier(.2, .8, .3, 1)" });
  }

  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), f = this.frame(), up = innerHeight > innerWidth, R = s.r, aspect = innerWidth / innerHeight, fx = f?.x ?? 0, fr = f?.r ?? 3, size = this.k.content().world.main.size, live = s.phase === "playing";
    // The higher they climb, the higher the picture.
    let head = 0; if (f) for (const q of s.players.values()) if (q.alive && q.inGame && Math.abs(q.x - f.x) < f.r + 1) head = Math.max(head, q.z + 2 * size); this.high += (Math.max(4.4, Math.min(7.6, head + 0.6)) - this.high) * (head > this.high ? 0.22 : 0.05);
    // The part of the screen without the scores and the buttons. What matters has to be in there.
    const from_ = up ? -0.96 : -0.94, to_ = up ? 0.96 : f?.v === HIDE ? 0.56 : 0.7, part = (to_ - from_) / 2, mid = (to_ + from_) / 2;
    // First the whole stage, so that you see where to go. Then closer, with you and the frame both in view.
    const P = this.k.content().photo.main, hide = f?.v === HIDE, wideNow = overview || s.phase === "countdown" || (hide && !up && live) || (live && s.clock > (s.beat ? P.every - 1.3 : P.first - 2.2));
    let lo = fx - fr - 0.5, hi = fx + fr + 0.5; if (wideNow) { lo = -R - 0.3; hi = R + 0.3; } else if (hide && self?.inGame) { lo = at.x < fx ? -R - 0.3 : Math.min(fx, at.x) - 1; hi = at.x < fx ? Math.max(fx, at.x) + 1 : R + 0.3; } else if (self?.inGame && live && s.clock > 0) { lo = Math.min(lo, at.x - 1.2); hi = Math.max(hi, at.x + 1.2); }
    const tall = Math.max(this.high, head) + (up ? 2.1 : 3.45), d = Math.max(tall / 2 / HALF, Math.min(60, (hi - lo) / 2 / part / HALF / aspect)), see = HALF * aspect * d;
    const x = (lo + hi) / 2 - mid * see;
    // On a phone held upright there is a lot of wall. That is where the prints hang.
    this.line.position.set(up ? fx * 0.6 : 0, up ? 3.9 : 0, 0); this.neon.position.x = this.eye.x; this.neon.visible = up; this.neon.scale.setScalar(Math.max(1.5, this.eye.d * 0.085)); this.neon.position.y = Math.max(10.4, this.eye.d * 0.4); const m = this.neon.material as THREE.MeshBasicMaterial; m.opacity += ((up && live && s.clock > 0 ? 0.12 : 1) - m.opacity) * 0.15;
    // Nothing moves while everybody stands still for the picture.
    const e = this.eye, still_ = live && s.clock < 0; if (!still_) { e.x += (x - e.x) * 0.075; e.d += (d - e.d) * (d > e.d ? 0.16 : 0.075); } const y = HALF * e.d * (up ? 0.4 : 1) - (up ? 0 : 1.65), from: [number, number, number] = [e.x * 0.98, y + 0.95, e.d], to: [number, number, number] = [e.x, y, 0];
    const c = this.lens; if (c.aspect !== aspect) { c.aspect = aspect; c.updateProjectionMatrix(); } c.position.set(...from); c.lookAt(...to); c.updateMatrixWorld();
    if (this.click && this.click.n && this.click.frames >= POSED) { const n = this.click.n; this.click.n = 0; this.man.visible = this.line.visible = false; this.snap(n); this.bright(false); }
    return { from, to };
  }

  override event(f: Fx): boolean {
    const F = this.k.fx, mine = "id" in f && f.id === this.k.me, near = mine ? 1 : 0.55, a = "id" in f ? this.k.actor(f.id) : undefined;
    if (f.k === "hit") {
      if (f.power < 1.2) { if (mine) play("hit", 0.15); return true; }
      if (a) { a.flash = 0.6; a.hero.act("hit"); } const z = (a?.own.deep ?? 0) as number; if (this.k.state().clock > 0.5) { F.smoke(f.x - Math.cos(f.a) * 0.4, f.y + 0.8, z + 0.2, 3, "#fff6e8", { a: f.a, cone: 0.5, speed: 5, up: 0.8, size: 0.3, life: 0.35, alpha: 0.75 }); F.star(f.x - Math.cos(f.a) * 0.45, f.y + 1, z + 0.5, 0.9, "#ffe27a", 0.16); } play("hit", near, 1); if (mine) { F.shake(0.25); buzz(60); } return true;
    }
    if (f.k !== "do") return false;
    if (f.what === "push" || f.what === "miss") { a?.hero.act("throw"); play(f.what === "push" ? "dash" : "throw", near); }
    if (f.what === "step") { play("chip", near * 0.6); noise("boing", near * 0.35, 1.2 + Math.min(1, f.y * 0.15)); if (this.k.state().clock > 0.5) F.smoke(f.x, f.y + 0.05, (a?.own.deep ?? 0) + 0.3, 3, "#fff6e8", { speed: 1.8, up: 0.4, size: 0.2, life: 0.3, alpha: 0.6 }); }
    if (f.what === "tick") { sound("tick", 1, f.n === 1 ? 1.4 : 1); if (f.n === 1) noise("charge", 0.8); }
    if (f.what === "aim" && this.k.state().phase === "playing" && this.k.state().beat > 0) { this.next = (this.start + this.k.state().beat) % HOLIDAYS.length; const q = this.frame(); if (q) { sound("zip", 0.3, 1.3); setTimeout(() => { const now = this.frame(); if (now && this.k.state().phase === "playing") this.shout(now); }, 120); } }
    if (f.what === "flash") {
      // Everybody jumps into their pose behind the white, then the picture is taken, and then they stand still for a moment.
      const s = this.k.state(), j = this.frame(), near_ = [...s.players].filter(([, p]) => j && p.alive && p.inGame && p.hold && !p.meter && inFrame(p, j) && [...s.players.values()].some((q) => q !== p && q.alive && q.inGame && Math.abs(q.x - p.x) < 1.6 && Math.abs(q.z - p.z) < 0.5));
      this.click = { n: f.n, frames: 0, t: 0, ears: j?.v !== HIDE && near_.length ? near_[(f.n * 5) % near_.length][0] : "" };
      sound("shutter", 1); this.blink = 1; this.kick = 1; this.board.hush(); this.bright(true);
      buzz(40);
    }
    if (f.what === "top") setTimeout(() => play(mine ? "win" : "wall", mine ? 0.8 : 0.4), 700);
    return true;
  }
  override buttons(p: Player): [string, string] { return this.k.state().clock < 0 || p.ghost ? ["", ""] : ["Jump", "Push"]; }
  override how(): [string, string] { return ["Jump, also onto heads", "Push somebody"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 - p.dashCd / this.k.content().photo.main.pause : 1; }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override plate(p: Player): string {
    const s = this.k.state(), f = this.frame(); if (s.phase !== "playing" || s.clock < 0 || !f || (f.v !== HIDE && !inFrame(p, f))) return "";
    const n = this.points.get(this.k.me) ?? 0;
    return n && s.players.get(this.k.me) === p ? `+${n}` : "";
  }
}
