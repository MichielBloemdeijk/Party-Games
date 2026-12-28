import "./signs.css";
import { skinOf } from "../../../../core/client/character.ts";
import { el } from "../../../../core/client/dom.ts";
import { head } from "../../../../core/client/game-bits.ts";
import { sign } from "../../../../core/client/game-signs.ts";
import * as THREE from "three";
import type { Stagehand } from "../stage.ts";

/** What Magnets, Airlock and Swap Shot say on top of the screen of core/client/game-hud.ts: that the finale is on, and who did what to whom. */
export class Signs {
  private last: HTMLElement | null = null; private said = ""; private card: HTMLElement | null = null; private left = 0;
  private get kit(): HTMLElement | null { return document.getElementById("gh"); }
  /** Every frame. `last` is the red sign that takes the place of the clock: "Last bar!", or "" while there is a clock. `how` says in a few words how to survive it, for the first seconds. */
  update(k: Stagehand, last: string, dt: number, how = ""): void {
    const kit = this.kit, on = k.state().phase !== "lobby"; if (!kit) return;
    kit.classList.toggle("m1", on); document.body.classList.toggle("m1-names", on); if (k.state().phase !== "playing") last = "";
    if (last !== this.said) { this.said = last; this.last?.remove(); this.last = null; kit.classList.toggle("m1-end", !!last); if (last) kit.append((this.last = el("div", { className: "m1-last" }, el("b", {}, last), how ? el("span", {}, how) : ""))); }
    if (this.card && (this.left -= dt) < 0) { const e = this.card; this.card = null; e.classList.add("off"); setTimeout(() => e.remove(), 220); }
  }
  /** Both of them in one card, with a sign in between. */
  tell(k: Stagehand, text: string, a: string, b: string, what: "swap" | "magnet" | "hit", seconds = 1.5): void {
    const all = k.state().players, p = all.get(a), q = all.get(b), kit = this.kit; if (!p || !q || !kit) return;
    const face = (id: string, o: typeof p) => head({ color: k.color(id), skin: skinOf(k.content(), o) }), e = el("div", { className: "m1-save" }, el("b", {}, text), el("div", {}, face(a, p), sign(what), face(b, q)));
    e.style.setProperty("--c", k.color(a)); e.style.setProperty("--d", k.color(b)); this.card?.remove(); this.card = e; this.left = seconds; kit.append(e);
  }
  dispose(): void { this.last?.remove(); this.card?.remove(); this.kit?.classList.remove("m1", "m1-end"); document.body.classList.remove("m1-names"); }
}

/** The round button of the kit as a picture in the world, with its symbol. */
export function button(what: "swap"): THREE.CanvasTexture {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, t = new THREE.CanvasTexture(c), S = 192; c.width = c.height = S; t.colorSpace = THREE.SRGBColorSpace;
  const disc = (r: number, y: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(S / 2, S / 2 + y, r, 0, 7); g.fill(); };
  disc(90, 3, "#0b1030"); disc(80, 5, "#d98a1a"); disc(80, -3, "#ffc94d");
  const svg = sign(what).querySelector("svg")!; svg.setAttribute("xmlns", "http://www.w3.org/2000/svg"); svg.setAttribute("width", "110"); svg.setAttribute("height", "110"); svg.setAttribute("fill", "#0b1030");
  const i = new Image(); i.onload = () => { g.drawImage(i, 41, 38, 110, 110); t.needsUpdate = true; }; i.src = `data:image/svg+xml,${encodeURIComponent(svg.outerHTML)}`;
  return t;
}
