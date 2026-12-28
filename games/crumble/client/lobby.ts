import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { TEAM_COLORS, colorOf } from "../../../core/client/character.ts";
import { chime } from "../../../core/client/chime.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { sign, type Sign } from "../../../core/client/game-signs.ts";
import type { GameState } from "../schema.ts";
import { sized } from "../level.ts";
import type { Content, ModeDef } from "../spec.ts";
import { levelMap } from "./map.ts";
import type { View } from "./view.ts";

const SIGNS = { korace: "hit", laststanding: "crown", teamkorace: "swap", teamstanding: "cover", practice: "star", shootout: "shoot", teamshootout: "swap", elimination: "cover", lastgun: "crown", range: "star" } as Record<string, Sign>;
/** What a mode is about, in a few words. */
export function inShort(m: ModeDef): string {
  if (m.winBy === "none") return "Try things out";
  const team = m.teams >= 2; if (m.winBy === "kos") return team ? "Team with most knockouts" : "Most knockouts wins";
  return team ? "Last team standing" : m.health > 0 ? "Last one alive" : "Last one up here";
}

/** The lobby: where you go and what you play, as two cards with arrows, and names under everybody on the island. */
export class Lobby {
  readonly root = el("div", { className: "cards2" }); readonly tags = el("div", { className: "names", hidden: true });
  private key = ""; private pics = new Map<string, string>(); private names = new Map<string, { root: HTMLElement; b: HTMLElement; s: HTMLElement }>(); private since = 0; private seen = "";
  private act: (m: object) => void; private join: (team: number) => void; private console: () => void;
  constructor(act: (m: object) => void, join: (team: number) => void, console: () => void) { this.act = act; this.join = join; this.console = console; }

  update(state: GameState, content: Content, me: string, view: View, dt: number, shown: boolean): void {
    const self = state.players.get(me), on = shown && state.phase === "lobby"; if (this.tags.hidden === on) this.tags.hidden = !on; if (!on || !self) { this.since = 0; return; }
    const chosen = content.levels[state.level], level = chosen && sized(chosen, state.few), mode = content.modes[state.mode], edit = self.host || state.openAdmin; if (!level || !mode) return;
    // A picture of the island, made while it stands there. It takes a moment to rise.
    const look = JSON.stringify([state.level, level]); if (look !== this.seen) { this.seen = look; this.since = 0; } this.since += dt;
    if (this.since > 2 && !this.pics.has(look)) { this.pics.set(look, view.snap()); this.key = ""; }
    const key = JSON.stringify([state.level, state.mode, edit, state.botCount, content.modes, content.levels, self.team, this.pics.has(look)]);
    if (key !== this.key) { this.key = key; this.root.replaceChildren(...this.build(state, content, edit, self.team, this.pics.get(look))); }
    this.label(state, me, view);
  }

  private build(state: GameState, content: Content, edit: boolean, team: number, pic?: string): Node[] {
    const mode = content.modes[state.mode], level = sized(content.levels[state.level], state.few), modes = Object.entries(content.modes), levels = Object.entries(content.levels), guns = mode.health > 0;
    const fits = levels.filter(([, l]) => mode.playedOn === "any" || l.grid === mode.playedOn), mine = modes.filter(([, m]) => m.health > 0 === guns);
    const go = (list: [string, unknown][], now: string, d: number, what: "level" | "mode") => { const i = list.findIndex(([id]) => id === now), to = list[(i + d + list.length) % list.length]; if (to) { chime(d > 0); this.act({ [what]: to[0] }); } };
    const arrow = (d: number, label: string, act: () => void) => el("button", { type: "button", className: `arrow ${d < 0 ? "prev" : "next"}`, ariaLabel: label, disabled: !edit, onclick: act }, el("i"));
    const tab = (label: string, s: Sign, on: boolean, first: string) => el("button", { type: "button", className: on ? "on" : "", disabled: !edit || on, onclick: () => { chime(true); this.act({ mode: first }); } }, sign(s), label);
    const at = Math.max(0, fits.findIndex(([id]) => id === state.level)), image = pic ? el("img", { src: pic, alt: "" }) : levelMap(level, content), teams = mode.teams >= 2 ? Math.floor(mode.teams) : 0, first = (g: boolean) => (g ? ["shootout"] : ["korace"]).find((id) => content.modes[id]) ?? modes.find(([, m]) => m.health > 0 === g)?.[0] ?? state.mode;
    const bots = (d: number) => el("button", { type: "button", ariaLabel: d < 0 ? "Fewer bots" : "More bots", disabled: !edit || state.botCount + d < 0 || state.botCount + d > 8, onclick: () => { chime(d > 0); this.act({ botCount: state.botCount + d }); } }, d < 0 ? "−" : "+");
    return [
      el("div", { className: "tabs" }, tab("Brawl", "hit", !guns, first(false)), tab("Shooter", "shoot", guns, first(true))),
      el("div", { className: "place2" }, el("div", { className: "view" }, image), el("b", {}, level.name), el("span", {}, `${at + 1} of ${fits.length}`), arrow(-1, "Previous level", () => go(fits, state.level, -1, "level")), arrow(1, "Next level", () => go(fits, state.level, 1, "level"))),
      el("div", { className: "rule" }, sign(SIGNS[state.mode] ?? "star"), el("div", {}, el("b", {}, mode.name), el("span", {}, `${inShort(mode)}${mode.timeLimit ? `, ${Math.round(mode.timeLimit / 6) / 10} min` : ""}`)), arrow(-1, "Previous mode", () => go(mine, state.mode, -1, "mode")), arrow(1, "Next mode", () => go(mine, state.mode, 1, "mode"))),
      ...(teams ? [el("div", { className: "sides" }, ...Array.from({ length: teams }, (_, i) => { const b = el("button", { type: "button", className: team === i + 1 ? "on" : "", disabled: team === i + 1, onclick: () => { chime(true); this.join(i + 1); } }, team === i + 1 ? `${TEAM_NAMES[i + 1]} (you)` : `Join ${TEAM_NAMES[i + 1]}`); b.style.setProperty("--c", TEAM_COLORS[i + 1]); return b; }))] : []),
      el("div", { className: "bots" }, el("span", {}, "Bots"), bots(-1), el("b", {}, String(state.botCount)), bots(1), ...(edit ? [el("button", { type: "button", className: "more", ariaLabel: "Admin panel", title: "Admin panel (T)", onclick: () => this.console() }, "…")] : [])),
    ];
  }

  private label(state: GameState, me: string, view: View): void {
    for (const [id, n] of this.names) if (!state.players.has(id)) { n.root.remove(); this.names.delete(id); }
    for (const [id, p] of state.players) {
      let n = this.names.get(id); if (!n) { const b = el("b"), s = el("span"); n = { root: el("div", {}, b, s), b, s }; this.names.set(id, n); this.tags.append(n.root); }
      const a = view.spot(id); n.root.hidden = !a; if (!a) continue; const back = !!view.stage.get(id)?.back, at = view.toScreen(a.x, (back ? 2.3 : -0.12) + view.stageHigh, back ? a.y : a.y + 0.75), k = view.sizeAt(a.x, a.y);
      setText(n.b, p.name); setText(n.s, p.bot ? "bot" : p.host ? "host" : p.ready ? "ready!" : ""); n.root.className = `${id === me ? "me" : ""}${p.ready && !p.host && !p.bot ? " ready" : ""}${back ? " back" : ""}`; n.root.style.setProperty("--c", colorOf(p));
      n.root.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, ${back ? "-100%" : "0"}) scale(${Math.max(0.62, Math.min(1.15, k)).toFixed(2)})`;
    }
  }
}
