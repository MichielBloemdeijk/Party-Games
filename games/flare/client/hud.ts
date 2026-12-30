import { SIZE, LAND, LAND_NAMES, isOpen, systemName } from "../map.ts";
import { BIT, BUILD, budget, costOf, defence, freePlanets, isShip, isStorm, linked, powered, powerCache, shopFor, sites, shielded, systemYield, total, type Buildable, type Improvement, type Why, type World } from "../rules.ts";
import type { Breakthrough, FlareState, Fx } from "../schema.ts";
import { CARDS, type CardId, type Content, type Kind } from "../spec.ts";
import { places, type Fight } from "../film.ts";
import { placeOf } from "../resolve.ts";
import type { Forecast, Luck, Option } from "../forecast.ts";
import { el } from "../../../core/client/dom.ts";
import { colorOf, teams } from "../../../core/client/character.ts";
import { practising } from "../../../core/client/practice.ts";
import { GameHud, type Frame, type Someone } from "../../../core/client/game-hud.ts";
import { explain } from "../../../core/client/tooltip.ts";
import { hint as keyHint, hintsNow, padOn } from "../../../core/client/pad.ts";
import { energyHint, shipHint, buildHint } from "./shop.ts";
import { Ranks } from "./ranks.ts";
import { standings } from "./television.ts";
import { DOUBT } from "../suns.ts";
import { unit } from "../../../core/client/game-bits.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { face } from "../../../core/client/portraits.ts";
import { Help, type HelpPart } from "../../../core/client/help.ts";
import { save, saved } from "../../../core/client/session.ts";
import { BUILD_SIGNS, CARD_LOOKS, DRAWN, REASONS, type Drawn } from "./signs.ts";

const $ = (id: string) => document.getElementById(id)!;
const DIRS = ["right", "lower right", "lower left", "left", "upper left", "upper right"];
const CHOICES: Partial<Record<Label["kind"], Drawn>> = { earn: "bolt", join: "pair", race: "ask", blaze: "flame", strike: "shield" };
const NAMES: Record<Improvement, string> = { mine: "Mine", shield: "Shield", fort: "Fortress", gate: "Gate" };
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
const drawn = (k: Drawn, cls = "") => sign(DRAWN[k], cls);
/** With a controller: the button that does the same as this one on the screen. */
const padKey = (key: string): Node[] => (padOn() ? [el("kbd", { className: "gh-key" }, keyHint(key))] : []);
const percent = (n: number) => `${Math.round(n * 100)}%`;
/** The marks of ties between Dreadnoughts, one list for every place. */
export const clashes = <B extends { from: number; to: number }>(all: Iterable<B>): B[][] => {
  const at = new Map<string, B[]>();
  for (const b of all) { const k = placeOf(b, b.from >= 0); at.set(k, [...(at.get(k) ?? []), b]); }
  return [...at.values()];
};
/** Text of a card, with the numbers of today in it. */
export const cardText = (id: CardId, c: Content): string => CARDS[id].text.replace(/\{(\w+)\}/g, (_, k) => String(Math.round(c.nova.main[k as "chest"])));

export interface HudActions { showClash(from: number, to: number): void; /** Holds up the cards again. */ cards(): void; menu(): void; choose(what: Buildable): void; undo(): void; end(): void; find(id: string): void; next(): void; overview(): void; wonder(): void; card(id: CardId): void; skip(): void }
/** What you are doing. `energy` is what your plan leaves. */
export interface You { owner: number; planning: boolean; locked: boolean; energy: number; canUndo: boolean; chosen: Buildable | null; fresh: number; hand: readonly CardId[]; card: CardId | null; aiming: CardId | null; forecast: Forecast | null; film: boolean; stepping: boolean; /** There is nothing to press Done for yet. */ blank: boolean }

/** What a campaign shows in other places than the other modes. */
export interface Campaigning {
  head: { title: string; sub: string; small: string; hurry: boolean }; planning: boolean; goods: { purse: Record<Kind, number>; yields: Record<Kind, number>; science: boolean };
  score(seat: number): string; note(seat: number): string;
  wonder: { cost: Record<Kind, number>; can: boolean; on: boolean } | null;
}
/** Something that floats above the map. */
export interface Label { key: string; bill?: { label: string; cost: number }; clash?: { from: number; color: string; chance: number }; kind: Option["kind"] | "breakthrough" | "bill" | "sun" | "go" | "risk" | "burn" | "wall" | "danger" | "fire" | "safe" | "cold"; at: number; high?: number; /** A number next to the symbol. */ n?: number; hot?: boolean; /** Only in your plan. */ ghost?: boolean; /** Also when it is out of view, at the edge of the screen. */ edge?: boolean; /** The sum of an attack: yours, theirs, their colour, and whether all of it is shown. */ sum?: { mine: Why; wall: Why; color: string; open: boolean } }
/** 2 ships + 1 shield: symbols with numbers. */
const sum = (w: Why, defends: boolean): HTMLElement => el("u", {}, ...w.flatMap(([k, n], i) => { const r = REASONS[k]; return [...(i ? [el("i", {}, n < 0 ? "\u2212" : "+")] : []), el("span", { className: k }, r === "crown" ? sign("crown") : drawn(k === "card" && defends ? "shield" : r), String(Math.abs(n)))]; }));

const fights = (together: boolean, campaign = false) => !together ? [
  "Players take turns. Your orders play out as soon as you press Done. A Dreadnought can take a star held by another Dreadnought.",
] : [
  "When fleets meet head-on or race to one star, the strongest wins. Tied leaders turn back and lose 1 strength, down to a minimum of 1.",
  ...(campaign ? [] : ["If the same Dreadnoughts tie there again in the next round, luck decides who breaks through, or nobody does. The marker shows your chance. Whoever loses has a better chance next time, and after two losses in a row you almost never lose the third. Merge back to 4 first."]),
];

const controls = (suns = false) => padOn() ? [
  `The left stick moves the ring. ${keyHint("Left click")} chooses what it is on, and ${keyHint("Right click")} cancels. The right stick moves the view, and ${keyHint("-")} and ${keyHint("=")} zoom.`,
  `The arrows go through the shop, your cards and the other buttons. The left stick brings you back to the map.`,
  `${keyHint("Space")} next fleet, ${keyHint("Z")} undo, ${keyHint("E")} done, ${keyHint("C")} whole galaxy.`,
] : [
  `<span class="finger">Drag to move the view, and pinch to zoom. Tap a system to see what is there. Tap an empty place to cancel.</span><span class="key">Drag to move the view, scroll or pinch to zoom, C whole galaxy. 1 to ${suns ? 3 : 8} build, Z undo, Space next fleet, Enter or E done, right mouse button or X cancel.</span>`,
];
/** For the short modes with burning suns. */
export const sunsHelp = (together = true): HelpPart[] => [
  ["How to play", [
    `<span class="finger">Tap</span><span class="key">Click</span> one of your fleets, and then a star that lights up. Blue giants give extra energy. Nebulas are easier to defend but give no energy.`,
    "A bolt shows energy per round. Twin rings mark a merge. The label shows the new strength and upkeep. A question mark warns of a race, a flame of a burst this round. A red shield shows enemy defence.",
    "Spend energy on new fleets, mines and shields. Then press Done.",
    ...(together ? ["Everybody plans in secret. When all are done, it all happens at once, and you see it as a film."] : []),
    "Whoever has the most stars wins. Energy breaks a tie.",
  ]],
  ["Fights", [
    ...fights(together),
    ...(together ? ["A Dreadnought beats any stationary fleet. Overcharge can still win by making an attack stronger."] : []),
    "Buy a fleet on one that can still move, then fly them together. Fleets merge up to strength 4. Only the merged fleet pays upkeep. If you cannot pay, you lose your fleets.",
    "Your fleets also protect the stars next to them. A shield does that too.",
    "If you take somebody's Capital, you also take half of their energy. They get a new Capital somewhere else.",
  ]],
  ["Suns that burst", [
    "The number above a swollen sun says how many rounds are left. Then it bursts, and burns everything inside the glowing line.",
    "The bursting star disappears, even under a shield. Nearby stars survive if they have a shield or a Capital. Burnt stars are free again and give 3 energy to whoever takes them.",
    "Suns like big empires best. In the last third of the game they burst twice as wide.",
    "In the final round more suns start to flicker, with a question mark. Only half of them burst, and nobody knows which.",
    "Every few rounds you can play one card. Small empires get better ones.",
  ]],
  ["Controls", controls(true)],
];
export const standardHelp = (together: boolean, campaign: boolean): HelpPart[] => [
  ["How to play", [
    "Every light is a star system. Fleets, supplies and protection only travel along the lanes between them.",
    "Systems connected to your Capital earn energy each round. Fleets, mines, defences and gates cost upkeep.",
    `<span class="finger">Tap</span><span class="key">Click</span> a fleet, then a marked system. Fleets cross your own space and can enter one new system.`,
    "Fly two fleets together to join them, to at most strength 4.",
    "Each planet has room for one improvement. Build one mine per system, starting at your Capital or next to it. Expand along lanes from existing mines. Each mine raises the next price. Shields and fortresses protect their own system and the ones around it.",
    "Capture a Capital and that empire loses all its energy. Its Capital moves to a random system. An empire without two connected systems is out.",
    "Gates are expensive, but fleets fly from your gate to any other gate in one step. Whoever captures a gate can use the network too, so protect them.",
  ]],
  [together ? "Everybody moves at once" : "Taking turns", [
    ...(together ? ["You plan in secret. When everybody is done, all plans happen at the same moment, so being fast does not help."] : []),
    ...fights(together, campaign),
    "A fleet protects its own system and the ones linked to it. You need more strength than that, counted after all moves. A Dreadnought breaks through normal defences.",
    ...(together ? ["A fleet that has to go back is lost if its own system was taken meanwhile."] : []),
  ]],
  ["Watch out", [
    "If your energy runs out, you lose all your fleets. Strong ones cost much more upkeep than weak ones.",
    "Fleets without a connection to your Capital lose 1 strength each round.",
    "Green swirls are storms. They block energy and spread to empty systems. Fly a fleet in to clear one, for a little energy. Wrecks turn into storms after a round.",
    "In the mode Black Hole Flares, the black hole flares in the marked direction. Fleets there lose 1 strength unless a shield or fortress covers them. Afterwards those systems earn extra for a round.",
    "You also win as soon as you hold enough of the galaxy, together with your team if you have one. The bar at the top shows how close the largest one is.",
    "After the final round only the largest empire survives.",
  ]],
  ["Controls", controls()],
];
const ICON = '<path d="M12 1.500 14.600 9.400 22.500 12 14.600 14.600 12 22.500 9.400 14.600 1.500 12 9.400 9.400Z"/>';

export class FlareHud {
  private keys: Record<string, string> = {};
  private act: HudActions;
  private skipKey = el("kbd", { className: "gh-key" });
  readonly help: Help;
  readonly game: GameHud;
  private labels = new Map<string, { box: HTMLElement; key: string }>();
  constructor(act: HudActions) {
    this.act = act;
    // The first turn explains itself, so the rules wait until somebody asks for them.
    if (!saved("flare-help")) save("flare-help", "seen");
    this.help = new Help("flare");
    const help = explain(this.help.button(), { name: "How to play", key: "H" });
    help.className = "gh-menu ask";
    help.replaceChildren("?");
    $("info").append(
      explain(el("button", { className: "gh-menu", onclick: act.menu }, sign("menu")), { name: "Menu", key: "Esc" }),
      help,
      explain(el("button", { className: "finger gh-menu", onclick: act.overview }, drawn("galaxy")), { name: "Whole galaxy" }));
    this.help.set(sunsHelp());
    this.game = new GameHud({ menu: act.menu });
    $("skip").append(drawn("skip"), el("b", {}, "Skip"), this.skipKey); $("skip").onclick = () => { act.skip(); $("skip").blur(); };
  }
  explain(parts: HelpPart[]): void { this.help.set(parts); }

  private part(id: string, key: unknown, build: () => (Node | string)[]): void {
    const k = JSON.stringify(key);
    if (this.keys[id] === k) return;
    this.keys[id] = k;
    $(id).replaceChildren(...build());
  }

  // ---------------------------------------------------------------- every frame, outside a campaign

  /** Everything that the screen kit draws. `counts` is how many systems every seat has in the picture. */
  frame(s: FlareState, c: Content, you: You, me: string, counts: readonly number[], color: (o: number) => string, capitals: ReadonlyMap<string, { x: number; y: number }>, hold: boolean, on: boolean, dt: number, /** The settings of the match itself, also during practice. */ real = c): void {
    const root = $("gh"), mode = c.modes[s.mode], playing = s.phase === "playing";
    root.hidden = !on;
    document.body.classList.toggle("fl-kit", on);
    if (!on) { $("track").hidden = true; return; }
    // Blitz is won by size too, only by another setting.
    const holding = (m: typeof mode | undefined) => m?.suns || m?.chapters ? 0 : m?.dominion || (m?.winBy === "kos" ? m.koTarget : 0), goal = holding(mode);
    const last = Math.round(mode?.finalRound ?? 0), seats = [...s.seats], people: Someone[] = [];
    // A team shares its systems, and its place.
    const size = seats.map((id, n) => (s.players.get(id)?.alive ? counts[n + 1] ?? 0 : 0)), side = seats.map((id, n) => (teams.count ? s.players.get(id)?.team ?? 0 : n));
    const ranks = s.phase === "results" ? places(size, side, seats.map((id, i) => teams.count ? s.teamWins[side[i]] ?? 0 : s.players.get(id)?.wins ?? 0)) : null;
    seats.forEach((id, n) => {
      const p = s.players.get(id);
      if (p) people.push({ id, name: p.name, color: color(n + 1), skin: (c.skins[p.skin] ?? Object.values(c.skins)[0]) as never, points: size[n], text: String(size[n]), out: !p.alive, ...(ranks ? { place: ranks[n] } : {}) });
    });
    const waiting = seats.filter((id) => { const p = s.players.get(id); return p?.alive && !p.locked && !p.bot && id !== me; }).map((id) => s.players.get(id)!.name);
    const tap = padOn() ? "Pick" : document.body.classList.contains("touch") ? "Tap" : "Click", click = padOn() ? "Left click" : "Click", line = !playing || you.film ? "" : you.locked && waiting.length ? `Waiting for ${waiting.length > 2 ? `${waiting.length} others` : waiting.join(" and ")}` : !mode.together && !you.planning ? `${s.players.get(seats[s.turn])?.name ?? "Somebody"} is planning` : "";
    const aim = real.modes[s.mode];
    const f: Frame = {
      phase: hold && s.phase === "results" ? "playing" : s.phase, timer: s.timer, me, touch: document.body.classList.contains("touch"),
      card: { name: "Flare", icon: ICON, goal: aim?.suns ? "Rule the most stars" : holding(aim) ? `Hold ${holding(aim)}% of the galaxy` : "Conquer the galaxy", about: !mode?.together ? "Take turns planning. Press Done to carry out your orders." : mode.suns ? "Everybody plans in secret, and then it all happens at once. Get out before a sun bursts!" : "Everybody plans in secret, and then it all happens at once.", colors: ["#7a1f3d", "#1c0f33", "#ffb03b"], tip: practising() ? `${tap} your fleet, ${tap.toLowerCase()} a star next to it, and press Done.${mode?.together ? " Then everybody moves at once." : ""}` : !mode?.together ? "Take turns. Press Done and your fleets fly." : "Plan in secret. Then everybody moves at once!" },
      people, actions: practising() ? [{ label: "", key: click, how: "Your fleet", sign: "launch" }, { label: "", key: click, how: "Then a star", sign: "star" }, { label: "", key: padOn() ? "E" : click, how: "Then Done", sign: "flag" }] : s.phase === "countdown" ? [{ label: "Fly", key: click, how: "Pick a fleet, then a star", sign: "launch" }, { label: "Done", key: padOn() ? "E" : "Enter", how: mode?.together ? "Done? All plans happen at once" : "Finish your turn", sign: "star" }] : [],
      clock: playing && mode?.turnTime && you.planning ? s.clock : null, line, heads: you.film || !playing ? new Map() : capitals, hold, winner: teams.count && s.phase === "results" ? s.winner.replace(/ wins?(?: the (?:match|round))?!?$/, "") : undefined,
    };
    this.game.update(f, dt);
    if (!this.ranks.root.isConnected) $("gh").append(this.ranks.root);
    this.ranks.update(people, me, f.phase === "playing" && !!$("duel").hidden, dt);
    this.track(s, c, last, playing, you.film ? s.round - 1 : Math.min(last, s.round));
    this.throne(s, goal, playing, counts, color, me);
  }
  private ranks = new Ranks();
  private near = "";
  /** How close the largest empire or team is to winning at once. */
  private throne(s: FlareState, goal: number, on: boolean, counts: readonly number[], color: (o: number) => string, me: string): void {
    const box = $("throne"); box.hidden = !on || !goal;
    if (box.hidden) { this.near = ""; return; }
    const seats = [...s.seats], team = (id: string) => (teams.count ? s.players.get(id)?.team ?? 0 : 0), sizes = new Map<string, number>();
    let open = 0; for (const v of s.land) if (isOpen(v)) open++;
    seats.forEach((id, n) => { const k = String(team(id) || id); if (s.players.get(id)?.alive) sizes.set(k, (sizes.get(k) ?? 0) + (counts[n + 1] ?? 0)); });
    const [top, size] = [...sizes].sort((a, b) => b[1] - a[1])[0] ?? ["", 0], lead = seats.findIndex((id) => String(team(id) || id) === top), share = Math.floor((100 * size) / Math.max(1, open));
    if (lead < 0) { box.hidden = true; return; }
    const close = share >= goal - 10, ours = String(team(me) || me) === top, c = color(lead + 1);
    const fill = el("b"); fill.style.width = `${Math.min(100, (100 * share) / goal)}%`; fill.style.background = c;
    this.part("throne", [share, goal, c, close], () => [el("i", {}, fill), el("span", {}, `${share}%`), sign("crown"), el("span", {}, `${goal}%`)]);
    box.classList.toggle("close", close);
    // Once for every empire that comes close, so that the others can still do something about it.
    if (close && this.near !== top) { this.near = top; this.game.call(ours ? "Almost there!" : "Stop them!", { small: `${ours ? "You hold" : `${s.players.get(top)?.name ?? "A team"} holds`} ${share}% of the galaxy, and ${goal}% wins`, color: c, seconds: 3 }); }
    else if (share < goal - 15) this.near = "";
  }
  /** All rounds as dots, with a flame where a sun will burst. */
  private track(s: FlareState, c: Content, last: number, on: boolean, round: number): void {
    const box = $("track"); box.hidden = !on || last < 2 || last > 30;
    if (box.hidden) return;
    const hot = new Set<number>(); for (const v of s.suns) if (v && v !== DOUBT) hot.add(s.round + v - 1);
    const late = Math.floor((last * 2) / 3), suns = c.modes[s.mode].suns;
    this.part("track", [round, last, [...hot]], () => Array.from({ length: last }, (_, k) => {
      const r = k + 1, e = el("i", { className: [r < round ? "past" : r === round ? "now" : "", suns && r > late ? "late" : "", hot.has(r) ? "hot" : "", r === last ? "end" : ""].join(" ").trim() });
      if (r === last) e.append(sign("crown")); else if (hot.has(r)) e.append(drawn("flame"));
      if (r === round) e.append(el("b", {}, String(r)));
      return e;
    }));
  }

  // ---------------------------------------------------------------- labels above the map

  place(all: readonly Label[], project: (i: number, high: number) => { x: number; y: number }): void {
    const root = $("marks"), used = new Set<string>();
    for (const l of all) {
      used.add(l.key);
      let b = this.labels.get(l.key);
      if (!b) { b = { box: el("div"), key: "" }; root.append(b.box); this.labels.set(l.key, b); }
      const v = l.sum, key = `${l.kind}:${l.clash ? l.clash.color + l.clash.chance : ""}:${l.bill?.label ?? ""}:${l.bill?.cost ?? ""}:${l.n ?? ""}${l.hot}${l.ghost}${v ? `${v.color}${v.open}${v.mine}|${v.wall}` : ""}`;
      if (b.key !== key) {
        b.key = key;
        const option = CHOICES[l.kind];
        b.box.className = `fl-mark ${l.kind}${option ? " choice" : ""}${l.hot ? " hot" : ""}${l.ghost ? " ghost" : ""}`;
        const pic: Drawn = option ?? (l.kind === "sun" || l.kind === "burn" || l.kind === "fire" ? "flame" : l.kind === "cold" ? "snow" : l.kind === "go" ? "check" : l.kind === "risk" ? "ask" : "shield");
        const number = l.n === undefined ? "" : l.kind === "earn" && l.n ? signed(l.n) : l.n === DOUBT ? "?" : String(l.n);
        if (l.clash) {
          b.box.style.setProperty("--pilot", l.clash.color);
          b.box.classList.toggle("lane", l.clash.from >= 0);
          b.box.replaceChildren(el("div", {}, `4v4 ${percent(l.clash.chance)}`));
        } else if (l.bill) b.box.replaceChildren(el("div", {}, el("span", {}, l.bill.label), el("span", {}, l.bill.cost + " upkeep/rd")));
        else b.box.replaceChildren(el("div", {}, l.kind === "danger" ? sign("skull") : drawn(pic), ...(v ? [el("b", {}, String(total(v.mine))), el("em", {}, total(v.mine) > total(v.wall) ? ">" : total(v.mine) < total(v.wall) ? "<" : "="), el("b", { className: "foe" }, String(total(v.wall)))] : number ? [el("b", {}, number)] : []), ...(v?.open ? [el("div", { className: "sum" }, sum(v.mine, false), el("em", {}, "vs"), sum(v.wall, true))] : [])));
        if (v) b.box.style.setProperty("--foe", v.color);
      }
      const p = project(l.at, l.high ?? 0), u = unit();
      if (l.clash && l.clash.from >= 0) {
        const a = project(l.clash.from, l.high ?? 0);
        b.box.style.setProperty("--turn", `${Math.atan2(p.y - a.y, p.x - a.x).toFixed(2)}rad`);
        p.x = (p.x + a.x) / 2; p.y = (p.y + a.y) / 2;
      }
      if (l.bill) {
        const low = innerHeight - (parseFloat(document.body.style.getPropertyValue("--bar")) || 0);
        const above = p.y + 42 * u + 24 > low;
        b.box.classList.toggle("above", above);
        if (p.x > 0 && p.x < innerWidth) p.x = Math.max(57, Math.min(innerWidth - 57, p.x));
      }
      if (l.edge) { const low = innerHeight - (parseFloat(document.body.style.getPropertyValue("--bar")) || 0) - 34, x = Math.max(44, Math.min(innerWidth - 44, p.x)), y = Math.max(innerWidth < innerHeight ? 176 : 118, Math.min(low, p.y)), away = Math.hypot(p.x - x, p.y - y) > 30; b.box.classList.toggle("edge", away); if (away) { b.box.style.setProperty("--turn", `${Math.atan2(p.y - y, p.x - x).toFixed(2)}rad`); p.x = x; p.y = y; } }
      else if (v) { p.x = Math.max(100 * u, Math.min(innerWidth - 150 * u, p.x)); p.y = Math.min(p.y, innerHeight - (parseFloat(document.body.style.getPropertyValue("--bar")) || 0) - 30 * u); }
      const out = p.x < -30 || p.x > innerWidth + 30 || p.y < -30 || p.y > innerHeight + 30;
      if (b.box.hidden !== out) b.box.hidden = out;
      if (!out) b.box.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
    for (const [k, b] of this.labels) if (!used.has(k)) { b.box.remove(); this.labels.delete(k); }
  }

  // ---------------------------------------------------------------- your orders

  /** A tie can be off screen. Step through just the fights at our border. */
  private clashButton(b: Breakthrough, odds: string, color: string, count: number, onclick: () => void): HTMLElement {
    const { from, to } = b, where = from < 0 ? systemName(to) : systemName(from) + " → " + systemName(to);
    const prompt = this.clashIndex < 0 ? (from < 0 ? "Show star" : "Show lane") : from < 0 ? "Send 4 to this star" : "Attack with 4";
    const button = el("button", { className: "breakthrough", onclick }, drawn("sword"),
      el("span", {}, el("strong", {}, `Win 4v4: ${percent(b.chance)}`),
        el("small", {}, prompt + (count > 1 ? ` · ${Math.max(0, this.clashIndex) + 1}/${count} ›` : ""))));
    button.style.setProperty("--pilot", color);
    return explain(button, { name: "Dreadnought tie · " + where, text: `If you tie here again this round, luck decides: ${odds}. Every tie you lose in a row makes your next chance better. Merge back to strength 4 and attack again.` });
  }
  /** Ann 40%, Bob 40%, draw 20% */
  private odds(s: FlareState, list: readonly Breakthrough[], me: number): string {
    return [...list.map((b) => `${b.by === me ? "you" : s.players.get(s.seats[b.by - 1])?.name ?? "Rival"} ${percent(b.chance)}`), `draw ${percent(1 - list.reduce((n, b) => n + b.chance, 0))}`].join(", ");
  }
  private clashIndex = -1;
  private clashTurn = -1;

  update(s: FlareState, w: World, you: You, color: (o: number) => string, camp?: Campaigning): void {
    const mode = w.content.modes[s.mode], me = you.owner, self = me ? s.players.get(s.seats[me - 1]) : undefined, playing = s.phase === "playing";
    if (camp) this.campaign(s, w, camp, you, color); else { $("turn").hidden = $("scores").hidden = true; }
    $("turn").hidden = $("scores").hidden = !camp;
    $("helm").hidden = !!camp || !you.planning || you.film;
    const r = w.content.world.main;
    let storms = false, mines = 0;
    for (let i = 0; i < SIZE; i++) {
      if (!mode?.suns && isStorm(w.board.wreck[i])) storms = true;
      if (w.board.owner[i] === me && w.board.build[i] & BUILD.MINE) mines++;
    }
    const ties = clashes(s.breakthroughs).filter((list) => list.some((b) => b.by === me)), mine = (list: Breakthrough[]) => list.find((b) => b.by === me)!;
    if (this.clashTurn !== s.serial || this.clashIndex >= ties.length) { this.clashIndex = -1; this.clashTurn = s.serial; }
    const clash = ties[Math.max(0, this.clashIndex)], odds = clash && this.odds(s, clash, me);
    if (!$("helm").hidden) this.part("helm", [hintsNow(), you.fresh, storms, r.stormReward, clash && [s.serial, me, odds, this.clashIndex, ties.length]], () => [
      explain(el("button", { className: "gh-menu", onclick: this.act.overview }, drawn("galaxy")), { name: "Whole galaxy", key: "C" }),
      explain(el("button", { className: "gh-menu next", ariaLabel: "Next fleet", disabled: !you.fresh, onclick: this.act.next }, drawn("fleet"), el("b", {}, String(you.fresh)), ...padKey("Space")), { name: "Next fleet", key: "Space" }),
      ...(clash ? [this.clashButton(mine(clash), odds, color(me), ties.length, () => {
        this.clashIndex = (this.clashIndex + 1) % ties.length;
        const { from, to } = mine(ties[this.clashIndex]);
        this.act.showClash(from, to);
      })] : []),
      ...(storms ? [explain(el("button", { className: "storm-key" }, drawn("storm"), "Storm · 0", drawn("bolt")), {
        name: "Green swirl · Storm", tap: "full", text: `Storms block energy and can spread to empty stars. Send a fleet to clear one for +${r.stormReward} energy.`,
      })] : []),
    ]);
    $("skip").hidden = !you.film; this.skipKey.hidden = !padOn(); if (you.film && this.skipKey.textContent !== keyHint("Space")) this.skipKey.textContent = keyHint("Space");
    document.body.classList.toggle("fl-film", you.film);
    $("bar").hidden = !self?.alive || !playing || you.film || (!!camp && !camp.planning);
    const showHand = you.planning && !camp && you.hand.length > 0 && !you.card;
    this.hand(showHand, you, w);
    if (!self?.alive || !playing) return;
    if (me) { document.body.style.setProperty("--mine", color(me)); }
    const power = powerCache(w), open = sites(w, me, "mine", power).size;
    const active = you.planning, money = budget(w, me, power(me)), all = shopFor(w), costs = all.map((b) => costOf(w, me, b)), left = you.energy + money.net, f = you.forecast;
    this.part("bar", [hintsNow(), active, you, money, mines, open, costs, w.content.ships, r, camp?.goods, camp?.wonder, s.mode], () => {
      const goods = camp?.goods, amount = (icon: string, k: Kind) => el("div", {}, icon, el("b", {}, String(goods!.purse[k])), el("small", {}, signed(goods!.yields[k])));
      const gain = f ? f.then - f.now + f.burning.filter((i) => w.start[i] === me).length : 0, loss = f ? f.burning.filter((i) => w.start[i] === me).length : 0;
      const wallet = goods ? el("div", { className: "wallet goods" + (left < 0 ? " low" : "") }, amount("⚡", "energy"), amount("💎", "minerals"), ...(goods.science ? [amount("🧪", "science")] : []), ...(left < 0 ? [el("small", { className: "bad" }, "Fleet loss next round!")] : []))
        : el("div", { className: "wallet" + (left < 0 ? " low" : "") },
          el("div", { className: "energy" }, drawn("bolt"), el("b", {}, String(you.energy)), el("small", { className: money.net < 0 ? "bad" : "" }, signed(money.net) + "/rd")),
          ...(f ? [explain(el("div", { className: "stars" }, drawn("sun"), el("b", {}, String(f.now)), ...(gain ? [el("small", { className: gain > 0 ? "" : "bad" }, signed(gain))] : []), ...(loss || f.later.length ? [el("small", { className: loss ? "bad burn" : "later" }, drawn("flame"), loss ? signed(-loss) : String(f.later.length))] : [])), { name: "Systems held", tap: "full", text: "Green shows possible gains. Red flames mean a loss this round. Pink flames mark a later or uncertain burst." })] : []),
          ...(left < 0 ? [el("small", { className: "bad" }, "Fleet loss next round!")] : []));
      wallet.tabIndex = 0;
      explain(wallet, { ...energyHint(you.energy, money, mines, open), tap: "full" });
      wallet.append(
        el("div", { className: "flow" }, el("span", {}, `Income +${money.income}`), el("span", {}, `Upkeep −${money.upkeep}`)),
        el("div", { className: "sites" }, `Mines ${mines} · ${open} open ${open === 1 ? "site" : "sites"}`));
      const items = all.map((b, i) => {
        const strength = isShip(b) ? Number(b[4]) : 0;
        const hint = buildHint(w, me, b, mode.suns, mines, open);
        const minerals = camp && !strength, short = costs[i] - (minerals ? camp.goods.purse.minerals : you.energy);
        const blocked = !active || short > 0 || (b === "mine" && !open);
        if (short > 0) hint.warning = `Need ${short} more ${minerals ? "minerals" : "energy"}`;
        else if (b === "mine" && !open) hint.warning = "No open sites this round";
        const item = el("button", { className: `item ${b}` + (b === you.chosen ? " on" : ""), ariaDisabled: String(blocked),
          onclick: (e) => { (e.currentTarget as HTMLElement).blur(); if (!blocked) this.act.choose(b); } },
          el("em", {}, drawn(BUILD_SIGNS[b]), ...(strength > 1 ? [el("i", { className: "n" }, String(strength))] : [])), el("b", {}, hint.name), el("span", {}, ...(camp ? [`${costs[i]}${strength ? "⚡" : "💎"}`] : [drawn("bolt"), String(costs[i])])), ...(mode.suns && !camp ? [el("i", { className: "gives" }, ...(strength ? [drawn("fleet"), "+1"] : b === "mine" ? [drawn("bolt"), signed(r.mineYield - r.mineUpkeep)] : [drawn("shield"), `+${r.shieldDefence}`, drawn("flame")]))] : []));
        item.ariaLabel = hint.name + " · " + costs[i] + (minerals ? " minerals" : " energy");
        return explain(item, { ...hint, tap: blocked ? "full" : "short", name: item.ariaLabel });
      });
      if (camp?.wonder) { const x = camp.wonder; items.push(explain(el("button", { className: "item" + (x.on ? " on" : ""), disabled: !active || !x.can, onclick: (e) => { (e.currentTarget as HTMLElement).blur(); this.act.wonder(); } }, el("em", {}, sign("crown")), el("b", {}, "Wonder"), el("span", { className: "small" }, `${x.cost.energy}⚡${x.cost.minerals}💎${x.cost.science}🧪`)), { name: "Wonder", tap: "full", text: "Each part earns stars for the system owner after each chapter." })); }
      const button = (kids: (Node | string)[], className: string, disabled: boolean, go: () => void, name: string) => explain(el("button", { className, disabled, onclick: (e) => { (e.currentTarget as HTMLElement).blur(); go(); } }, ...kids), { name });
      return [wallet, el("div", { className: `items n${items.length}` }, ...items), el("div", { className: "acts" },
        button([drawn("undo"), ...padKey("Z")], "undo", !active || !you.canUndo, this.act.undo, `Undo (${keyHint("Z")})`),
        you.locked ? button([drawn("close"), el("b", {}, "Wait!"), ...padKey("E")], "end wait", !playing, this.act.end, `Change your plan (${padOn() ? keyHint("E") : "Enter"})`) : button([drawn("check"), el("b", {}, "Done"), ...padKey("E")], "end" + (active && !you.fresh && !showHand ? " on" : ""), !active || you.blank, this.act.end, `Done (${padOn() ? keyHint("E") : "Enter"})`))];
    });
  }
  /** Three cards in a fan. They step aside while you do something on the map. */
  private hand(on: boolean, you: You, w: World): void {
    const box = $("hand"); box.hidden = !on;
    box.classList.toggle("aside", on && (you.stepping || !!you.aiming)); box.classList.toggle("aiming", !!you.aiming);
    if (!on) { this.keys.hand = ""; return; }
    this.part("hand", [you.hand, you.aiming], () => [el("h3", {}, you.aiming ? "Pick a place" : "Pick a card"), ...you.hand.map((id, i) => {
      const [pic, c] = CARD_LOOKS[id], e = el("button", { tip: { name: CARDS[id].name, text: cardText(id, w.content) }, className: "fl-card" + (you.aiming === id ? " on" : ""), onclick: (x) => { (x.currentTarget as HTMLElement).blur(); if (box.classList.contains("aside") && !box.classList.contains("aiming")) this.act.cards(); else this.act.card(id); } },
        el("em", {}, pic === "skull" ? sign("skull") : drawn(pic)), el("b", {}, CARDS[id].name), el("span", {}, cardText(id, w.content)));
      e.style.setProperty("--c", c); e.style.setProperty("--k", String(i - (you.hand.length - 1) / 2)); e.style.setProperty("--i", String(i));
      return e;
    })]);
  }

  // ---------------------------------------------------------------- the film

  versus(f: Fight | null, s: FlareState, c: Content, color: (o: number) => string, me: number, order: readonly number[] = []): void {
    const box = $("versus"), title = $("duel");
    title.hidden = !f;
    if (!f) { box.classList.add("off"); return; }
    const place = f.between >= 0 ? "Head-on clash" : (f.capital ? "Capital · " : "Battle for ") + systemName(f.at);
    const breakthrough = f.sides.some((x) => x.why.some(([k]) => k === "max"));
    const rule = f.breakthrough ? "Luck decides the second tie" : breakthrough ? "Full strength breaks through" : f.holder && f.sides.length === 1 ? "Defence wins ties" : "Tied attackers turn back";
    title.className = "";
    title.replaceChildren(el("span", {}, f.capital ? sign("crown") : drawn("sun"), place), el("b", {}, rule));
    // The ships and their names share the same order, even when a crowd has to fit on stage.
    const sides = order.map((o) => {
      const p = s.players.get(s.seats[o - 1]), defends = o === f.holder;
      const why: Why = defends ? f.why.length ? f.why : [["fleet", f.guard]] : f.sides.find((x) => x.by === o)!.why;
      const role = el("small", {}, drawn(defends ? "shield" : "sword"), defends ? "Defence" : "Attack");
      const e = el("div", { className: "side" }, p ? face(color(o), (c.skins[p.skin] ?? Object.values(c.skins)[0]) as never) : "",
        el("div", { className: "pilot" }, el("b", {}, o === me ? "You" : p?.name ?? "Nobody"), role, ...(why.length > 1 || why[0]?.[0] !== "fleet" ? [sum(why, defends)] : [])),
        el("strong", {}, String(total(why))));
      e.style.setProperty("--c", color(o)); e.dataset.o = String(o); e.classList.toggle("mine", o === me); return e;
    });
    box.replaceChildren(...sides.flatMap((e, i) => (i ? [el("em", {}, "vs"), e] : [e])));
    box.hidden = false; box.className = ""; void box.offsetWidth; box.className = `in n${sides.length}`;
  }
  /** How many of your systems a burst takes, while it happens, and then a few words about it. */
  toll(n: number, text: string, others: { color: string; skin: unknown; n: number }[] = []): void {
    const box = $("toll"), key = n < 0 ? "" : `${n}|${text}|${others.map((o) => o.color + o.n)}`;
    if (this.keys.toll === key) return;
    this.keys.toll = key; box.hidden = !key || !n && !text && !others.length;
    box.replaceChildren(...(n > 0 ? [el("b", {}, drawn("sun"), signed(-n))] : []), ...(text ? [el("span", {}, text)] : []), ...(others.length ? [el("div", { className: "others" }, ...others.map((o) => { const e = el("i", {}, face(o.color, o.skin as never), el("em", {}, signed(-o.n))); e.style.setProperty("--c", o.color); return e; }))] : []));
  }
  /** Takes away everything that was said. */
  hush(): void { document.querySelector(".gh-calls")?.replaceChildren(); }
  verdict(f: Fight, draw = false): void {
    const box = $("versus"), title = $("duel"), result = title.querySelector("b")!;
    box.classList.add("slam"); title.className = "decided";
    if (draw) {
      box.classList.add("draw");
      const left = f.sides.filter((s) => s.left).length;
      result.textContent = !left ? "No survivors" : left === 1 ? "One fleet retreats" : left === 2 ? "Both turn back" : "Fleets turn back";
      return;
    }
    for (const e of box.querySelectorAll<HTMLElement>(".side")) {
      const won = Number(e.dataset.o) === f.winner;
      e.classList.add(won ? "wins" : "loses");
      if (won) {
        const name = e.querySelector("b")!.textContent, held = f.holder === f.winner, mine = e.classList.contains("mine");
        result.replaceChildren(el("span", {}, name), f.breakthrough ? (mine ? " break through!" : " breaks through!") : held ? (mine ? " hold!" : " holds!") : (mine ? " take it!" : " takes it!"));
      }
    }
  }

  // ---------------------------------------------------------------- what is where

  /** On a big screen while nobody plays. */
  idle(text: string): void { $("scores").hidden = true; $("turn").hidden = false; this.part("turn", ["idle", text], () => [el("b", {}, "Flare"), el("span", {}, text)]); }
  /** A film tells its own story. Only show current scores once the outcome is public. */
  broadcast(s: FlareState, counts: readonly number[], content: Content, color: (seat: number) => string): void {
    const mode = content.modes[s.mode], live = s.phase === "playing", last = mode?.suns ? mode.finalRound : 0;
    const title = live ? `Round ${s.round}${last ? " of " + last : ""}` : mode?.name || "Flare";
    const sub = s.phase === "results" ? s.winner : live ? mode.turnTime ? `${s.clock}s to plan` : "Choosing orders" : "Get ready";
    $("turn").hidden = $("scores").hidden = false;
    this.part("turn", ["live", title, sub], () => [el("b", {}, title), el("span", {}, sub)]);
    const rows = standings(s, counts, !!teams.count).slice(0, 3).map(p => ({ ...p, color: color(p.seat) }));
    this.part("scores", ["live", rows], () => rows.map(p => {
      const dot = el("i"); dot.style.background = p.color;
      return el("div", { className: "score" }, dot, el("span", {}, p.name), el("b", {}, String(p.score)));
    }));
  }
  private campaign(s: FlareState, w: World, camp: Campaigning, you: You, color: (o: number) => string): void {
    const together = !!w.content.modes[s.mode]?.together, me = you.owner, { title, sub, small } = camp.head, waiting = [...s.seats].map((id) => s.players.get(id)).filter((p) => p?.alive && !p.locked).map((p) => p!.name);
    const plan = s.phase === "results" ? s.winner : s.phase === "countdown" ? String(Math.max(1, Math.ceil(s.timer))) : you.planning ? "Plan your round" : !waiting.length ? "Here we go" : `Waiting for ${waiting.length > 2 ? `${waiting.length} others` : waiting.join(" and ")}`;
    const text = s.phase === "playing" ? title || plan : plan, clock = s.phase === "playing" && camp.planning ? `${s.clock}s` : "", flare = !s.flareIn ? "" : s.flareIn === 1 ? `Flare after this round: ${DIRS[s.flareDir]}` : `Flare in ${s.flareIn} rounds: ${DIRS[s.flareDir]}`, soon = camp.planning && !!flare;
    this.part("turn", [text, sub, small, clock, flare, soon, s.flareIn === 1, you.planning], () => [el("b", {}, text), el("span", {}, [small, clock].filter(Boolean).join(" · ")), el("small", { className: soon && s.flareIn === 1 ? "soon" : "" }, soon ? flare : sub)]);
    $("turn").classList.toggle("mine", you.planning); $("turn").classList.toggle("hurry", camp.head.hurry);
    const rows = [...s.seats].map((id, n) => ({ id, n, p: s.players.get(id) })).filter((r) => r.p);
    this.part("scores", rows.map((r) => [r.p!.name, r.p!.alive, r.p!.locked, !together && r.n === s.turn, color(r.n + 1), camp.score(r.n), camp.note(r.n), camp.planning]), () => rows.map(({ id, n, p }) => {
      const dot = el("i"), row = el("button", { className: [p!.alive ? "" : "out", n === me - 1 ? "me" : ""].join(" "), ariaLabel: "Show " + p!.name, onclick: () => this.act.find(id) }, dot, el("span", {}, p!.name), el("span", { className: "ok" }, camp.note(n) || (p!.alive && p!.locked && camp.planning ? "✓" : "")), el("span", {}, camp.score(n)));
      dot.style.background = color(n + 1);
      return row;
    }));
  }

  /** What is in the system under the mouse. `more` is what a campaign adds. */
  tip(s: FlareState, w: World, i: number, frost: ReadonlySet<number>, more: string[] = []): void {
    const box = $("tip");
    if (box.hidden !== i < 0) box.hidden = i < 0;
    if (i < 0) return;
    const b = w.board, o = b.owner[i], power = powered(w, o), p = o ? s.players.get(s.seats[o - 1]) : undefined, land = b.land[i], free = freePlanets(b, i), suns = !!w.content.modes[s.mode]?.suns, burn = w.fire?.get(i) ?? 0, storm = isStorm(b.wreck[i]);
    const facts: [Drawn | "crown", string][] = [["bolt", o && !power.has(i) ? "0" : `+${systemYield(w, i)}`], ...(o ? [["shield", String(defence(w, i, power))] as [Drawn, string]] : []), ...(b.ship[i] ? [["fleet", String(b.ship[i])] as [Drawn, string]] : []), ...(burn ? [["flame", burn === DOUBT ? "?" : String(burn)] as [Drawn, string]] : [])];
    if (suns) {
      if (b.build[i] & BUILD.CORE) facts.unshift(["crown", ""]);
      if (storm) facts.push(["chest", `+${w.content.world.main.stormReward}`]);
      if (frost.has(i)) facts.push(["snow", ""]);
    }
    const ship = b.ship[i] ? shipHint(w, o, b.ship[i], suns) : null;
    const lines = suns ? (ship ? [ship.name + " · " + ship.stats] : []) : [p ? p.name : "Free", [b.build[i] & BUILD.CORE ? "Capital" : "", ...(Object.keys(BIT) as Improvement[]).map((k) => (b.build[i] & BIT[k] ? NAMES[k] : ""))].filter(Boolean).join(", "),
      ship ? ship.name + " · " + ship.stats : "",
      storm ? `Storm · 0 income. Send a fleet to clear it for +${w.content.world.main.stormReward} energy.` : b.wreck[i] ? "Wreck: becomes a storm after this round" : "", o && free ? `Room for ${free} more` : "", land === LAND.NEBULA ? "Easier to defend" : "",
      o && !power.has(i) ? "Cut off from its Capital" : "", o && s.flareIn && shielded(w, i, power) ? "Safe from flares" : "", ...more].filter(Boolean);
    if (w.suns?.[i]) lines.push("If this sun bursts, even a shield cannot save it.");
    for (const list of clashes(s.breakthroughs)) if (list.some((b) => b.to === i || b.from === i)) lines.push(`Next Dreadnought tie ${list[0].from < 0 ? "here" : "on the marked lane"}: ${this.odds(s, list, 0)}`);
    this.part("tip", [i, lines, facts], () => [...(suns ? [] : [el("b", {}, systemName(i)), el("small", {}, LAND_NAMES[land])]), el("div", { className: "facts" }, ...facts.map(([k, v]) => el("span", { className: k }, k === "crown" ? sign("crown") : drawn(k), v))), ...lines.map((l) => el("div", {}, l))]);
    if (p) box.style.setProperty("--c", colorOf(p as never)); else box.style.removeProperty("--c");
  }

  event(f: Fx, s: FlareState): void {
    const name = (id: string) => s.players.get(id)?.name ?? "Somebody";
    if (f.k === "clash") return this.clash(systemName(f.at));
    this.say(f.k === "fall" ? `${name(f.by)} captured the Capital of ${name(f.id)}${f.out ? ", which is now gone" : ""}` : f.k === "broke" ? `${name(f.id)} ran out of energy and lost all fleets` : f.k === "flare" ? "The black hole flares!" : f.k === "end" ? "The black hole swallows the galaxy" : f.k === "reign" ? `${name(s.seats[f.by - 1])} rules the galaxy!` : "");
  }
  /** Many fleets can meet in one round, and that is one line. */
  private clash(at: string): void {
    const last = $("feed").lastElementChild as HTMLElement | null, names = last?.dataset.clash ? [...last.dataset.clash.split(","), at] : [at];
    if (names.length < 2) this.say(`Clash at ${at}`);
    const line = $("feed").lastElementChild as HTMLElement, more = names.length - 3;
    line.dataset.clash = names.join();
    line.textContent = (`Clash at ${names.length < 2 ? at : more > 0 ? `${names.slice(0, 3).join(", ")} and ${more} more` : `${names.slice(0, -1).join(", ")} and ${at}`}`);
  }
  say(text: string): void {
    if (!text) return;
    const line = el("div", {}, text);
    $("feed").append(line);
    while ($("feed").children.length > 5) $("feed").firstChild!.remove();
    setTimeout(() => line.remove(), 5000);
  }
}
export type { Luck };
