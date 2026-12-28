import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { TEAM_COLORS, colorOf, skinOf } from "../../../core/client/character.ts";
import { el } from "../../../core/client/dom.ts";
import { GameHud, type Action, type Card, type Someone } from "../../../core/client/game-hud.ts";
import { signFor, type Sign } from "../../../core/client/game-signs.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import { GAMES } from "../../../core/client/games.ts";
import type { Slot } from "../../../core/shared/schema.ts";
import type { Fx, GameState, Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { isFinale } from "../stakes.ts";
import type { ThemeId } from "./themes.ts";
import type { View } from "./view.ts";

/** For the card before the start: a deep colour, a darker one, and one that jumps out. */
const COLORS: Record<ThemeId, [string, string, string]> = {
  meadow: ["#2f9e44", "#1b5e3a", "#ffd23e"], blossom: ["#e0487f", "#8e2456", "#ffe27a"], ice: ["#2f86e0", "#1d3f94", "#7dfcff"],
  lava: ["#e2471f", "#7a1a22", "#ffc23a"], ruins: ["#df7f2c", "#8a4222", "#7df0e2"], city: ["#7a45e0", "#37207e", "#ff6ac0"],
};

/** What the game says on the screen of core/client/game-hud.ts, a red edge when you are badly hurt, and numbers that fly off a hit. */
export class Hud {
  readonly kit: GameHud;
  private people: Someone[] = []; private heads = new Map<string, { x: number; y: number }>(); private spots: { x: number; y: number }[] = [];
  private card: Card | null = null; private cardKey = "";
  private said = ""; private last = false; private leader = ""; private ended = 0; private told = -9; private sides: HTMLElement[] = []; private tags: HTMLElement[] = []; private heat = new WeakMap<HTMLElement, string>();
  private pops: { e: HTMLElement; x: number; y: number; t: number; up: number }[] = [];
  private hurt = document.getElementById("hurt")!; private plates = document.getElementById("plates")!;

  constructor(onMenu: () => void) { this.kit = new GameHud({ menu: onMenu }); }

  private cardOf(state: GameState, content: Content, view: View): Card {
    const m = content.modes[state.mode], l = content.levels[state.level], key = [state.mode, state.level, m?.name, l?.name, view.theme.id].join();
    if (key !== this.cardKey) {
      this.cardKey = key; const guns = m.health > 0, rounds = GAMES.crumble.rounds ?? {}, last = m.winBy === "last";
      this.card = {
        name: l?.name ?? m.name, icon: (guns ? rounds.shootout : rounds.korace)?.icon ?? '<circle cx="12" cy="12" r="9"/>', colors: COLORS[view.theme.id],
        goal: guns ? (last ? "Be the last one alive!" : "Shoot them down!") : last ? "Be the last one up here!" : "Knock them off the edge!",
        about: guns ? "Walls hide you. Your health comes back when you stay out of trouble." : `The more hits somebody took, the further they fly.${m.starEvery > 0 ? " Grab the star to become a giant!" : ""}`,
      };
    }
    return this.card!;
  }

  update(state: GameState, content: Content, me: string, view: View, touch: boolean, down: (k: string) => boolean, dt: number): void {
    const self = state.players.get(me), mode = content.modes[state.mode]; if (!mode) return;
    const live = state.phase === "playing", R = content.world.main, cd = R.cooldownScale, teams = mode.teams >= 2, byKos = mode.winBy === "kos" || mode.winBy === "none", guns = mode.health > 0;
    let i = 0; if (this.people.length > state.players.size) this.people.length = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = (this.people[i++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) });
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); s.points = byKos ? p.kos : p.wins; s.out = !p.alive && !mode.respawn && live; s.place = state.phase === "results" ? placeOf(state, p, teams, byKos) : undefined;
    }
    this.people.length = i;

    this.heads.clear(); let n = 0;
    for (const [id, p] of state.players) {
      if (!((p.alive && p.fall === 0) || p.ghost) || view.hidden.has(id)) continue;
      const a = view.spot(id); if (!a) continue; const at = view.toScreen(a.x, view.plateOf(id), a.y), h = (this.spots[n++] ??= { x: 0, y: 0 }); h.x = at.x; h.y = at.y; this.heads.set(id, h);
    }

    const actions = this.actions(content, self, cd, down, touch), left = mode.timeLimit ? Math.max(0, mode.timeLimit - state.timer) : null, falling = !guns && mode.crumbleAfter > 0 && state.timer > mode.crumbleAfter - 3.5;
    this.ended = state.phase === "results" ? this.ended + dt : 0;
    if (live && falling && this.said !== "edge") { this.said = "edge"; this.kit.call("The edge is falling!", { small: "Stay in the middle", color: "#ff5a3c", seconds: 1.8 }); }
    if (live && isFinale(mode, state.timer) && !this.last) { this.last = true; this.kit.call("Double points!", { small: "Every knockout counts twice", color: "#ffc23a", seconds: 2.2 }); sounds.up(); }
    if (view.leader !== this.leader) { this.leader = view.leader; if (live && view.leader && view.leader !== me && mode.crown && state.timer - this.told > 5) { this.told = state.timer; this.kit.tell(view.leader, "has the crown"); } }
    if (!live) { this.told = -9; this.said = ""; this.last = false; }
    this.kit.update({
      phase: state.phase, timer: state.timer, me, touch, card: this.cardOf(state, content, view), people: this.people, actions, heads: this.heads, clock: live ? left : null, hold: this.ended > 0 && this.ended < 1.7,
      line: !live ? "" : self?.ghost ? (touch ? "Tap Boo near somebody" : "Click near somebody to scare them") : self && !self.inGame ? "You are in the next round" : view.warned && !guns ? "Get off the edge!" : self && self.giant > 0 ? `Giant for ${Math.ceil(self.giant)}` : "",
      winner: state.phase === "results" && teams ? state.winner.split(" wins")[0] : undefined,
      badge: (id) => { const p = state.players.get(id); return !p || p.ghost || !p.alive ? "" : p.maxHp > 0 ? String(Math.ceil(p.hp)) : `${Math.round(p.dmg)}%`; },
    }, dt);
    this.versus(state, teams && live ? mode.teams : 0, byKos);
    if (touch) { const b = document.querySelectorAll<HTMLElement>("#touch .act"); if (actions[1].label) this.kit.dress(b[0], actions[1].label, actions[1].sign); this.kit.dress(b[1], "Wall", "cover"); this.kit.dress(b[2], actions[3].label, actions[3].sign); }
    this.colour(mode.health); this.fly(view, dt);
    // The edge of the screen glows when you are badly hurt, and when there is no floor left.
    const hurt = self?.alive && state.phase !== "lobby" ? (self.maxHp > 0 ? Math.max(0, 1 - self.hp / self.maxHp / 0.6) : Math.min(0.75, Math.max(0, (self.dmg - 90) / 110))) : 0, value = (hurt * (0.8 + 0.2 * Math.sin(performance.now() / 160))).toFixed(2);
    if (this.hurt.style.opacity !== value) this.hurt.style.opacity = value;
  }

  private actions(content: Content, self: Player | undefined, cd: number, down: (k: string) => boolean, touch: boolean): Action[] {
    if (!self) return [];
    const C = content.classes[self.cls] ?? Object.values(content.classes)[0], W = content.world.main;
    if (self.ghost) return [{ label: "Boo", key: "Click", sign: "boo", ready: 1 - self.dashCd / Math.max(0.01, W.ghostCooldown * cd), down: down("a") }, { label: "", key: "" }, { label: "", key: "" }, { label: touch ? "Boo" : "", key: "", sign: "boo" }];
    const ready = (s: Slot | undefined, id: string) => { const w = content.weapons[id]; return !w || !s ? 1 : s.reload > 0 ? 1 - s.reload / Math.max(0.01, w.reload * cd) : w.magazine > 0 ? 1 : 1 - s.cd / Math.max(0.01, cd / w.fireRate); };
    const first = content.weapons[self.a?.weapon ?? ""], second = content.weapons[self.b?.weapon ?? ""];
    return [
      { label: first ? "Shoot" : "", key: "Click", how: "Shoot", sign: first?.blastRadius ? "launch" : "shoot", ready: ready(self.a, self.a?.weapon), down: down("a") },
      { label: second?.name ?? "", key: "Q", sign: signFor(second?.name ?? "") as Sign, ready: ready(self.b, self.b?.weapon), down: down("b") },
      { label: C?.barrierMax ? "Wall" : "", key: "E", sign: "cover", ready: 1 - self.barrierCd / Math.max(0.01, (C?.barrierCooldown ?? 1) * cd), down: down("barrier") },
      { label: "Dash", key: "Space", how: "Dash into them", sign: "dash", ready: 1 - self.dashCd / Math.max(0.01, (C?.dashCooldown ?? 1) * cd), down: down("dash") },
    ];
  }

  /** What every team has, on both sides of the clock. */
  private versus(state: GameState, teams: number, byKos: boolean): void {
    if (this.sides.length !== teams) {
      for (const e of this.sides) e.remove();
      const clock = document.querySelector(".gh-clock")!; this.sides = Array.from({ length: teams }, (_, i) => { const e = el("div", { className: `side ${i % 2 ? "right" : "left"}` }, el("b")); e.style.setProperty("--c", TEAM_COLORS[i + 1]); e.style.setProperty("--n", String(i >> 1)); clock.prepend(e); return e; });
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
      b.style.color = `hsl(${Math.round(54 - 54 * h)} 100% ${Math.round(96 - 36 * Math.min(1, h * 1.3))}%)`;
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
      p.e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%) scale(${k.toFixed(2)})`; p.e.style.opacity = Math.min(1, (0.9 - p.t) * 4).toFixed(2); return true;
    });
  }

  event(f: Fx, state: GameState, me: string, view: View): void {
    const over = document.body.classList.contains("gh-over");
    if (f.k === "star" && !over) this.kit.call("Giant star!", { small: "Get there first", color: "#ffd23a", seconds: 1.5 });
    if (f.k === "giant" && !over) { const p = state.players.get(f.id); if (f.id === me) this.kit.call("You are huge!", { small: "Ram everybody off", color: "#ffd23a", seconds: 1.5 }); else if (p) this.kit.call("Run!", { small: `${p.name} is a giant`, color: "#ff5a3c", seconds: 1.3 }); }
    if (f.k === "bonus" && f.id === me && !over) { const a = view.spot(me); if (a) this.pop(`+${f.n}`, a.x, a.y, "#7dffb0", 2); if (f.crown) this.kit.call("Crown down!", { small: `${f.n} points for you`, color: "#ffd23a", seconds: 1.2 }); }
    if (f.k === "fall" || f.k === "down") {
      this.kit.by(f.id, f.by !== f.id ? f.by : "");
      if (f.k === "fall" && f.by === me && f.id !== me && !document.body.classList.contains("gh-over")) { const a = view.spot(f.id); if (a) this.pop("KO!", a.x, a.y, "#ffe14d", 2.6); }
    }
    if (f.k === "hit" && f.power > 5 && (f.by === me || f.id === me)) { const a = view.spot(f.id); if (a) this.pop(f.power > 9 ? "Smash!" : "Pow!", a.x, a.y, "#ffffff", Math.min(1.7, 0.8 + f.power / 12)); }
  }
}

/** Who won, as the rules said it. The others come after that by their score. */
function placeOf(state: GameState, p: Player, teams: boolean, byKos: boolean): number {
  if (state.winner.startsWith(`${teams ? `${TEAM_NAMES[p.team]} team` : p.name} wins`)) return 1;
  let place = 2; for (const o of state.players.values()) if (o.inGame && o !== p && !state.winner.startsWith(`${teams ? `${TEAM_NAMES[o.team]} team` : o.name} wins`) && (byKos ? o.kos > p.kos : o.wins > p.wins || (o.wins === p.wins && o.kos > p.kos))) place++;
  return state.winner === "Draw" ? place - 1 : place;
}
