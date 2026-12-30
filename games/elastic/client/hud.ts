import { hint, padOn, walkHint } from "../../../core/client/pad.ts";
import { colorOf } from "../../../core/client/character.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { head, series } from "../../../core/client/game-bits.ts";
import { GameHud, type Card, type Someone } from "../../../core/client/game-hud.ts";
import type { HelpPart } from "../../../core/client/help.ts";
import { practising } from "../../../core/client/practice.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { hanging, holds, matesOf, tied } from "../group.ts";
import type { ElasticState, Fx, Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { teamSkin, type Pos, type View } from "./view.ts";

/** The text of the window that explains the game, with the numbers of this match. */
export function rulesText(content: Content, state: ElasticState, touch: boolean): HelpPart[] {
  const m = content.modes[state.mode] ?? Object.values(content.modes)[0], three = m.groupSize > 2, group = three ? "trio" : "pair", s = (n: number) => `${n} ${n === 1 ? "second" : "seconds"}`;
  const rules: HelpPart = ["How to play", [
    three ? "You and your two partners are on one rubber band, with a knot in the middle that follows you. Bots fill the empty places." : "You and your partner are tied together by a rubber band. Without a partner you get a bot.",
    "Walk apart until the band <b>lights up</b>. Sweep it through a rival to knock them away. A loose band does nothing.",
    `<b>Yank</b> to pull your ${three ? "partners" : "partner"} towards you at full speed. They bowl over everybody in their way. It recharges in ${s(m.yankCooldown)}.`,
    `When a partner dangles, <b>step back from the edge</b> to leave room for landing. Yank within ${s(m.hangTime)} or you all fall.${three ? " One yank can save both partners." : ""}`,
    `One point for every ${group} you knock off completely.${m.timeLimit ? ` Most points after ${s(m.timeLimit)} wins.` : ""}${m.crumbleAfter ? " Meanwhile the floor breaks away, until one piece is left." : ""}`,
  ]];
  // On a phone the controls come first, because the rest may not fit.
  return touch
    ? [["Controls", ["Left thumb: walk.", "Tap anywhere on the right to yank. Hold to yank again when ready."]], rules]
    : [rules, ["Controls", [`<kbd>${walkHint()}</kbd>${padOn() ? "" : " or arrow keys"}: walk.`, `<kbd>${hint("Space")}</kbd>${padOn() ? "" : " or click"}: yank. Hold to repeat.`, `${padOn() ? "" : "<kbd>H</kbd> this window, "}<kbd>${hint("Esc")}</kbd> menu.`]]];
}

/** The team shares a score. A player keeps their own name, outfit and place on the podium. */
export class Hud {
  private kit: GameHud;
  private scores = el("div", { className: "bands" });
  private roster = "";
  private rows = new Map<number, { key: string; row: HTMLElement; score: HTMLElement }>();
  private people: Someone[] = [];
  private prompt = "";
  private promptTime = 0;
  private heads = new Map<string, { x: number; y: number }>();
  private card: Card = {
    name: "Elastic", icon: '<path fill="none" stroke="currentColor" stroke-width="3" d="M1 12a6 6 0 1 0 12 0 6 6 0 1 0-12 0M11 12a6 6 0 1 0 12 0 6 6 0 1 0-12 0"/>',
    goal: "Sweep them off!", tip: "Walk apart to stretch the band.", about: "", colors: ["#584bce", "#252666", "#54fff2"],
  };

  /** What practice is about right now, see PracticeSim. */
  step = 0; private fell = false;

  constructor(onMenu: () => void) {
    this.kit = new GameHud({ menu: onMenu });
    this.kit.root.prepend(this.scores);
    this.kit.dress(document.querySelector<HTMLElement>(".act.yank")!, "Yank", "pull");
  }

  update(state: ElasticState, content: Content, me: string, view: View, pos: Pos, ready: number, touch: boolean, down: boolean, dt: number): void {
    const mode = content.modes[state.mode], self = state.players.get(me);
    if (!mode || !self) return;
    const mates = matesOf<Player>(state.players as never, me, mode.groupSize), low = mates.filter(([, p]) => hanging(p));
    const help = holds(self) && low.length > 0;
    // Avoid reanimating the tip each time a strand hovers at the threshold.
    this.promptTime -= dt;
    if (state.phase !== "playing") { this.prompt = ""; this.promptTime = 0; }
    else if (view.bands.sweeping) {
      this.prompt = "Sweep!"; this.promptTime = 0.35;
    } else if (this.promptTime <= 0) this.prompt = state.timer < 5 ? "Walk apart to sweep" : "";
    let line = this.prompt;
    if (!self.inGame) line = "You're in the next round";
    else if (hanging(self)) line = `Hang on! ${Math.ceil(self.hang)}`;
    else if (help) {
      const who = low.length > 1 ? "both" : low[0][1].name, left = Math.min(...low.map(([, p]) => p.hang));
      line = view.stepBack ? `Step back, then yank! ${Math.ceil(left)}`
        : ready >= 1 ? `Yank ${who}! ${Math.ceil(left)}`
        : self.dashCd >= left ? `Yank recharging · ${Math.ceil(left)}`
        : down ? `Pulling in ${Math.ceil(self.dashCd)}` : `Hold to rescue ${who}!`;
    } else if (!tied(self) && mode.respawn) line = "Back in a moment";

    const people = this.people, heads = this.heads, scores = new Map<number, number>();
    heads.clear();
    for (const p of state.players.values()) if (p.inGame) scores.set(p.team, (scores.get(p.team) ?? 0) + p.kos);
    let count = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const person = people[count] ??= { id, name: p.name, color: colorOf(p), skin: teamSkin(content, p) };
      count++;
      person.id = id; person.name = p.name; person.color = colorOf(p); person.skin = teamSkin(content, p);
      person.points = scores.get(p.team) ?? 0;
      person.place = state.phase === "results" ? 1 + [...scores.values()].filter((n) => n > person.points!).length : undefined;
      if (tied(p)) {
        const at = pos(p);
        const size = content.world.main.playerRadius / 0.5, low = hanging(p) ? 0.85 : 0;
        // A high camera sees the crown of the helmet, especially near the bottom of the screen.
        const top = view.stage.toScreen(at.x, 2.15 * size - low, at.y - 0.47 * size);
        // While the title is there the camera does not always look at you, and then your arrow would point at nothing.
        const free = this.kit.free, titled = state.phase === "countdown" && id === me && (free ? top.x < free.x * innerWidth || top.x > (free.x + free.w) * innerWidth || top.y < free.y * innerHeight || top.y > (free.y + free.h) * innerHeight : !!this.kit.root.querySelector(".gh-card.fold:not(.gone)") && state.timer > 1.3);
        if (!titled) heads.set(id, top);
      }
    }
    people.length = count;
    if (state.phase === "results") people.sort((a, b) => state.players.get(a.id)!.team - state.players.get(b.id)!.team);
    // First what the round is, as in every other game. The place is what you look at anyway.
    const three = mode.groupSize > 2; this.card.name = practising() ? "Elastic" : mode.name; this.card.goal = three ? "Three on one band!" : "Sweep them off!";
    this.card.tip = three && !practising() ? "Walk apart, and sweep the others off." : "Walk apart to stretch the band.";
    // Practice teaches one thing at a time, and only shows the button that goes with it.
    const saves = practising() && this.step === 2, sweeps = practising() && this.step === 1;
    this.fell = saves && (this.fell || help); const now = this.fell;
    if (saves && !now) { this.card.goal = "Nice sweep!"; this.card.tip = "Now watch your partner."; }
    else if (saves) {
      this.card.goal = view.stepBack ? "Step back!" : "Save your partner!";
      this.card.tip = view.stepBack ? "Follow the arrow to leave room for landing."
        : ready < 1 && help ? `Hold ${touch ? "Yank" : hint("Space")} to pull when ready.`
        : touch ? "Step back from the edge, then tap Yank." : `Step back from the edge, then press ${hint("Space")}.`;
    }
    else if (sweeps) this.card.tip = "Walk apart until the band lights up. Then walk into them.";
    this.kit.root.classList.toggle("rescue", help && ready >= 1);
    this.kit.update({
      phase: state.phase, timer: state.timer, me, touch, card: this.card, people, heads, line,
      badge: (id) => {
        if (id === me || !mates.some(([other]) => id === other)) return "";
        const mate = state.players.get(id)!;
        return hanging(mate) ? `Help! ${Math.ceil(mate.hang)}` : mate.name;
      },
      music: { theme: "bounce" }, clock: mode.timeLimit ? Math.max(0, mode.timeLimit - state.timer) : null,
      actions: [{ label: "Yank", key: "Space", how: sweeps || saves && (!now || view.stepBack) ? "" : saves ? "Yank them back!" : "Yank to rescue", sign: "pull", ready, down }],
      winner: state.winner.split(" wins")[0], ...series(state, mode, TEAM_NAMES),
    }, dt);
    view.free = this.kit.free;
    if (state.phase === "playing") this.board(state, me, scores);
  }

  /** One compact line per band, also when six teams play. */
  private board(state: ElasticState, me: string, scores: Map<number, number>): void {
    const roster = this.people.map((p) => {
      const player = state.players.get(p.id)!;
      return [p.id, p.name, player.team, player.skin, p.points].join();
    }).join("|");
    if (this.roster === roster) return;
    this.roster = roster;
    for (const [team, r] of this.rows) if (!scores.has(team)) { r.row.remove(); this.rows.delete(team); }
    for (const [team, points] of scores) {
      const group = this.people.filter((p) => state.players.get(p.id)?.team === team);
      const key = group.map((p) => [p.id, p.name, state.players.get(p.id)?.skin].join()).join("|");
      let r = this.rows.get(team);
      if (r?.key !== key) {
        r?.row.remove();
        const mine = group.some((p) => p.id === me), name = group.map((p) => p.id === me ? "You" : p.name).join(" + ");
        const score = el("b"), row = el("div", { className: mine ? "mine" : "", ariaLabel: name }, ...group.map(head), el("span", {}, name), score);
        row.style.setProperty("--team", group[0].color);
        this.scores.append(row);
        this.rows.set(team, r = { key, row, score });
      }
      r.row.style.order = String(-points * 10 + team);
      if (r.score.textContent && Number(r.score.textContent) < points) r.score.animate([{ scale: 1.8 }, { scale: 1 }], 350);
      setText(r.score, String(points));
    }
  }

  event(f: Fx, state: ElasticState): void {
    if (f.k !== "out") return;
    const team = TEAM_NAMES[state.players.get(f.id)?.team ?? 0];
    if (f.by) this.kit.tell(f.by, `knocked off ${team}`, f.id);
    else this.kit.tell(f.id, `${team} fell off`);
  }
}
