import { NUM_COLORS, TEAM_NAMES } from "../shared/config.ts";
import { compare } from "../shared/fair.ts";
import type { Store } from "../shared/store.ts";
import { words } from "./admin.ts";
import { BoardsPane } from "./boards.ts";
import { AchievementList } from "./list.ts";
import type { MatchContent, MatchMode, MatchPlayer, MatchState, Profile } from "../shared/match.ts";
import { COLORS, TEAM_COLORS, colorOf, skinOf } from "./character.ts";
import { GAMES, count, overview } from "./games.ts";
import type { Overview } from "../shared/game.ts";
import { becomePlayer, playerCode } from "./player.ts";
import { accelerationHint } from "./hint.ts";
import { Preview, type Painter } from "./preview.ts";
import type { SkinDef } from "../shared/common.ts";
import { el, toast } from "./dom.ts";
import { STYLES, type GunLook, type Style } from "./look.ts";

export interface MenuActions {
  profile(p: Profile): void;
  match(m: object): void;
  enter(): void;
  leave(): void;
  /** Takes the host role back. Only works on the PC that runs the server. */
  claim(): void;
  console(): void;
  style(s: Style): void;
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
  styles: Style[];
  map(l: never, content: never): SVGSVGElement;
  /** Anything else in the content that the level drawings depend on. */
  mapNeeds?(content: never): unknown;
  /** Draws the menu character for looks other than Modern. */
  painter?: Painter;
  /** How many teams there are right now, for games where that can be fewer than the mode allows. */
  teams?(state: MenuState): number;
  /** Extra personal settings, below the classes. */
  extra?: Node[];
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

/** Your player code, to be the same person on another device. */
function codeBox(): HTMLElement {
  const input = el("input", { value: playerCode, maxLength: 14, ariaLabel: "Player code", spellcheck: false, autocomplete: "off" }), note = el("p", { className: "note" });
  const use = async () => { note.textContent = await becomePlayer(input.value); };
  input.onfocus = () => input.select();
  input.onkeydown = (e) => { if (e.key === "Enter") void use(); };
  return el("details", { className: "code" }, el("summary", {}, "Play on another device"),
    el("p", { className: "note" }, "Type this code there to be the same player. Or type the code of your other device here. Keep it to yourself."),
    el("div", {}, input, el("button", { onclick: () => void use() }, "Use")), note);
}

/** Lobby and in-match menu. Each part is only rebuilt when something it shows has changed. */
export class Menu {
  /** Opened with Escape during a match. */
  open = false;
  visible = false;
  private root = document.getElementById("menu")!;
  private preview: Preview;
  private parts: Record<string, { box: HTMLElement; key: string }> = {};
  private act: MenuActions;

  private opts: MenuOptions;
  private games: Overview | null = null;
  private list: AchievementList;
  private normal: object;
  private counting: { content?: object; mode?: string; note: string } = { note: "" };

  constructor(name: string, act: MenuActions, opts: MenuOptions) {
    this.act = act;
    this.opts = opts;
    this.preview = new Preview(opts.painter);
    this.list = new AchievementList(opts.game, GAMES[opts.game].name);
    this.normal = opts.store.defaultContent();
    const input = el("input", { value: name, maxLength: 14, placeholder: "Your name", ariaLabel: "Your name", className: "name", spellcheck: false });
    input.oninput = () => { if (input.value.trim()) act.profile({ name: input.value }); };
    input.onkeydown = (e) => { if (e.key === "Enter") input.blur(); };
    const part = (id: string) => (this.parts[id] = { box: el("div", { className: `part ${id}` }), key: "" }).box;
    this.root.append(
      el("section", { className: "you" }, part("style"), this.preview.modern, this.preview.retro, input, codeBox(), part("colors"), part("skins"), part("classes"), ...(opts.extra ?? [])),
      el("section", { className: "mid" }, part("games"), el("h1", {}, GAMES[opts.game].name), part("join"), ...accelerationHint(), part("last"), el("div", { className: "chips" }, this.list.button, new BoardsPane(opts.game).button), el("div", { className: "gap" }), part("players"), part("unfair"), part("go")),
      el("section", { className: "match" }, part("rules")),
    );
    const poll = async () => {
      if (this.visible && !document.hidden) {
        this.games = await overview();
        // The first time can fail, for example while the game is still starting.
        if (this.list.button.hidden) await this.list.refresh();
      }
      setTimeout(poll, 3000);
    };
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
  private part(id: string, key: unknown, build: () => (Node | string)[]): void {
    const p = this.parts[id], k = JSON.stringify(key);
    if (p.key === k) return;
    p.key = k;
    p.box.replaceChildren(...build());
  }

  update(state: MenuState, content: MenuContent, me: string, style: Style): void {
    const self = state.players.get(me)!, lobby = state.phase === "lobby";
    if (lobby) this.open = false;
    const show = lobby || !self.inGame || this.open;
    if (show !== this.visible) {
      this.visible = show;
      this.root.hidden = !show;
      document.body.classList.toggle("in-menu", show);
      if (show) void this.list.refresh();
      else (document.activeElement as HTMLElement | null)?.blur?.();
    }
    if (!show) return;

    const act = this.act, draw = this.opts.map as (l: Level, c: MenuContent) => SVGSVGElement, levelMap = (l: Level) => draw(l, content), points = this.opts.points, mode = content.modes[state.mode], level = content.levels[state.level];
    const teamCount = this.opts.teams?.(state) ?? (mode?.teams >= 2 ? Math.floor(mode.teams) : 0);
    const players = [...state.players.values()], people = players.filter((p) => !p.bot);
    this.preview.show(style, colorOf(self), skinOf(content, self), content.weapons?.[self.a?.weapon ?? ""]);
    this.part("style", style, () => this.opts.styles.length < 2 ? [] : this.opts.styles.map((s) => el("button", { className: s === style ? "on" : "", title: "Changes how the game looks and sounds, only for you (V)", onclick: () => act.style(s) }, STYLES[s])));

    // ---- you
    const taken = people.filter((p) => p !== self).map((p) => p.color);
    this.part("colors", [self.color, taken, teamCount], () => teamCount ? [el("p", { className: "note" }, "In team modes you wear your team's colour.")] :
      Array.from({ length: NUM_COLORS }, (_, i) => {
        const b = el("button", { className: "swatch" + (i === self.color ? " on" : ""), disabled: taken.includes(i), ariaLabel: `Colour ${i + 1}`, title: taken.includes(i) ? "Taken" : "", onclick: () => act.profile({ color: i }) });
        b.style.background = COLORS[i];
        return b;
      }));
    this.part("skins", [self.skin, Object.entries(content.skins).map(([id, s]) => id + s.name)], () => [el("h2", {}, "Skin"), el("div", { className: "chips" },
      ...Object.entries(content.skins).map(([id, s]) => el("button", { className: id === self.skin ? "on" : "", onclick: () => act.profile({ skin: id }) }, s.name)))]);
    this.part("classes", [self.cls, content.classes, Object.values(content.weapons ?? {}).map((w) => w.name)], () => Object.keys(content.classes).length < 2 ? [] : [el("h2", {}, this.opts.classes ?? "Class"),
      ...Object.entries(content.classes).map(([id, c]) => el("button", { className: "line" + (id === self.cls ? " on" : ""), onclick: () => act.profile({ cls: id }) }, el("b", {}, c.name), el("span", {}, describeClass(c, content))))]);

    // ---- middle
    this.part("games", this.games?.games, () => Object.keys(GAMES).map((id) => {
      const here = id === this.opts.game, n = this.games?.games[id]?.people ?? 0;
      return el("a", { className: here ? "on" : "", ...(here ? {} : { href: GAMES[id].href }) }, el("b", {}, GAMES[id].name), el("span", {}, here ? "you're here" : n ? count(n) : "nobody yet"));
    }));
    this.part("join", state.joinUrl, () => {
      if (!state.joinUrl) return [];
      const url = el("strong", {}, state.joinUrl);
      const copy = el("button", { onclick: async () => {
        try { await navigator.clipboard.writeText(state.joinUrl); toast("Link copied"); }
        catch { getSelection()?.selectAllChildren(url); toast("Press Ctrl+C to copy"); }
      } }, "Copy link");
      return [el("span", {}, "Friends on this network open"), url, copy];
    });
    this.part("last", [lobby, state.winner], () => (lobby && state.winner ? [`Last match: ${state.winner}`] : []));

    const row = (p: MatchPlayer) => {
      const dot = el("i");
      dot.style.background = colorOf(p);
      const status = p.bot ? "bot" : !lobby ? (p.host ? "host, " : "") + (p.inGame ? "playing" : "in menu") : p.host ? "host" : p.ready ? "ready" : "";
      return el("div", { className: "who" + (p.bot ? " bot" : "") + (p === self ? " me" : "") }, dot, el("b", {}, p.name), el("span", { className: status === "ready" ? "ready" : "" }, status));
    };
    this.part("players", [teamCount, lobby, self.team, self.inGame, players.map((p) => [p.name, p.color, p.team, p.ready, p.host, p.inGame, p.bot])], () => {
      if (!teamCount) return [el("div", { className: "list" }, ...players.sort((a, b) => Number(a.bot) - Number(b.bot)).map(row))];
      return [el("div", { className: "teams" }, ...Array.from({ length: teamCount }, (_, i) => {
        const t = i + 1, head = el("button", { className: self.team === t ? "on" : "", disabled: self.team === t || (!lobby && self.inGame), onclick: () => act.profile({ team: t }) }, self.team === t ? `${TEAM_NAMES[t]} (you)` : `Join ${TEAM_NAMES[t]}`);
        head.style.borderColor = TEAM_COLORS[t];
        return el("div", {}, head, ...players.filter((p) => p.team === t).map(row));
      }))];
    });

    // Here, because the console covers the settings.
    const unfair = mode?.winBy === "none" ? "" : this.unfair(content, state.mode);
    this.part("unfair", unfair, () => (unfair ? [unfair] : []));
    const guests = people.filter((p) => !p.host), ready = guests.filter((p) => p.ready).length;
    this.part("go", [lobby, self.host, self.owner, self.ready, self.inGame, ready, guests.length, people.find((p) => p.host)?.name], () => {
      const big = (label: string, onclick: () => void, on = false) => el("button", { className: "big" + (on ? " on" : ""), onclick }, label);
      // Somebody else got the role while you were away. It is your PC, so you can have it back.
      const claim = self.owner && !self.host ? [el("button", { onclick: () => act.claim() }, "Take back host")] : [];
      if (!lobby) {
        const out: Node[] = [big(self.inGame ? "Back to match" : "Join match", () => { this.open = false; if (!self.inGame) act.enter(); })];
        const small = el("div", { className: "chips" });
        if (self.inGame) small.append(el("button", { onclick: () => act.leave() }, "Sit out"));
        if (self.host) small.append(el("button", { onclick: () => act.match({ lobby: true }) }, "End match for everyone"));
        small.append(...claim);
        if (small.children.length) out.push(small);
        return out;
      }
      if (self.host) return [big("Start match", () => act.match({ start: true })), guests.length ? `${ready} of ${guests.length} ${guests.length === 1 ? "friend" : "friends"} ready` : "You can start alone against bots"];
      return [big(self.ready ? "Ready" : "I'm ready", () => act.profile({ ready: !self.ready }), self.ready), `Waiting for ${people.find((p) => p.host)?.name ?? "the host"} to start`, ...claim];
    });

    // ---- match settings: the host picks, everyone else sees the choice
    const canEdit = self.host || state.openAdmin;
    this.part("rules", [canEdit, state.mode, state.level, state.botCount, state.botLevel, content.bots, content.modes, content.levels, this.opts.mapNeeds?.(content as never)], () => {
      if (!canEdit) {
        return [el("h2", {}, "Level"), el("div", { className: "picked" }, level ? levelMap(level) : "", el("b", {}, level?.name ?? "")),
          el("h2", {}, "Mode"), el("div", { className: "line on" }, el("b", {}, mode?.name ?? ""), el("span", {}, mode ? describeMode(mode, points) : "")),
          el("p", { className: "note" }, `${state.botCount} ${state.botCount === 1 ? "bot" : "bots"}${state.botLevel ? ` (${botName(content, state.botLevel)})` : ""}. The host picks the level and mode.`)];
      }
      const bots = (d: number) => el("button", { ariaLabel: d < 0 ? "Fewer bots" : "More bots", disabled: state.botCount + d < 0 || state.botCount + d > 8, onclick: () => act.match({ botCount: state.botCount + d }) }, d < 0 ? "−" : "+");
      return [
        el("h2", {}, "Level"), el("div", { className: "levels" }, ...Object.entries(content.levels).map(([id, l]) => el("button", { className: id === state.level ? "on" : "", onclick: () => act.match({ level: id }) }, levelMap(l), l.name))),
        el("h2", {}, "Mode"), ...Object.entries(content.modes).map(([id, m]) => el("button", { className: "line" + (id === state.mode ? " on" : ""), onclick: () => act.match({ mode: id }) }, el("b", {}, m.name), el("span", {}, describeMode(m, points)))),
        el("h2", {}, "Bots"), el("div", { className: "stepper" }, bots(-1), el("b", {}, String(state.botCount)), bots(1)),
        ...(state.botLevel ? [el("div", { className: "chips" }, ...Object.keys(content.bots ?? {}).map((id) => el("button", { className: id === state.botLevel ? "on" : "", onclick: () => act.match({ botLevel: id }) }, botName(content, id))))] : []),
        el("button", { className: "console", onclick: () => act.console() }, "Tune everything in the console (T)"),
      ];
    });
  }
}
