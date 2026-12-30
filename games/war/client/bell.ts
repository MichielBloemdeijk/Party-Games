import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { el } from "../../../core/client/dom.ts";
import { gameIcon, gameName } from "../../../core/client/long.ts";
import { face } from "../../../core/client/portraits.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { PLANS, type Plan } from "../deck.ts";
import { LAWS } from "../spec.ts";
import { dutiesOf, dutyWords } from "./aim.ts";
import { art } from "./cards.ts";
import type { Seen } from "../schema.ts";
import { helmTone } from "./helm-sounds.ts";
import type { WarView } from "./view.ts";

/**
 * The bell. The map goes dark, and everybody's choice shoots out one by one. Then only what is about you: where you go and who is there,
 * and in red, with a dive to it, who comes for a planet of yours. Last the name of the game.
 */
interface World { view: WarView; me: string; color(id: string): string; skin(id: string): SkinDef; tone(n: "bell" | "reveal" | "law" | "take"): void }
interface Way { id: string; from: number; to: number; at: number; line: SVGPathElement; glow: SVGPathElement; head: SVGCircleElement; done: boolean }
const NS = "http://www.w3.org/2000/svg", clamp = (v: number) => Math.min(1, Math.max(0, v)), ease = (t: number) => t * t * (3 - 2 * t);
/** When what happens, in seconds. `flies` is how long one route takes, `own` and `red` how long you read about your own fight and an attack on you. */
const TIMES = { first: 0.25, routes: 0.7, flies: 0.45, light: 0.35, dive: 0.6, own: 1.25, red: 1.5, tactics: 0.6, tactic: 0.22, read: 0.9, game: 0.5, law: 0.25, last: 1.3 } as const;
const quiet = matchMedia("(prefers-reduced-motion: reduce)");

export class Bell {
  private box = el("div", { id: "bell", hidden: true }); private night = el("div", { className: "night" }); private svg = document.createElementNS(NS, "svg"); private says = el("div", { className: "says" }); private secrets = el("div", { className: "secrets" });
  private ways: Way[] = []; private t = 0; private on = false; private seen: Seen | null = null; private beats: { at: number; run(): void }[] = []; private host = -1; private lit = 0; /** When the camera left for this planet. */ private left = 0; private slow = 1; private a = new THREE.Vector3(); private b = new THREE.Vector3();
  private readonly w: World;
  constructor(w: World) { this.w = w; this.box.append(this.night, this.svg, this.secrets, this.says); document.body.append(this.box); }
  /** `left` is how many seconds there are. In the last battle there are no routes: it only says what comes. */
  start(seen: Seen, left: number, battle: boolean): void {
    this.stop(); const r = seen.round; if (!r) return;
    this.on = this.w.view.hush = true; this.seen = seen; this.t = 0; this.host = -1; this.left = 1e9; const { war } = seen, side = war.sides.findIndex((s) => s.people.includes(this.w.me)), duties = battle ? [] : dutiesOf(seen, this.w.me), told = duties.filter((d) => d.how !== "calm" && d.how !== "rest"); this.box.hidden = false; document.body.classList.add("belling");
    // Whoever comes for you goes last, so that you see them coming.
    const red = new Set(duties.filter((d) => d.how === "defend").map((d) => d.planet));
    const go = battle ? [] : Object.entries(seen.choices).map(([id, to]) => ({ id, to, side: seen.war.sides.findIndex((s) => s.people.includes(id)) })).filter((x) => x.side >= 0).sort((x, y) => +(red.has(x.to) && x.side !== side) - +(red.has(y.to) && y.side !== side) || x.to - y.to);
    const gap = Math.min(0.32, TIMES.routes / Math.max(1, go.length));
    this.ways = go.map((x, i) => {
      const [glow, line] = [0, 1].map((k) => { const p = document.createElementNS(NS, "path"); p.setAttribute("pathLength", "1"); p.setAttribute("class", k ? "line" : "glow"); return p; }), head = document.createElementNS(NS, "circle"), g = document.createElementNS(NS, "g");
      g.style.setProperty("--own", this.w.color(x.id)); head.setAttribute("r", "5"); g.append(glow, line, head); this.svg.append(g);
      return { id: x.id, from: -1 - x.side, to: x.to, at: TIMES.first + i * gap, line, glow, head, done: false };
    });
    this.lit = battle || !go.length ? 0.4 : TIMES.first + go.length * gap + TIMES.flies;
    // One thing after another: your own planet, everybody who comes for you, the tactics, the game, and the laws.
    let at = this.lit; this.beats = [];
    const name = (k: number) => (k === side ? "You" : war.sides[k].people.map((id) => seen.people[id]?.name ?? "").join(" and ")), people = (id: string) => (id === this.w.me ? "You" : seen.people[id]?.name ?? "somebody");
    for (const d of duties.slice(0, 3)) {
      const p = war.planets[d.planet], w = dutyWords(d, side, name, people, p.owner, p.hidden ? "" : p.guest), who = [...new Set([...d.raids.filter((r) => r.side !== side).flatMap((r) => war.sides[r.side].people.filter((id) => seen.choices[id] === d.planet)), ...(d.how === "take" ? d.home : [])])];
      this.beats.push({ at, run: () => this.tell(d.planet, w, who) }); at += w.danger ? TIMES.red : TIMES.own;
    }
    if (duties.length && !told.some((d) => d.how === "defend")) this.beats.push({ at: this.lit + 0.45, run: () => this.says.querySelector(".duty")?.append(el("p", { className: "calm" }, "Nobody attacks you.")) });
    const cards = battle ? [] : this.tactics(seen, side);
    if (cards.length) {
      this.beats.push({ at, run: () => { this.box.classList.remove("danger"); this.secrets.append(...cards); this.says.replaceChildren(el("p", { className: "tactics" }, "The tactics")); this.w.tone("take"); } }); at += TIMES.tactics;
      cards.forEach((e, i) => this.beats.push({ at: at + i * TIMES.tactic, run: () => { e.classList.add("open"); this.w.tone("law"); } })); at += cards.length * TIMES.tactic + TIMES.read;
    }
    this.beats.push({ at, run: () => this.game() }); at += TIMES.game;
    r.laws.forEach((_, i) => this.beats.push({ at: at + i * TIMES.law, run: () => this.law(i, battle) }));
    this.slow = Math.max(1, (at + r.laws.length * TIMES.law + TIMES.last) / Math.max(2.5, left));
  }
  /** What everybody plans, face down. Yours first, then whoever has something against you. */
  private tactics(seen: Seen, side: number): HTMLElement[] {
    const { sides } = seen.war, about = (k: number) => (k === side ? 0 : sides[k].plan === "feud" && sides[k].foe === side ? 1 : 2);
    return sides.flatMap((s, k) => (s.plan && s.people.some((id) => id in seen.choices) ? [k] : [])).sort((p, q) => about(p) - about(q)).slice(0, 8).map((k) => {
      const s = sides[k], id = s.people[0], plan = s.plan as Plan, foe = plan === "feud" ? sides[s.foe] : undefined, you = about(k) === 1;
      const e = el("div", { className: `secret${k === side ? " me" : ""}${you ? " danger" : ""}` }, el("div", {}, el("i", { className: "back" }), el("i", { className: "front" }, art(plan), el("b", {}, PLANS[plan].name), ...(foe ? [el("small", {}, you ? "against you!" : `against ${seen.people[foe.people[0]]?.name ?? ""}`)] : []))), face(this.w.color(id), this.w.skin(id)), el("em", {}, k === side ? "You" : s.people.map((p) => seen.people[p]?.name ?? "").join(" and ")));
      e.style.setProperty("--own", this.w.color(id)); return e;
    });
  }
  /** One planet that is about you, with the camera on its way to it. */
  private tell(planet: number, w: ReturnType<typeof dutyWords>, who: string[]): void {
    this.host = planet; this.left = this.t; this.w.view.dive(planet); this.w.tone(w.danger ? "take" : "reveal"); this.box.classList.toggle("danger", w.danger);
    const faces = who.slice(0, 6).map((id) => { const f = face(this.w.color(id), this.w.skin(id)); f.style.borderColor = this.w.color(id); return f; });
    this.says.replaceChildren(el("div", { className: `duty${w.danger ? " red" : ""}` }, ...(faces.length ? [el("div", { className: "faces" }, ...faces)] : []), el("h2", {}, w.text), el("p", {}, w.more)));
  }
  stop(): void { if (!this.on) return; this.on = this.w.view.hush = false; this.beats = []; this.ways = []; this.svg.replaceChildren(); this.says.replaceChildren(); this.secrets.replaceChildren(); this.box.hidden = true; this.box.classList.remove("out", "danger", "hit"); document.body.classList.remove("belling"); this.w.view.rush = 0; }
  /** The game loads: it goes away softly. */
  end(): void { if (!this.on || this.box.classList.contains("out")) return; this.box.classList.add("out"); setTimeout(() => { if (this.box.classList.contains("out")) this.stop(); }, 450); }
  private game(): void {
    const { game } = this.seen!.round!; this.w.tone("law"); this.box.classList.remove("hit", "danger"); void this.box.offsetWidth; this.box.classList.add("hit");
    this.says.replaceChildren(el("p", {}, this.host < 0 ? "Next" : "Everybody plays"), el("h1", { className: gameName(game).length > 15 ? "long" : "" }, gameIcon(game), el("span", {}, gameName(game))));
  }
  private law(n: number, battle: boolean): void {
    const { war, round, people } = this.seen!, l = battle ? undefined : war.planets[war.host].laws[n], law = round!.laws[n], text = LAWS[l?.law ?? law as keyof typeof LAWS]; if (!text) return;
    let list = this.says.querySelector(".cards"); if (!list) { list = el("div", { className: "cards" }); this.says.append(list); }
    this.w.tone("law"); list.append(el("div", { className: "card" }, el("b", {}, l?.title || text[0]), el("span", {}, text[1]), ...(l?.by ? [el("small", {}, `by ${l.by === this.w.me ? "you" : people[l.by]?.name ?? "somebody"}`)] : [])));
  }
  update(dt: number, ready: boolean): void {
    if (!this.on || !ready) return;
    const { view } = this.w; this.t += dt * this.slow; const t = this.t, near = ease(clamp((t - this.left) / TIMES.dive)), dive = this.host < 0 ? 0 : this.left > this.lit + 0.1 ? 1 : near;
    // The light: dark all over, then around the planet.
    const o = this.host < 0 ? null : view.spot(this.host, this.a), s = o && view.project(o), r = this.host < 0 ? 0 : view.sizeOf(this.host), lit = this.host < 0 ? 0 : clamp((t - this.left) / TIMES.light);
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
    view.rush = quiet.matches ? 0 : Math.sin(near * Math.PI) * 1.6;
    // As long as the game loads you come closer.
    if (dive >= 1 && view.goal.d > 9.5) view.goal.d *= 1 - Math.min(0.1, dt * 0.05);
    // One thing after another.
    while (this.beats.length && t >= this.beats[0].at) this.beats.shift()!.run();
  }
}
