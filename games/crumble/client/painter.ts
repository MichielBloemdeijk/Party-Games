import { el } from "../../../core/client/dom.ts";
import { HEX_SIZE, MAX_RINGS, TILES } from "../../../core/shared/hex.ts";
import type { ContentOp } from "../../../core/shared/store.ts";
import { buildLevel, buildObstacles } from "../level.ts";
import { TILE } from "../schema.ts";
import type { Content } from "../spec.ts";

/** What the level painter draws with: "" goes through floor, cracked and hole, otherwise a map character. */
let ink = "";

/** Click or drag over tiles to draw a level. Saves into the level's `map` text. */
export function painter(host: { content(): Content; edit(op: ContentOp): void }, id: string, onRefresh: (f: () => void) => void): HTMLElement {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), R = MAX_RINGS * 2 + 2;
  svg.setAttribute("viewBox", `${-R} ${-R} ${R * 2} ${R * 2}`);
  const kinds = () => host.content().obstacles, letter = (o: { symbol: string }) => o.symbol.trim()[0] ?? "";
  const drawable = Object.values(kinds()).filter((o) => /[a-wyz0-9]/i.test(letter(o)));
  const BASIC: Record<string, string> = { "#": "#8fa8c8", x: "#7a5c4a", ".": "#1c2336" };
  const fill = (c: string) => BASIC[c] ?? drawable.find((o) => letter(o) === c)?.color ?? BASIC["#"];
  let tiles: string[] = [], brush = "";
  const pts = [0, 1, 2, 3, 4, 5].map((i) => [Math.sin((i * Math.PI) / 3) * HEX_SIZE * 0.93, Math.cos((i * Math.PI) / 3) * HEX_SIZE * 0.93]);
  const cells = TILES.map((t, i) => {
    const p = document.createElementNS(NS, "polygon");
    p.setAttribute("points", pts.map(([x, y]) => `${(t.x + x).toFixed(2)},${(t.y + y).toFixed(2)}`).join(" "));
    p.dataset.i = String(i);
    svg.append(p);
    return p;
  });
  const show = (i: number) => {
    cells[i].setAttribute("fill", fill(tiles[i]));
    // Obstacles get an outline in the colour of the floor they stand on.
    cells[i].setAttribute("stroke", BASIC[tiles[i]] ? "none" : BASIC["#"]);
    cells[i].setAttribute("stroke-width", "0.5");
  };
  const load = () => {
    const level = host.content().levels[id];
    if (!level || brush) return;
    tiles = buildLevel(level).map((s) => (s === TILE.SOLID ? "#" : s === TILE.CRACKED ? "x" : "."));
    for (const [i, kind] of buildObstacles(level, kinds())) { const c = letter(kinds()[kind]); if (c) tiles[i] = c; }
    cells.forEach((_, i) => show(i));
  };
  const paint = (e: PointerEvent) => {
    const i = Number((document.elementFromPoint(e.clientX, e.clientY) as SVGElement | null)?.dataset?.i ?? NaN);
    if (!(i >= 0) || !brush) return;
    tiles[i] = brush;
    show(i);
  };
  svg.onpointerdown = (e) => {
    const i = Number((e.target as SVGElement).dataset.i ?? NaN);
    if (!(i >= 0)) return;
    // Clicking something that is already there takes it away again.
    brush = !ink ? (tiles[i] === "#" ? "x" : tiles[i] === "x" ? "." : "#") : tiles[i] === ink ? "#" : ink;
    paint(e);
  };
  svg.onpointermove = paint;
  svg.onpointerup = svg.onpointerleave = () => {
    if (!brush) return;
    brush = "";
    const n = MAX_RINGS * 2 + 1, rows = Array.from({ length: n }, () => Array<string>(n).fill("."));
    TILES.forEach((t, i) => { rows[t.r + MAX_RINGS][t.q + (t.r - (t.r & 1)) / 2 + MAX_RINGS] = tiles[i]; });
    host.edit({ op: "set", group: "levels", id, key: "map", value: rows.map((r) => r.join("")).join("\n") });
  };
  if (ink && !drawable.some((o) => letter(o) === ink)) ink = "";
  const brushes = el("div", { className: "bar brushes" });
  const list = () => brushes.replaceChildren(...[["", "Floor", BASIC["#"]], ...drawable.map((o) => [letter(o), o.name, o.color])].map(([c, name, color]) => {
    const dot = el("i");
    dot.style.background = color;
    return el("button", { className: c === ink ? "on" : "", onclick: () => { ink = c; list(); } }, dot, name);
  }));
  list();
  load();
  onRefresh(load);
  return el("div", {}, el("div", { className: "help" }, "Pick what to draw, then click or drag. Floor goes through floor, cracked and hole. Drawing an obstacle on itself removes it. Clear the Map text to go back to the shape settings."), brushes, svg as unknown as Node);
}
