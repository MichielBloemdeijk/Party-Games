import * as THREE from "three";
import { TEAM_COLORS } from "../../../core/client/character.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { ladderOf } from "../goals.ts";
import type { Fx, PaintState, Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { zoneColor } from "./objectives.ts";
import type { PaintView, Place } from "./view.ts";

interface Mark { root: HTMLElement; text: HTMLElement; far: HTMLElement; key: string }
interface Spot { key: string; x: number; y: number; z: number; text: string; color: string; by?: string; take?: number; hot?: boolean; near?: number }

/** Signs on the screen for the places that a mode is about, also when they are behind a wall or behind you, and a row of them below the clock. */
export class Marks {
  readonly row = el("div", { id: "goals", hidden: true });
  private readonly over = el("div", { id: "marks" });
  private readonly marks = new Map<string, Mark>();
  private readonly chips = new Map<string, { root: HTMLElement; text: HTMLElement }>();
  private v = new THREE.Vector3();
  constructor(into: HTMLElement) { into.append(this.over); }

  /** Where everybody has to be. */
  private spots(state: PaintState, self: Player, me: string, pos: (id: string, p: Player) => Place): Spot[] {
    const out: Spot[] = [];
    for (const [n, z] of state.zones) if (z.on) out.push({ key: `z${n}`, x: z.x, y: z.y, z: z.z + 1.7, text: state.zones.size && [...state.zones.values()].filter((q) => q.on).length === 1 && [...state.zones.values()].some((q) => !q.on) ? "★" : n, color: zoneColor(z.team), by: zoneColor(z.by), take: z.take, hot: z.fight || (z.team === self.team && !!z.by && z.by !== z.team), near: z.r });
    for (const [t, f] of state.flags) {
      if (f.by === me) continue;
      const by = f.by ? state.players.get(f.by) : undefined, at = by ? pos(f.by, by) : f, own = Number(t) === self.team, mate = by && by.team === self.team;
      out.push({ key: `f${t}`, x: at.x, y: at.y, z: at.z + 2.7, text: own ? (f.home ? "⚑" : by ? "Stop!" : "Return") : mate ? "Help" : "⚑", color: TEAM_COLORS[Number(t)], hot: own && !f.home, near: 1.5 });
    }
    return out;
  }

  update(state: PaintState, content: Content, me: string, view: PaintView, pos: (id: string, p: Player) => Place, show: boolean): void {
    const self = state.players.get(me), mode = content.modes[state.mode], on = show && !!self?.inGame, list = on && self.alive ? this.spots(state, self, me, pos) : [];
    if (this.over.hidden === on) this.over.hidden = !on;
    const live = new Set(list.map((s) => s.key));
    for (const [k, m] of this.marks) if (!live.has(k)) { m.root.remove(); this.marks.delete(k); }
    const W = innerWidth, H = innerHeight, cam = view.camera, edge = Math.min(W, H) * 0.075 + 14, top = Math.min(150, H * 0.24), low = H * (W < H ? 0.62 : 0.74);
    for (const s of list) {
      let m = this.marks.get(s.key);
      if (!m) { const text = el("b"), far = el("small"); m = { root: el("div", { className: "mark" }, el("i"), text, far), text, far, key: "" }; this.marks.set(s.key, m); this.over.append(m.root); }
      const d = Math.hypot(s.x - self!.x, s.y - self!.y), v = this.v.set(s.x, s.z, s.y).applyMatrix4(cam.matrixWorldInverse), behind = v.z > -0.1;
      v.applyMatrix4(cam.projectionMatrix);
      let x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
      // Behind you everything is turned around, and it has to go to a side.
      if (behind) { x = x > W / 2 ? edge : W - edge; y = low; }
      const out = behind || x < edge || x > W - edge;
      x = Math.max(edge, Math.min(W - edge, x)); y = Math.max(top, Math.min(low, y));
      const mid = Math.hypot(x - W / 2, y - H / 2), inside = d < (s.near ?? 0);
      const key = `${s.text}${s.color}${s.by}${s.hot}${out}`;
      if (key !== m.key) { m.key = key; setText(m.text, s.text); m.root.style.setProperty("--c", s.color); m.root.style.setProperty("--by", s.by ?? s.color); m.root.classList.toggle("hot", !!s.hot); m.root.classList.toggle("out", out); m.root.classList.toggle("word", s.text.length > 1); }
      m.root.style.setProperty("--take", `${Math.round((s.take ?? 0) * 100)}%`);
      setText(m.far, d > 6 ? `${Math.round(d)} m` : "");
      m.root.style.opacity = inside ? "0" : mid < 80 ? "0.35" : "0.92";
      m.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
    this.chipRow(state, content, me, self, on ? mode : undefined);
  }

  /** The state of everything in one row. */
  private chipRow(state: PaintState, content: Content, me: string, self: Player | undefined, mode: Content["modes"][string] | undefined): void {
    const chips: { key: string; text: string; color: string; by?: string; take?: number; flag?: boolean; wide?: boolean }[] = [];
    if (mode && self) {
      if (mode.goal === "zones" || mode.goal === "battle") for (const [n, z] of state.zones) chips.push({ key: n, text: n, color: zoneColor(z.team), by: zoneColor(z.by), take: z.take });
      if (mode.goal === "hill") { const every = content.goals.main.hillMove; chips.push({ key: "hill", text: `Moves in ${Math.max(1, Math.ceil(every - (state.timer % every)))}`, color: "#ffffff", wide: true }); }
      if (mode.goal === "flags") for (const [t, f] of state.flags) chips.push({ key: `f${t}`, text: f.home ? "Home" : f.by === me ? "You have it" : f.by ? "Taken" : "On the ground", color: TEAM_COLORS[Number(t)], flag: true, wide: true });
      if (mode.goal === "ladder") { const all = ladderOf(content), i = all.indexOf(self.kit); if (i >= 0) chips.push({ key: "gun", text: `Gun ${i + 1} of ${all.length}`, color: "#ffffff", wide: true }); }
      if (mode.goal === "infected") { const sick = self.team === 1, begun = [...state.players.values()].some((p) => p.inGame && p.team === 1); chips.push({ key: "sick", text: !begun ? `Infection in ${Math.max(1, Math.ceil(content.goals.main.infectAfter - state.timer))}` : sick ? "Get them all" : "Stay clean", color: "#ffffff", wide: true }); }
    }
    if (this.row.hidden !== !chips.length) this.row.hidden = !chips.length;
    for (const [k, c] of this.chips) if (!chips.some((x) => x.key === k)) { c.root.remove(); this.chips.delete(k); }
    for (const c of chips) {
      let v = this.chips.get(c.key);
      if (!v) { const text = el("span"); v = { root: el("b", {}, ...(c.flag ? [sign("flag")] : []), text), text }; v.root.classList.toggle("wide", !!c.wide); this.chips.set(c.key, v); this.row.append(v.root); }
      setText(v.text, c.text);
      const css = `--c:${c.color};--by:${c.by ?? c.color};--take:${Math.round((c.take ?? 0) * 100)}%`;
      if (v.root.dataset.css !== css) { v.root.dataset.css = css; v.root.style.cssText = css; }
    }
  }
}

type Say = (text: string, o: { small?: string; color?: string; seconds?: number }, rank: number) => void;
const GOOD = "#ffc94d", BAD = "#ff6b5e";
/** What everybody has to know about the goal of a mode. Returns the jingle that goes with it. */
export function announce(f: Fx, state: PaintState, content: Content, me: string, say: Say, tell: (who: string, text: string, other?: string) => void): "reward" | "warning" | "tick" | "" {
  const self = state.players.get(me), mine = (team: number) => !!self && self.team === team;
  switch (f.k) {
    case "gun": {
      const p = state.players.get(f.id), all = ladderOf(content), i = all.indexOf(p?.kit ?? "");
      if (f.id !== me) { if (f.up && i === all.length - 1) { tell(f.id, "has the last gun!"); return "warning"; } return ""; }
      say(f.up ? `${content.kits[p?.kit ?? ""]?.name ?? "Next gun"}!` : "One gun back!", { small: f.up && i === all.length - 1 ? "The last one! One more splat" : "", color: f.up ? GOOD : BAD, seconds: 1.3 }, 5);
      return f.up ? "reward" : "warning";
    }
    case "broke":
      if (f.id === me) { say("Broke!", { small: `The can took all ${f.n} of your points`, color: BAD, seconds: 2 }, 5); return "warning"; }
      tell(f.by, `took all ${f.n} points from`, f.id); return f.by === me ? "reward" : "";
    case "infected": {
      const left = [...state.players.values()].filter((p) => p.inGame && p.team === 2).length;
      if (f.id === me) { say("You are infected!", { small: "Now get the others with your roller", color: "#8bc34a", seconds: 2.2 }, 5); return "warning"; }
      if (!f.by && self?.team === 2) say("They are among us!", { small: "Don't let them touch you", color: "#8bc34a", seconds: 2 }, 4);
      else if (left === 1 && self?.team === 2) say("You are the last one!", { small: "Stay clean until the end", color: GOOD, seconds: 2.2 }, 4);
      tell(f.id, "is infected"); return f.by ? "tick" : "warning";
    }
    case "zone":
      if (mine(f.team)) { say(`You have ${f.n}!`, { color: GOOD, seconds: 1.1 }, 2); return "reward"; }
      if (mine(f.from)) { say(`You lost ${f.n}`, { color: BAD, seconds: 1.1 }, 2); return "warning"; }
      return "";
    case "hill": say("Hot spot moved!", { small: "Follow the star", color: GOOD, seconds: 1.6 }, 3); return "warning";
    case "flag": {
      const own = mine(f.team), name = state.players.get(f.id)?.name ?? "";
      if (f.what === "taken") { if (f.id === me) say("You have the flag!", { small: "Run home", color: GOOD, seconds: 1.8 }, 5); else if (own) say("Your flag is gone!", { small: `${name} has it`, color: BAD, seconds: 1.6 }, 3); else tell(f.id, "has the flag!"); return own ? "warning" : "reward"; }
      if (f.what === "dropped") { tell(f.id, "lost the flag"); return "tick"; }
      if (f.what === "back") { if (own) say("Your flag is back!", { small: f.id && f.id !== me ? `Thanks to ${name}` : "", color: GOOD, seconds: 1.2 }, 2); return "tick"; }
      say(own ? "They scored!" : f.id === me ? "You scored!" : "Your team scored!", { small: f.id === me ? "" : name, color: own ? BAD : GOOD, seconds: 1.8 }, 5);
      return own ? "warning" : "reward";
    }
    case "tag":
      if (f.id !== me) return "";
      say(f.own ? "Denied!" : "Confirmed!", { small: f.own ? "No point for them" : "+1 for your team", color: f.own ? "#7dffea" : GOOD, seconds: 0.9 }, 3);
      return "reward";
    default: return "";
  }
}
