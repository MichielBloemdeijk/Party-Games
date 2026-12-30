import type { ContentOp, Store, Value } from "../shared/store.ts";
import type { Field } from "../shared/fields.ts";
import { nearest, stepsOf } from "../shared/steps.ts";
import { el, toast } from "./dom.ts";
import { called, find, type Findable } from "./find-settings.ts";

type Group = string;
type Tab = string;
const TABS: [Tab, string][] = [["match", "Match"], ["world", "World"], ["weapons", "Weapons"], ["ships", "Ships"], ["classes", "Classes"], ["kits", "Kits"], ["skins", "Skins"], ["levels", "Levels"], ["obstacles", "Obstacles"], ["modes", "Modes"], ["goals", "Goals"], ["bots", "Bots"], ["view", "Camera"]];
/** Every other group that a game has is in here. */
const MORE = "more";
/** Searching for "damage" in a big game finds more than anybody reads. */
const MOST_FOUND = 40;
/** "damageScale" becomes "Damage scale". */
export const words = (k: string) => k.replace(/([A-Z])/g, " $1").toLowerCase().replace(/^./, (c) => c.toUpperCase());
type Entries = Record<string, Record<string, Value>>;
/** Something that a search can find: one setting of a group, or a row of the Match tab. */
type Found = Findable & ({ row: () => HTMLElement[] } | { group: Group; key: string; field: Field });
/** With one possible value there is nothing to choose. */
const hasChoice = (f: Field) => !(f.type === "num" ? f.min === f.max : f.type === "pick" && f.options.length < 2);

export interface AdminHost {
  state(): { mode: string; level: string; botCount: number; botMode: string; botLevel?: string; openAdmin: boolean; players: { get(id: string): { cls: string } | undefined } };
  content(): object;
  me(): string;
  isHost(): boolean;
  edit(op: ContentOp): void;
  match(m: object): void;
  store: Store<any>;
  /** Draws levels with the mouse. Without it people edit the map as text. `onRefresh` gets a function to call when the content changed. */
  painter?(id: string, onRefresh: (f: () => void) => void): HTMLElement;
  /** False when bots have no separate behaviour for practice. */
  behaviour?: boolean;
}

/** The live tuning console. Its controls are generated from the spec.ts of the game. */
export class Admin {
  private root = document.getElementById("admin")!;
  private tab: Tab = "match";
  private chosen: Partial<Record<Group, string>> = {};
  private query = "";
  /** Which weapon, level and so on is chosen among the results of this search. */
  private picked: Partial<Record<Group, string>> = {};
  private search = el("input", { className: "search", placeholder: "Search, such as “walk faster”", type: "search", ariaLabel: "Search all settings", autocomplete: "off", spellcheck: false });
  private main = el("main");
  private nav = el("nav", { className: "pad-tabs" });
  private refreshers: (() => void)[] = [];
  private pending = new Map<string, ContentOp>();
  private shape = "";
  private host: AdminHost;
  private defaults: Record<string, Entries>;

  constructor(host: AdminHost) {
    this.host = host;
    this.defaults = host.store.defaultContent();
    const search = this.search;
    search.oninput = () => { this.query = search.value.trim(); this.picked = {}; this.build(); this.main.scrollTop = 0; };
    this.root.append(
      el("header", {}, el("strong", {}, "Console"),
        el("button", { onclick: () => this.copy(), tip: "Copy your changes as text" }, "Copy changes"),
        el("button", { className: "close", onclick: () => this.toggle(), ariaLabel: "Close", tip: "Close settings" }, "✕")),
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
  private get tabs(): [Tab, string][] { return [...TABS.filter(([t]) => t === "match" || this.host.store.fieldsOf(t)), ...(this.others.length ? [[MORE, "More"] as [Tab, string]] : [])]; }
  /** Groups that only this game has, such as the settings of one minigame. */
  private get others(): Group[] { return Object.keys(this.defaults).filter((g) => !TABS.some(([t]) => t === g)); }
  private get all(): Record<string, Entries> { return this.host.content() as unknown as Record<string, Entries>; }
  private titleOf(group: Group): string { return TABS.find(([t]) => t === group)?.[1] ?? String(this.all.modes?.[group]?.name ?? words(group)); }
  private isSingle(group: Group): boolean { return this.host.store.singles.includes(group); }
  private fieldsOf(group: Group): [string, Field][] { return Object.entries(this.host.store.fieldsOf(group)).filter(([, f]) => hasChoice(f)); }

  private open(tab: Tab, id?: string): void {
    if (id) this.chosen[tab] = id;
    this.tab = this.others.includes(tab) ? MORE : tab;
    if (this.tab !== tab) this.chosen[MORE] = tab;
    this.query = this.search.value = "";
    this.build();
    this.main.scrollTop = 0;
  }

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
    this.nav.replaceChildren(...this.tabs.map(([t, label]) => el("button", { className: t === this.tab && !this.query ? "on" : "", onclick: () => this.open(t) }, label)));
    const scroll = this.main.scrollTop;
    this.main.replaceChildren(...(this.query ? this.results() : this.tab === "match" ? this.matchTab() : this.tab === MORE ? this.moreTab() : this.groupTab(this.tab)));
    this.main.scrollTop = scroll;
  }

  /** The best results first, with everything of one group together. Of weapons, levels and so on you see one at a time. */
  private results(): Node[] {
    const items: Found[] = this.matchRows().map((r) => ({ ...r, place: "Match" }));
    for (const group of Object.keys(this.defaults)) {
      const names = this.isSingle(group) ? "" : Object.values(this.all[group]).map((e) => e.name).join(" ");
      for (const [key, field] of this.fieldsOf(group)) {
        // Some names are built from the key, but people search for what the choices are called.
        const more = field.type === "pick" ? field.options.map(words).join(" ") : field.type === "ref" ? words(field.group) : "";
        items.push({ group, key, field, label: words(key), place: `${this.titleOf(group)} ${words(group)}`, help: field.help, more: `${names} ${more}` });
      }
    }
    const sections = new Map<string, Found[]>();
    for (const { item } of find(this.query, items).slice(0, MOST_FOUND)) {
      const at = "group" in item ? item.group : "match";
      sections.set(at, [...(sections.get(at) ?? []), item]);
    }
    if (!sections.size) return [el("p", { className: "help" }, "No settings match. Try another word for it.")];
    return [...sections].flatMap(([group, found]) => {
      let id = "main";
      const head = el("h3", {}, el("button", { tip: "Show all of these", onclick: () => this.open(group, id) }, group === "match" ? "Match" : this.titleOf(group)));
      if (group !== "match" && !this.isSingle(group)) {
        const entries = this.all[group];
        id = this.picked[group] ?? called(this.query, Object.fromEntries(Object.entries(entries).map(([id, e]) => [id, String(e.name)]))) ?? this.entryOf(group);
        // Somebody else may have deleted it.
        if (!Object.hasOwn(entries, id)) id = this.entryOf(group);
        head.append(this.options(entries as never, id, (v) => { this.picked[group] = v; this.build(); }));
      }
      return [head, ...found.flatMap((f) => ("row" in f ? f.row() : this.row(f.group, id, f.key, f.field)))];
    });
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

  private matchRows(): { label: string; help: string; more?: string; row: () => HTMLElement[] }[] {
    const s = this.host.state(), c = this.host.content() as Record<"modes" | "levels", Record<string, { name: string }>>;
    const names = (entries: Record<string, { name: string }>) => Object.values(entries).map((e) => e.name).join(" ");
    const pick = (label: string, help: string, entries: Record<string, { name: string }>, value: string, set: (v: string) => void) => ({ label, help, more: names(entries), row: () => [this.simpleRow(label, this.options(entries, value, set)), ...(help ? [el("p", { className: "help" }, help)] : [])] });
    return [
      pick("Mode", "", c.modes, s.mode, (mode) => this.host.match({ mode })),
      pick("Level", "", c.levels, s.level, (level) => this.host.match({ level })),
      pick("Bots", "", Object.fromEntries(Array.from({ length: 9 }, (_, n) => [n, { name: n ? String(n) : "None" }])), String(s.botCount), (n) => this.host.match({ botCount: Number(n) })),
      ...(this.host.behaviour === false ? [] : [pick("Bot behaviour", "Behaviour applies in endless modes like Practice. Bots always fight in the others.", { still: { name: "Stand still" }, wander: { name: "Wander" }, fight: { name: "Fight" } }, s.botMode, (botMode) => this.host.match({ botMode }))]),
      { label: "Friends can edit", help: "", more: "admin host open", row: () => {
        const open = el("input", { type: "checkbox", checked: s.openAdmin, disabled: !this.host.isHost() });
        open.onchange = () => this.host.match({ openAdmin: open.checked });
        return [this.simpleRow("Friends can edit", open)];
      } },
    ];
  }

  private matchTab(): Node[] {
    return [
      ...this.matchRows().flatMap((r) => r.row()),
      el("div", { className: "bar" }, el("button", { onclick: () => this.host.match({ restart: true }) }, "Restart match")),
      el("p", { className: "help" }, "Changes reach every player at once and are saved on the host's PC. To make a new weapon, class, level or mode, open its tab, pick a starting point and press Duplicate."),
    ];
  }

  private moreTab(): Node[] {
    const others = this.others, s = this.host.state();
    let group = this.chosen[MORE] ?? s.mode;
    if (!others.includes(group)) group = others[0];
    const bar = el("div", { className: "bar" }, this.options(Object.fromEntries(others.map((g) => [g, { name: this.titleOf(g) }])), group, (g) => { this.chosen[MORE] = g; this.build(); }));
    return [...(others.length > 1 ? [bar] : [el("h3", {}, this.titleOf(group))]), ...this.groupTab(group)];
  }

  /** Which weapon, level and so on somebody looks at: the last one they chose, or else the one that is played. */
  private entryOf(group: Group): string {
    const s = this.host.state(), entries = this.all[group];
    const inUse = group === "levels" ? s.level : group === "modes" ? s.mode : group === "bots" ? s.botLevel : group === "classes" ? s.players.get(this.host.me())?.cls : undefined;
    // A new copy may not have arrived from the server yet, so keep `chosen` and only show something else for now.
    return [this.chosen[group], inUse].find((id) => id !== undefined && Object.hasOwn(entries, id)) ?? Object.keys(entries)[0];
  }

  private groupTab(group: Group): Node[] {
    const entries = this.all[group], out: Node[] = [], s = this.host.state(), id = this.entryOf(group);

    if (!this.isSingle(group)) {
      const bar = el("div", { className: "bar" });
      bar.append(this.options(entries as never, id, (v) => { this.chosen[group] = v; this.build(); }));
      bar.append(el("button", { onclick: () => this.duplicate(group, id) }, "Duplicate"));
      if (!Object.hasOwn(this.defaults[group], id)) bar.append(el("button", { onclick: () => this.host.edit({ op: "delete", group, id }) }, "Delete"));
      if (group === "levels" && s.level !== id) bar.append(el("button", { onclick: () => this.host.match({ level: id }) }, "Play this level"));
      if (group === "modes" && s.mode !== id) bar.append(el("button", { onclick: () => this.host.match({ mode: id }) }, "Play this mode"));
      out.push(bar);
    }
    if (Object.hasOwn(this.defaults[group], id)) out.push(el("div", { className: "bar" }, el("button", { onclick: () => this.host.edit({ op: "reset", group, id }) }, "Reset all of these")));
    if (group === "levels" && this.host.painter) out.push(this.host.painter(id, (f) => this.refreshers.push(f)));
    for (const [key, f] of this.fieldsOf(group)) out.push(...this.row(group, id, key, f));
    return out;
  }

  private duplicate(group: Group, id: string): void {
    const entries = this.all[group];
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
    const read = () => this.all[group][id]?.[key];
    const set = (value: Value) => this.pending.set(`${group}/${id}/${key}`, { op: "set", group, id, key, value });
    const original = this.defaults[group][id]?.[key];
    const row = el("div", { className: "row" }), label = words(key), inputs: HTMLElement[] = [];
    let show: (v: Value) => void;

    if (f.type === "num") {
      // The slider goes through the values that are worth choosing, so its own value is a place in that list.
      const steps = stepsOf(f, original as number | undefined, Object.values(this.defaults[group]).map((e) => e[key] as number));
      const slider = el("input", { type: "range", min: "0", max: String(steps.length - 1), step: "1" });
      const number = el("input", { type: "text", inputMode: "decimal", autocomplete: "off" });
      const at = (i: number) => { slider.value = String(i); slider.ariaValueText = number.value = String(steps[i]); };
      slider.oninput = () => { at(Number(slider.value)); set(steps[Number(slider.value)]); };
      slider.onpointerup = () => slider.blur();
      // Or a game walks with the arrow keys and the slider stays where it is.
      slider.onkeydown = (e) => { if (e.key.startsWith("Arrow")) e.stopPropagation(); };
      number.onchange = () => {
        const v = Number(number.value.replace(",", "."));
        if (!number.value.trim() || !Number.isFinite(v)) return show(read()!);
        at(nearest(steps, v));
        set(steps[Number(slider.value)]);
      };
      number.onkeydown = (e) => { if (e.key === "Enter") number.blur(); };
      // Somebody may have typed another value into the file with the settings. Then you see that one until you change it.
      show = (v) => { at(nearest(steps, Number(v))); slider.ariaValueText = number.value = String(+Number(v).toFixed(3)); };
      inputs.push(slider, number);
    } else if (f.type === "bool") {
      const box = el("input", { type: "checkbox" });
      box.onchange = () => { set(box.checked); box.blur(); };
      show = (v) => { box.checked = v as boolean; };
      inputs.push(box);
    } else if (f.type === "pick" || f.type === "ref") {
      const list = f.type === "pick" ? Object.fromEntries(f.options.map((o) => [o, { name: words(o) }])) : this.all[f.group];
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
    const undo = el("button", { className: "undo", tip: "Back to the original", ariaLabel: `Reset ${label}`, onclick: () => this.host.edit({ op: "reset", group, id, key }) }, "↺");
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
}
