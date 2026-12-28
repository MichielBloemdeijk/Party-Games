import { el } from "../../../core/client/dom.ts";

/** A big drawn bubble above whoever honks or waves. Everybody sees it, from the helm and from the map, and it is never small. */
export type Shout = "honk" | "wave" | "five";
const DRAWN: Record<Shout, string> = {
  honk: `<g class="horn"><circle cx="31" cy="66" r="15" fill="#ff5a4d"/><path d="M31 51a15 15 0 0 1 11 5L31 66z" fill="#fff" opacity=".35"/><path d="M42 58 78 36v52L44 76z" fill="#ffd166"/><path d="M78 36c7 0 10 12 10 26s-3 26-10 26-6-12-6-26 0-26 6-26z" fill="#ffe9a8"/><path d="M46 60 74 43v9L46 65z" fill="#fff" opacity=".55"/></g><g class="rings"><path d="M96 48q7 14 0 28"/><path d="M104 40q12 22 0 44"/><path d="M112 32q17 30 0 60"/></g>`,
  wave: `<g class="hand"><path d="M44 97c-9-6-17-19-22-30-3-7 5-11 10-5l9 11-8-34c-2-8 8-11 11-3l8 24-2-31c0-8 11-9 12-1l4 31 5-28c2-8 12-6 11 2l-4 32 9-19c4-7 12-4 10 4L87 77c-3 13-10 20-19 23-8 2-17 1-24-3z" fill="#ffd9a8"/><path d="M42 74c8-6 22-8 33-2" fill="none" stroke="#c98a55" stroke-width="4"/></g><g class="rings"><path d="M14 38q-7 10-3 22"/><path d="M106 38q7 10 3 22"/></g>`,
  five: `<g class="clap"><path d="M20 96c-7-14-6-29-2-41 3-7 11-5 10 3l-1 11 8-34c2-8 12-6 10 2l-4 25 11-26c3-7 12-4 9 4L50 68l9-11c5-5 11 0 8 7-6 13-11 27-22 34z" fill="#ffd9a8"/></g><g class="clap b"><path d="M100 96c7-14 6-29 2-41-3-7-11-5-10 3l1 11-8-34c-2-8-12-6-10 2l4 25-11-26c-3-7-12-4-9 4l11 28-9-11c-5-5-11 0-8 7 6 13 11 27 22 34z" fill="#b9874f"/></g><g class="rings"><path d="M60 8v18M30 14l8 14M90 14l-8 14"/></g>`,
};
interface Live { box: HTMLElement; id: string; kind: Shout; left: number }
export class Shouts {
  readonly root = el("div", { id: "shouts" });
  private all: Live[] = [];
  add(id: string, kind: Shout, color: string): void {
    this.all = this.all.filter((l) => l.id !== id || (l.box.remove(), false));
    const box = el("div", { className: `shout ${kind}` }), inner = el("i"); inner.innerHTML = `<svg viewBox="0 0 120 120">${DRAWN[kind]}</svg>`; box.append(inner); box.style.setProperty("--own", color);
    this.root.append(box); this.all.push({ box, id, kind, left: 1.7 });
  }
  /** `where` gives the place on the screen, and whether it is only an arrow at the edge. */
  update(dt: number, where: (id: string) => { x: number; y: number; edge: boolean } | null): void {
    if (!this.all.length) return;
    this.all = this.all.filter((l) => {
      const at = (l.left -= dt) > 0 ? where(l.id) : null; if (!at) { l.box.remove(); return false; }
      l.box.classList.toggle("off", l.left < 0.2); l.box.style.transform = `translate(${Math.max(60, Math.min(innerWidth - 60, at.x)).toFixed(1)}px, ${Math.max(150, Math.min(innerHeight - 20, at.y)).toFixed(1)}px)`;
      return true;
    });
  }
}
