import { el } from "../../../core/client/dom.ts";

/**
 * Names on the map. A name belongs below its own planet and never lies on another planet, on another name or under a panel.
 * Is there no room, then only its picture stays there, or the name moves a bit away with a thin line to its planet.
 */
export interface Tag {
  id: string; /** Changes when the text does. */ key: string; cls?: string; build: () => (Node | string)[];
  /** Where it is on the screen, and how big the thing is that it belongs to. */ x: number; y: number; r: number; hidden?: boolean;
  /** Higher goes first. */ rank: number; /** Stays exactly where it is, such as an alarm. */ fixed?: boolean; /** Above the planet, and never outside the screen. For the one you look at from close by. */ over?: boolean;
  /** Always there with all its words, even when it has to lie on something. */ keep?: boolean; /** Which planet it belongs to, see `Disc`. */ disc?: number;
}
/** A planet on the screen. */
export interface Disc { i: number; x: number; y: number; r: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }
interface Live { box: HTMLElement; line: HTMLElement | null; key: string; w: number; h: number; sw: number; sh: number; slot: number; better: number; x: number; y: number; mini: boolean; seen: boolean; born: boolean }
/** Where a name may be: how far to the side, how far down in sizes of the planet, how many pixels more, only the picture, and with a line. */
const SLOTS: readonly (readonly [number, number, number, boolean, boolean])[] = [[0, 1, 0, false, false], [0, -1, 0, false, false], [0, 1, 0, true, false], [0, -1, 0, true, false], [0.8, 1, 16, false, true], [-0.8, 1, 16, false, true], [0.8, -1, 16, false, true], [-0.8, -1, 16, false, true]];
const IDS = ["bar", "top", "sides", "tasks", "card", "dock", "turn", "pilot"];
/** The parts of the screen that are not map. */
export const wallsNow = (skip: readonly string[] = []): Box[] => IDS.flatMap((id) => { const e = document.getElementById(id); if (!e || e.hidden || !e.offsetWidth || skip.includes(id)) return []; const b = e.getBoundingClientRect(); return b.height > 4 ? [{ x0: b.left, y0: b.top, x1: b.right, y1: b.bottom }] : []; });

export class Labels {
  private all = new Map<string, Live>();
  private taken: Box[] = [];
  private walls: Box[] = [];
  private frame = 0;
  constructor(private root: HTMLElement) {}
  clear(): void { this.root.replaceChildren(); this.all.clear(); }
  private free(b: Box, discs: Disc[], own: number | undefined): boolean {
    const hit = (o: Box) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0;
    if (this.taken.some(hit) || this.walls.some(hit)) return false;
    for (const d of discs) { if (d.i === own) continue; const x = Math.max(b.x0, Math.min(b.x1, d.x)) - d.x, y = Math.max(b.y0, Math.min(b.y1, d.y)) - d.y; if (x * x + y * y < d.r * d.r * 0.9) return false; }
    return true;
  }
  draw(tags: Tag[], discs: Disc[], dt: number): void {
    if (this.frame++ % 20 === 0) this.walls = wallsNow();
    for (const l of this.all.values()) l.seen = false;
    this.taken = [];
    tags.sort((a, b) => b.rank - a.rank);
    for (const t of tags) {
      let l = this.all.get(t.id);
      if (!l) { l = { box: el("div"), line: null, key: "", w: 0, h: 0, sw: 0, sh: 0, slot: 0, better: 0, x: 0, y: 0, mini: false, seen: true, born: false }; this.root.append(l.box); this.all.set(t.id, l); }
      const me = l; me.seen = true;
      const key = `${t.key}|${t.cls ?? ""}`;
      if (l.key !== key) {
        l.key = key; l.box.hidden = false; l.box.replaceChildren(...t.build());
        l.box.className = `mark mini ${t.cls ?? ""}`; l.sw = l.box.offsetWidth; l.sh = l.box.offsetHeight;
        l.box.className = `mark ${t.cls ?? ""}`; l.w = l.box.offsetWidth; l.h = l.box.offsetHeight; l.mini = false;
      }
      const off = t.hidden || t.x < -60 || t.y < -60 - (t.over ? t.r : 0) || t.x > innerWidth + 60 || t.y > innerHeight + 60 + (t.over ? t.r : 0);
      if (l.box.hidden !== !!off) l.box.hidden = !!off;
      if (off) { l.born = false; if (l.line) l.line.hidden = true; continue; }
      const can = l.sw > 0 && l.sw < l.w - 4;
      const spot = (slot: number): Box => {
        const [sx, sy, more, mini] = SLOTS[slot], w = mini ? me.sw : me.w, h = mini ? me.sh : me.h;
        let x = t.x + sx * (t.r + w / 2 + 4), y = t.fixed ? t.y : t.y + sy * (t.r + h / 2 + 2 + more);
        // Keep a visible planet's name inside the viewport, including an offset home badge.
        if (t.disc !== undefined && t.x >= 0 && t.x <= innerWidth && t.y >= 0 && t.y <= innerHeight && !t.fixed) {
          x = Math.max(w / 2 + 5, Math.min(innerWidth - w / 2 - 5, x));
          y = Math.max(h / 2 + 5, Math.min(innerHeight - h / 2 - 5, y));
        }
        if (t.over) { x = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, x)); y = Math.max(h / 2 + 84, t.y - t.r - h / 2 - 6); }
        return { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 };
      };
      let slot = 0;
      if (!t.fixed && !t.over) {
        slot = SLOTS.findIndex((s, k) => (!s[3] || (can && !t.keep)) && this.free(spot(k), discs, t.disc));
        if (slot < 0 && t.keep) slot = Math.max(0, SLOTS.findIndex((s, k) => { const b = spot(k); return !s[3] && !this.walls.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0); }));
        // A better place has to stay free for a while before the name goes there, so that names never jump about.
        if (l.born && l.slot >= 0 && slot >= 0 && slot < l.slot && this.free(spot(l.slot), discs, t.disc)) { l.better += dt; if (l.better < 0.7) slot = l.slot; else l.better = 0; } else l.better = 0;
      }
      const lost = slot < 0, was = l.slot; l.slot = slot; if (lost) slot = Math.max(0, was);
      const mini = SLOTS[slot][3];
      if (l.mini !== mini) { l.mini = mini; l.box.classList.toggle("mini", mini); }
      l.box.classList.toggle("lost", lost);
      const b = spot(slot), x = (b.x0 + b.x1) / 2 - t.x, y = (b.y0 + b.y1) / 2 - t.y, k = l.born ? 1 - Math.exp(-dt * 12) : 1;
      l.x += (x - l.x) * k; l.y += (y - l.y) * k; l.born = true;
      if (!lost) this.taken.push(b);
      l.box.style.transform = `translate(${(t.x + l.x).toFixed(1)}px, ${(t.y + l.y).toFixed(1)}px) translate(-50%, -50%)`;
      const led = SLOTS[slot][4] && !lost && !t.fixed && !t.over;
      if (led) {
        if (!l.line) { l.line = el("i", { className: "lead" }); this.root.prepend(l.line); }
        const a = Math.atan2(l.y, l.x), from = t.r * 1.05, to = Math.hypot(l.x, l.y) - Math.min(l.h * 0.6, l.w * 0.5) / Math.max(0.35, Math.abs(Math.sin(a)));
        l.line.hidden = to <= from; l.line.style.width = `${Math.max(0, to - from).toFixed(1)}px`; l.line.style.transform = `translate(${(t.x + Math.cos(a) * from).toFixed(1)}px, ${(t.y + Math.sin(a) * from).toFixed(1)}px) rotate(${a.toFixed(3)}rad)`;
      } else if (l.line) l.line.hidden = true;
    }
    for (const [id, l] of this.all) if (!l.seen) { l.box.remove(); l.line?.remove(); this.all.delete(id); }
  }
}
