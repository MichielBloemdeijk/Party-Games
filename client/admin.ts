import { MAX_RINGS, HEX_SIZE, TILES } from "../shared/hex.ts";
import type { Content, Field } from "../shared/content/spec.ts";
import type { ContentOp, Store, Value } from "../shared/content/make.ts";
import { buildLevel, buildObstacles } from "../shared/level.ts";
import { TILE } from "../shared/schema.ts";
import { el, toast } from "./hud.ts";

type Group = string;
type Tab = string;
const TABS: [Tab, string][] = [["match", "Match"], ["world", "World"], ["weapons", "Weapons"], ["ships", "Ships"], ["classes", "Classes"], ["skins", "Skins"], ["levels", "Levels"], ["obstacles", "Obstacles"], ["modes", "Modes"], ["bots", "Bots"], ["view", "Camera"]];
const words = (k: string) => k.replace(/([A-Z])/g, " $1").toLowerCase().replace(/^./, (c) => c.toUpperCase());
type Entries = Record<string, Record<string, Value>>;

export interface AdminHost {
  state(): { mode: string; level: string; botCount: number; botMode: string; botLevel?: string; openAdmin: boolean; players: { get(id: string): { cls: string } | undefined } };
  content(): object;
  me(): string;
  isHost(): boolean;
  edit(op: ContentOp): void;
  match(m: object): void;
  store: Store<any>;
  /** Draw levels on hexagonal tiles. Other games edit the map as text. */
  tiles: boolean;
  /** False when bots have no separate behaviour for practice. */
  behaviour?: boolean;
}

/** The live tuning console. Its controls are generated from shared/content/spec.ts. */
export class Admin {
  private root = document.getElementById("admin")!;
  private tab: Tab = "match";
  private chosen: Partial<Record<Group, string>> = {};
  private query = "";
  private main = el("main");
  private nav = el("nav");
  private refreshers: (() => void)[] = [];
  private pending = new Map<string, ContentOp>();
  private shape = "";
  private host: AdminHost;
  private defaults: Record<string, Entries>;

  constructor(host: AdminHost) {
    this.host = host;
    this.defaults = host.store.defaultContent();
    const search = el("input", { className: "search", placeholder: "Search all settings", type: "search", ariaLabel: "Search all settings" });
    search.oninput = () => { this.query = search.value.trim().toLowerCase(); this.build(); };
    this.root.append(
      el("header", {}, el("strong", {}, "Console"),
        el("button", { onclick: () => this.copy(), title: "Copies every change you made as text" }, "Copy changes"),
        el("button", { onclick: () => this.toggle(), ariaLabel: "Close" }, "✕")),
      search, this.nav, this.main);
    // Somebody else became the host.
    setInterval(() => { if (!this.root.hidden && this.host.state().players.get(this.host.me()) && !this.host.isHost() && !this.host.state().openAdmin) this.toggle(); }, 500);
    // Dragging a slider sends at most 20 edits per second.
    setInterval(() => { for (const op of this.pending.values()) this.host.edit(op); this.pending.clear(); }, 50);
  }

  toggle(): void {
    if (this.root.hidden && !this.host.isHost() && !this.host.state().openAdmin) return toast("Only the host can use the console");
    this.root.hidden = !this.root.hidden;
    document.body.classList.toggle("console", !this.root.hidden);
    if (!this.root.hidden) this.build();
  }

  /** Call when the content or match settings change. */
  refresh(): void {
    if (this.root.hidden) return;
    if (this.shapeKey() !== this.shape) this.build();
    else for (const r of this.refreshers) r();
  }

  /** Not every game has every group. */
  private get tabs(): [Tab, string][] { return TABS.filter(([t]) => t === "match" || this.host.store.fieldsOf(t)); }

  /** Changes to this mean that controls were added or removed. */
  private shapeKey(): string {
    const c = this.host.content(), s = this.host.state();
    return JSON.stringify([Object.values(c).map((g) => Object.entries(g).map(([id, e]) => [id, (e as { name?: string }).name, (e as { symbol?: string }).symbol])), s.mode, s.level, s.botCount, s.botMode, s.openAdmin]);
  }

  private async copy(): Promise<void> {
    const text = JSON.stringify(this.host.store.diffContent(this.host.content()), null, 2);
    try { await navigator.clipboard.writeText(text); toast("Copied your changes"); }
    catch {
      // The clipboard is blocked on plain http over LAN.
      const box = el("textarea", { value: text, readOnly: true });
      this.main.prepend(box);
      box.select();
      toast("Press Ctrl+C to copy");
    }
  }

  private build(): void {
    this.shape = this.shapeKey();
    this.refreshers = [];
    this.nav.replaceChildren(...this.tabs.map(([t, label]) => el("button", { className: t === this.tab && !this.query ? "on" : "", onclick: () => { this.tab = t; this.query = ""; (this.root.querySelector(".search") as HTMLInputElement).value = ""; this.build(); this.main.scrollTop = 0; } }, label)));
    const scroll = this.main.scrollTop;
    this.main.replaceChildren(...(this.query ? this.results() : this.tab === "match" ? this.matchTab() : this.groupTab(this.tab)));
    this.main.scrollTop = scroll;
  }

  private results(): Node[] {
    const out: Node[] = [];
    const c = this.host.content() as unknown as Record<string, Entries>;
    for (const [tab, label] of this.tabs) {
      if (tab === "match") continue;
      for (const [id, entry] of Object.entries(c[tab])) {
        const title = this.host.store.singles.includes(tab) ? label : `${label}: ${entry.name}`;
        const keys = Object.entries(this.host.store.fieldsOf(tab)).filter(([k, f]) => `${title} ${words(k)} ${f.help}`.toLowerCase().includes(this.query));
        if (keys.length) out.push(el("h3", {}, title), ...keys.flatMap(([k, f]) => this.row(tab, id, k, f)));
      }
    }
    return out.length ? out : [el("p", { className: "help" }, "No settings match.")];
  }

  private options(entries: Record<string, { name?: string }>, value: string, onPick: (v: string) => void, none = false): HTMLSelectElement {
    const s = el("select");
    if (none) s.append(el("option", { value: "" }, "None"));
    for (const [id, e] of Object.entries(entries)) s.append(el("option", { value: id }, e.name ?? id));
    s.value = value;
    s.onchange = () => { onPick(s.value); s.blur(); };
    return s;
  }
  private simpleRow(label: string, control: HTMLElement): HTMLElement {
    control.classList.add("wide");
    control.ariaLabel = label;
    return el("div", { className: "row" }, el("label", {}, label), control);
  }

  private matchTab(): Node[] {
    const s = this.host.state(), c = this.host.content() as Content;
    const bots = el("input", { type: "number", min: "0", max: "8", value: String(s.botCount) });
    bots.onchange = () => this.host.match({ botCount: Math.round(Number(bots.value)) || 0 });
    const open = el("input", { type: "checkbox", checked: s.openAdmin, disabled: !this.host.isHost() });
    open.onchange = () => this.host.match({ openAdmin: open.checked });
    return [
      this.simpleRow("Mode", this.options(c.modes, s.mode, (mode) => this.host.match({ mode }))),
      this.simpleRow("Level", this.options(c.levels, s.level, (level) => this.host.match({ level }))),
      this.simpleRow("Bots", bots),
      ...(this.host.behaviour === false ? [] : [this.simpleRow("Bot behaviour", this.options({ still: { name: "Stand still" }, wander: { name: "Wander" }, fight: { name: "Fight" } }, s.botMode, (botMode) => this.host.match({ botMode }))),
      el("p", { className: "help" }, "Behaviour applies in endless modes like Practice. Bots always fight in the others.")]),
      this.simpleRow("Friends can edit", open),
      el("div", { className: "bar" }, el("button", { onclick: () => this.host.match({ restart: true }) }, "Restart match")),
      el("p", { className: "help" }, "Changes reach every player at once and are saved on the host's PC. To make a new weapon, class, level or mode, open its tab, pick a starting point and press Duplicate."),
    ];
  }

  private groupTab(group: Group): Node[] {
    const c = this.host.content() as unknown as Record<string, Entries>, entries = c[group], out: Node[] = [];
    const s = this.host.state();
    const inUse = group === "levels" ? s.level : group === "modes" ? s.mode : group === "bots" ? s.botLevel : group === "classes" ? s.players.get(this.host.me())?.cls : undefined;
    let id = this.chosen[group] ?? inUse ?? Object.keys(entries)[0];
    // A new copy may not have arrived from the server yet, so keep `chosen` and only show something else for now.
    if (!Object.hasOwn(entries, id)) id = inUse ?? Object.keys(entries)[0];

    if (!this.host.store.singles.includes(group)) {
      const bar = el("div", { className: "bar" });
      bar.append(this.options(entries as never, id, (v) => { this.chosen[group] = v; this.build(); }));
      bar.append(el("button", { onclick: () => this.duplicate(group, id) }, "Duplicate"));
      if (!Object.hasOwn(this.defaults[group], id)) bar.append(el("button", { onclick: () => this.host.edit({ op: "delete", group, id }) }, "Delete"));
      if (group === "levels" && s.level !== id) bar.append(el("button", { onclick: () => this.host.match({ level: id }) }, "Play this level"));
      if (group === "modes" && s.mode !== id) bar.append(el("button", { onclick: () => this.host.match({ mode: id }) }, "Play this mode"));
      out.push(bar);
    }
    if (Object.hasOwn(this.defaults[group], id)) out.push(el("div", { className: "bar" }, el("button", { onclick: () => this.host.edit({ op: "reset", group, id }) }, "Reset all of these")));
    if (group === "levels" && this.host.tiles) out.push(this.painter(id));
    for (const [key, f] of Object.entries(this.host.store.fieldsOf(group))) out.push(...this.row(group, id, key, f));
    return out;
  }

  private duplicate(group: Group, id: string): void {
    const entries = (this.host.content() as unknown as Record<string, Entries>)[group];
    const base = id.replace(/-\d+$/, "").slice(0, 20);
    let n = 2;
    while (Object.hasOwn(entries, `${base}-${n}`)) n++;
    this.chosen[group] = `${base}-${n}`;
    this.host.edit({ op: "clone", group, id, newId: `${base}-${n}`, name: `${String(entries[id].name).replace(/ \d+$/, "")} ${n}` });
    if (!Object.hasOwn(entries[id], "symbol")) return;
    // Every obstacle needs its own letter to be placed in a level.
    const used = new Set(Object.values(entries).map((e) => String(e.symbol).trim()[0]));
    const free = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwyz0123456789"].find((c) => !used.has(c));
    if (free) this.host.edit({ op: "set", group, id: `${base}-${n}`, key: "symbol", value: free });
  }

  private row(group: Group, id: string, key: string, f: Field): HTMLElement[] {
    const read = () => (this.host.content() as unknown as Record<string, Entries>)[group][id]?.[key];
    const set = (value: Value) => this.pending.set(`${group}/${id}/${key}`, { op: "set", group, id, key, value });
    const original = this.defaults[group][id]?.[key];
    const row = el("div", { className: "row" }), label = words(key), inputs: HTMLElement[] = [];
    let show: (v: Value) => void;

    if (f.type === "num") {
      const step = f.max - f.min > 60 ? 0.5 : f.max - f.min > 4 ? 0.05 : 0.01;
      const slider = el("input", { type: "range", min: String(f.min), max: String(f.max), step: String(step) });
      const number = el("input", { type: "number", min: String(f.min), max: String(f.max), step: "any" });
      slider.oninput = () => { number.value = slider.value; set(Number(slider.value)); };
      slider.onpointerup = () => slider.blur();
      number.onchange = () => { if (number.value !== "") set(Number(number.value)); };
      number.onkeydown = (e) => { if (e.key === "Enter") number.blur(); };
      show = (v) => { slider.value = String(v); number.value = String(+Number(v).toFixed(3)); };
      inputs.push(slider, number);
    } else if (f.type === "bool") {
      const box = el("input", { type: "checkbox" });
      box.onchange = () => { set(box.checked); box.blur(); };
      show = (v) => { box.checked = v as boolean; };
      inputs.push(box);
    } else if (f.type === "pick" || f.type === "ref") {
      const list = f.type === "pick" ? Object.fromEntries(f.options.map((o) => [o, { name: words(o) }])) : (this.host.content() as unknown as Record<string, Entries>)[f.group];
      const s = this.options(list as never, "", set, f.type === "ref" && f.optional);
      show = (v) => { s.value = v as string; };
      inputs.push(s);
    } else {
      const box = f.type === "text" && f.long ? el("textarea") : el("input", { type: f.type === "color" ? "color" : "text" });
      if (f.type === "color") box.oninput = () => set(box.value);
      else box.onchange = () => set(box.value);
      show = (v) => { box.value = v as string; };
      inputs.push(box);
    }
    for (const i of inputs) { i.ariaLabel = label; if (f.type !== "num") i.classList.add("wide"); }
    const undo = el("button", { className: "undo", title: "Back to the original", ariaLabel: `Reset ${label}`, onclick: () => this.host.edit({ op: "reset", group, id, key }) }, "↺");
    row.append(el("label", {}, label), ...inputs, undo);

    const refresh = () => {
      const v = read();
      if (v === undefined) return;
      row.classList.toggle("changed", original !== undefined && v !== original);
      // Don't overwrite a control that is being used.
      if (!inputs.includes(document.activeElement as HTMLElement) && !this.pending.has(`${group}/${id}/${key}`)) show(v);
    };
    refresh();
    this.refreshers.push(refresh);
    return f.help ? [row, el("div", { className: "help" }, f.help)] : [row];
  }

  /** What the level painter draws with: "" goes through floor, cracked and hole, otherwise a map character. */
  private ink = "";

  /** Click or drag over tiles to draw a level. Saves into the level's `map` text. */
  private painter(id: string): HTMLElement {
    const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), R = MAX_RINGS * 2 + 2;
    svg.setAttribute("viewBox", `${-R} ${-R} ${R * 2} ${R * 2}`);
    const kinds = () => (this.host.content() as Content).obstacles, letter = (o: { symbol: string }) => o.symbol.trim()[0] ?? "";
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
      const level = (this.host.content() as Content).levels[id];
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
      brush = !this.ink ? (tiles[i] === "#" ? "x" : tiles[i] === "x" ? "." : "#") : tiles[i] === this.ink ? "#" : this.ink;
      paint(e);
    };
    svg.onpointermove = paint;
    svg.onpointerup = svg.onpointerleave = () => {
      if (!brush) return;
      brush = "";
      const n = MAX_RINGS * 2 + 1, rows = Array.from({ length: n }, () => Array<string>(n).fill("."));
      TILES.forEach((t, i) => { rows[t.r + MAX_RINGS][t.q + (t.r - (t.r & 1)) / 2 + MAX_RINGS] = tiles[i]; });
      this.host.edit({ op: "set", group: "levels", id, key: "map", value: rows.map((r) => r.join("")).join("\n") });
    };
    if (this.ink && !drawable.some((o) => letter(o) === this.ink)) this.ink = "";
    const brushes = el("div", { className: "bar brushes" });
    const list = () => brushes.replaceChildren(...[["", "Floor", BASIC["#"]], ...drawable.map((o) => [letter(o), o.name, o.color])].map(([c, name, color]) => {
      const dot = el("i");
      dot.style.background = color;
      return el("button", { className: c === this.ink ? "on" : "", onclick: () => { this.ink = c; list(); } }, dot, name);
    }));
    list();
    load();
    this.refreshers.push(load);
    return el("div", {}, el("div", { className: "help" }, "Pick what to draw, then click or drag. Floor goes through floor, cracked and hole. Drawing an obstacle on itself removes it. Clear the Map text to go back to the shape settings."), brushes, svg as unknown as Node);
  }
}
