import { el } from "../../../core/client/dom.ts";
import { MATERIALS, isBuild, type Kind } from "../spec.ts";

/** One thing you can make. `cost` is empty when you already have the best there is. */
export interface Item { kind: Kind; name: string; cost: number[] | undefined; paid: boolean; can: boolean; on: boolean }
export interface Goods { items: Item[]; pile: number[]; colors: string[]; atForge: boolean; words: string }

const PICTURES: Record<Kind | "anvil" | "hammer" | "close", string> = {
  pick: "M3 9c5-6 13-6 18 0M12 5v16",
  sword: "M19 3l-9 11M19 3l-1 5-7 7M7 12l5 5M9.5 14.5L4 20",
  bow: "M7 3c13 3 13 15 0 18M7 3v18M3 12h16M16 9l3 3-3 3",
  armour: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z",
  bomb: "M10 8a6.5 6.5 0 1 0 .1 0M14 9l3-4 3 1",
  peek: "M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM12 9a3 3 0 1 0 .1 0",
  barricade: "M3 6h18v5H3zM3 14h18v5H3zM8 6v5M15 14v5",
  spikes: "M2 20l4-14 4 14 2-14 2 14 4-14 4 14z",
  turret: "M5 21h14M8 21l1-8h6l1 8M6 6h8v7H6zM14 9h7",
  anvil: "M2 7h20c-1 4-5 5-8 5v3l3 4H7l3-4v-3C6 12 3 10 2 7z",
  hammer: "M4 5h11l4 4H4zM9 9v12",
  close: "M5 5l14 14M19 5L5 19",
};
function picture(k: keyof typeof PICTURES, name = ""): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", name);
  path.setAttribute("d", PICTURES[k]);
  svg.append(path);
  return svg;
}

/**
 * What you can make, on a phone: one row of small tiles that never covers you, so it can stay open while you play.
 * Buildings come first, and then what needs the forge.
 */
export class Strip {
  private root = el("div", { id: "strip" });
  private folded = false;
  private goods: Goods | null = null;
  private key = "";
  private press: { id: number; x: number; y: number; what: string } | null = null;

  constructor(choose: (k: Kind) => void) {
    document.getElementById("hud")!.append(this.root);
    // The tiles are drawn again when the pile grows, also under a finger. So a tap goes by what was pressed, not by the tile.
    this.root.addEventListener("pointerdown", (e) => {
      const what = (e.target as Element).closest<HTMLElement>("[data-make]")?.dataset.make;
      if (what) this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, what };
    });
    addEventListener("pointerup", (e) => {
      const p = this.press;
      if (p?.id !== e.pointerId) return;
      this.press = null;
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12) return;
      if (p.what === "fold") { this.folded = !this.folded; this.draw(); } else choose(p.what as Kind);
    });
    addEventListener("pointercancel", (e) => { if (this.press?.id === e.pointerId) this.press = null; });
  }
  /** Null hides it. */
  update(goods: Goods | null): void {
    const key = JSON.stringify(goods);
    if (key === this.key) return;
    this.key = key;
    this.goods = goods;
    this.draw();
  }

  private draw(): void {
    const g = this.goods, before = this.root.scrollLeft;
    this.root.hidden = !g;
    if (!g) return;
    this.root.classList.toggle("folded", this.folded);
    const fold = el("button", { className: "fold", title: this.folded ? "" : "Close" }, picture(this.folded ? "hammer" : "close"), this.folded ? g.words : "");
    fold.dataset.make = "fold";
    const build = g.items.filter((i) => isBuild(i.kind)), forge = g.items.filter((i) => !isBuild(i.kind));
    this.root.replaceChildren(fold, ...(this.folded ? [] : [...build.map((i) => this.tile(g, i)), el("hr"), ...forge.map((i) => this.tile(g, i))]));
    this.root.scrollLeft = before;
  }
  private tile(g: Goods, i: Item): HTMLElement {
    const far = !isBuild(i.kind) && !g.atForge, words = i.name.split(" "), pic = picture(i.kind), cost = i.cost ?? [];
    // The colour of the most precious material tells how good it is, so the last word is enough.
    const best = i.cost ? MATERIALS.reduce((top, _, n) => (cost[n] ? n : top), 0) : MATERIALS.length - 1;
    pic.style.color = g.colors[best];
    const price = i.cost ? MATERIALS.flatMap((_, n) => {
      if (!cost[n]) return [];
      const dot = el("i");
      dot.style.background = g.colors[n];
      return [el("span", { className: g.pile[n] < cost[n] ? "short" : "" }, dot, String(cost[n]))];
    }) : ["Best"];
    const b = el("button", { className: `${i.paid ? "" : "poor"} ${far ? "far" : ""} ${i.can ? "can" : ""} ${i.on ? "on" : ""}`, title: i.name },
      pic, el("b", {}, i.kind === "peek" ? words[0] : words.at(-1)!), el("span", { className: "price" }, ...price), ...(far ? [picture("anvil", "need")] : []));
    b.dataset.make = i.kind;
    return b;
  }
}
