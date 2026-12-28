import * as THREE from "three";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { sign, type Sign } from "../../../core/client/game-signs.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import { gunKind, type Body } from "../../../core/client/look.ts";
import { portraits } from "./stage-light.ts";
import type { GameState } from "../schema.ts";
import type { ClassDef, Content, WeaponDef } from "../spec.ts";
import { fighter } from "./actor.ts";

/** Three things to choose by, 1..5 each: how hard they hit, how fast they are, and how hard they are to push. */
export function strengths(c: ClassDef, content: Content): [number, number, number] {
  const step = (v: number, marks: number[]) => 1 + marks.filter((m) => v >= m).length, w: WeaponDef | undefined = content.weapons[c.primary];
  // One hit, all that they shoot in a second, and how hard they ram.
  const one = w ? w.knock * w.pellets : 0, punch = w ? one * 1.3 + one * w.fireRate * 0.3 + w.damage * w.pellets * w.fireRate * 0.07 + Math.max(0, c.dashKnock - 1.25) * 2 : c.dashKnock;
  return [step(punch, [0.5, 1.3, 2.5, 4]), step(c.moveSpeed + (3 - c.dashCooldown) * 0.35, [5.2, 5.6, 6.1, 6.6]), step(c.weight, [0.9, 1, 1.15, 1.5])];
}
/** What somebody is good at, in one line. */
function trick(c: ClassDef, content: Content): string {
  const w = content.weapons[c.primary];
  if (c.dashKnock >= 1.6) return "Rams them off the edge";
  if (w?.blastRadius && w.tileHits) return "Blows up the floor";
  if (w?.passWalls) return "Shoots right through walls";
  if (w && w.fireRate >= 9) return "Never stops shooting";
  return "Good at everything";
}
const STATS: [string, Sign][] = [["Power", "hit"], ["Speed", "dash"], ["Weight", "cover"]];
const CARDS = ["#ffb02e", "#ff5a4a", "#33c8e8", "#b05cff", "#4ccf5a", "#ff6ac0"];

interface Card { id: string; root: HTMLButtonElement; pic: HTMLElement; body: Body; stand: THREE.Mesh; scene: THREE.Scene; spin: number; hop: number }

/** The screen where you choose your fighter: everybody big, alive and with their weapon, and three strengths that you see at a glance. */
export class Select {
  readonly root = el("div", { id: "select", hidden: true });
  /** For the menu: who you are now, and the way to this screen. */
  readonly button = el("button", { className: "fighter", type: "button" }, el("i", {}, sign("swap")), el("b"), el("span", {}, "Change fighter"));
  private canvas = el("canvas"); private row = el("div", { className: "cards" }); private renderer: THREE.WebGLRenderer | null = null; private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
  private cards: Card[] = []; private key = ""; private pick: (id: string) => void; private last = 0; private now = "";
  constructor(pick: (id: string) => void) {
    this.pick = pick; const done = el("button", { className: "ok", type: "button", onclick: () => { this.open = false; } }, "Ready!");
    this.root.append(el("div", { className: "rays" }), el("h1", {}, "Choose your fighter"), el("div", { className: "field" }, this.canvas, this.row), done); document.body.append(this.root);
    this.button.addEventListener("click", () => { this.open = true; });
    addEventListener("keydown", (e) => { if (this.open && /^(Escape|Enter|Space|KeyC)$/.test(e.code)) { e.stopImmediatePropagation(); e.preventDefault(); this.open = false; } }, true);
    this.camera.position.set(0, 1.3, 4.7); this.camera.lookAt(0, 0.98, 0);
  }
  /** Seconds left to choose, when a match is waiting for it, and how many there were. */
  left = 0; wait = 1;
  get open(): boolean { return !this.root.hidden; }
  set open(on: boolean) { if (on === this.open) return; this.root.hidden = !on; document.body.classList.toggle("selecting", on); if (on) { sounds.up(); this.last = performance.now(); } else { this.clear(); (document.activeElement as HTMLElement | null)?.blur(); } }

  private empty(): void { for (const c of this.cards) { c.body.dispose(); c.stand.geometry.dispose(); (c.stand.material as THREE.Material).dispose(); } this.cards = []; this.key = ""; this.now = ""; this.row.replaceChildren(); }
  private clear(): void { this.empty(); if (!this.renderer) return; this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer = null; const c = el("canvas"); this.canvas.replaceWith(c); this.canvas = c; }

  /** Call it every frame. */
  update(state: GameState, content: Content, me: string): void {
    const self = state.players.get(me), all = Object.entries(content.classes); if (!self) return;
    setText(this.button.children[1], content.classes[self.cls]?.name ?? ""); this.button.hidden = all.length < 2;
    if (!this.open) return;
    this.root.style.setProperty("--left", `${Math.round(100 * Math.max(0, Math.min(1, this.left > 0 ? this.left / this.wait : 1)))}%`);
    if (!this.renderer) { this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !software, alpha: true }); this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.setPixelRatio(Math.min(2, devicePixelRatio) * (software ? 0.6 : 1)); this.renderer.setScissorTest(true); }
    const color = colorOf(self), skin = skinOf(content, self), key = color + JSON.stringify([skin, content.classes, content.weapons]);
    if (key !== this.key) {
      this.empty(); this.key = key; this.row.style.setProperty("--n", String(all.length));
      all.forEach(([id, c], i) => {
        const [...v] = strengths(c, content), pic = el("div", { className: "pic" }), scene = new THREE.Scene(), body = fighter(color, skin, gunKind(content.weapons[c.primary]), content.weapons[c.primary]?.color), tint = CARDS[i % CARDS.length];
        const root = el("button", { type: "button", className: "card", onclick: () => { if (id !== this.now) { this.pick(id); sounds.up(); } } }, pic, el("div", { className: "words" }, el("b", {}, c.name), el("em", {}, trick(c, content)), ...STATS.map(([name, s], k) => { const bar = el("div", { className: "stat", title: name }, sign(s), el("span", {}, name), el("u")); bar.style.setProperty("--v", String(v[k])); return bar; })), el("kbd", {}, String(i + 1)));
        root.style.setProperty("--c", tint); root.style.setProperty("--i", String(i)); this.row.append(root);
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.9, 0.18, 48), new THREE.MeshStandardMaterial({ color: "#2a3160", emissive: tint, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.3 })); stand.position.y = -0.09; portraits(scene, tint); scene.add(body.obj, stand);
        this.cards.push({ id, root, pic, body, stand, scene, spin: Math.random() * 6, hop: 0 });
      });
    }
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000), box = this.canvas.parentElement!.getBoundingClientRect(), R = this.renderer, w = Math.round(box.width), h = Math.round(box.height); this.last = now; if (!w || !h) return;
    const size = R.getSize(new THREE.Vector2()); if (size.x !== w || size.y !== h) R.setSize(w, h, false);
    if (self.cls !== this.now) { this.now = self.cls; const c = this.cards.find((v) => v.id === self.cls); if (c) { c.hop = 1; c.body.act("shot"); } }
    R.setScissor(0, 0, w, h); R.setViewport(0, 0, w, h); R.setClearColor(0, 0); R.clear();
    for (const c of this.cards) {
      const on = c.id === self.cls, at = c.pic.getBoundingClientRect(), C = content.classes[c.id]; c.root.classList.toggle("on", on); if (!at.width || !C) continue;
      c.spin += dt; c.hop = Math.max(0, c.hop - dt * 2.4); const jump = Math.sin(c.hop * Math.PI) * 0.35, y = box.bottom - at.bottom;
      c.body.obj.position.y = jump; c.body.obj.rotation.x = 0.04;
      c.body.pose({ dt, vx: 0, vy: 0, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: c.hop, reloading: false, cheer: false, aim: Math.PI / 2 - 0.42 + Math.sin(c.spin * 0.8) * (on ? 0.35 : 0.14), size: buildOf(C) * 1.17, weapon: content.weapons[C.primary] });
      R.setViewport(at.left - box.left, y, at.width, at.height); R.setScissor(at.left - box.left, y, at.width, at.height); this.camera.aspect = at.width / at.height; this.camera.fov = this.camera.aspect < 0.75 ? 26 * Math.min(1.6, 0.75 / this.camera.aspect) : 26; this.camera.updateProjectionMatrix(); R.render(c.scene, this.camera);
    }
  }
}
/** Heavy fighters are broad and light ones are small, so that you see who you are up against. */
export const buildOf = (c: ClassDef | undefined): number => (c ? Math.max(0.88, Math.min(1.25, 1 + (c.weight - 1) * 0.24)) : 1);
