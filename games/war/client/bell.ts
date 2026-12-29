import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { el } from "../../../core/client/dom.ts";
import { gameIcon, gameName } from "../../../core/client/long.ts";
import { face } from "../../../core/client/portraits.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { PLANS } from "../deck.ts";
import { LAWS, planetName } from "../spec.ts";
import { goalOf, task } from "./aim.ts";
import { art, medals } from "./cards.ts";
import type { Seen } from "../schema.ts";
import { helmTone } from "./helm-sounds.ts";
import type { WarView } from "./view.ts";

/**
 * The best moment of a turn: the bell. The map goes dark, and everybody's choice shoots out one by one. The busiest planet lights up,
 * the camera dives to it, and there is the game. Then who fights for the planet, and which laws hold.
 */
interface World { view: WarView; me: string; color(id: string): string; skin(id: string): SkinDef; tone(n: "bell" | "reveal" | "law" | "take"): void }
interface Way { id: string; from: number; to: number; at: number; line: SVGPathElement; glow: SVGPathElement; head: SVGCircleElement; done: boolean }
const NS = "http://www.w3.org/2000/svg", clamp = (v: number) => Math.min(1, Math.max(0, v)), ease = (t: number) => t * t * (3 - 2 * t);
/** When what happens, in seconds. `flies` is how long one route takes. */
const TIMES = { first: 0.5, routes: 1.5, flies: 0.55, light: 0.35, dive: 0.7, faces: 0.55, plans: 0.75, plan: 0.3, mine: 0.6, laws: 0.7, law: 0.38 } as const;
const quiet = matchMedia("(prefers-reduced-motion: reduce)");

export class Bell {
  private box = el("div", { id: "bell", hidden: true }); private night = el("div", { className: "night" }); private svg = document.createElementNS(NS, "svg"); private says = el("div", { className: "says" });
  private ways: Way[] = []; private t = 0; private on = false; private seen: Seen | null = null; private beats: { at: number; run(): void }[] = []; private top = el("div", { className: "ours" }); private secrets = el("div", { className: "secrets" }); private host = -1; private lit = 0; private slow = 1; private a = new THREE.Vector3(); private b = new THREE.Vector3();
  private readonly w: World;
  constructor(w: World) { this.w = w; this.box.append(this.night, this.svg, this.top, this.secrets, this.says); document.body.append(this.box); }
  /** `left` is how many seconds there are. In the last battle there are no routes: it only says what comes. */
  start(seen: Seen, left: number, battle: boolean): void {
    this.stop(); const r = seen.round; if (!r) return;
    this.on = this.w.view.hush = true; this.seen = seen; this.t = 0; this.host = battle ? -1 : seen.war.host; this.box.hidden = false; document.body.classList.add("belling");
    // The busiest planet comes last, so that everybody counts along.
    const go = battle ? [] : Object.entries(seen.choices).map(([id, to]) => ({ id, to, side: seen.war.sides.findIndex((s) => s.people.includes(id)) })).filter((x) => x.side >= 0).sort((x, y) => +(x.to === this.host) - +(y.to === this.host) || x.to - y.to);
    const gap = Math.min(0.32, TIMES.routes / Math.max(1, go.length));
    this.ways = go.map((x, i) => {
      const [glow, line] = [0, 1].map((k) => { const p = document.createElementNS(NS, "path"); p.setAttribute("pathLength", "1"); p.setAttribute("class", k ? "line" : "glow"); return p; }), head = document.createElementNS(NS, "circle"), g = document.createElementNS(NS, "g");
      g.style.setProperty("--own", this.w.color(x.id)); head.setAttribute("r", "5"); g.append(glow, line, head); this.svg.append(g);
      return { id: x.id, from: -1 - x.side, to: x.to, at: TIMES.first + i * gap, line, glow, head, done: false };
    });
    this.lit = battle || !go.length ? 0.4 : TIMES.first + go.length * gap + TIMES.flies;
    // One thing after another: the planet, the game, who fights, the secret plans, what you need, and the laws.
    const plans = battle ? [] : this.plans(seen), goal = battle ? null : goalOf(seen, this.w.me); let at = this.lit; this.beats = [{ at, run: () => { this.word(1); if (this.host >= 0) this.w.view.dive(this.host); } }];
    at += battle ? 0.1 : TIMES.dive * 0.75; this.beats.push({ at, run: () => this.word(2) }); at += TIMES.dive * 0.25 + TIMES.faces; this.beats.push({ at, run: () => this.word(3) });
    if (plans.length) { at += TIMES.plans; this.beats.push({ at, run: () => { this.secrets.append(...plans); this.w.tone("take"); } }); at += 0.45; plans.forEach((p, i) => this.beats.push({ at: at + i * TIMES.plan, run: () => { p.classList.add("open"); this.w.tone("law"); } })); at += plans.length * TIMES.plan; }
    if (goal) { at += TIMES.mine; this.beats.push({ at, run: () => { const p = seen.war.planets[goal.planet], name = (id: string) => (id === this.w.me ? "you" : seen.people[id]?.name ?? "somebody"); this.w.tone("reveal"); this.top.append(el("div", { className: "need" }, ...(seen.war.rules.economy ? [art(p.guest && p.owner < 0 && !p.hidden ? p.guest : p.great || p.building || p.kind)] : goal.rivals.length ? [el("div", { className: "foes" }, ...goal.rivals.slice(0, 3).map((id) => { const f = face(this.w.color(id), this.w.skin(id)); f.style.borderColor = this.w.color(id); return f; }))] : []), el("div", {}, el("small", {}, goal.how === "defend" ? "You defend" : goal.how === "take" ? "You want" : "You are on"), el("b", {}, planetName(goal.planet)), el("span", {}, task(goal, name))), ...(goal.how === "take" && goal.need < goal.count ? [medals(goal.count, goal.need)] : []))); } }); }
    at += TIMES.laws; for (let i = 0; i < r.laws.length; i++) this.beats.push({ at: at + i * TIMES.law, run: () => this.word(4 + i) });
    const long = at + r.laws.length * TIMES.law + 1.5;
    this.slow = Math.max(1, long / Math.max(2.5, left));
  }
  /** The plans that people made in secret, face down. Everybody's, and yours first. */
  private plans(seen: Seen): HTMLElement[] {
    const { war } = seen, me = war.sides.findIndex((s) => s.people.includes(this.w.me)), all = war.sides.map((s, k) => ({ s, k })).filter(({ s }) => s.plan).sort((a, b) => Number(b.k === me) - Number(a.k === me) || Number(b.s.foe === me && b.s.plan === "feud") - Number(a.s.foe === me && a.s.plan === "feud"));
    return all.slice(0, 7).map(({ s, k }) => {
      const id = s.people[0], foe = s.plan === "feud" && s.foe >= 0 ? war.sides[s.foe] : null, you = foe && s.foe === me, e = el("div", { className: `secret${k === me ? " me" : ""}${you ? " danger" : ""}` }, el("div", {}, el("i", { className: "back" }), el("i", { className: "front" }, art(s.plan as keyof typeof PLANS), el("b", {}, PLANS[s.plan as keyof typeof PLANS].name), ...(foe ? [el("small", {}, you ? "against you!" : `against ${seen.people[foe.people[0]]?.name ?? ""}`)] : []))), face(this.w.color(id), this.w.skin(id)), el("em", {}, k === me ? "You" : seen.people[id]?.name ?? ""));
      e.style.setProperty("--own", this.w.color(id)); return e;
    });
  }
  stop(): void { if (!this.on) return; this.on = this.w.view.hush = false; this.beats = []; this.top.replaceChildren(); this.secrets.replaceChildren(); this.ways = []; this.svg.replaceChildren(); this.says.replaceChildren(); this.box.hidden = true; this.box.classList.remove("out"); document.body.classList.remove("belling"); this.w.view.rush = 0; }
  /** The game loads: it goes away softly. */
  end(): void { if (!this.on || this.box.classList.contains("out")) return; this.box.classList.add("out"); setTimeout(() => { if (this.box.classList.contains("out")) this.stop(); }, 450); }
  private word(n: number): void {
    const { seen, w } = this, r = seen!.round!, big = this.says.append.bind(this.says);
    if (n === 1) { this.w.tone("reveal"); return; }
    if (n === 2) { this.w.tone("law"); this.box.classList.remove("hit"); void this.box.offsetWidth; this.box.classList.add("hit"); big(el("p", {}, this.host < 0 ? "Next" : "Everybody plays"), el("h1", { className: gameName(r.game).length > 15 ? "long" : "" }, gameIcon(r.game), el("span", {}, gameName(r.game)))); return; }
    if (n === 3) {
      if (this.host < 0) return;
      const who = Object.entries(seen!.choices).filter(([, at]) => at === this.host).map(([id]) => id), more = who.length - 8;
      if (who.length) big(el("div", { className: "fight" }, el("div", { className: "faces" }, ...who.slice(0, 8).map((id, i) => { const f = face(w.color(id), w.skin(id)), e = el("span", { className: id === w.me ? "me" : "" }, f, el("b", {}, id === w.me ? "You" : seen!.people[id]?.name ?? "")); e.style.setProperty("--own", w.color(id)); e.style.animationDelay = `${i * 0.09}s`; return e; }), ...(more > 0 ? [el("span", {}, el("b", {}, `+${more}`))] : [])), el("p", {}, who.length > 1 ? "fight for " : who[0] === w.me ? "go to " : "goes to ", el("b", {}, planetName(this.host)))));
      return;
    }
    const l = this.host < 0 ? undefined : seen!.war.planets[this.host].laws[n - 4], law = r.laws[n - 4]; if (!l && !law) return;
    const name = l?.law ?? law as keyof typeof LAWS, text = LAWS[name]; if (!text) return;
    let list = this.says.querySelector(".cards"); if (!list) { list = el("div", { className: "cards" }); big(list); }
    this.w.tone("law"); list.append(el("div", { className: "card" }, el("b", {}, l?.title || text[0]), el("span", {}, text[1]), ...(l?.by ? [el("small", {}, `by ${l.by === w.me ? "you" : seen!.people[l.by]?.name ?? "somebody"}`)] : [])));
  }
  update(dt: number, ready: boolean): void {
    if (!this.on || !ready) return;
    const { view } = this.w; this.t += dt * this.slow; const t = this.t, dive = this.host < 0 ? 0 : ease(clamp((t - this.lit - 0.1) / TIMES.dive));
    // The light: dark all over, then around the planet.
    const o = this.host < 0 ? null : view.spot(this.host, this.a), s = o && view.project(o), r = this.host < 0 ? 0 : view.sizeOf(this.host), lit = this.host < 0 ? 0 : clamp((t - this.lit) / TIMES.light);
    this.night.style.opacity = String(ease(clamp(t / 0.35)) * (1 - (software ? 0.6 : 0.12) * dive));
    // Without a graphics card a light that moves costs too much.
    if (!software) this.night.style.background = s && lit > 0 ? `radial-gradient(circle at ${s.x.toFixed(1)}px ${s.y.toFixed(1)}px, #0000 ${(r * 1.5 * lit).toFixed(1)}px, #050616c8 ${(r * (3.4 - dive) * lit + 40).toFixed(1)}px)` : "#050616c8";
    for (const w of this.ways) {
      const k = clamp((t - w.at) / TIMES.flies), g = w.line.parentElement as unknown as SVGGElement; g.style.display = k > 0 && dive < 0.98 ? "" : "none"; if (k <= 0) continue;
      g.style.opacity = String(1 - dive);
      if (!w.done) { w.done = true; helmTone("dust", 0.55, 0.62 * 1.06 ** (2 * this.ways.indexOf(w))); }
      const a = view.project(view.spot(w.from, this.a)), ax = a.x, ay = a.y, b = view.project(view.spot(w.to, this.b)), dx = b.x - ax, dy = b.y - ay, d = Math.hypot(dx, dy) || 1, r1 = view.sizeOf(w.to) * 1.25, n = this.ways.indexOf(w), bend = d * 0.16 * (n % 2 ? 1 : -1), cx = ax + dx / 2 - dy / d * bend, cy = ay + dy / 2 + dx / d * bend, ex = b.x - (b.x - cx) / Math.hypot(b.x - cx, b.y - cy) * r1, ey = b.y - (b.y - cy) / Math.hypot(b.x - cx, b.y - cy) * r1;
      const path = `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`, e = 1 - (1 - k) ** 2.4, u = 1 - e;
      for (const p of [w.line, w.glow]) { p.setAttribute("d", path); p.style.strokeDashoffset = String(u); }
      w.head.setAttribute("cx", (u * u * ax + 2 * u * e * cx + e * e * ex).toFixed(1)); w.head.setAttribute("cy", (u * u * ay + 2 * u * e * cy + e * e * ey).toFixed(1)); w.head.setAttribute("r", (5 + 9 * Math.sin(clamp((t - w.at - TIMES.flies) / 0.3) * Math.PI)).toFixed(1));
    }
    view.rush = quiet.matches ? 0 : Math.sin(dive * Math.PI) * 1.6;
    // As long as the game loads you come closer.
    if (dive >= 1 && view.goal.d > 9.5) view.goal.d *= 1 - Math.min(0.1, dt * 0.05);
    // One thing after another.
    while (this.beats.length && t >= this.beats[0].at) this.beats.shift()!.run();
  }
}
