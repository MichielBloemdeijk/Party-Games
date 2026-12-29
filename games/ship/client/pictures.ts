import * as THREE from "three";
import { el } from "../../../core/client/dom.ts";
import { statueOf } from "../../../core/client/prizes.ts";
import { ART } from "../art.ts";
import { PARTS, partOf, type PartId } from "../parts.ts";
import { PIECES } from "../pieces.ts";
import { picture } from "./art.ts";
import { plainly } from "./craft.ts";
import { free, group } from "./kit.ts";
import { RARE, SHAPES, modern, part, prize, toy } from "./models.ts";
import { placeOf } from "../home.ts";
import type { Home, Ship } from "../schema.ts";
import { FarHome, colorOfHome } from "./home.ts";
import { WIND } from "./nature.ts";
import { placeView } from "./places.ts";
import { FarShip } from "./ship.ts";
import type { Award } from "../showcase.ts";
import { showpiece } from "./showpiece.ts";
import { shell } from "./hull.ts";
import type { Keepsake } from "./postcards.ts";
import { GOLD, pieceView, thingView } from "./pieces.ts";

const SIZE = matchMedia("(pointer: coarse)").matches ? 144 : 224;
/** Ships are shown large, on the page with your friends. */
const LARGE = 384;
const UP = new THREE.Vector3(0, 1, 0), WALL_UP = new THREE.Vector3(0, 0, 1), FRONT = new THREE.Vector3(-0.62, 0.5, 1).normalize(), WALL_FRONT = new THREE.Vector3(-0.3, 1, -0.22).normalize();
type View = boolean | "room";
const ROOM_FRONT = new THREE.Vector3(-0.8, 0.16, 1).normalize();
/** The colour that shows a material best. */
const BALLS = [1, 7, 2, 12, 7, 5, 11, 6, 11, 8, 13, 12, 10];
/** Fits the picture in its square, so that thin and small things are as clear as big ones. */
function fit(img: ImageData, c: HTMLCanvasElement, S: number): void {
  let x0 = S, x1 = 0, y0 = S, y1 = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (img.data[(y * S + x) * 4 + 3] > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 <= x0) return;
  const all = el("canvas", { width: S, height: S }), side = Math.max(x1 - x0, y1 - y0, S / 4) + 4, g = c.getContext("2d")!; all.getContext("2d")!.putImageData(img, 0, 0);
  g.imageSmoothingQuality = "high"; g.drawImage(all, (x0 + x1 - side) / 2, (y0 + y1 - side) / 2, side, side, 0, 0, S, S);
}
/** Small pictures of parts, pieces and things, made with the same models as in the game. Never more than one per frame. */
export class Pictures {
  private made = new Map<string, HTMLCanvasElement>();
  private queue: { c: HTMLCanvasElement; make: () => THREE.Object3D; wall: View }[] = [];
  private target = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  private renderer: THREE.WebGLRenderer;
  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const sun = new THREE.DirectionalLight("#fff4e0", 2.6);
    sun.position.set(3, 6, 5);
    this.scene.add(new THREE.HemisphereLight("#f0f4ff", "#b7a9c8", 2.4), sun);
  }
  private prepare(key: string, make: () => THREE.Object3D, wall: View = false, size = SIZE): HTMLCanvasElement {
    let c = this.made.get(key);
    if (!c) { c = el("canvas", { width: size, height: size }); this.made.set(key, c); this.queue.push({ c, make, wall }); }
    return c;
  }
  private get(key: string, make: () => THREE.Object3D, wall: View = false, size = SIZE): HTMLCanvasElement {
    return this.copy(this.prepare(key, make, wall, size));
  }
  private copy(src: HTMLCanvasElement): HTMLCanvasElement {
    // A canvas can only be in one place, so everybody gets a copy that is filled in when it is ready.
    const copy = el("canvas", { width: src.width, height: src.height, className: "pic" }), fill = () => { if (this.queue.some((q) => q.c === src)) { if (copy.isConnected || performance.now() < until) requestAnimationFrame(fill); } else copy.getContext("2d")!.drawImage(src, 0, 0); }, until = performance.now() + 4000;
    fill();
    return copy;
  }
  part(id: PartId, gold = false): HTMLCanvasElement { return this.copy(this.preparePart(id, gold)); }
  preparePart(id: PartId, gold: boolean): HTMLCanvasElement { if (id === "bridge") return this.prepare("part bridge", () => pieceView({ what: "holo", out: false, color: 0, look: 0, on: true }, "#ff8a5b").obj); return this.prepare(`part ${id} ${gold}`, () => (PIECES[id] && id !== "plank" ? pieceView({ what: id, out: false, color: 0, look: gold ? 3 : 0, on: false }, gold ? GOLD : "#ff8a5b", gold ? [id] : []).obj : part(id, gold ? GOLD : "#ff8a5b"))); }
  /** A whole ship from outside. When it changes it gets a new picture. */
  ship(id: string, s: Ship, color: string): HTMLCanvasElement {
    const key = `ship ${id} ${color} ${[...s.rooms.values()].map((r) => `${r.part}${r.x}${r.y}${r.color}`).join()} ${s.pieces.size} ${s.hull.join()}`;
    return this.get(key, () => { const f = new FarShip(); f.check = 0; f.update(s, color, 0, 0, true); return f.obj; }, false, LARGE);
  }
  /** One of the places in space, and somebody's planet. */
  place(i: number): HTMLCanvasElement { return this.get(`place ${i}`, () => { const v = placeView(i); v.see(0); return v.obj; }); }
  home(id: string, h: Home): HTMLCanvasElement { const c = colorOfHome(h); return this.get(`home ${id} ${c} ${h.rev}`, () => { const f = new FarHome(); f.now(h, placeOf(id, h)); return f.obj; }); }
  piece(what: string): HTMLCanvasElement { return this.get(`piece ${what}`, () => pieceView({ what, out: false, color: 0, look: 0, on: true }, "#ff8a5b").obj, !!PIECES[what]?.wall); }
  /** A corner of a room in one of the looks. */
  look(theme: number, part: string): HTMLCanvasElement { return this.get(`look ${theme} ${theme ? "" : part}`, () => shell({ part: theme || part === "bridge" ? "shed" : partOf(part).dome ? "chair" : part, x: 0, y: 0, color: 0, look: 0, theme }, (x, y) => x < 0 || y > 0, "#ff8a5b", true).obj, "room"); }
  /** A ball of a material. */
  stuff(look: number): HTMLCanvasElement { return this.get(`stuff ${look}`, () => pieceView({ what: "ball", out: false, color: BALLS[look] ?? 3, look, on: false }, "#ff8a5b").obj); }
  /** A row of bags or crates, or nothing while there are no models. */
  loot(what: "lootbag" | "lootbox", ...colors: string[]): HTMLElement[] { return SHAPES.ready ? [el("div", { className: "loot" }, ...colors.map((c) => this.get(`${what}${c}`, () => toy(what, c)!)))] : []; }
  thing(kind: string): HTMLCanvasElement { return this.get(`thing ${kind}`, () => thingView(kind)); }
  art(n: number): HTMLCanvasElement { const c = el("canvas", { width: 96, height: 96, className: "pic" }); c.getContext("2d")!.drawImage(picture(n), 0, 0, 96, 96); return c; }
  award(key: Award): HTMLCanvasElement {
    return this.get("award " + key, () => { const m = showpiece(key); m.tick(key === "nova" ? 0 : 0.52); m.obj.rotation.y = -0.36; return m.obj; });
  }
  /** The same statue as on the ground, or a stamp from the sticker book. */
  stamp(card: Keepsake, color: string): HTMLCanvasElement {
    if (card.kind === "colony") return this.art(ART.indexOf("Ringed planet"));
    if (card.kind === "sign") return this.art(ART.indexOf("Very important"));
    if (modern(card.kind) !== "true") return this.art(ART.indexOf("Crown"));
    const model = card.kind === "prize" ? statueOf(card.icon) : card.kind;
    return this.get(`stamp ${model} ${color}`, () => prize(model, color)!);
  }
  /** Draws the next one, when somebody waits for it. */
  work(): void {
    // A picture stays, so it is better to wait for the real models.
    const q = SHAPES.settled && RARE.settled && this.queue.shift();
    if (!q) return;
    const S = q.c.width; if (this.target.width !== S) this.target.setSize(S, S);
    const o = q.make(), g = group(o), box = new THREE.Box3(), r = this.renderer, old = r.getRenderTarget(), color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    this.scene.add(g);
    // Light around a lamp would become a dark square here.
    g.traverse((x) => { const m = (x as THREE.Mesh).material as THREE.Material | undefined; if (m?.blending === THREE.AdditiveBlending || x.renderOrder === -2) x.visible = false; });
    g.updateMatrixWorld(true);
    box.setFromObject(o);
    const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length() / 2;
    this.camera.position.copy(mid).addScaledVector(q.wall === "room" ? ROOM_FRONT : q.wall ? WALL_FRONT : FRONT, size * (q.wall === "room" ? 0.86 : 1) / Math.sin((12 * Math.PI) / 180));
    this.camera.far = size * 9; this.camera.near = size * 0.2; this.camera.updateProjectionMatrix();
    this.camera.up.copy(q.wall === true ? WALL_UP : UP);
    this.camera.lookAt(mid);
    r.setClearColor(0, 0);
    r.setRenderTarget(this.target);
    r.clear();
    const night = WIND.night.value, sun = WIND.sun.value.clone(); WIND.night.value = 1; WIND.sun.value.set(0.25, 0.62, 0.74); plainly(() => r.render(this.scene, this.camera)); WIND.night.value = night; WIND.sun.value.copy(sun);
    const px = new Uint8Array(S * S * 4), img = new ImageData(S, S);
    r.readRenderTargetPixels(this.target, 0, 0, S, S, px);
    r.setRenderTarget(old);
    r.setClearColor(color, alpha);
    // The picture comes upside down, and without the correction that a screen needs.
    for (let y = 0; y < S; y++) for (let x = 0; x < S * 4; x += 4) {
      const i = y * S * 4 + x, j = (S - 1 - y) * S * 4 + x, a = px[i + 3] || 1;
      for (let k = 0; k < 3; k++) img.data[j + k] = Math.min(255, 255 * Math.min(1, px[i + k] / a) ** (1 / 2.2));
      img.data[j + 3] = px[i + 3];
    }
    fit(img, q.c, S);
    free(g);
  }
}
export const partName = (id: string): string => (PARTS as Record<string, { name: string }>)[id]?.name ?? id;
