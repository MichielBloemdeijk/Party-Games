import { MAX_PLAYERS, TEAM_NAMES } from "../shared/config.ts";
import { compare } from "../shared/fair.ts";
import { SHIP } from "../shared/ship.ts";
import type { Store } from "../shared/store.ts";
import type { MatchContent, MatchMode, MatchPlayer, MatchState, Profile } from "../shared/match.ts";
import { words } from "./admin.ts";
import { WHEN } from "./lessons.ts";
import { Records, openPane } from "./records.ts";
import { TEAM_COLORS, colorOf, skinOf } from "./character.ts";
import { go, home, pilot, world } from "./curtain.ts";
import { GAMES, joinNow, roundImage, stillOf } from "./games.ts";
import { accelerationHint, graphicsSettings } from "./hint.ts";
import { padSettings } from "./pad-settings.ts";
import { invite, invited, uninvite } from "./invite.ts";
import { CHECK, CROWN, choice, crewBar, down } from "./lobby.ts";
import { Lounge, type Someone } from "./lounge.ts";
import { sign, type Sign } from "./game-signs.ts";
import { menuSounds, tune, wake } from "./menu-sounds.ts";
import { face } from "./portraits.ts";
import { fullScreen, type Option } from "./options.ts";
import { DICE, Picker, type Choice, type Step } from "./picker.ts";
import { saved, save, type Lounge as Said } from "./session.ts";
import { matchTabs } from "./matches.ts";
import { Choices, leaveWith, seenAs, wish, wishFor, type Family, type Now } from "./choose.ts";
import { soundSettings } from "./sound-settings.ts";
import { steer } from "./steer.ts";
import { nextOf, readPlan, type Planned, type Random } from "../shared/plan.ts";
import { MOST_TEAMS, SPLIT, teamsSeen } from "../shared/split.ts";
import { LEFT, Wardrobe, icon } from "./wardrobe.ts";
import { EMOTES, type Emote } from "./actor.ts";
import type { SkinDef } from "../shared/common.ts";
import { $, el, setText } from "./dom.ts";
import type { GunLook } from "./look.ts";

export interface MenuActions {
  profile(p: Profile): void;
  match(m: object): void;
  enter(): void;
  leave(): void;
  /** Takes the host role back. Only works on the PC that runs the server. */
  claim(): void;
  console(): void;
  /** What you do on the floor of the lobby, for the others to see. */
  lobby?(m: Said): void;
  onLobby?(f: (id: string, m: Said) => void): void;
  /** Goes to your ship while you wait, when it runs on this computer. */
  ship?: { there(): boolean; visit(): void };
}

type Level = { name: string };
/** The parts of the content and state that the menu shows. Every game has these. */
export type MenuContent = Omit<MatchContent, "modes" | "classes" | "weapons" | "levels" | "skins"> & {
  modes: Record<string, MatchMode & { name: string; about?: string }>; classes: Record<string, { name: string; primary?: string; secondary?: string; about?: string }>;
  weapons?: Record<string, GunLook & { name: string }>; levels: Record<string, Level>; skins: Record<string, SkinDef>;
  bots?: Record<string, object>;
};
export type MenuState = MatchState<MatchPlayer> & { joinUrl: string; openAdmin: boolean; botLevel?: string; rehearse?: string; old?: string; random?: string; plan?: string; planIndex?: number };
/** What differs between games. */
export interface MenuOptions {
  /** The name of its folder. */
  game: string;
  /** The settings of the game, to see whether matches count for the leaderboards. */
  store: Store<any>;
  /** What taking somebody out is called. */
  points: string;
  /** What classes are called. */
  classes?: string;
  /** Headings for choices that mean something else in this game. */
  pickerLabels?: Partial<Record<Step, string>>;
  /** The levels of this game say who plays together, and not where. They stand under Teams on the card of the players, by these names. */
  sides?: Record<string, string>;
  /** What a mode is in two or three words each, such as how long it takes. It is on the card of the mode, and on the ticket in the lobby. */
  facts?(mode: never): string[];
  /** Draws a mode, when a picture of the game would be the same for all of them. */
  modeMap?(mode: never): SVGSVGElement;
  map(l: never, content: never): SVGSVGElement;
  /** Anything else in the content that the level drawings depend on. */
  mapNeeds?(content: never): unknown;
  /** How many teams there are right now, for games where that can be fewer than the mode allows. */
  teams?(state: MenuState): number;
  /** How many teams have a place to start on a level. Left out: as many as there are. */
  homes?(level: never): number;
  /** Can this mode be played on this level? Left out: yes, unless one of them says that they belong together. */
  suits?(mode: never, level: never): boolean;
  /** What this match is called, when that is not the name of its mode. */
  called?(): string | undefined;
  /** About how many minutes a match takes. Left out: what the time limit and the rounds say. */
  minutes?(mode: never, id: string): number | undefined;
  /** Settings that are only for you: options.ts. */
  personal?: Option[];
  /** Settings that count for everybody, behind the gear. Whoever may not change them can read them there. */
  shared?: Option[];
  /** How the classes look and work here. Left out: a list with their names. */
  kit?: Kit;
  /** Another way to play this game, as a button under the card of what you play. */
  other?: { label: string; sign: Sign; act(): void; shown(): boolean };
  /** What people choose about who they play with, on the card with the teams. */
  beside?: HTMLElement;
  /** Goes on with the long match that somebody stopped. The state says in `old` where that was. */
  resume?: { name: string; act(): void };
  /** The address of the game for a big screen that everybody can see, without buttons. */
  watch?(): string;
  /** Opens the explanation of the game. */
  help?(): void;
  /** Where the way out goes, when that is not the main menu. */
  back?: { label: string; act(): void };
}

export interface Kit {
  /** Opens a screen of the game itself, in place of the list. */
  open?(): void;
  /** Which one somebody has, when they never chose. */
  now?(self: MatchPlayer): string;
  picture?(id: string, self: MatchPlayer): HTMLElement;
  /** What it is good at, below its name. */
  about?(id: string): Node[];
}

function describeMode(m: MatchMode, points: string): string {
  // Games with rules of their own explain them in their settings.
  const about = (m as { about?: string }).about;
  if (about) return about;
  const who = m.teams >= 2 ? "team" : "player";
  const goal = m.winBy === "none" ? "Free play without a winner."
    : m.winBy === "kos" ? `First ${who} to ${m.koTarget} ${points} wins.`
    : `The last ${who} standing takes the round. First to ${m.winsNeeded} ${m.winsNeeded === 1 ? "win" : "wins"}.`;
  return [goal, (m as { oneHit?: boolean }).oneHit ? "One hit takes you out." : "", m.respawn ? "You respawn." : "", m.timeLimit ? `${Math.round(m.timeLimit / 60 * 10) / 10} minutes.` : ""].filter(Boolean).join(" ");
}
/** Between a match that is over at once and one that goes to the last round. */
const minutesOf = (m: MatchMode): number => (m.timeLimit / 60) * (3 * m.winsNeeded - 1) / 2;
const botName = (c: MenuContent, id: string) => (c.bots?.[id] as { name?: string } | undefined)?.name ?? id;
function describeClass(c: { primary?: string; secondary?: string; about?: string }, content: MenuContent): string {
  if (c.about) return c.about;
  return [content.weapons?.[c.primary ?? ""]?.name, content.weapons?.[c.secondary ?? ""]?.name].filter(Boolean).join(" + ");
}

const longs = (f: Family): [string, string][] => f.ids.map((id) => [id, f.long![id]]);
/** Who can play it, for on its card. */
const sided = (all: number[]): string => { const last = all.at(-1)!; return last === SPLIT.solo ? "No teams" : all[0] === SPLIT.solo ? "Teams or not" : all.length > 1 ? `${all[0]} to ${last} teams` : `${last} teams`; };

type Page = "" | "settings" | "players" | "match" | "dress" | "host" | "me" | "kit";
const EMOTE_ICONS: Record<Emote, string> = {
  wave: '<path d="M7.500 11V5a1.600 1.600 0 0 1 3.200 0V3.600a1.600 1.600 0 0 1 3.200 0V5a1.600 1.600 0 0 1 3.200 0v2.500a1.500 1.500 0 0 1 3 0V15c0 5-3 8-7 8-3.500 0-5.200-1.500-7-4.500L3 13.800c-.900-1.700 1.300-3 2.500-1.500z"/>',
  dance: '<path d="M9 3.500 21 1v14.500a3.700 3.700 0 1 1-3-3.600V7L12 8.300v10.200a3.700 3.700 0 1 1-3-3.600z"/>',
  jump: '<path d="M12 1l9 9.500h-5.500V16h-7v-5.500H3zM5 19h14a2 2 0 0 1 0 4H5a2 2 0 0 1 0-4z"/>',
  spin: '<path d="M12 2a10 10 0 0 1 9 5.600L23.500 6 23 14.500 15.500 11l2.600-1.600A6.800 6.800 0 0 0 5.300 11L2 10.500A10 10 0 0 1 12 2zM1 9.700l7.400 3.500-2.500 1.500a6.800 6.800 0 0 0 12.700-1.400l3.300.600A10 10 0 0 1 3 16.600L.700 18z"/>',
  cheer: '<path d="M12 1l2.800 7 7.500-1.800-4.800 6 4.600 6.200-7.400-1.500L12 23.500l-2.700-6.600-7.400 1.500L6.500 12.200l-4.800-6L9.200 8z"/>',
};
const GEAR = '<path fill-rule="evenodd" d="M10 1h4l.700 3 2.100.900L19.500 3.300l2.700 2.700-1.600 2.700.900 2.100 3 .700v4l-3 .700-.900 2.100 1.600 2.700-2.700 2.700-2.700-1.600-2.100.900L14 23.500h-4l-.700-3-2.100-.900-2.700 1.600-2.700-2.700 1.600-2.700-.900-2.100L0 14v-4l3-.700.900-2.100L2.300 4.500 5 1.800l2.700 1.600L9.300 4zM12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z"/>';
const badge = (d: string, className: string) => { const s = icon(d); s.setAttribute("class", className); return s; };
/** These have music of their own in the lobby. */
const OWN_MUSIC = ["war"];

/**
 * The lobby before a match, and the pause menu during one. The lobby is a floor on the planet of the title where everybody
 * walks around; what lies over it is as little as possible. Each part is only rebuilt when something it shows has changed.
 */
export class Menu {
  visible = false;
  private shown = false;
  private page: Page = "";
  private root = $("menu");
  private parts: Record<string, { box: HTMLElement; key: string }> = {};
  private act: MenuActions;
  private joining = joinNow;
  private seat = 0;
  private built = false;
  private opts: MenuOptions;
  private wardrobe: Wardrobe;
  private picker: Picker;
  private title: HTMLElement;
  private sure = "";
  private lounge: Lounge | null = null;
  private tags = new Map<string, HTMLElement>();
  private floating = false;
  private phase = "";
  private kind = "";
  private records: Records;
  private screen = fullScreen();
  /** The built-in settings, and what the last look at the settings of now said. */
  private normal: object;
  private counting: { content?: object; mode?: string; note: string } = { note: "" };

  /** The pause menu, opened with Escape during a match. */
  get open(): boolean { return this.shown; }
  set open(on: boolean) {
    if (on === this.shown) return;
    this.shown = on; menuSounds[on ? "press" : "back"](); this.turn("");
    // A browser remembers how far a hidden list was scrolled, and then "Resume" is out of sight the next time.
    if (!on) this.parts.pause.box.scrollTop = 0;
  }

  constructor(name: string, act: MenuActions, opts: MenuOptions) {
    this.act = act;
    this.opts = opts;
    this.records = new Records(opts.game);
    this.normal = opts.store.defaultContent();
    world(GAMES[opts.game].image);
    this.wardrobe = new Wardrobe((p) => act.profile(p), () => { menuSounds.ready(); this.turn(""); });
    this.picker = new Picker({ mode: (id) => act.match(this.choices!.family(id, this.at, wish())), level: (id) => act.match(this.choices!.level(id, this.at)), random: () => act.match({ random: true }), long: (id) => act.match(this.choices!.length(id, this.at)), travel: (id, mode) => this.travel(id, mode), done: () => { if (this.page === "match") this.turn(""); } }, opts.pickerLabels);
    this.parts.matches = { box: this.picker.plan, key: "" };
    void name;
    const part = (id: string, tag: "div" | "nav" | "footer" = "div") => (this.parts[id] = { box: el(tag, { className: `part ${id}` }), key: "" }).box;
    const out = opts.back ?? { label: "Main menu", act: home };
    const back = () => { menuSounds.back(); if (this.page) this.turn(""); else out.act(); };
    this.root.append(
      el("header", {}, el("button", { className: "back candy round", ariaLabel: "Back", tip: out.label, onclick: back }, icon(LEFT)), (this.title = el("h1")), part("last"), part("join"), this.records.root, part("desk")),
      el("div", { className: "what" }, part("now"), part("other")),
      el("section", { className: "mid" }, part("unfair"), part("players")),
      part("side"),
      el("section", { className: "you plate2" }, part("tabs"), part("classes"), ...(opts.personal?.length ? [el("div", { className: "options" }, ...opts.personal.map((o) => o.root))] : []), soundSettings(), ...padSettings(), graphicsSettings(), el("div", { className: "options" }, ...this.screen.map((o) => o.root)), ...accelerationHint()),
      el("section", { className: "match plate2" }, this.picker.root),
      el("section", { className: "host plate2" }, part("tabs2"), ...(opts.shared?.length ? [el("div", { className: "options" }, ...opts.shared.map((o) => o.root))] : []), part("rules")),
      part("pause", "nav"),
      el("section", { className: "me-box plate2" }, part("mine")),
      el("footer", { className: "go" }, part("own"), part("crew"), part("start")),
      el("div", { className: "dress" }, this.wardrobe.root),
    );
    act.onLobby?.((id, m) => {
      if (m.go && GAMES[m.go]) { menuSounds.launch(); this.pack(m.go); setTimeout(() => go(GAMES[m.go!].href, GAMES[m.go!].name, GAMES[m.go!].image), 500); return; }
      this.lounge?.heard(id, m);
    });
    for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => wake());
    // A press on the floor closes what lies over it.
    addEventListener("pointerdown", (e) => { if (this.visible && this.kind === "lobby" && ["me", "settings", "host", "kit"].includes(this.page) && (e.target as Element).matches?.(".lounge")) { menuSounds.back(); this.turn(""); } });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && this.visible && (this.page || invited())) { e.stopImmediatePropagation(); if (uninvite()) menuSounds.back(); else back(); } }, true);
    const over = () => (this.page === "dress" ? ".dress" : this.page === "match" ? ".match" : this.page === "host" ? "section.host" : this.page === "settings" || this.page === "kit" ? ".you" : this.page === "me" ? ".me-box" : "");
    const rules = openPane;
    /** A window of the game itself over the menu, like the tournament of Party. The last one is on top. */
    const modal = () => (this.visible ? [...document.querySelectorAll<HTMLDialogElement>("dialog:modal")].filter((d) => !d.querySelector(".pane")).at(-1) : null) ?? null;
    steer({
      // The rules stay open over the game after the menu has closed.
      root: () => (!document.getElementById("admin")?.hidden ? null : !this.visible ? rules() : modal() ?? invited() ?? rules() ?? (over() && this.kind !== "pause" ? this.root.querySelector<HTMLElement>(over()) : this.root)),
      pad: () => document.querySelector<HTMLElement>("#admin:not([hidden])"),
      first: () => (modal() ? modal()!.querySelector<HTMLElement>("[aria-pressed=true]:not(:disabled)") ?? modal()!.querySelector<HTMLElement>("button:not(:disabled)") : rules() ? rules()!.querySelector<HTMLElement>("[autofocus]") ?? rules()!.querySelector<HTMLElement>(".next:not([hidden]), .close") : this.page === "dress" ? this.wardrobe.root.querySelector<HTMLElement>(".look.on") ?? this.wardrobe.root.querySelector<HTMLElement>(".look") : this.page === "match" ? this.picker.first : this.root.querySelector<HTMLElement>(over() ? `${over()} .on, ${over()} button` : ".big")),
      back: () => { const m = modal(); if (m) { if (m.dispatchEvent(new Event("cancel", { cancelable: true }))) m.close(); } else if (uninvite()) menuSounds.back(); else if (rules()) rules()!.querySelector<HTMLElement>(".close")?.click(); else if (this.page) back(); else if (this.kind === "pause") this.open = false; },
    });
  }

  /** Says so when the settings are too far from normal for the leaderboards. */
  private unfair(content: object, mode: string): string {
    if (this.counting.content !== content || this.counting.mode !== mode) {
      const { odd } = compare(this.opts.store, this.normal, content, mode), [o] = odd, value = (v: unknown) => (v === true ? "on" : v === false ? "off" : String(v));
      const name = (content as Record<string, Record<string, { name?: string }>>)[o?.group]?.[o?.id]?.name;
      this.counting = { content, mode, note: o ? `Does not count for the leaderboards: ${words(o.key).toLowerCase()}${name ? ` of ${name}` : ""} is ${value(o.value)}, normal is ${value(o.normal)}${odd.length > 1 ? `, and ${odd.length - 1} more` : ""}.` : "" };
    }
    return this.counting.note;
  }

  /** Another page over the lobby or in the pause menu. */
  private turn(page: Page, came = false, step?: Step): void { if (page === this.page) page = ""; const from = this.page; this.page = page; this.sure = ""; this.root.dataset.page = page; this.lounge?.dress(page === "dress"); if (page === "match") this.picker.open(came, step); if (page && document.body.classList.contains("steered")) setTimeout(() => (page === "match" ? this.picker.first : [...this.root.querySelectorAll<HTMLElement>(page === "host" ? "section.host button" : page === "settings" ? ".you button" : page === "me" ? ".me-box button" : ".look.on")].find((e) => e.checkVisibility()))?.focus());
    // Back to the button of that page in the pause menu.
    else if (from && this.kind === "pause" && this.open && document.body.classList.contains("steered")) setTimeout(() => { if (!this.page) this.root.querySelector<HTMLElement>(`.pause [data-to="${from}"]`)?.focus(); });
  }

  private part(id: string, key: unknown, build: () => (Node | string)[]): void {
    const p = this.parts[id], k = JSON.stringify(key);
    if (p.key === k) return;
    p.key = k;
    // Whoever goes through the menu with keys stays on the same button.
    const now = document.activeElement as HTMLElement | null, at = now && p.box.contains(now) ? [...p.box.querySelectorAll("button")].indexOf(now as HTMLButtonElement) : -1;
    p.box.replaceChildren(...build());
    if (at >= 0) p.box.querySelectorAll<HTMLElement>("button")[at]?.focus({ preventScroll: true });
  }
  /** Short or long, on the card itself. */
  private length(f: Family, mode: string, may: boolean): HTMLElement {
    const all = longs(f); if (!may) return el("span", { className: "fact" }, f.long![mode]);
    const list = el("select", { className: "fact", ariaLabel: "How long", onchange: () => { menuSounds.press(); this.act.match(this.choices!.length(list.value, this.at)); } }, ...all.map(([id, n]) => el("option", { value: id, selected: id === mode }, n))); return list;
  }
  /** A button for something that ends the match. It asks once whether you are sure. */
  private twice(label: string, act: () => void, small = false): HTMLButtonElement {
    return el("button", { className: "candy" + (small ? " small" : "") + (this.sure === label ? " sure" : ""), onclick: () => {
      menuSounds.press();
      if (this.sure === label) { this.sure = ""; this.open = false; act(); return; }
      this.sure = label;
      setTimeout(() => { if (this.sure === label) this.sure = ""; }, 4000);
    } }, this.sure === label ? "Sure? Press again" : label);
  }
  /** Everybody goes to another game, the host first. */
  /** On the way to another game. The lobby of this one goes on for a moment, and has nothing to say about that. */ private leaving = false;
  /** The teams come along. */
  private mine = { split: 0, team: 0 }; /** What there is to choose, and what is chosen. */ private choices?: Choices; private at: Now = { mode: "", level: "", split: 0, random: "" }; private mended = ""; /** Whoever may not choose can look at another match of the plan. */ private peek = { turn: -1, of: "" };
  private pack(game: string): void { leaveWith(game, this.mine); }
  private travel(id: string, mode = ""): void {
    this.pack(id);
    menuSounds.launch(); this.leaving = true; const g = GAMES[id], image = mode ? roundImage(`${id}/${mode}`) : g.image, name = g.rounds?.[mode]?.name ?? g.name;
    // Whoever chose only the game goes on choosing there.
    if (!mode) try { sessionStorage.setItem("pick", id); } catch { /* private browsing */ }
    this.act.lobby?.({ go: id }); setTimeout(() => go(mode ? `${g.href}${g.href.includes("?") ? "&" : "?"}play=${mode}` : g.href, name, image), 120);
  }

  /** The title says where you are. In the lobby that is the game too, and whoever may choose another one presses its name. */
  private headed = "";
  private head(text: string, game: string, may: boolean): void {
    const key = JSON.stringify([text, game, may]); if (key === this.headed) return; this.headed = key;
    this.title.classList.toggle("long", !text && game.length > 8);
    this.title.replaceChildren(...(text ? [text] : [el("span", {}, "Lobby - "), may ? el("button", { className: "gname", ariaLabel: `${game}. Play something else`, tip: "See all games", onclick: () => { menuSounds.press(); this.turn("match", false, "game"); } }, game, down()) : el("span", { className: "gname" }, game)]));
  }
  /** The floor moves on, also when the game has nothing new to tell. */
  private frame = (): void => {
    requestAnimationFrame(this.frame);
    const l = this.lounge!; if (!l.shown && !l.leaving) { l.sleep(); return; } if (document.hidden || document.body.classList.contains("aboard-ship")) return;
    l.draw();
    if (!l.shown || !this.floating) return;
    // The names float over the heads, and make room for each other.
    // They stay between the two cards, or below them on a phone that is held upright.
    const [a, b] = [this.parts.now.box, this.parts.side.box].map((e) => e.getBoundingClientRect()), wide = b.width > 0 && a.right < b.left, left = wide ? a.right : 0, right = wide ? b.left : innerWidth, top = wide ? 124 : Math.max(124, b.bottom + 38);
    const placed: { x: number; y: number; w: number }[] = [], all = [...this.tags].map(([id, e]) => ({ e, at: l.above(id) })).sort((a, b) => (a.at?.far ?? 9) - (b.at?.far ?? 9));
    for (const { e, at } of all) {
      if (!at || at.y < top || at.x < left || at.x > right || (!wide && this.tags.size > 6) || !l.loud(e.dataset.id!)) { e.style.visibility = "hidden"; continue; }
      const w = e.offsetWidth, x = Math.max(left + w / 2 + 6, Math.min(right - w / 2 - 6, at.x)); let y = at.y - 6;
      for (const p of placed) if (Math.abs(p.x - x) < (p.w + w) / 2 + 2 && Math.abs(p.y - y) < 31) y = p.y - 32;
      y = Math.max(y, top);
      placed.push({ x, y, w }); e.style.visibility = ""; e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  };

  /** Makes the lobby, as soon as somebody gets to see it. Who joins a match that is going on never pays for it. */
  private build(): void {
    this.built = true;
    // One round inside the page of another game: that page has the lobby.
    if (!document.body.classList.contains("round")) {
      try { this.lounge = new Lounge(); this.lounge.onStay = () => this.root.classList.remove("going"); this.lounge.onTouch = (t) => this.wardrobe.touched(t); this.wardrobe.onTab = (tab, coat) => this.lounge?.choose(tab, coat); } catch (e) { console.warn("No lobby in 3D", e); }
      if (this.lounge) { document.body.append(this.lounge.canvas); this.lounge.say = (m) => this.act.lobby?.(m); this.frame(); }
    }
    document.body.classList.toggle("flat", !this.lounge);
  }

  update(state: MenuState, content: MenuContent, me: string): void {
    const self = state.players.get(me)!, lobby = state.phase === "lobby";
    if (this.joining) {
      this.joining = false;
      history.replaceState(history.state, "", location.pathname + location.search);
      if (!self.inGame && (state.phase === "playing" || state.phase === "countdown")) { this.act.enter(); this.seat = performance.now() + 8000; }
    }
    if (lobby && this.shown) { this.shown = false; this.turn(""); }
    if (lobby || self.inGame) this.seat = 0;
    // Your seat is on its way: no lobby in between. If it does not come, there is the lobby after all.
    const pause = !lobby && (self.inGame || performance.now() < this.seat), show = !pause || this.open;
    if (show !== this.visible) {
      this.visible = show;
      this.root.hidden = !show;
      document.body.classList.toggle("in-menu", show);
      // Games in the first person hold on to the mouse.
      if (show && document.pointerLockElement) document.exitPointerLock();
      if (!show) { document.body.classList.remove("in-lobby"); this.turn(""); (document.activeElement as HTMLElement | null)?.blur?.(); }
    }
    const place = show && !pause;
    if (place && !this.built) this.build();
    if (this.lounge && this.lounge.shown !== place) {
      if (!place && this.phase === "lobby" && !this.root.classList.contains("going")) menuSounds.launch(); this.root.classList.remove("going");
      this.lounge.show(place);
      if (!OWN_MUSIC.includes(GAMES[this.opts.game].table ? "war" : this.opts.game)) { if (place) tune.play(0.8); else tune.stop(); }
    }
    this.phase = state.phase;
    if (!show) return;
    const kind = pause ? "pause" : "lobby";
    if (this.kind !== kind) { this.kind = this.root.className = kind; this.page = "dress"; this.turn(""); this.floating = false;
      if (pause) this.parts.unfair.box.before(this.records.root); else this.parts.desk.box.before(this.records.root);
    }
    document.body.classList.toggle("in-lobby", !pause);

    const act = this.act, draw = this.opts.map as (l: Level, c: MenuContent) => SVGSVGElement, levelMap = (l: Level) => draw(l, content), points = this.opts.points, mode = content.modes[state.mode], level = content.levels[state.level];
    const teamCount = this.opts.teams?.(state) ?? teamsSeen(mode, state);
    // ---- what there is to choose
    if (!this.choices?.same(content.modes, content.levels)) { const { homes, suits } = this.opts; this.choices = new Choices(this.opts.game, content.modes, content.levels, { homes: homes && ((l) => homes(content.levels[l] as never)), suits: suits && ((m, l) => suits(content.modes[m] as never, content.levels[l] as never)) }); }
    const choices = this.choices, at: Now = (this.at = { mode: state.mode, level: state.level, split: state.split, random: (state.random ?? "") as Random }), family = choices.of(state.mode); this.mine = { split: state.split, team: teamCount ? self.team : 0 };
    const ids = new Map([...state.players].map(([id, p]) => [p, id])), players = [...ids.keys()], people = players.filter((p) => !p.bot), canEdit = self.host || state.openAdmin, host = people.find((p) => p.host);
    const many = Object.keys(content.classes).length > 1;
    const press = (f: () => void) => () => { menuSounds.press(); f(); };
    // The teams of the game before this one may not go with the mode here. Then the mode moves along, or the teams wait for the next game.
    if (lobby && self.host && !choices.right(at)) { const key = JSON.stringify(at); if (key !== this.mended) { this.mended = key; act.match(choices.mend(at)); } }
    const name = GAMES[this.opts.game].name, travel = lobby && !this.opts.back;
    this.head(this.page === "match" ? "What do we play?" : pause && this.page === "host" ? "Bots and rules" : this.page === "settings" && pause ? "Settings" : pause && this.page === "players" ? "Players" : pause ? "Paused" : "", name, travel);

    // ---- you
    if (this.page === "dress") this.wardrobe.show(self, content.skins, skinOf(content, self), people.filter((p) => p !== self).map((p) => ({ color: p.color, skin: skinOf(content, p), name: p.name })));
    const kit = this.opts.kit, cls = kit?.now?.(self) ?? self.cls, looks = kit?.picture && [colorOf(self), self.skin, content.skins[self.skin]];
    this.part("classes", [cls, content.classes, looks, Object.values(content.weapons ?? {}).map((w) => w.name)], () => (!many || kit?.open ? [] : [
      el("div", { className: "kinds" + (kit?.picture ? " pictures" : "") }, ...Object.entries(content.classes).map(([id, c], i) => el("button", { className: "kind" + (id === cls ? " on" : ""), tip: { name: c.name, text: describeClass(c, content) }, onclick: () => { menuSounds.wear(i); act.profile({ cls: id }); } }, ...(kit?.picture ? [kit.picture(id, self)] : []), el("b", {}, c.name), el("span", {}, describeClass(c, content)), ...(kit?.about?.(id) ?? []))))]));
    if (this.page === "settings") for (const o of [...(this.opts.personal ?? []), ...this.screen]) o.update(true);
    if (this.page === "host") for (const o of this.opts.shared ?? []) o.update(canEdit);

    // ---- everybody
    this.part("join", [state.joinUrl], () => (state.joinUrl ? [invite(state.joinUrl + GAMES[this.opts.game].path)] : []));
    this.part("last", [lobby, state.winner], () => (lobby && state.winner ? [badge(CROWN, "crown"), `${state.winner}`] : []));
    const order = [...players].sort((a, b) => Number(a.bot) - Number(b.bot));
    if (!pause && this.lounge) this.lounge.sync(order.map((p): Someone => ({ id: ids.get(p)!, name: p.name, host: p.host, color: colorOf(p), skin: skinOf(content, p), team: p.team, bot: p.bot, me: p === self, ready: lobby && p.ready && !p.host && !p.bot })), teamCount);
    this.floating = !pause && !!this.lounge && innerHeight > 520;
    this.root.classList.toggle("floating", this.floating); this.root.classList.toggle("set", !pause && !!this.lounge?.allReady);
    const unfair = !mode || mode.winBy === "none" ? "" : this.unfair(content, state.mode);
    this.part("unfair", unfair, () => (unfair ? [unfair] : []));
    const seated = (p: MatchPlayer) => lobby && p.ready && !p.host && !p.bot;
    this.part("players", [pause, teamCount, self.team, players.map((p) => [ids.get(p), p.name, p.color, p.team, p.ready, p.host, p.inGame, p.bot])], () => {
      this.tags.clear();
      // On the floor a name is over the head for a moment, when somebody comes in or does something.
      if (!pause) return order.map((p) => {
        const e = el("div", { className: "tag" + (p === self ? " me" : "") + (seated(p) ? " set" : "") }, el("i"), ...(p.host ? [badge(CROWN, "crown")] : []), el("b", {}, p.name), ...(seated(p) ? [badge(CHECK, "check")] : []));
        e.dataset.id = ids.get(p)!; e.style.setProperty("--c", colorOf(p)); e.style.visibility = "hidden"; this.tags.set(ids.get(p)!, e); return e;
      });
      const row = (p: MatchPlayer) => { const e = el("div", { className: "who" + (p.bot ? " bot" : "") + (p === self ? " me" : "") }, el("i"), ...(p.host ? [badge(CROWN, "crown")] : []), el("b", {}, p.name), el("span", {}, p.bot ? "bot" : (p.host ? "host, " : "") + (p.inGame ? "playing" : "not in yet"))); e.style.setProperty("--c", colorOf(p)); return e; };
      if (!teamCount) return [el("div", { className: "list" }, ...order.map(row))];
      return [el("div", { className: "teams" }, ...Array.from({ length: teamCount }, (_, i) => { const box = el("div", { className: "team" }, el("h3", {}, TEAM_NAMES[i + 1]), el("div", { className: "list" }, ...order.filter((p) => p.team === i + 1).map(row))); box.style.setProperty("--c", TEAM_COLORS[i + 1]); return box; }))];
    });

    // ---- what only the host or the owner of the computer needs
    const fresh = !saved(`${this.opts.game}-help`);
    const gear = canEdit || !!this.opts.shared?.length;
    const set = this.page === "settings" || this.page === "host";
    this.part("desk", [pause, lobby, self.host, self.owner, gear, this.sure, !!this.opts.help, fresh, ["settings", "host"].includes(this.page)], () => (pause ? [] : [
      ...(self.owner && !self.host ? [el("button", { className: "candy small", onclick: press(() => act.claim()) }, "Take back host")] : []),
      ...(this.opts.help ? [el("button", { className: "candy round ask" + (fresh ? " fresh" : ""), ariaLabel: "How to play", tip: { name: "How to play", text: GAMES[this.opts.game].about }, onclick: press(() => { save(`${this.opts.game}-help`, "seen"); this.opts.help!(); }) }, "?", ...(fresh ? [el("span", {}, "New? Look here")] : []))] : []),
      el("button", { className: "candy round cog" + (set ? " on" : ""), ariaLabel: "Settings", ...(set ? {} : { tip: { name: "Settings", text: gear ? "Your sound, picture and controls, and the rules of this game." : "Your sound, picture and controls." } }), onclick: press(() => this.turn(set ? "" : "settings")) }, icon(GEAR))]));
    // Two tabs of one window: what is only for you, and what counts for everybody.
    for (const id of ["tabs", "tabs2"]) this.part(id, [pause, gear, this.page], () => (pause || !gear || this.page === "kit" ? [] : [el("nav", { className: "which pad-tabs" }, ...([["My settings", "settings"], ["Game rules", "host"]] as const).map(([label, page]) => el("button", { className: "candy small" + (this.page === page ? " on" : ""), ariaPressed: String(this.page === page), onclick: press(() => { if (this.page !== page) this.turn(page); }) }, label)))]));

    // ---- pause
    this.part("pause", [pause, self.host, self.owner, canEdit, this.sure, this.page], () => {
      if (!pause) return [];
      const to = (label: string, page: Page) => { const b = el("button", { className: "candy" + (this.page === page ? " on" : ""), onclick: press(() => this.turn(page)) }, label); b.dataset.to = page; return b; };
      return [el("button", { className: "candy gold big", onclick: () => { this.open = false; } }, "Resume"),
        ...(this.opts.help ? [el("button", { className: "candy", onclick: press(() => { this.open = false; this.opts.help!(); }) }, "How to play")] : []),
        to("Settings", "settings"),
        to("Players", "players"), ...(canEdit ? [to("What we play", "match"), to("Bots and rules", "host")] : []), ...(self.owner && !self.host ? [el("button", { className: "candy", onclick: press(() => act.claim()) }, "Take back host")] : []),
        el("hr"),
        el("button", { className: "candy", onclick: press(() => { this.open = false; act.leave(); }) }, "Sit out"),
        ...(self.host ? [this.twice("Start over", () => act.match({ restart: true })), this.twice("End match for everyone", () => act.match({ lobby: true }))] : []),
        el("button", { className: "candy", onclick: () => { menuSounds.back(); (this.opts.back?.act ?? home)(); } }, this.opts.back?.label ?? "Main menu")];
    });

    // ---- the big button, and what you can do while you wait
    const guests = people.filter((p) => !p.host), ready = guests.filter((p) => p.ready).length;
    const big = (label: string, onclick: () => void, on = false) => el("button", { className: "candy big" + (on ? " on" : " gold"), onclick: press(onclick) }, label), away = this.act.ship?.there();
    this.part("own", [pause, colorOf(self), content.skins[self.skin] ?? skinOf(content, self), many && content.classes[cls]?.name, looks, this.page === "me", this.page === "kit"], () => {
      if (pause) return [];
      const suit = skinOf(content, self), color = colorOf(self); pilot(color, suit);
      return [el("button", { className: "self" + (this.page === "me" ? " on" : ""), ariaLabel: "You", ariaExpanded: String(this.page === "me"), tip: { name: "You", text: "How you look, your ship, and something to do while you wait." }, onclick: press(() => this.turn("me")) }, face(color, suit), el("b", {}, "You")),
        ...(!many ? [] : [el("button", { className: "self gear" + (this.page === "kit" ? " on" : ""), tip: this.opts.classes ?? "Change class", onclick: press(() => { if (kit?.open) kit.open(); else this.turn("kit"); }) }, kit?.picture ? kit.picture(cls, self) : icon(EMOTE_ICONS.cheer), el("b", {}, content.classes[cls]?.name ?? "Class"))])];
    });
    this.part("mine", [pause, !!this.lounge, away], () => (pause ? [] : [
      ...(this.lounge ? [el("div", { className: "emotes" }, ...EMOTES.map((e, i) => el("button", { className: "emote", ariaLabel: e, tip: { name: e[0].toUpperCase() + e.slice(1), key: String(i + 1) }, onclick: () => this.lounge!.emote(e) }, icon(EMOTE_ICONS[e]))))] : []),
      el("button", { className: "candy", ariaLabel: "Change character", onclick: press(() => this.turn("dress")) }, "My look"),
      ...(away ? [el("button", { className: "candy aboard", tip: { name: "My ship", text: "Go aboard while you wait. You are back when the match starts." }, onclick: press(() => { this.turn(""); this.act.ship!.visit(); }) }, "My ship")] : [])]));
    const several = readPlan(state.plan ?? ""), going = several.some((r) => r.won) && several.some((r) => !r.won), start = !several.length ? "Start match" : going ? `Start match ${nextOf(several) + 1}` : `Start all ${several.length}`;
    this.part("start", [pause, lobby, self.host, self.ready, ready, guests.length, host?.name, start], () => {
      if (pause) return [];
      const [say, main] = !lobby ? ["A match is going on", big("Join match", () => act.enter())]
        : self.host ? [guests.length ? `${ready} of ${guests.length} ready` : "", big(start, () => { const go = () => act.match({ start: true }); if (!this.lounge?.start()) go(); else { this.root.classList.add("going"); setTimeout(go, 560); } })]
        : [`Waiting for ${host?.name ?? "the host"}`, big(self.ready ? "Ready" : "I'm ready", () => act.profile({ ready: !self.ready }), self.ready)];
      return [el("p", {}, say), main];
    });

    // ---- what you play: a card for everybody, and a wall of cards for whoever chooses
    // The host's bot target stays the same when people take seats. Show who is actually here.
    const crew = players.filter((p) => p.bot), count = crew.length, full = players.length >= MAX_PLAYERS;
    const labels = this.opts.pickerLabels, sides = this.opts.sides, placesOf = (m: string) => (sides ? [] : choices.places(m)), places = placesOf(state.mode), pickable = !this.opts.back && (choices.families.length > 1 || travel);
    const plan = this.opts.back ? [] : readPlan(state.plan ?? ""), turn = Math.min(state.planIndex ?? 0, Math.max(0, plan.length - 1)), arranging = canEdit && lobby && !!state.plan && !this.opts.back;
    if (this.peek.turn >= plan.length || canEdit || this.peek.of !== `${state.plan}${turn}`) this.peek.turn = -1;
    const seen = this.peek.turn < 0 ? at : seenAs(plan[this.peek.turn], at), shown = this.peek.turn < 0 ? turn : this.peek.turn, won = plan[shown]?.won;
    const titled = (r: Planned) => [choices.of(r.mode).name, r.level ? content.levels[r.level]?.name : ""].filter(Boolean).join(", ");
    const current = (): Planned => ({ mode: state.mode, level: state.random === "on" ? "" : state.level, split: state.split });
    const tabs = () => (pause || !(plan.length || arranging) ? [] : [matchTabs(plan, shown, titled, {
      look: (i) => { menuSounds.press(); if (arranging) act.match({ turn: i }); else { this.peek = { turn: i === turn ? -1 : i, of: `${state.plan}${turn}` }; } },
      ...(arranging ? {
        add: () => { menuSounds.press(); const all = plan.length ? plan : [current()], { won: _, ...same } = all[turn]; act.match({ plan: [...all, same], turn: all.length }); if (this.page === "match") this.picker.open(false, "round"); else this.turn("match", false, "round"); },
        drop: (i: number) => { menuSounds.back(); const left = plan.filter((_, n) => n !== i), r = left[0]; act.match(left.length > 1 ? { plan: left, turn: Math.min(i, left.length - 1) } : { plan: [], split: r.split, mode: r.mode, ...(r.level ? { level: r.level } : { random: true }) }); },
      } : {}) })]);
    this.part("matches", [pause, arranging, plan, shown, this.page === "match"], () => (this.page === "match" && plan.length ? tabs() : []));
    this.part("now", [pause, canEdit, travel, seen, content.modes, content.levels, plan, shown, arranging, this.opts.called?.(), this.opts.mapNeeds?.(content as never)], () => {
      const family = choices.of(seen.mode), mode = content.modes[seen.mode], level = content.levels[seen.level], places = placesOf(seen.mode), state = seen;
      const facts = mode ? this.opts.facts?.(mode as never) ?? [] : [], free = state.random === "on" && !pause, still = free ? undefined : stillOf(this.opts.game, "places", state.level), round = stillOf(this.opts.game, "rounds", state.mode) ?? stillOf(this.opts.game, "rounds", family.id);
      const long = mode && !facts.length && Math.round(this.opts.minutes?.(mode as never, state.mode) ?? minutesOf(mode)), about = mode ? mode.about || GAMES[this.opts.game].rounds?.[state.mode]?.about || describeMode(mode, points) : "";
      // The place itself, or a picture of the round when all places look the same or the game still has to choose one.
      const picture = still ?? round, where = (labels?.place ?? "Map").toLowerCase(), place = free ? `Random ${where}` : level?.name ?? "";
      const shot = [picture || !level || places.length < 2 ? el("img", { src: picture ?? GAMES[this.opts.game].image, alt: "" }) : free ? icon(DICE) : levelMap(level), ...(places.length > 1 ? [el("span", {}, ...(free ? [icon(DICE)] : []), place)] : [])];
      const title = this.opts.called?.() ?? family.name, words = [el("b", {}, title), el("small", {}, won ? `${won} won this one.` : about)], open = (step: Step) => press(() => this.turn("match", false, step));
      return [!pause && places.length > 1 ? el("button", { className: "shot", ariaLabel: `${place}. Another ${where}`, tip: `Another ${where}`, onclick: open("place") }, ...shot) : el("div", { className: "shot" }, ...shot),
        el("div", { className: "txt" }, !pause && pickable ? el("button", { className: "ticket", tip: { name: title, text: about }, onclick: open(choices.families.length > 1 ? "round" : "game") }, ...words) : el("div", { className: "ticket" }, ...words),
          el("div", { className: "under" }, ...(pause && plan.length ? [el("span", { className: "fact" }, `Match ${turn + 1} of ${plan.length}`)] : []), ...(family.long ? [this.length(family, state.mode, canEdit)] : []), ...(facts.length ? facts : long ? [long >= 90 ? `~${Math.round(long / 30) / 2} hours` : `~${long} min`] : []).map((f) => el("span", { className: "fact" }, f))), ...tabs())];
    });
    const extra = this.opts.other, beside = this.opts.beside, old = lobby && self.host && this.opts.resume ? state.old ?? "" : "";
    this.part("other", !pause && !!extra?.shown(), () => (!pause && extra?.shown() ? [el("button", { className: "candy small", onclick: press(extra.act) }, sign(extra.sign), extra.label)] : []));
    // ---- who plays: how many, in which teams, and how good the bots are. The same card in every game.
    const levels = Object.keys(content.bots ?? {}), text = `${people.length} ${people.length === 1 ? "player" : "players"}${count ? `, ${count} ${count === 1 ? "bot" : "bots"}` : ""}`;
    const botLevel = (may: boolean) => (state.botLevel && levels.length > 1 ? [choice("Bots", levels.map((id) => [id, botName(content, id)]), state.botLevel, may, (id) => act.match({ botLevel: id }))] : []);
    const splits = choices.splits(family), teamed = choices.families.some((f) => choices.splits(f).some((n) => n > SPLIT.solo) || f.ids.some((m) => choices.ownSides(m)));
    const teamsOf = (may: boolean) => (sides ? [choice("Teams", Object.keys(content.levels).map((id): [string, string] => [id, sides[id] ?? content.levels[id].name]), state.level, may, (id) => act.match({ level: id }), true)] : !teamed ? [] : choices.ownSides(state.mode) ? [choice("Teams", [["", "By the game"]], "", false, () => {})]
      : [choice("Teams", splits.map((n): [string, string] => [String(n), n === SPLIT.solo ? "None" : splits.length > 1 ? String(n) : `${n} teams`]), String((!state.split && teamCount) || choices.split(state.mode, state.split)), may, (n) => { wishFor(Number(n)); act.match(choices.teams(Number(n), this.at)); }, true)]);
    this.part("side", [pause, lobby, canEdit, family, state.mode, sides && state.level, state.split, teamCount, teamed, text, state.botLevel, content.bots, old], () => (pause ? [] : [el("p", { className: "count" }, text), ...(lobby ? teamsOf(canEdit) : []), ...botLevel(canEdit), ...(beside && lobby ? [beside] : []),
      ...(old ? [el("button", { className: "candy small resume", tip: `Somebody stopped it in ${old}.`, onclick: press(this.opts.resume!.act) }, `Go on with the last ${this.opts.resume!.name}`, el("small", {}, `It stopped in ${old}`))] : [])]));
    // ---- everybody who is here. The host's bot target stays the same when people take seats, so this shows who is actually there.
    const alone = canEdit && !document.body.classList.contains("round"), room = !full && count < 8, does = { join: (team: number) => act.profile({ team }), away: (out: string) => act.match({ botCount: count - 1, out }), more: () => act.match({ botCount: count + 1 }) };
    const seats = (list: MatchPlayer[]) => list.map((p) => ({ id: ids.get(p)!, name: p.name, color: colorOf(p), skin: skinOf(content, p), team: p.team, bot: p.bot, host: p.host, me: p === self, ready: seated(p) }));
    const heads = crew.map((p) => [p.color, p.skin, p.name]);
    this.part("crew", [pause, alone, room, teamCount, self.team, order.map((p) => [ids.get(p), p.name, p.color, p.skin, p.team, p.host, seated(p)])], () => (pause ? [] : crewBar(seats(order), { teams: teamCount, mine: self.team, may: alone, room }, does)));
    const watch = this.opts.watch?.() ?? "";
    this.part("rules", [canEdit, host?.name, watch, pause && unfair, pause, !lobby && !pause, this.sure, self.host, state.rehearse, state.openAdmin, full, state.botLevel, content.bots, pause && heads, pause && [state.mode, state.split]], () => (!canEdit ? [el("p", { className: "note2" }, `Only ${host?.name ?? "the host"} can change these.`)] : [el("div", { className: "hosting" },
      ...(pause && unfair ? [el("p", { className: "unfair" }, unfair)] : []),
      // In the lobby these are in the bar at the bottom and on the card at the side.
      ...(pause ? [el("div", {}, el("h3", {}, "Bots"), full && !count ? el("p", { className: "note2" }, "All seats have players") : el("div", { className: "bots" }, ...crewBar(seats(crew), { teams: 0, mine: 0, may: alone, room }, does))), ...teamsOf(true), ...botLevel(true)] : []),
      ...(self.host && state.rehearse ? [el("div", {}, el("h3", {}, "Practise before a game"), el("div", { className: "seg" }, ...Object.entries(WHEN).map(([id, name]) => el("button", { className: "candy small" + (id === state.rehearse ? " on" : ""), onclick: press(() => act.match({ practice: id })) }, name))))] : []),
      ...(self.host ? [el("button", { className: "switch" + (state.openAdmin ? " on" : ""), ariaPressed: String(state.openAdmin), onclick: press(() => act.match({ openAdmin: !state.openAdmin })) }, "Friends may change things too", el("i"))] : []),
      ...(watch ? [el("p", { className: "note2" }, "For a big screen that everybody can see: ", el("a", { href: watch, target: "_blank" }, "open the game without buttons"), ".")] : []),
      el("button", { className: "candy", tip: { name: "Fine-tune the rules", key: "T" }, onclick: press(() => { this.turn(""); act.console(); }) }, "Advanced menu"),
      ...(!lobby && !pause && self.host ? [this.twice("End match for everyone", () => { this.turn(""); act.match({ lobby: true }); }, true)] : []))]));
    if (this.page === "match") {
      const signs = GAMES[this.opts.game].rounds as Record<string, { icon?: string }> | undefined, who = choices.families.map((f) => sided(choices.splits(f))), differ = new Set(who).size > 1, most = Math.max(...splits);
      const about = (f: Family) => { const id = f.ids.includes(state.mode) ? state.mode : f.id; return describeMode(content.modes[id], points); };
      this.picker.update(content, { game: this.opts.game, mode: family.id, level: state.random === "on" ? "" : state.level, may: canEdit, host: host?.name ?? "the host", travel: travel && (self.host || !canEdit), ...(family.long ? { long: { all: longs(family), on: state.mode } } : {}) }, () => ({
        modes: choices.families.map((f, i): Choice => ({ id: f.id, name: f.name, about: about(f), image: stillOf(this.opts.game, "rounds", f.id) ?? (this.opts.modeMap ? undefined : GAMES[this.opts.game].image), draw: () => this.opts.modeMap!(content.modes[f.id] as never), facts: [...(f.long ? [] : this.opts.facts?.(content.modes[f.id] as never) ?? []), ...(differ && !f.ids.some((m) => choices.ownSides(m)) ? [who[i]] : [])], sign: signs?.[f.id]?.icon })),
        levels: places.map((id): Choice => { const l = content.levels[id], room = choices.room(id); return { id, name: l.name, about: (l as { about?: string }).about ?? "", image: stillOf(this.opts.game, "places", id), draw: () => levelMap(l), facts: room < MOST_TEAMS && room < most ? [`Up to ${room} teams`] : [] }; }), random: !!state.random && places.length > 1 }));
    }
    // Everybody came along to this game: whoever chose it goes on choosing.
    if (lobby && self.host && this.lounge && !this.leaving) { let pick = ""; try { pick = sessionStorage.getItem("pick") ?? ""; if (pick) sessionStorage.removeItem("pick"); } catch { /* private browsing */ } const [came, step] = pick.split(":"); if (came === this.opts.game && step) this.turn("match", false, step as Step); else if (came === this.opts.game && (choices.families.length > 1 || places.length > 1)) this.turn("match", true); }
  }
}
