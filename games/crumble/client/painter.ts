import { el } from "../../../core/client/dom.ts";
import { gridOf } from "../grid.ts";
import type { ContentOp } from "../../../core/shared/store.ts";
import { LEGEND, buildLevel, buildObstacles, writeMap } from "../level.ts";
import { TILE } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";
import { outline } from "./map.ts";

/** What the level painter draws with: "" goes through floor, cracked and hole (or floor and wall), otherwise a map character. */
let ink = "";

/** Click or drag over tiles to draw a level. Saves into the level's `map` text. */
export function painter(host: { content(): Content; edit(op: ContentOp): void }, id: string, onRefresh: (f: () => void) => void): HTMLElement {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
  const kinds = () => host.content().obstacles, letter = (o: { symbol: string }) => o.symbol.trim()[0] ?? "";
  const drawable = Object.values(kinds()).filter((o) => /[a-wyz0-9]/i.test(letter(o)));
  const COLOR: Record<number, string> = { [TILE.SOLID]: "#8fa8c8", [TILE.CRACKED]: "#7a5c4a", [TILE.GONE]: "#1c2336", [TILE.WALL]: "#4d5a7a" };
  let grid: LevelDef["grid"] = "hex", BASIC: Record<string, string> = {}, next: Record<string, string> = {}, FLOOR = "#";
  const fill = (c: string) => BASIC[c] ?? drawable.find((o) => letter(o) === c)?.color ?? BASIC[FLOOR];
  let tiles: string[] = [], brush = "";
  let cells: SVGPolygonElement[] = [];
  /** Draws empty tiles for this kind of level. */
  const lay = (kind: LevelDef["grid"], level: LevelDef) => {
    grid = kind;
    BASIC = Object.fromEntries(Object.entries(LEGEND[kind]).map(([c, s]) => [c, COLOR[s]]));
    FLOOR = kind === "square" ? "." : "#";
    next = kind === "square" ? { ".": "#", "#": "x", x: "_", _: "." } : { "#": "x", x: ".", ".": "#" };
    const pts = outline(kind, 0.93), places = gridOf(level).tiles, w = Math.max(...places.map((t) => t.x)) + 2, h = Math.max(...places.map((t) => t.y)) + 2;
    svg.setAttribute("viewBox", `${-w} ${-h} ${w * 2} ${h * 2}`);
    cells = places.map((t, i) => {
      const p = document.createElementNS(NS, "polygon");
      p.setAttribute("points", pts.map(([x, y]) => `${(t.x + x).toFixed(2)},${(t.y + y).toFixed(2)}`).join(" "));
      p.dataset.i = String(i);
      return p;
    });
    svg.replaceChildren(...cells);
  };
  const show = (i: number) => {
    cells[i].setAttribute("fill", fill(tiles[i]));
    // Obstacles get an outline in the colour of the floor they stand on.
    cells[i].setAttribute("stroke", BASIC[tiles[i]] ? "none" : BASIC[FLOOR]);
    cells[i].setAttribute("stroke-width", "0.5");
  };
  const load = () => {
    const level = host.content().levels[id];
    if (!level || brush) return;
    if (!cells.length || grid !== level.grid) { lay(level.grid, level); list(); }
    const chars = Object.fromEntries(Object.entries(LEGEND[grid]).map(([c, s]) => [s, c]));
    tiles = buildLevel(level).map((s) => chars[s]);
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
    brush = !ink ? next[tiles[i]] ?? FLOOR : tiles[i] === ink ? FLOOR : ink;
    paint(e);
  };
  svg.onpointermove = paint;
  svg.onpointerup = svg.onpointerleave = () => {
    if (!brush) return;
    brush = "";
    const level = host.content().levels[id];
    if (level) host.edit({ op: "set", group: "levels", id, key: "map", value: writeMap(level, tiles) });
  };
  if (ink && !drawable.some((o) => letter(o) === ink)) ink = "";
  const brushes = el("div", { className: "bar brushes" });
  const list = () => brushes.replaceChildren(...[["", grid === "square" ? "Floor / wall" : "Floor", BASIC[FLOOR]], ...drawable.map((o) => [letter(o), o.name, o.color])].map(([c, name, color]) => {
    const dot = el("i");
    dot.style.background = color;
    return el("button", { className: c === ink ? "on" : "", onclick: () => { ink = c; list(); } }, dot, name);
  }));
  load();
  onRefresh(load);
  return el("div", {}, el("div", { className: "help" }, "Pick what to draw, then click or drag. Floor goes through floor, cracked and hole, and in a square level through floor, wall, cracked and nothing. Drawing an obstacle on itself removes it. Clear the Map text to go back to the shape settings."), brushes, svg as unknown as Node);
}
