import { el } from "../../../core/client/dom.ts";

/**
 * Names on the map that never lie on top of each other. The most important one takes its place first, and the others go to another side
 * of their planet, or show only their picture when there is no room at all.
 */
export interface Tag {
  id: string; /** Changes when the text does. */ key: string; cls?: string; build: () => (Node | string)[];
  /** Where it is on the screen, and how big the thing is that it belongs to. */ x: number; y: number; r: number; hidden?: boolean;
  /** Higher goes first. */ rank: number; /** Stays exactly where it is, such as an alarm. */ fixed?: boolean;
}
interface Live { box: HTMLElement; key: string; w: number; h: number; sw: number; sh: number; slot: number; x: number; y: number; mini: boolean; seen: boolean; born: boolean }
interface Box { x0: number; y0: number; x1: number; y1: number }
const SLOTS = [[0, 1], [0, -1], [1, 0.25], [-1, 0.25], [0.75, 1], [-0.75, 1]] as const;

export class Labels {
  private all = new Map<string, Live>();
  private taken: Box[] = [];
  private walls: Box[] = [];
  private frame = 0;
  constructor(private root: HTMLElement) {}
  clear(): void { this.root.replaceChildren(); this.all.clear(); }
  /** Parts of the screen where no name may be, such as the panels. Looked up now and then. */
  private look(): void {
    this.walls = [];
    for (const id of ["bar", "top", "sides", "tasks", "card", "dock", "turn", "pilot"]) { const e = document.getElementById(id); if (!e || e.hidden || !e.offsetWidth) continue; const b = e.getBoundingClientRect(); this.walls.push({ x0: b.left, y0: b.top, x1: b.right, y1: b.bottom }); }
  }
  private free(b: Box, walls: boolean): boolean { const hit = (o: Box) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0; return !this.taken.some(hit) && !(walls && this.walls.some(hit)); }
  draw(tags: Tag[], dt: number): void {
    if (this.frame++ % 20 === 0) this.look();
    for (const l of this.all.values()) l.seen = false;
    this.taken = [];
    tags.sort((a, b) => b.rank - a.rank);
    for (const t of tags) {
      let l = this.all.get(t.id);
      if (!l) { l = { box: el("div"), key: "", w: 0, h: 0, sw: 0, sh: 0, slot: 0, x: 0, y: 0, mini: false, seen: true, born: false }; this.root.append(l.box); this.all.set(t.id, l); }
      l.seen = true;
      const key = `${t.key}|${t.cls ?? ""}`;
      if (l.key !== key) {
        l.key = key; l.box.hidden = false; l.box.replaceChildren(...t.build());
        l.box.className = `mark mini ${t.cls ?? ""}`; l.sw = l.box.offsetWidth; l.sh = l.box.offsetHeight;
        l.box.className = `mark ${t.cls ?? ""}`; l.w = l.box.offsetWidth; l.h = l.box.offsetHeight; l.mini = false;
      }
      const off = t.hidden || t.x < -60 || t.y < -60 || t.x > innerWidth + 60 || t.y > innerHeight + 60;
      if (l.box.hidden !== !!off) l.box.hidden = !!off;
      if (off) { l.born = false; continue; }
      const spot = (slot: number, mini: boolean): Box => { const [sx, sy] = SLOTS[slot], w = mini ? l!.sw : l!.w, h = mini ? l!.sh : l!.h, x = t.x + sx * (t.r + w / 2 + 4), y = t.fixed ? t.y : t.y + sy * (t.r + h / 2 + 3); return { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 }; };
      let slot = -1, mini = false;
      if (t.fixed) slot = 0;
      else for (const small of l.sw && l.sw < l.w - 4 ? [false, true] : [false]) {
        // Stay where you are when that is still fine.
        const order = [l.slot, ...SLOTS.keys()];
        slot = order.find((s) => this.free(spot(s, small), true)) ?? -1; mini = small;
        if (slot >= 0) break;
      }
      const lost = slot < 0;
      if (lost) { slot = l.slot; mini = l.sw > 0; }
      if (l.mini !== mini) { l.mini = mini; l.box.classList.toggle("mini", mini); }
      l.box.classList.toggle("lost", lost);
      l.slot = slot;
      const b = spot(slot, mini), x = (b.x0 + b.x1) / 2 - t.x, y = (b.y0 + b.y1) / 2 - t.y, k = l.born ? 1 - Math.exp(-dt * 12) : 1;
      l.x += (x - l.x) * k; l.y += (y - l.y) * k; l.born = true;
      if (!lost) this.taken.push(b);
      l.box.style.transform = `translate(${(t.x + l.x).toFixed(1)}px, ${(t.y + l.y).toFixed(1)}px) translate(-50%, -50%)`;
    }
    for (const [id, l] of this.all) if (!l.seen) { l.box.remove(); this.all.delete(id); }
  }
}
