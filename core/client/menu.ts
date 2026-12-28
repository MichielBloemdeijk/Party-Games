import { TEAM_NAMES } from "../shared/config.ts";
import { compare } from "../shared/fair.ts";
import type { Store } from "../shared/store.ts";
import type { MatchContent, MatchMode, MatchPlayer, MatchState, Profile } from "../shared/match.ts";
import { words } from "./admin.ts";
import { BoardsPane } from "./boards.ts";
import { TEAM_COLORS, colorOf, skinOf } from "./character.ts";
import { chime } from "./chime.ts";
import { home } from "./curtain.ts";
import { software } from "./device.ts";
import { GAMES, joinNow } from "./games.ts";
import { accelerationHint } from "./hint.ts";
import { AchievementList } from "./list.ts";
import { LineUp, face } from "./portraits.ts";
import { Wardrobe } from "./wardrobe.ts";
import type { SkinDef } from "../shared/common.ts";
import { $, el, setText, toast } from "./dom.ts";
import type { GunLook } from "./look.ts";

export interface MenuActions {
  profile(p: Profile): void;
  match(m: object): void;
  enter(): void;
  leave(): void;
  /** Takes the host role back. Only works on the PC that runs the server. */
  claim(): void;
  console(): void;
}

type Level = { name: string };
/** The parts of the content and state that the menu shows. Every game has these. */
export type MenuContent = Omit<MatchContent, "modes" | "classes" | "weapons" | "levels" | "skins"> & {
  modes: Record<string, MatchMode & { name: string }>; classes: Record<string, { name: string; primary?: string; secondary?: string; about?: string }>;
  weapons?: Record<string, GunLook & { name: string }>; levels: Record<string, Level>; skins: Record<string, SkinDef>;
  bots?: Record<string, object>;
};
export type MenuState = MatchState<MatchPlayer> & { joinUrl: string; openAdmin: boolean; botLevel?: string };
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
  map(l: never, content: never): SVGSVGElement;
  /** Anything else in the content that the level drawings depend on. */
  mapNeeds?(content: never): unknown;
  /** How many teams there are right now, for games where that can be fewer than the mode allows. */
  teams?(state: MenuState): number;
  /** Extra personal settings, below the classes. */
  extra?: Node[];
  /** Opens the explanation of the game. */
  help?(): void;
  /** Where the way out goes, when that is not the main menu. */
  back?: { label: string; act(): void };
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
const botName = (c: MenuContent, id: string) => (c.bots?.[id] as { name?: string } | undefined)?.name ?? id;
function describeClass(c: { primary?: string; secondary?: string; about?: string }, content: MenuContent): string {
  if (c.about) return c.about;
  return [content.weapons?.[c.primary ?? ""]?.name, content.weapons?.[c.secondary ?? ""]?.name].filter(Boolean).join(" + ");
}

type Page = "" | "settings" | "players" | "match";
/**
 * The lobby before a match, and the pause menu during one. They show the same parts in another order.
 * Each part is only rebuilt when something it shows has changed.
 */
export class Menu {
  visible = false;
  private shown = false;
  private page: Page = "";
  private root = $("menu");
  private parts: Record<string, { box: HTMLElement; key: string }> = {};
  private act: MenuActions;
  private joining = joinNow;
  private opts: MenuOptions;
  private line = new LineUp();
  private stage: HTMLElement;
  private wardrobe: Wardrobe;
  private dress: HTMLElement;
  private title: HTMLElement;
  private sure = "";
  private list: AchievementList;
  /** The buttons for the leaderboards and the achievements: below your character, and with the players while the game is paused. */
  private boards: HTMLElement;
  /** The built-in settings, and what the last look at the settings of now said. */
  private normal: object;
  private counting: { content?: object; mode?: string; note: string } = { note: "" };

  /** The pause menu, opened with Escape during a match. */
  get open(): boolean { return this.shown; }
  set open(on: boolean) { if (on !== this.shown) { this.shown = on; this.turn(""); } }

  constructor(name: string, act: MenuActions, opts: MenuOptions) {
    this.act = act;
    this.opts = opts;
    this.list = new AchievementList(opts.game, GAMES[opts.game].name);
    this.boards = el("div", { className: "boards" }, new BoardsPane(opts.game).button, this.list.button);
    this.normal = opts.store.defaultContent();
    this.wardrobe = new Wardrobe((p) => act.profile(p));
    void name;
    const part = (id: string, tag: "div" | "nav" | "footer" = "div") => (this.parts[id] = { box: el(tag, { className: `part ${id}` }), key: "" }).box;
    const out = opts.back ?? { label: "Main menu", act: home };
    this.stage = el("div", { className: "stage" }, el("div", { className: "scroll" }, ...accelerationHint(), part("unfair"), part("last"), part("players")), this.line.canvas);
    this.dress = el("div", { className: "dress", hidden: true }, el("div", { className: "sheet" }, el("h2", {}, "Your character"), this.wardrobe.root, el("button", { className: "done", onclick: () => { chime(true); this.dress.hidden = true; } }, "Done")));
    this.root.append(
      el("header", {}, el("button", { className: "back", onclick: () => { chime(false); if (this.page) this.turn(""); else out.act(); } }, el("span", {}, out.label)), (this.title = el("h1", {}, GAMES[opts.game].name)), part("join")),
      el("section", { className: "you" }, part("self"), this.boards, part("classes"), ...(opts.extra ?? [])),
      el("section", { className: "mid" }, this.stage),
      el("section", { className: "match" }, part("rules")),
      part("pause", "nav"),
      part("go", "footer"),
      this.dress,
    );
    document.body.classList.toggle("sharp", !software);
    this.dress.onclick = (e) => { if (e.target === this.dress) this.dress.hidden = true; };
    // The first time can fail, for example while the game is still starting.
    const poll = async () => { if (this.visible && !document.hidden && this.list.button.hidden) await this.list.refresh(); setTimeout(poll, 3000); };
    setTimeout(poll, 100);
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

  /** Another page of the pause menu. */
  private turn(page: Page): void { this.page = page; this.sure = ""; this.dress.hidden = true; this.root.dataset.page = page; }

  private part(id: string, key: unknown, build: () => (Node | string)[]): void {
    const p = this.parts[id], k = JSON.stringify(key);
    if (p.key === k) return;
    p.key = k;
    p.box.replaceChildren(...build());
  }
  /** A button for something that ends the match. It asks once whether you are sure. */
  private twice(label: string, act: () => void): HTMLButtonElement {
    return el("button", { className: this.sure === label ? "sure" : "", onclick: () => {
      if (this.sure === label) { this.sure = ""; this.open = false; act(); return; }
      this.sure = label;
      setTimeout(() => { if (this.sure === label) this.sure = ""; }, 4000);
    } }, this.sure === label ? "Sure? Press again" : label);
  }

  update(state: MenuState, content: MenuContent, me: string): void {
    const self = state.players.get(me)!, lobby = state.phase === "lobby";
    if (this.joining) {
      this.joining = false;
      history.replaceState(history.state, "", location.pathname + location.search);
      if (!self.inGame && (state.phase === "playing" || state.phase === "countdown")) this.act.enter();
    }
    if (lobby) this.open = false;
    const pause = !lobby && self.inGame, show = !pause || this.open;
    if (show !== this.visible) {
      this.visible = show;
      this.root.hidden = !show;
      document.body.classList.toggle("in-menu", show);
      if (show) void this.list.refresh();
      // Games in the first person hold on to the mouse.
      if (show && document.pointerLockElement) document.exitPointerLock();
      if (!show) { document.body.classList.remove("in-lobby"); this.turn(""); (document.activeElement as HTMLElement | null)?.blur?.(); }
    }
    if (!show) return;
    const kind = pause ? "pause" : "lobby";
    if (this.root.className !== kind) { this.root.className = kind; this.turn(""); if (pause) this.parts.unfair.box.before(this.boards); else this.parts.self.box.after(this.boards); }
    document.body.classList.toggle("in-lobby", !pause);
    setText(this.title, pause && this.page ? { settings: "Settings", players: "Players", match: "Rules and bots" }[this.page] : pause ? "Paused" : GAMES[this.opts.game].name);

    const act = this.act, draw = this.opts.map as (l: Level, c: MenuContent) => SVGSVGElement, levelMap = (l: Level) => draw(l, content), points = this.opts.points, mode = content.modes[state.mode], level = content.levels[state.level];
    const teamCount = this.opts.teams?.(state) ?? (mode?.teams >= 2 ? Math.floor(mode.teams) : 0);
    const ids = new Map([...state.players].map(([id, p]) => [p, id])), players = [...ids.keys()], people = players.filter((p) => !p.bot), canEdit = self.host || state.openAdmin;

    // ---- you
    this.part("self", [self.name, colorOf(self), self.skin, content.skins[self.skin]], () => [el("button", { className: "self", onclick: () => { chime(true); this.dress.hidden = false; } }, face(colorOf(self), skinOf(content, self)), el("b", {}, self.name), el("span", {}, "Change character"))]);
    if (!this.dress.hidden) this.wardrobe.show(self, content.skins, people.filter((p) => p !== self).map((p) => p.color));
    this.part("classes", [self.cls, content.classes, Object.values(content.weapons ?? {}).map((w) => w.name)], () => Object.keys(content.classes).length < 2 ? [] : [el("h2", {}, this.opts.classes ?? "Class"),
      ...Object.entries(content.classes).map(([id, c]) => el("button", { className: "line" + (id === self.cls ? " on" : ""), onclick: () => act.profile({ cls: id }) }, el("b", {}, c.name), el("span", {}, describeClass(c, content))))]);

    // ---- everybody
    this.part("join", [lobby, state.joinUrl], () => {
      if (!state.joinUrl) return [];
      const url = el("strong", {}, state.joinUrl.replace(/^https?:\/\//, ""));
      const copy = el("button", { onclick: async () => {
        try { await navigator.clipboard.writeText(state.joinUrl); toast("Link copied"); }
        catch { getSelection()?.selectAllChildren(url); toast("Press Ctrl+C to copy"); }
      } }, "Copy");
      return [el("span", {}, "Friends join at"), url, copy];
    });
    // Above everybody, because the console covers the settings. The pause menu also has it with the rules.
    const unfair = !mode || mode.winBy === "none" ? "" : this.unfair(content, state.mode);
    this.part("unfair", unfair, () => (unfair ? [unfair] : []));
    this.part("last", [lobby, state.winner], () => (lobby && state.winner ? [`Last match: ${state.winner}`] : []));
    const row = (p: MatchPlayer) => {
      const dot = el("i"), spot = el("div", { className: "spot" });
      dot.style.background = colorOf(p); spot.dataset.id = ids.get(p)!;
      const status = p.bot ? "bot" : !lobby ? (p.host ? "host, " : "") + (p.inGame ? "playing" : "not in yet") : p.host ? "host" : p.ready ? "ready" : "";
      return el("div", { className: "who" + (p.bot ? " bot" : "") + (p === self ? " me" : "") }, spot, dot, el("b", {}, p.name), el("span", { className: status === "ready" ? "ready" : "" }, status));
    };
    this.stage.classList.toggle("many", players.length > 8);
    this.part("players", [teamCount, lobby, self.team, self.inGame, players.map((p) => [ids.get(p), p.name, p.color, p.team, p.ready, p.host, p.inGame, p.bot])], () => {
      if (!teamCount) return [el("div", { className: "list" }, ...players.sort((a, b) => Number(a.bot) - Number(b.bot)).map(row))];
      return [el("div", { className: "teams" }, ...Array.from({ length: teamCount }, (_, i) => {
        const t = i + 1, head = el("button", { className: self.team === t ? "on" : "", disabled: self.team === t || pause, onclick: () => act.profile({ team: t }) }, self.team === t ? `${TEAM_NAMES[t]} (you)` : `Join ${TEAM_NAMES[t]}`);
        head.style.setProperty("--c", TEAM_COLORS[t]);
        return el("div", { className: "team" }, head, el("div", { className: "list" }, ...players.filter((p) => p.team === t).map(row)));
      }))];
    });
    if (!pause) this.line.draw(players.map((p) => ({ id: ids.get(p)!, color: colorOf(p), skin: skinOf(content, p), happy: lobby && p.ready && !p.host && !p.bot })), (id) => this.stage.querySelector(`.spot[data-id="${CSS.escape(id)}"]`));

    // Somebody else got the role while you were away. It is your PC, so you can have it back.
    const claim = () => self.owner && !self.host ? [el("button", { onclick: () => act.claim() }, "Take back host")] : [];

    // ---- pause
    const settings = Object.keys(content.classes).length > 1 || !!this.opts.extra?.some((n) => n.textContent && !(n as HTMLElement).hidden);
    this.part("pause", [pause, self.host, self.owner, canEdit, this.sure, this.page, settings], () => {
      if (!pause) return [];
      const to = (label: string, page: Page) => el("button", { className: this.page === page ? "on" : "", onclick: () => { chime(true); this.turn(page); } }, label);
      return [el("button", { className: "big", onclick: () => { this.open = false; } }, "Resume"),
        ...(this.opts.help ? [el("button", { onclick: () => { this.open = false; this.opts.help!(); } }, "How to play")] : []),
        ...(settings ? [to("Settings", "settings")] : []),
        to("Players", "players"), ...(canEdit ? [to("Rules and bots", "match")] : []), ...claim(),
        el("hr"),
        el("button", { onclick: () => { this.open = false; act.leave(); } }, "Sit out"),
        ...(self.host ? [this.twice("Start over", () => act.match({ restart: true })), this.twice("End match for everyone", () => act.match({ lobby: true }))] : []),
        el("button", { onclick: () => { chime(false); (this.opts.back?.act ?? home)(); } }, this.opts.back?.label ?? "Main menu")];
    });

    // ---- the lobby
    const guests = people.filter((p) => !p.host), ready = guests.filter((p) => p.ready).length;
    this.part("go", [pause, lobby, self.host, self.owner, self.ready, this.sure, ready, guests.length, people.find((p) => p.host)?.name], () => {
      if (pause) return [];
      const big = (label: string, onclick: () => void, on = false) => el("button", { className: "big" + (on ? " on" : ""), onclick }, label);
      const small = [...(this.opts.help ? [el("button", { onclick: () => this.opts.help!() }, "How to play")] : []), ...claim(), ...(!lobby && self.host ? [this.twice("End match for everyone", () => act.match({ lobby: true }))] : [])];
      const [say, main] = !lobby ? ["A match is going on", big("Join match", () => act.enter())]
        : self.host ? [guests.length ? `${ready} of ${guests.length} ${guests.length === 1 ? "friend" : "friends"} ready` : "You can start alone against bots", big("Start match", () => act.match({ start: true }))]
        : [`Waiting for ${people.find((p) => p.host)?.name ?? "the host"} to start`, big(self.ready ? "Ready" : "I'm ready", () => act.profile({ ready: !self.ready }), self.ready)];
      return [el("div", { className: "chips" }, ...small), el("p", {}, say), main];
    });

    // ---- match settings: the host picks, everyone else sees the choice
    const note = pause && unfair ? [el("p", { className: "unfair" }, unfair)] : [];
    this.part("rules", [canEdit, pause && unfair, state.mode, state.level, state.botCount, state.botLevel, content.bots, content.modes, content.levels, this.opts.mapNeeds?.(content as never)], () => {
      if (!canEdit) {
        return [...note, el("h2", {}, "Level"), el("div", { className: "picked" }, level ? levelMap(level) : "", el("b", {}, level?.name ?? "")),
          el("h2", {}, "Mode"), el("div", { className: "line on" }, el("b", {}, mode?.name ?? ""), el("span", {}, mode ? describeMode(mode, points) : "")),
          el("p", { className: "note" }, `${state.botCount} ${state.botCount === 1 ? "bot" : "bots"}${state.botLevel ? ` (${botName(content, state.botLevel)})` : ""}. The host picks the level and mode.`)];
      }
      const bots = (d: number) => el("button", { ariaLabel: d < 0 ? "Fewer bots" : "More bots", disabled: state.botCount + d < 0 || state.botCount + d > 8, onclick: () => act.match({ botCount: state.botCount + d }) }, d < 0 ? "−" : "+");
      return [
        ...note, el("h2", {}, "Level"), el("div", { className: "levels" }, ...Object.entries(content.levels).map(([id, l]) => el("button", { className: id === state.level ? "on" : "", onclick: () => act.match({ level: id }) }, levelMap(l), l.name))),
        el("h2", {}, "Mode"), ...Object.entries(content.modes).map(([id, m]) => el("button", { className: "line" + (id === state.mode ? " on" : ""), onclick: () => act.match({ mode: id }) }, el("b", {}, m.name), el("span", {}, describeMode(m, points)))),
        el("h2", {}, "Bots"), el("div", { className: "stepper" }, bots(-1), el("b", {}, String(state.botCount)), bots(1)),
        ...(state.botLevel ? [el("div", { className: "chips" }, ...Object.keys(content.bots ?? {}).map((id) => el("button", { className: id === state.botLevel ? "on" : "", onclick: () => act.match({ botLevel: id }) }, botName(content, id))))] : []),
        el("button", { className: "console", onclick: () => act.console() }, "Admin panel", el("span", { className: "key" }, " (T)")),
      ];
    });
  }
}
