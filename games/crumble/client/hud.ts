import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { teamsIn } from "../../../core/shared/split.ts";
import { TEAM_COLORS, colorOf, skinOf } from "../../../core/client/character.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { series } from "../../../core/client/game-bits.ts";
import { GameHud, type Action, type Card } from "../../../core/client/game-hud.ts";
import { signFor, type Sign } from "../../../core/client/game-signs.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import { hint, padOn } from "../../../core/client/pad.ts";
import { GAMES } from "../../../core/client/games.ts";
import { stakeOf } from "../../../core/client/session.ts";
import { PRACTICE } from "../../../core/shared/match.ts";
import type { Slot } from "../../../core/shared/schema.ts";
import type { Fx, GameState, Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { isFinale, racePlace, teamPlaces, warnEdge } from "../stakes.ts";
import { Arrows, Score, boxOf, type Standing } from "./faces.ts";
import { Intro } from "./intro.ts";
import { Knockouts } from "./ko.ts";
import type { ThemeId } from "./themes.ts";
import type { View } from "./view.ts";

/** For the card before the start: a deep colour, a darker one, and one that jumps out. */
const COLORS: Record<ThemeId, [string, string, string]> = {
  meadow: ["#2f9e44", "#1b5e3a", "#ffd23e"], blossom: ["#e0487f", "#8e2456", "#ffe27a"], ice: ["#2f86e0", "#1d3f94", "#7dfcff"],
  lava: ["#e2471f", "#7a1a22", "#ffc23a"], ruins: ["#df7f2c", "#8a4222", "#7df0e2"], city: ["#7a45e0", "#37207e", "#ff6ac0"],
};

/** Seconds in which you read who pushed you off and what place you got. After that comes what a ghost can do. */
const FIRST = 3;

/** What the game says on the screen of core/client/game-hud.ts, a red edge when you are badly hurt, and numbers that fly off a hit. */
export class Hud {
  readonly kit: GameHud;
  private people: Standing[] = []; private heads = new Map<string, { x: number; y: number }>(); private spots: { x: number; y: number }[] = [];
  private card: Card | null = null; private cardKey = "";
  /** You know how to haunt somebody, so it no longer has to be on the screen. */
  private booed = false; private haunts = 0;
  private said = ""; private last = false; private leader = ""; private ended = 0; private told = -9; private sides: HTMLElement[] = []; private tags: HTMLElement[] = []; private heat = new WeakMap<HTMLElement, string>();
  private pops: { e: HTMLElement; x: number; y: number; t: number; up: number }[] = [];
  private hurt = document.getElementById("hurt")!; private plates = document.getElementById("plates")!;

  private totals = el("div", { className: "score team-score", hidden: true });
  private kos = new Knockouts(); private score = new Score(); private arrows = new Arrows(); private shown = 0; private saves = 0;

  private intro: Intro;
  private rescue = el("div", { className: "rescue", hidden: true });
  private strike = el("div", { className: "strike", hidden: true });
  private impact = { x: 0, y: 0, time: 0 };

  constructor(onMenu: () => void) { this.kit = new GameHud({ menu: onMenu }); document.body.classList.add("crumble"); this.kit.root.prepend(this.arrows.root, this.score.root, this.score.left, this.totals); this.kit.root.append(this.kos.root, this.rescue, this.strike); this.intro = new Intro(this.kit.root); }

  private cardOf(state: GameState, content: Content, view: View): Card {
    const m = content.modes[state.mode], l = content.levels[state.level], key = [state.mode, state.level, m?.name, l?.name, view.theme.id].join();
    if (key !== this.cardKey) {
      this.cardKey = key; const guns = m.health > 0, rounds = GAMES.crumble.rounds ?? {}, last = m.winBy === "last";
      this.card = {
        name: m.name, icon: (guns ? rounds.shootout : rounds.korace)?.icon ?? '<circle cx="12" cy="12" r="9"/>', colors: COLORS[view.theme.id],
        goal: guns ? (last ? "Be the last one alive!" : "Shoot them down!") : last ? "Be the last one up here!" : "Knock them off the edge!",
        tip: guns ? "Aim at somebody and keep shooting." : last ? "Keep hitting them until they fly off." : "Every hit makes them fly further.",
        about: guns ? "Walls hide you. Your health comes back when you stay out of trouble." : `The more hits somebody took, the further they fly.${m.starEvery > 0 ? " Grab the star to become a giant!" : ""}`,
      };
    }
    return this.card!;
  }

  /** `practice` is where the match is with that. While people practise, `state` is of the game in the small window. */
  update(state: GameState, content: Content, me: string, view: View, touch: boolean, down: (k: string) => boolean, dt: number, practice: number): void {
    const self = state.players.get(me), mode = content.modes[state.mode]; if (!mode) return;
    const live = state.phase === "playing", R = content.world.main, cd = R.cooldownScale, teams = mode.teams >= 2, byKos = mode.winBy === "kos" || mode.winBy === "none", guns = mode.health > 0;
    const race = !teams && mode.winBy === "kos" && mode.finale > 0;
    const places = teams && state.phase === "results" ? teamPlaces(state) : null;
    let i = 0; if (this.people.length > state.players.size) this.people.length = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = (this.people[i++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) });
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); s.points = byKos ? (id === me ? this.own(p.kos, live) : p.kos) : p.wins; s.out = !p.alive && !mode.respawn && live; s.falls = race ? p.falls : undefined;
      s.place = state.phase !== "results" ? undefined : places ? places.get(p.team) : race ? racePlace(state, p) : placeOf(state, p, byKos);
    }
    this.people.length = i;

    const scores = teams ? this.totals : this.score.root, board = live && !scores.hidden ? boxOf(scores) : null;
    const top = live && this.kit.root.querySelector(".gh-clock:not([hidden])"), clock = top ? boxOf(top) : null;
    const covered = (rect: DOMRect | null | undefined, at: { x: number; y: number }) =>
      rect && at.x > rect.left - 20 && at.x < rect.right + 20 && at.y > rect.top && at.y < rect.bottom + 30;
    this.heads.clear(); let n = 0;
    for (const [id, p] of state.players) {
      if (!((p.alive && p.fall === 0) || (p.ghost && id === me)) || view.hidden.has(id)) continue;
      const a = view.spot(id); if (!a) continue;
      const at = view.toScreen(a.x, view.plateOf(id), a.y);
      if (id !== me && live) {
        if (at.x < 4 || at.x > innerWidth - 4 || at.y < 25 || at.y > innerHeight + 30) continue;
        if (covered(board, at) || covered(clock, at)) continue;
      }
      const h = (this.spots[n++] ??= { x: 0, y: 0 }); h.x = at.x; h.y = at.y; this.heads.set(id, h);
    }
    this.apart(innerHeight < 480 ? 30 : Math.max(34, innerHeight * 0.042), dt);

    const actions = this.actions(content, self, cd, down, touch), left = mode.timeLimit ? Math.max(0, mode.timeLimit - state.timer) : null, falling = !guns && warnEdge(state);
    this.haunts = self?.ghost ? this.haunts + dt : 0;
    this.ended = state.phase === "results" ? this.ended + dt : 0;
    if (live && falling && this.said !== "edge") { this.said = "edge"; if (!self?.ghost) this.kit.call("The edge is falling!", { small: "Stay in the middle", color: "#ff5a3c", seconds: 1.8 }); }
    if (live && isFinale(mode, state.timer) && !this.last) { this.last = true; this.kit.call("Double points!", { small: "Every knockout counts twice", color: "#ffc23a", seconds: 2.2 }); sounds.up(); }
    if (view.leader !== this.leader) { this.leader = view.leader; if (live && view.leader && view.leader !== me && mode.crown && state.timer - this.told > 5) { this.told = state.timer; this.kit.tell(view.leader, "has the crown"); } }
    if (!live) { this.booed = false; this.told = -9; this.said = ""; this.last = false; if (!view.finishing) this.kos.clear(); }
    // A round of the big game has a card that says what it is about. Otherwise the first time shows pictures, and after that only the name.
    const before = state.phase === "countdown" ? state.timer - mode.countdown : 0, round = !!stakeOf(), taught = practice !== PRACTICE.none, card = this.cardOf(state, content, view);
    // Where people practise the pictures would only say it again, and whoever knows the game gets the card that everybody knows. They come when practice is off.
    const own = !round && !taught, picking = before > (taught ? mode.introTime : 0) + 0.02;
    document.body.classList.toggle("own-card", own);
    this.intro.update(state.phase !== "countdown" || !own || before > mode.introTime ? "" : before > 0.02 ? "how" : state.timer > 3.05 ? "name" : "", card.name, card.goal, card.colors);
    // The kit keeps your arrow beside its own card, which is not there. Over the name of the place it would point at nothing.
    card.interactive = own; if (this.intro.named) this.heads.delete(me);
    this.kit.update({
      phase: view.finishing && state.phase === "results" ? "playing" : picking ? "lobby" : state.phase, timer: state.timer, me, touch, card, people: this.people, actions, heads: this.heads, clock: live ? left : view.finishing && left !== null ? 0 : null, hold: this.ended > 0 && this.ended < 2.4,
      music: mode.winBy !== "none" && { theme: "drive", from: mode.finale || 30 },
      line: !live ? "" : self?.ghost ? this.haunts < FIRST || this.booed ? "" : (touch ? "Tap Boo near somebody" : padOn() ? `${hint("Left click")} near somebody scares them` : "Click near somebody to scare them") : self && !self.inGame ? "You are in the next round" : view.warned && !guns ? "Get off the edge!" : self && self.giant > 0 ? `Giant for ${Math.ceil(self.giant)}` : "",
      winner: state.phase === "results" && (teams || state.winner === "Draw") ? state.winner.split(" wins")[0] : undefined, ...series(state, mode, TEAM_NAMES),
      badge: (id) => { const p = state.players.get(id); if (p?.ghost && id === me) return "You"; return !p || p.ghost || !p.alive ? "" : p.maxHp > 0 ? String(Math.ceil(p.hp)) : `${Math.round(p.dmg)}%`; },
    }, dt);
    view.free = taught && !picking ? this.kit.free : null;
    this.kos.update(state, content, dt); this.score.update(this.people, me, live && !teams && mode.winBy !== "none", dt, mode.winBy === "last" && !mode.respawn);
    this.arrows.update(this.people, me, live, touch ? 4 : 6, (id) => { const p = state.players.get(id), a = view.spot(id); if (!p?.alive || p.fall > 0 || !a || view.hidden.has(id)) return null; const at = view.toScreen(a.x, 0.9, a.y), o = view.spot(me); return { x: at.x, y: at.y, far: o ? Math.hypot(a.x - o.x, a.y - o.y) : 0 }; }, dt);
    this.versus(state, live ? teamsIn(mode, state.split) : 0, byKos);
    if (touch) { const b = document.querySelectorAll<HTMLElement>("#touch .act"); if (actions[1].label) this.kit.dress(b[0], actions[1].label, actions[1].sign); this.kit.dress(b[1], "Wall", "cover"); this.kit.dress(b[2], actions[3].label, actions[3].sign); }
    this.colour(mode.health); this.fly(view, dt);
    this.rescue.hidden = !view.canSave;
    document.body.classList.toggle("rescuing", view.canSave);
    if (view.canSave && self) {
      setText(this.rescue, touch ? "Tap Dash!" : `${hint("Space")} to save!`);
      this.rescue.style.setProperty("--time", String(Math.max(0, 1 - self.fall / R.edgeSave)));
    }
    const hit = this.impact;
    this.strike.hidden = !live || hit.time <= 0;
    if (hit.time > 0) {
      const at = view.toScreen(hit.x, 1, hit.y);
      this.strike.style.transform = `translate(${at.x}px,${at.y}px) translate(-50%,-50%) rotate(45deg) scale(${1 + hit.time * 2})`;
      this.strike.style.opacity = String(Math.min(1, hit.time * 15)); hit.time -= dt;
    }
    // The edge of the screen glows when you are badly hurt, and when there is no floor left.
    const hurt = self?.alive && state.phase !== "lobby" ? (self.maxHp > 0 ? Math.max(0, 1 - self.hp / self.maxHp / 0.6) : Math.min(0.75, Math.max(0, (self.dmg - 90) / 110))) : 0, value = (hurt * (0.8 + 0.2 * Math.sin(performance.now() / 160))).toFixed(2);
    if (this.hurt.style.opacity !== value) this.hurt.style.opacity = value;
  }

  private actions(content: Content, self: Player | undefined, cd: number, down: (k: string) => boolean, touch: boolean): Action[] {
    if (!self) return [];
    const C = content.classes[self.cls] ?? Object.values(content.classes)[0], W = content.world.main, click = padOn() ? "Left click" : "Click";
    if (self.ghost) return [{ label: "Boo", key: click, sign: "boo", ready: 1 - self.dashCd / Math.max(0.01, W.ghostCooldown * cd), down: down("a") }, { label: "", key: "" }, { label: "", key: "" }, { label: touch ? "Boo" : "", key: "", sign: "boo" }];
    const ready = (s: Slot | undefined, id: string) => { const w = content.weapons[id]; return !w || !s ? 1 : s.reload > 0 ? 1 - s.reload / Math.max(0.01, w.reload * cd) : w.magazine > 0 ? 1 : 1 - s.cd / Math.max(0.01, cd / w.fireRate); };
    const first = content.weapons[self.a?.weapon ?? ""], second = content.weapons[self.b?.weapon ?? ""];
    const huge = self.giant > 0;
    return [
      { label: huge ? "Slam" : first ? "Shoot" : "", key: click, how: huge ? "Slam" : "Shoot", sign: huge ? "hit" : first?.blastRadius ? "launch" : "shoot", ready: huge ? 1 : ready(self.a, self.a?.weapon), down: down("a") },
      { label: huge ? "" : second?.name ?? "", key: "Q", sign: signFor(second?.name ?? "") as Sign, ready: ready(self.b, self.b?.weapon), down: down("b") },
      { label: !huge && C?.barrierMax ? "Wall" : "", key: "E", sign: "cover", ready: 1 - self.barrierCd / Math.max(0.01, (C?.barrierCooldown ?? 1) * cd), down: down("barrier") },
      { label: "Dash", key: "Space", how: "Dash into them", sign: "dash", ready: 1 - self.dashCd / Math.max(0.01, (C?.dashCooldown ?? 1) * cd), down: down("dash") },
    ];
  }

  /** The own points wait for the card of the knockout, so that good news comes one at a time. */
  private lift = new Map<string, number>();
  /** Two people close together: the name of the one at the back goes up, so that you can read both. */
  private apart(high: number, dt: number): void {
    const k = Math.min(1, dt * 12);
    for (const [id, a] of this.heads) {
      let up = 0; for (const [other, b] of this.heads) { if (other === id || b.y < a.y || (b.y === a.y && other < id)) continue; const near = Math.min(1, (high * 1.7 - Math.abs(a.x - b.x)) / 14), over = high - (b.y - a.y); if (near > 0 && over > 0) up = Math.max(up, over * near); }
      this.lift.set(id, (this.lift.get(id) ?? 0) + (up - (this.lift.get(id) ?? 0)) * k);
    }
    for (const [id, a] of this.heads) a.y -= this.lift.get(id) ?? 0;
  }
  private own(kos: number, live: boolean): number { if (kos < this.shown || !live || !this.kos.holds) this.shown = kos; return this.shown; }
  /** A dash in the air brought somebody back. */
  saved(a: { x: number; y: number }, mine: boolean): void { this.saves++; this.pop(mine ? "Phew!" : "Saved!", a.x, a.y, "#9af4ff", mine ? 1.7 : 1.1); }

  /** Team points or round wins, even when the round has no clock. */
  private versus(state: GameState, teams: number, byKos: boolean): void {
    if (this.sides.length !== teams) {
      this.totals.hidden = !teams;
      this.sides = Array.from({ length: teams }, (_, i) => {
        const e = el("span", { className: "side" }, el("b"));
        e.style.setProperty("--c", TEAM_COLORS[i + 1]);
        return e;
      });
      this.totals.replaceChildren(...this.sides);
    }
    for (let i = 0; i < this.sides.length; i++) {
      let sum = byKos ? 0 : state.teamWins[i + 1] ?? 0; if (byKos) for (const p of state.players.values()) if (p.inGame && p.team === i + 1) sum += p.kos;
      const b = this.sides[i].firstElementChild!, text = String(sum); if (b.textContent === text) continue;
      const first = b.textContent === ""; b.textContent = text; if (!first) { b.classList.remove("jump"); void (b as HTMLElement).offsetWidth; b.classList.add("jump"); }
    }
  }

  /** The number above somebody turns from white to red, and jumps when it goes up. */
  private colour(full: number): void {
    if (this.tags.length !== document.getElementsByClassName("gh-tag").length) this.tags = [...document.querySelectorAll<HTMLElement>(".gh-tag > b:first-child")];
    for (const b of this.tags) {
      const text = b.textContent ?? "", was = this.heat.get(b); if (text === was || !text) continue;
      this.heat.set(b, text); const v = parseInt(text), old = parseInt(was || "0"), h = full > 0 ? Math.max(0, 1 - v / full) : Math.min(1, v / 150);
      b.style.color = Number.isNaN(v) ? "#fff" : `hsl(${Math.round(54 - 54 * h)} 100% ${Math.round(96 - 36 * Math.min(1, h * 1.3))}%)`;
      if (was && (full > 0 ? v < old : v > old)) { b.classList.remove("jump"); void b.offsetWidth; b.classList.add("jump"); }
    }
  }

  /** A word that flies up from somewhere on the field. */
  pop(text: string, x: number, y: number, color: string, big = 1): void {
    if (this.pops.length > 14) this.pops.shift()!.e.remove();
    const e = el("div", { className: "pop" }, text); e.style.color = color; e.style.fontSize = `calc(${Math.round(20 * big)} * var(--u))`; this.plates.append(e); this.pops.push({ e, x, y, t: 0, up: 2.6 });
  }
  private fly(view: View, dt: number): void {
    this.pops = this.pops.filter((p) => {
      p.t += dt; if (p.t > 0.9) { p.e.remove(); return false; }
      const s = view.toScreen(p.x, p.up + p.t * 1.6, p.y), k = p.t < 0.12 ? 0.4 + p.t * 9 : Math.max(1, 1.48 - (p.t - 0.12) * 3);
      p.e.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - 36).toFixed(1)}px) translate(-50%, -50%) scale(${k.toFixed(2)})`; p.e.style.opacity = Math.min(1, (0.9 - p.t) * 4).toFixed(2); return true;
    });
  }

  /** `quiet`: somebody has not got it yet in practice, and then "You got it!" is enough for their first knockout. */
  event(f: Fx, state: GameState, me: string, view: View, quiet = false): void {
    // Whoever is out only haunts the others: a star or a giant is no longer about them.
    const over = document.body.classList.contains("gh-over") || !!state.players.get(me)?.ghost;
    if (f.k === "star" && !over) this.kit.call("Giant star!", { small: "Get there first", color: "#ffd23a", seconds: 1.2 });
    if (f.k === "giant" && !over) { const p = state.players.get(f.id); if (f.id === me) this.kit.call("You are huge!", { small: "Smash and ram", color: "#ffd23a", seconds: 1.5 }); else if (p) this.kit.call("Run!", { small: `${p.name} is a giant`, color: "#ff5a3c", seconds: 1.3 }); }
    if (f.k === "boo" && f.id === me && f.to.length) this.booed = true;
    if (f.k === "bonus" && f.id === me && !over) { this.kos.worth(f.of, f.n); if (f.crown) this.kit.call("Crown down!", { color: "#ffd23a", seconds: 1.2 }); }
    if (f.k === "fall" || f.k === "down") {
      const by = f.by !== f.id ? f.by : ""; this.kit.by(f.id, by); if (document.body.classList.contains("gh-over") || state.phase !== "playing") return;
      if (f.id === me) this.kos.lost(by); else if (by === me) { if (!quiet) this.kos.got(f.id); } else if (by && state.players.size < 9) this.kit.tell(by, "KO", f.id);
    }
    if (f.k === "hit" && f.by === me && f.id !== me && !view.hidden.has(f.id)) {
      this.impact.x = f.x; this.impact.y = f.y; this.impact.time = 0.16;
    }
    if (f.k === "hit" && f.off && f.power > 5 && (f.by === me || f.id === me)) { const a = view.spot(f.id); if (a) this.pop(f.power > 9 ? "Smash!" : "Pow!", a.x, a.y, "#ffffff", Math.min(1.7, 0.8 + f.power / 12)); }
  }
}

/** Who won, as the rules said it. The others come after that by their score. */
function placeOf(state: GameState, p: Player, byKos: boolean): number {
  if (state.winner.startsWith(`${p.name} wins`)) return 1;
  let place = 2; for (const o of state.players.values()) if (o.inGame && o !== p && !state.winner.startsWith(`${o.name} wins`) && (byKos ? o.kos > p.kos : o.wins > p.wins || (o.wins === p.wins && o.kos > p.kos))) place++;
  return state.winner === "Draw" ? place - 1 : place;
}
