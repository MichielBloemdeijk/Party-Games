import * as THREE from "three";
import { el } from "../../../core/client/dom.ts";
import { statueOf } from "../../../core/client/prizes.ts";
import { ART } from "../art.ts";
import { PARTS, type PartId } from "../parts.ts";
import { PIECES } from "../pieces.ts";
import { picture } from "./art.ts";
import { free, group } from "./kit.ts";
import { RARE, SHAPES, modern, part, prize, toy } from "./models.ts";
import type { Keepsake } from "./postcards.ts";
import { GOLD, pieceView, thingView } from "./pieces.ts";

const SIZE = 128;
/** Small pictures of parts, pieces and things, made with the same models as in the game. Never more than one per frame. */
export class Pictures {
  private made = new Map<string, HTMLCanvasElement>();
  private queue: { c: HTMLCanvasElement; make: () => THREE.Object3D }[] = [];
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
  private prepare(key: string, make: () => THREE.Object3D): HTMLCanvasElement {
    let c = this.made.get(key);
    if (!c) { c = el("canvas", { width: SIZE, height: SIZE }); this.made.set(key, c); this.queue.push({ c, make }); }
    return c;
  }
  private get(key: string, make: () => THREE.Object3D): HTMLCanvasElement {
    return this.copy(this.prepare(key, make));
  }
  private copy(src: HTMLCanvasElement): HTMLCanvasElement {
    // A canvas can only be in one place, so everybody gets a copy that is filled in when it is ready.
    const copy = el("canvas", { width: SIZE, height: SIZE, className: "pic" }), fill = () => { if (this.queue.some((q) => q.c === src)) { if (copy.isConnected || performance.now() < until) requestAnimationFrame(fill); } else copy.getContext("2d")!.drawImage(src, 0, 0); }, until = performance.now() + 4000;
    fill();
    return copy;
  }
  part(id: PartId, gold = false): HTMLCanvasElement { return this.copy(this.preparePart(id, gold)); }
  preparePart(id: PartId, gold: boolean): HTMLCanvasElement { return this.prepare(`part ${id} ${gold}`, () => (PIECES[id] && id !== "plank" ? pieceView({ what: id, out: false, color: 0, look: gold ? 3 : 0, on: false }, gold ? GOLD : "#ff8a5b", gold ? [id] : []).obj : part(id, gold ? GOLD : "#ff8a5b"))); }
  piece(what: string): HTMLCanvasElement { return this.get(`piece ${what}`, () => pieceView({ what, out: false, color: 0, look: 0, on: false }, "#ff8a5b").obj); }
  /** A row of bags or crates, or nothing while there are no models. */
  loot(what: "lootbag" | "lootbox", ...colors: string[]): HTMLElement[] { return SHAPES.ready ? [el("div", { className: "loot" }, ...colors.map((c) => this.get(`${what}${c}`, () => toy(what, c)!)))] : []; }
  thing(kind: string): HTMLCanvasElement { return this.get(`thing ${kind}`, () => thingView(kind)); }
  art(n: number): HTMLCanvasElement { const c = el("canvas", { width: 96, height: 96, className: "pic" }); c.getContext("2d")!.drawImage(picture(n), 0, 0, 96, 96); return c; }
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
    const o = q.make(), g = group(o), box = new THREE.Box3(), r = this.renderer, old = r.getRenderTarget(), color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    this.scene.add(g);
    g.updateMatrixWorld(true);
    box.setFromObject(o);
    const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length() / 2;
    this.camera.position.copy(mid).add(new THREE.Vector3(-0.62, 0.5, 1).normalize().multiplyScalar(size / Math.sin((12 * Math.PI) / 180)));
    this.camera.lookAt(mid);
    r.setClearColor(0, 0);
    r.setRenderTarget(this.target);
    r.clear();
    r.render(this.scene, this.camera);
    const px = new Uint8Array(SIZE * SIZE * 4), img = new ImageData(SIZE, SIZE);
    r.readRenderTargetPixels(this.target, 0, 0, SIZE, SIZE, px);
    r.setRenderTarget(old);
    r.setClearColor(color, alpha);
    // The picture comes upside down, and without the correction that a screen needs.
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE * 4; x += 4) {
      const i = y * SIZE * 4 + x, j = (SIZE - 1 - y) * SIZE * 4 + x, a = px[i + 3] || 1;
      for (let k = 0; k < 3; k++) img.data[j + k] = Math.min(255, 255 * Math.min(1, px[i + k] / a) ** (1 / 2.2));
      img.data[j + 3] = px[i + 3];
    }
    q.c.getContext("2d")!.putImageData(img, 0, 0);
    free(g);
  }
}
export const partName = (id: string): string => (PARTS as Record<string, { name: string }>)[id]?.name ?? id;
