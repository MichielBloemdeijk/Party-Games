import { STEP, sumsOf, type Prize, type Story } from "../shared/story.ts";
import { el } from "./dom.ts";
import { gameIcon, gameName } from "./long.ts";

export type Tab = "prizes" | "stars" | "lands" | "battle" | "games" | "numbers";
const TABS: Tab[] = ["prizes", "stars", "lands", "battle", "games", "numbers"];
export const place = (n: number): string => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
/** On the big screen every page stays this long, in ms. */
const TURN = 14_000;
/** With more turns than this, the table of the map only has the end of every chapter. */
const WIDE = 36;
/** What is different in every game. The words are for a page of that game. */
export interface Words {
  /** On the button that ends this game for everybody. */
  again: string; back: string;
  /** Above the graph of the stars. */
  stars: string;
  /** What everybody has on the map: on the button, and above the table. */
  lands: string; map: string;
  /** Only these pages, in this order, when the others would be empty. */
  tabs?: Tab[];
}
/** Everything the graphs show, whatever the game. A side can have more than one person. */
export interface Tale {
  story: Story; people: Record<string, { name: string; bot: boolean }>;
  sides: { people: string[]; stars: number; color: string }[];
  /** What every side has on the map: at the start, and after every turn. */
  lands: number[][];
  /** All turns before the last battle, and what there is to say about each. */
  turns: { chapter: number; turn: number; text: string }[];
  /** The sides that won. */
  winners: number[]; prizes(who: string[]): Prize[];
  /** What was counted, for the page with all numbers. */
  counted: [label: string, value: (id: string) => number][];
  me: string; side: number; watch: boolean;
  /** A picture of somebody. Left out, there is a dot in the colour of their side. */
  face?(id: string): HTMLElement;
}
interface Line { name: string; color: string; values: number[]; strong: boolean }

const NS = "http://www.w3.org/2000/svg";
function svg<K extends keyof SVGElementTagNameMap>(tag: K, props: Record<string, string | number>, ...kids: (Node | string)[]): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
}
/** Round numbers for the axis, at most five. */
function ticks(top: number): number[] {
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((s) => top / s <= 4) ?? 10_000;
  return Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step);
}

/** With half stars, but without ".0". */
const number = (v: number) => String(Math.round(v * 10) / 10);
/** One colour for a number in a table, stronger for more. `part` goes from 0 to 1. */
function shade(td: HTMLElement, part: number): void { td.style.background = `rgb(255 200 87 / ${(0.05 + part ** 1.6 * 0.85).toFixed(2)})`; td.style.color = part > 0.72 ? "#221700" : ""; }

/** How everybody did in a long game: prizes, graphs and tables. It is there once the game is over. The page needs `<div id="story" hidden></div>` and long.css. */
export class StoryView {
  open = false;
  private readonly tabs: Tab[];
  private tab: Tab;
  private box = document.getElementById("story")!;
  private key = "";
  /** The side somebody tapped, or -1 for the winners and yourself. */
  private picked = -1;
  private since = 0;
  private readonly again: () => void;
  private readonly words: Words;

  /** `again` ends this game for everybody. Only the host has a button for it. */
  constructor(words: Words, again: () => void) { this.words = words; this.tabs = words.tabs ?? TABS; this.tab = this.tabs[0]; this.again = again; addEventListener("resize", () => { this.key = ""; }); }
  show(tab: Tab = this.tabs[0]): void { this.open = true; this.tab = tab; this.key = ""; this.since = performance.now(); }

  /** Call it as often as you like. Null means that there is nothing to tell. */
  update(n: Tale | null, host = false): void {
    if (!n) this.open = false;
    this.box.hidden = !this.open;
    document.body.classList.toggle("story", this.open);
    if (!this.open || !n) { this.key = ""; return; }
    if (n.watch) this.turnPage();
    const key = JSON.stringify([host, this.tab, this.picked, n.side, n.me, n.sides, n.people]);
    if (key === this.key) return;
    this.key = key;
    const names: Record<Tab, string> = { prizes: "Prizes", stars: "Stars", lands: this.words.lands, battle: "Last battle", games: "Every game", numbers: "Numbers" };
    const page = el("div", { className: `page ${this.tab}` }), shut = el("button", { className: "main", onclick: () => { this.open = false; this.update(n); } }, this.words.back), { again: name } = this.words;
    const again = el("button", {}, name);
    // It closes the graphs for everybody, so one tap by accident is not enough.
    let sure = false;
    again.onclick = () => { if (sure) this.again(); sure = true; again.textContent = "Sure? For everybody"; setTimeout(() => { sure = false; again.textContent = name; }, 3500); };
    this.box.replaceChildren(
      el("nav", {}, ...this.tabs.filter((t) => t !== "games" || n.story.games.length).map((t) => el("button", { className: t === this.tab ? "on" : "", onclick: () => { this.tab = t; this.picked = -1; this.update(n, host); } }, names[t])), ...(n.watch ? [] : host ? [again, shut] : [shut])), page);
    if (this.tab === "prizes") this.prizes(page, n);
    if (this.tab === "stars") this.stars(page, n);
    if (this.tab === "lands") this.lands(page, n);
    if (this.tab === "battle") this.battle(page, n);
    if (this.tab === "games") this.games(page, n);
    if (this.tab === "numbers") this.numbers(page, n);
    this.box.querySelector("nav .on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  /** Nobody can tap or scroll on a big screen, so it goes on by itself, and shows all of a page that is too large. */
  private turnPage(): void {
    const t = performance.now() - this.since, part = Math.max(0, Math.min(1, (t - TURN * 0.2) / (TURN * 0.6)));
    for (const e of this.box.querySelectorAll(".page, .wide-table")) { e.scrollTop = (e.scrollHeight - e.clientHeight) * part; e.scrollLeft = (e.scrollWidth - e.clientWidth) * part; }
    if (t > TURN) { this.tab = this.tabs[(this.tabs.indexOf(this.tab) + 1) % this.tabs.length]; this.since = performance.now(); }
  }

  private sideOf(n: Tale, id: string): number { return n.sides.findIndex((x) => x.people.includes(id)); }
  private name(n: Tale, side: number): string { return side === n.side ? "You" : n.sides[side].people.map((id) => n.people[id].name).join(" & "); }
  private who(n: Tale, id: string): HTMLElement { const i = n.face?.(id) ?? el("i", { className: "dot" }); if (!n.face) i.style.background = n.sides[this.sideOf(n, id)]?.color ?? "#8892aa"; return el("span", { className: `who${id === n.me ? " me" : ""}` }, i, id === n.me ? "You" : n.people[id]?.name ?? "?"); }
  private everybody(n: Tale): string[] { return Object.keys(n.people).sort((a, b) => n.sides[this.sideOf(n, b)].stars - n.sides[this.sideOf(n, a)].stars); }

  private prizes(page: HTMLElement, n: Tale): void {
    const real = Object.keys(n.people).filter((id) => !n.people[id].bot), all = n.prizes(real.length ? real : Object.keys(n.people)), mine = all.filter((p) => p.id === n.me);
    page.append(...[...mine, ...all.filter((p) => p.id !== n.me)].map((p, i) => {
      const c = el("article", { className: p.id === n.me ? "me" : "" }, el("i", { ariaHidden: "true" }, p.icon), el("b", {}, p.title), this.who(n, p.id), el("p", {}, p.text));
      c.style.animationDelay = `${i * 0.18}s`; c.style.setProperty("--c", n.sides[this.sideOf(n, p.id)]?.color ?? "#8892aa");
      return c;
    }));
  }

  /** The name of a moment: 0 is the start, and then every turn. */
  private when(n: Tale, i: number): string { const t = n.turns[i - 1]; return t ? `Chapter ${t.chapter}, turn ${t.turn}${t.text ? `: ${t.text}` : ""}` : "At the start"; }
  private stars(page: HTMLElement, n: Tale): void {
    page.append(el("h2", {}, this.words.stars));
    this.lines(page, n, n.story.stars, n.turns.flatMap((t, i) => (t.turn === 1 ? [{ at: i, text: `Chapter ${t.chapter}` }] : [])), (i) => this.when(n, i));
  }
  /** Lines would be one tangle here, because this changes every turn. */
  private lands(page: HTMLElement, n: Tale): void {
    const all = n.turns.map((t, k) => ({ ...t, k })), long = all.length > WIDE, turns = long ? all.filter((t, k) => t.chapter !== all[k + 1]?.chapter) : all, most = Math.max(1, ...n.lands.flat());
    const heads = turns.filter((t, i) => t.chapter !== turns[i - 1]?.chapter).map((t) => el("th", { colSpan: turns.filter((x) => x.chapter === t.chapter).length }, `Chapter ${t.chapter}`));
    const rows = this.everybody(n).map((id) => { const side = this.sideOf(n, id); return el("tr", {}, el("th", {}, this.who(n, id)), ...turns.map(({ k }) => { const v = n.lands[k + 1]?.[side] ?? 0, td = el("td", { title: `${this.when(n, k + 1)}: ${v}` }, v ? String(v) : "·"); shade(td, v ? v / most : 0); return td; })); });
    page.append(el("h2", {}, `${this.words.map}, after every ${long ? "chapter" : "turn"}`), el("div", { className: "wide-table" }, el("table", {}, el("thead", {}, el("tr", {}, el("th"), ...heads)), el("tbody", {}, ...rows))));
  }
  private battle(page: HTMLElement, n: Tale): void {
    const s = n.story;
    page.append(el("h2", {}, "Crowns in the last battle"));
    this.lines(page, n, s.crowns, s.acts.map((at, i) => ({ at: at / STEP, text: `Act ${i + 1}` })), (i) => { const t = i * STEP; return i === s.crowns.length - 1 ? "At the end" : `After ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; });
  }

  /** Lines through time, one for each side. Every line has its name at the end, because colours alone are not enough for everybody. */
  private lines(page: HTMLElement, n: Tale, points: number[][], marks: { at: number; text: string }[], title: (i: number) => string): void {
    if (points.length < 2) { page.append(el("p", { className: "note" }, "This was too short for a graph.")); return; }
    const some = (i: number) => (this.picked >= 0 ? i === this.picked : i === n.side || n.winners.includes(i));
    const all: Line[] = n.sides.map((x, i) => ({ name: this.name(n, i), color: x.color, values: points.map((p) => p[i]), strong: some(i) }));
    const W = Math.max(300, page.clientWidth), H = Math.max(190, page.clientHeight - 74), names = Math.min(130, 34 + Math.max(...all.map((l) => l.name.length)) * 7.2), scale = ticks(Math.max(1, ...points.flat())), top = scale.at(-1)!, L = top < 1000 ? 34 : 42, T = 24, B = 12, R = W - names, bottom = H - B;
    const x = (i: number) => L + (i / (points.length - 1)) * (R - L - 14), y = (v: number) => bottom - (v / top) * (bottom - T);
    const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": `Graph with a line for ${all.map((l) => l.name).join(", ")}. All numbers are on the page Numbers.` });
    for (const v of scale) root.append(svg("line", { x1: L, x2: R - 14, y1: y(v), y2: y(v), class: "grid" }), svg("text", { x: L - 8, y: y(v) + 4, class: "tick", "text-anchor": "end" }, String(v)));
    // Only as many names as fit next to each other.
    let free = -99;
    for (const m of marks) { root.append(svg("line", { x1: x(m.at), x2: x(m.at), y1: T - 8, y2: bottom, class: "grid" })); if (x(m.at) - free > 62) { root.append(svg("text", { x: x(m.at) + 4, y: T - 10, class: "tick" }, m.text)); free = x(m.at); } }
    // The strong ones are drawn last, so they are on top.
    for (const l of [...all].sort((a, b) => Number(a.strong) - Number(b.strong)))
      root.append(svg("polyline", { points: l.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" "), stroke: l.color, class: l.strong ? "line strong" : "line" }));
    // Names, pushed apart where lines end close to each other.
    const gap = Math.min(18, (bottom - 4) / all.length), ends = all.map((l, i) => ({ l, i, want: y(l.values.at(-1)!), at: 0 })).sort((a, b) => a.want - b.want || a.i - b.i);
    ends.forEach((e, k) => { e.at = Math.max(e.want, k ? ends[k - 1].at + gap : 8); });
    for (let k = ends.length - 1, low = bottom + 6; k >= 0; k--) { ends[k].at = Math.min(ends[k].at, low); low = ends[k].at - gap; }
    for (const e of ends) {
      const g = svg("g", { class: e.l.strong ? "end strong" : "end", role: "button", tabindex: 0 }), pick = () => { this.picked = this.picked === e.i ? -1 : e.i; this.key = ""; };
      g.append(svg("rect", { x: R - 4, y: e.at - gap / 2, width: names, height: gap, fill: "transparent" }), svg("polyline", { points: `${R - 14},${e.want} ${R - 3},${e.at}`, class: "lead" }), svg("circle", { cx: R - 14, cy: e.want, r: 4, fill: e.l.color, class: "dot" }),
        svg("rect", { x: R, y: e.at - 1.5, width: 10, height: 3, rx: 1.5, fill: e.l.color }), svg("text", { x: R + 15, y: e.at + 4 }, e.l.name));
      g.addEventListener("click", pick);
      g.addEventListener("keydown", (k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); pick(); } });
      root.append(g);
    }
    // Under your finger or mouse: everybody at that moment.
    const hair = svg("line", { y1: T - 8, y2: bottom, class: "hair", visibility: "hidden" }), tip = el("div", { className: "tip", hidden: true }), wrap = el("div", { className: "graph" }), area = svg("rect", { x: L - 6, y: 0, width: Math.max(10, R - L), height: H, fill: "transparent" });
    const look = (e: PointerEvent) => {
      const box = root.getBoundingClientRect(), i = Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - box.left) * W / box.width - L) / (R - L - 14) * (points.length - 1))));
      hair.setAttribute("x1", String(x(i))); hair.setAttribute("x2", String(x(i))); hair.setAttribute("visibility", "visible");
      tip.replaceChildren(el("b", {}, title(i)), ...[...all].sort((a, b) => b.values[i] - a.values[i]).map((l) => { const k = el("i"); k.style.background = l.color; return el("span", {}, k, el("strong", {}, number(l.values[i])), l.name); }));
      tip.hidden = false;
      const left = x(i) + 12 + tip.offsetWidth > W ? x(i) - 12 - tip.offsetWidth : x(i) + 12;
      tip.style.left = `${Math.max(0, left)}px`;
    };
    area.addEventListener("pointermove", look); area.addEventListener("pointerdown", look);
    area.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { tip.hidden = true; hair.setAttribute("visibility", "hidden"); } });
    root.append(hair, area);
    wrap.append(root, tip);
    page.append(wrap, el("p", { className: "note" }, n.watch ? "" : "Tap a name to see only that line. Tap the graph to see the numbers."));
  }

  private games(page: HTMLElement, n: Tale): void {
    const who = this.everybody(n), s = n.story;
    const head = el("tr", {}, el("th"), ...s.games.map((g) => el("th", { title: `${gameName(g.game)}, ${g.turn ? `chapter ${g.chapter}, turn ${g.turn}` : "in the last battle"}`, className: g.big ? "big" : "" }, gameIcon(g.game), el("small", {}, gameName(g.game)))));
    const rows = who.map((id) => el("tr", {}, el("th", {}, this.who(n, id)), ...s.games.map((g) => {
      const p = g.places[s.ids.indexOf(id)], most = Math.max(...g.places), td = el("td", { title: p ? `${gameName(g.game)}: ${place(p)}` : `${gameName(g.game)}: was not there` }, p ? String(p) : "·");
      if (p) shade(td, most > 1 ? 1 - (p - 1) / (most - 1) : 1);
      return td;
    })));
    page.append(el("h2", {}, "Everybody's place in every game"), el("div", { className: "wide-table" }, el("table", {}, el("thead", {}, head), el("tbody", {}, ...rows))));
  }

  private numbers(page: HTMLElement, n: Tale): void {
    const s = n.story, crowns = s.crowns.at(-1) ?? [];
    const games: [string, (id: string) => number][] = s.games.length ? [["Games won", (id) => sumsOf(s, id).won], ["Average place", (id) => sumsOf(s, id).place], ["Last places", (id) => sumsOf(s, id).last]] : [];
    const cols: [string, (id: string) => number][] = [...(this.tabs.includes("stars") ? [["Stars", (id) => n.sides[this.sideOf(n, id)].stars] as [string, (id: string) => number]] : []), ["Crowns", (id) => Math.round(crowns[this.sideOf(n, id)] ?? 0)], ...games, ...n.counted];
    const who = this.everybody(n), best = cols.map(([label, f]) => (label === "Average place" ? Math.min(...who.map(f).filter((v) => v > 0)) : Math.max(...who.map(f))));
    page.append(el("h2", {}, "All the numbers"), el("div", { className: "wide-table" }, el("table", {},
      el("thead", {}, el("tr", {}, el("th"), ...cols.map(([label]) => el("th", {}, label)))),
      el("tbody", {}, ...who.map((id) => el("tr", {}, el("th", {}, this.who(n, id)), ...cols.map(([label, f], i) => { const v = f(id); return el("td", { className: v === best[i] && v > 0 ? "top" : "" }, label === "Average place" ? v.toFixed(1) : number(v)); })))))), el("p", { className: "note" }, `The highest in every column is yellow.${games.length ? " For the average place that is the lowest." : ""}`));
  }
}
