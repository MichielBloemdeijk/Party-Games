import { portrait } from "../../../core/client/portraits.ts";
import type { SkinDef } from "../../../core/shared/common.ts";

export interface Person { id: string; color: string; own: string; skin: SkinDef; happy: boolean }
/** Draws somebody of this game: only the head, or all of them. */
type Mug = (coat: string, own: string, hat: string, accent: string, whole?: boolean) => Promise<string>;

/** The lists and the lobby show the people of the other games. Here everybody gets the face that they have in the cave. */
export class Faces {
  /** From the address of the usual picture to ours. */
  private swap = new Map<string, string>(); private asked = new Set<string>(); private key = "";
  constructor(private mug: Mug) {
    const look = new MutationObserver((list) => { for (const m of list) { if (m.type === "attributes") this.change(m.target as Element); else for (const n of m.addedNodes) if (n instanceof Element) { if (n.matches("img.face")) this.change(n); else for (const e of n.querySelectorAll("img.face")) this.change(e); } } });
    for (const id of ["hud", "plates"]) look.observe(document.getElementById(id)!, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });
  }
  private change(e: Element): void { if (!(e instanceof HTMLImageElement)) return; const to = this.swap.get(e.src); if (to) e.src = to; }
  /** Who takes part, and in which skin of the game. */
  set(people: Person[], skin: string): void {
    if (skin !== this.key) { this.key = skin; this.asked.clear(); }
    for (const p of people) {
      const key = `${p.color} ${p.own} ${p.skin.hat} ${p.skin.accent} ${JSON.stringify(p.skin)}`; if (this.asked.has(key)) continue; this.asked.add(key);
      void Promise.all([portrait(p.color, p.skin), this.mug(p.color, p.own, p.skin.hat, p.skin.accent)]).then(([from, to]) => {
        if (skin !== this.key) return;
        for (const [a, b] of this.swap) if (a === from || b === this.swap.get(from)) this.swap.set(a, to);
        const was = this.swap.get(from); this.swap.set(from, to);
        for (const e of document.querySelectorAll<HTMLImageElement>("#hud img.face, #plates img.face")) if (e.src === from || (was && e.src === was)) e.src = to;
      });
    }
  }
  /** The people in the lobby stand there as a whole. */
  lobby(people: Person[]): void {
    for (const spot of document.querySelectorAll<HTMLElement>("#menu .spot")) {
      const p = people.find((q) => q.id === spot.dataset.id); if (!p) continue;
      const key = `${this.key} ${p.color} ${p.own} ${p.skin.hat} ${p.skin.accent}`; let img = spot.querySelector("img");
      if (!img) { img = document.createElement("img"); img.alt = ""; img.className = "whole"; spot.append(img); }
      img.classList.toggle("happy", p.happy);
      if (img.dataset.key !== key) { const e = img; e.dataset.key = key; void this.mug(p.color, p.own, p.skin.hat, p.skin.accent, true).then((url) => { if (e.dataset.key === key) e.src = url; }); }
    }
  }
}
