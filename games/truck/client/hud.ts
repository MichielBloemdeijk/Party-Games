import { colorOf, skinOf } from "../../../core/client/character.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { head } from "../../../core/client/game-bits.ts";
import { GameHud, type Action, type Card, type Someone } from "../../../core/client/game-hud.ts";
import { sign } from "../../../core/client/game-signs.ts";
import type { Country } from "../country.ts";
import { better, type Fx, type Player, type TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { Act, Controls } from "./controls.ts";
import { MiniMap } from "./map.ts";
import type { Pos, View } from "./view.ts";
import { yardColor } from "./world.ts";

export const money = (n: number) => `$${Math.round(n)}`;
const HOOK = '<path d="M9 1h6v7h-2v3.500a5.800 5.800 0 1 1-7.700 5.500H9a2.300 2.300 0 1 0 2.300-2.300H9.500V8H9z"/>', BACK = '<path d="M4 3h16v4H4zM12 23l-8-9h5V8h6v6h5z"/>', HORN = '<path d="M1 9h5l9-6v18l-9-6H1z"/><path d="M17 8q3 4 0 8M20 5q5 7 0 14" fill="none" stroke="currentColor" stroke-width="2.500"/>', FIRE = '<path d="M13 0c1 5 7 7 7 14a8 8 0 0 1-16 0c0-4 2-6 4-9 0 3 1 4 2 4 2-2 3-5 3-9z"/>';
export const WEATHER: Record<string, [name: string, small: string, color: string]> = {
  dusk: ["First shift", "Pick a load and go", "#ffb02e"], night: ["Night shift", "Follow your lights", "#9db2ff"], storm: ["Storm", "Wind and wet roads", "#8fd4e8"], rush: ["Rush hour", "Everything pays more", "#ff7a5c"],
};
interface Label { root: HTMLElement; name: HTMLElement; pay: HTMLElement; to: HTMLElement; key: string }

/** Everything on top of the picture that is only about this game. The board, the clock, the names and the end come from the kit. */
export class Hud {
  readonly kit: GameHud;
  readonly map = new MiniMap();
  /** Which of the three things in the shop somebody just tapped. */
  pick = 0;
  private cargo = el("div", { className: "tk-cargo", hidden: true }, el("b", { className: "what" }), el("div", { className: "bar" }, el("i")), el("div", { className: "to" }, el("i"), el("span")), el("em"));
  private tank = el("div", { className: "tk-tank" }, sign(FIRE), el("div", {}, el("i")));
  private gauge = el("div", { className: "tk-gauge", hidden: true }, el("div", { className: "dial" }, el("i"), el("b")), el("span"));
  private alert = el("div", { className: "tk-alert", hidden: true });
  private shop = el("div", { className: "tk-shop", hidden: true });
  private labels: Label[] = [];
  private words: { e: HTMLElement; x: number; y: number; up: number; t: number }[] = [];
  private people: Someone[] = []; private heads = new Map<string, { x: number; y: number }>();
  private shopKey = ""; private stage = ""; private left = 1; private card: Card | null = null;

  constructor(onMenu: () => void) {
    this.kit = new GameHud({ menu: onMenu });
    document.getElementById("hud")!.prepend(this.map.root, this.cargo, this.tank, this.gauge, this.alert, this.shop);
  }
  private say(text: string, x: number, y: number, up: number, color: string, big = false): void {
    const e = el("div", { className: `tk-word${big ? " big" : ""}` }, text); e.style.setProperty("--c", color);
    document.getElementById("plates")!.append(e); this.words.push({ e, x, y, up, t: 0 });
  }

  event(f: Fx, state: TruckState, content: Content, C: Country, me: string): void {
    const mine = f.id === me, by = "by" in f ? f.by : "", kit = this.kit, kind = (id: string) => content.loads[state.trailers.get(state.players.get(id)?.trailer ?? "")?.kind ?? ""]?.name ?? "load";
    if (f.k === "paid") {
      const w = content.world.main, word = f.grade < 0 ? "Dumped" : f.grade >= 99 ? "Flawless!" : f.grade >= w.perfectAt ? "Perfect!" : f.grade >= w.goodAt ? "Nice!" : "Crooked...";
      if (mine) kit.call(`${word} +${money(f.n)}`, { small: f.grade < 0 ? "Park it for more" : f.grade >= w.perfectAt ? `Pays ${w.perfect} times as much` : f.grade >= w.goodAt ? `${f.grade} out of 100` : "Straighter pays more", color: f.grade >= w.perfectAt ? "#ffd34d" : f.grade >= w.goodAt ? "#7dff8f" : "#fff", seconds: 1.7 });
      else { this.say(`+${money(f.n)}`, f.x, f.y, 5, "#ffd34d"); if (content.loads[f.load]?.trick === "gold") kit.tell(f.id, `brought ${content.loads[f.load].name.replace(/^The /, "the ")}`); }
    } else if (f.k === "steal") {
      if (by === me) kit.call("Stolen!", { small: `Your ${kind(me).toLowerCase()} now`, color: "#7dff8f", seconds: 1.3 }); else if (mine) kit.call("Robbed!", { small: "You are faster now. Get it back!", color: "#ff5a4f", seconds: 1.6 });
      kit.tell(by, "robbed", f.id);
    } else if (f.k === "unhook") { if (mine) kit.call("Unhitched!", { small: "It is behind you", color: "#ff5a4f", seconds: 1.3 }); else if (by === me) kit.call("Unhitched them!", { color: "#7dff8f", seconds: 1 }); }
    else if (f.k === "wake") { this.say("AAAH!", f.x, f.y, 7, "#ffd34d", true); if (mine) kit.call("It is awake!", { small: "Hold on until it sleeps again", color: "#ffb02e", seconds: 1.3 }); }
    else if (f.k === "shave" && mine) this.say(`Close! +${money(f.n)}`, f.x, f.y, 3, "#8fe0ff");
    else if (f.k === "bang") this.say("BANG!", f.x, f.y, 6, "#ff8f5c", true);
    else if (f.k === "gold") kit.call(`${content.loads[state.trailers.get(state.gold)?.kind ?? ""]?.name ?? "Gold"}!`, { small: `At ${C.nearest(f.x, f.y) && this.near(C, f.x, f.y)}`, color: "#ffd34d", seconds: 2 });
    else if (f.k === "back" && mine && !f.n) kit.call("Back on the road", { seconds: 0.9 });
    else if (f.k === "splash" && mine) kit.call("Splash!", { color: "#8fe0ff", seconds: 0.9 });
  }
  private near(C: Country, x: number, y: number): string { return C.depots.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a)).name; }

  update(state: TruckState, content: Content, C: Country, me: string, view: View, pos: Pos, controls: Controls, goal: number, dt: number): void {
    const self = state.players.get(me), live = state.phase === "playing", drive = live && state.stage === "shift", touch = controls.touching, W = content.world.main, mode = content.modes[state.mode] ?? Object.values(content.modes)[0], level = content.levels[state.level] ?? Object.values(content.levels)[0];
    const now = `${state.phase}${state.stage}${state.shift}`;
    if (now !== this.stage) {
      this.stage = now;
      const w = WEATHER[state.weather];
      if (drive && w && mode.shifts > 1) this.kit.call(state.shift === 1 ? "First shift" : w[0], { small: w[1], color: w[2], seconds: 1.7 });
      if (live && state.stage === "rest") this.pick = 0;
    }
    this.board(state, content);
    const can = self?.can ?? "", words: Record<string, string> = { hitch: "Hitch", steal: "Steal", unhook: "Unhitch", dump: "Dump", drop: "Leave" };
    const actions: Action[] = [
      { label: state.phase === "countdown" ? "Hitch" : words[can] ?? "", key: "Space", how: "Hitch, steal", down: controls.down("hook"), sign: HOOK as never },
      { label: "Boost", key: "Shift", ready: self?.burn ? 1 : self?.tank ?? 1, down: controls.down("boost"), sign: FIRE as never },
      { label: "Hoot", key: "E", ready: 1 - (self?.honkCd ?? 0) / 0.7, down: controls.down("honk"), sign: HORN as never },
    ];
    this.heads.clear();
    for (const [id, p] of state.players) if (p.inGame) { const s = pos(id, p), at = view.screen(s.x, s.y, 5.4); if (at && at.far < 150) this.heads.set(id, at); }
    this.card ??= { name: "Mind the Giraffe", icon: '<path d="M1 5h13v11H1zM15 8h4.500l3.500 4v4h-8z"/><circle cx="6" cy="18.500" r="2.800"/><circle cx="18" cy="18.500" r="2.800"/>', goal: "Haul it. Park it backwards!", tip: "Hitch a load and follow the arrows.", about: "", colors: ["#e0703a", "#4a2450", "#ffd34d"] };
    this.card.about = `Hitch a load, bring it home in one piece, and back it into a bay. A perfect parking pays ${W.perfect} times as much. Most money wins.`;
    this.kit.update({
      phase: state.phase, timer: state.timer, me, touch, card: this.card, people: this.people, heads: this.heads, actions, clock: drive ? state.clock : null, line: drive ? this.line(state, self, C, view.backing >= 0, touch) : "",
      badge: (id) => { const p = state.players.get(id); return p?.trailer && p.trailer === state.gold ? "GOLD" : ""; },
    }, dt);
    controls.show(drive && !!self?.inGame);
    if (touch) {
      const dress: Record<Act, [string, string, number]> = { hook: [words[can] ?? "Hitch", HOOK, can ? 1 : 0], back: ["Back", BACK, 1], boost: ["Boost", FIRE, self?.tank ?? 1], honk: ["Hoot", HORN, 1] };
      for (const [k, [word, pic, ready]] of Object.entries(dress) as [Act, [string, string, number]][]) { const b = controls.buttons[k]; setText(b.querySelector("span")!, word); this.kit.dress(b, word, pic as never); b.style.setProperty("--ready", `${Math.round(ready * 100)}%`); b.classList.toggle("idle", k === "hook" && !can); }
    }

    // What you carry
    const t = self?.trailer ? state.trailers.get(self.trailer) : undefined, K = t && content.loads[t.kind];
    this.cargo.hidden = !drive || !t;
    if (t && K && self && drive) {
      const s = pos(me, self), way = C.guide(s.x, s.y, s.dir, t.to, 1).left, [what, , , pay] = this.cargo.children as unknown as HTMLElement[], bar = this.cargo.querySelector<HTMLElement>(".bar i")!, worth = t.pay * t.left * (state.weather === "rush" ? mode.rushPay : 1);
      setText(what, K.name); setText(this.cargo.querySelector(".to span")!, `${C.depots[t.to]?.name ?? ""} ${way < 45 ? "here" : `${Math.round(way / 10) * 10} m`}`); setText(pay, money(worth));
      this.cargo.style.setProperty("--c", yardColor(t.to)); this.cargo.classList.toggle("mood", K.trick === "sleeps");
      bar.style.width = `${Math.round((K.trick === "sleeps" ? (t.awake > 0 ? 1 : t.mood) : t.left) * 100)}%`;
      this.cargo.classList.toggle("awake", K.trick === "sleeps" && t.awake > 0);
      if (t.left < this.left - 0.01) { this.cargo.classList.remove("hurt"); void this.cargo.offsetWidth; this.cargo.classList.add("hurt"); }
      this.left = t.left;
    }
    this.tank.hidden = !drive || touch || !self; if (self) { (this.tank.querySelector("div i") as HTMLElement).style.width = `${Math.round(self.tank * 100)}%`; this.tank.classList.toggle("on", self.burn); }
    // Parking
    this.gauge.hidden = !drive || !self?.grade;
    if (self?.grade) { const g = self.grade; this.gauge.style.setProperty("--g", String(g)); this.gauge.style.setProperty("--c", g >= W.perfectAt ? "#ffd34d" : g >= W.goodAt ? "#7dff8f" : "#ff8f5c"); setText(this.gauge.querySelector("b")!, String(g)); setText(this.gauge.querySelector("span")!, g >= W.perfectAt ? "Perfect! Keep it there" : g >= W.goodAt ? "Good" : "Straighten up"); }
    this.alert.hidden = !drive || !(self?.thief || (self && self.tug > 0 && can !== "drop"));
    if (!this.alert.hidden && self) {
      const thief = state.players.get(self.thief || self.what), text = self.thief ? "is stealing it! Drive!" : "Stay close...", key = `${self.thief}${self.what}`, n = self.thief ? thief?.tug ?? 0 : self.tug;
      if (this.alert.dataset.key !== key) { this.alert.dataset.key = key; this.alert.replaceChildren(...(thief ? [head({ color: colorOf(thief), skin: skinOf(content, thief) })] : []), el("b", {}, text), el("i")); }
      this.alert.classList.toggle("bad", !!self.thief); this.alert.style.setProperty("--n", `${Math.round(n * 100)}%`);
    }
    this.map.root.hidden = !drive;
    if (drive) this.map.update(C, level, state, me, pos, goal, dt);
    this.signs(state, content, C, self, view, pos, me, drive, touch);
    this.rest(state, content, self, live && state.stage === "rest");
    this.words = this.words.filter((w) => { w.t += dt; const at = view.screen(w.x, w.y, w.up + w.t * 2); if (w.t > 1.3) { w.e.remove(); return false; } w.e.hidden = !at; if (at) { w.e.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.min(1, 0.4 + w.t * 6)})`; w.e.style.opacity = String(Math.min(1, (1.3 - w.t) * 3)); } return true; });
  }

  private line(state: TruckState, self: Player | undefined, C: Country, back: boolean, touch: boolean): string {
    if (!self?.inGame) return "";
    if (state.goldIn > 0) return `Gold in ${Math.ceil(state.goldIn)}...`;
    const t = self.trailer ? state.trailers.get(self.trailer) : undefined;
    if (!t) return self.can === "hitch" ? "" : "Get a load!";
    if (self.grade) return "";
    if (back) return touch ? "Now go BACK!" : "Now back up!  S";
    if (C.ground(self.x, self.y).depot === t.to) return "Follow the arrows around";
    return "";
  }
  private board(state: TruckState, content: Content): void {
    let n = 0;
    const all = [...state.players].filter(([, p]) => p.inGame);
    for (const [id, p] of all) {
      const s = (this.people[n++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) });
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); s.points = p.kos; s.text = money(p.kos); s.none = p.kos === 0;
      s.place = state.phase === "results" ? 1 + all.filter(([, q]) => better(q, p) < 0).length : undefined;
      s.why = p.perfects ? `${p.perfects} perfect` : undefined;
    }
    this.people.length = n;
  }

  /** Above every load that waits close to you: what it is, where it goes and what it pays. */
  private signs(state: TruckState, content: Content, C: Country, self: Player | undefined, view: View, pos: Pos, me: string, on: boolean, touch: boolean): void {
    const all: { id: string; far: number; x: number; y: number; best: boolean }[] = [];
    if (on && self && !self.trailer) {
      const s = pos(me, self);
      for (const [id, t] of state.trailers) { const far = Math.hypot(t.x - s.x, t.y - s.y); if (t.by || far > 75) continue; const at = view.screen(t.x - Math.cos(t.a) * 4.6, t.y - Math.sin(t.a) * 4.6, 6.6); if (at && at.x > 40 && at.x < innerWidth - (touch ? 40 : 230) && at.y > 40 && at.y < innerHeight - 20) all.push({ id, far, x: at.x, y: at.y, best: self.can === "hitch" && self.what === id }); }
      all.sort((a, b) => Number(b.best) - Number(a.best) || a.far - b.far); all.length = Math.min(all.length, 4);
      // Signs do not cover each other: the further one goes up.
      const wide = touch ? 128 : 172, high = touch ? 54 : 70;
      all.forEach((a, i) => { for (let k = 0; k < 4; k++) for (const b of all.slice(0, i)) if (Math.abs(a.x - b.x) < wide && Math.abs(a.y - b.y) < high) a.y = b.y - high; });
    }
    while (this.labels.length < all.length) { const name = el("b"), pay = el("em"), to = el("span"), root = el("div", { className: "tk-sign" }, el("div", {}, name, pay), to); document.getElementById("plates")!.append(root); this.labels.push({ root, name, pay, to, key: "" }); }
    this.labels.forEach((l, i) => {
      const a = all[i], t = a && state.trailers.get(a.id);
      l.root.hidden = !t;
      if (!t || !a) return;
      const key = `${a.id}${t.to}${t.left.toFixed(2)}`;
      if (key !== l.key) { l.key = key; setText(l.name, content.loads[t.kind]?.name ?? t.kind); setText(l.pay, money(t.pay * t.left)); setText(l.to, `${C.depots[t.to]?.name ?? ""}`); l.root.style.setProperty("--c", yardColor(t.to)); l.root.classList.toggle("gold", a.id === state.gold); }
      l.root.classList.toggle("best", a.best);
      l.root.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px) translate(-50%, -100%)`;
    });
  }

  /** Between two shifts: who has what, and something for your truck. */
  private rest(state: TruckState, content: Content, self: Player | undefined, on: boolean): void {
    this.shop.hidden = !on;
    if (!on || !self) { this.shopKey = ""; return; }
    const key = `${state.shift}|${[...state.shop].join()}|${self.picked}|${[...state.players.values()].map((p) => p.kos).join()}`;
    if (key !== this.shopKey) {
      this.shopKey = key;
      const next = content.modes[state.mode]?.order.split(/\s+/)[state.shift] ?? "", w = WEATHER[next];
      const rows = [...state.players].filter(([, p]) => p.inGame).sort((a, b) => better(a[1], b[1])).slice(0, 5).map(([, p], i) => { const r = el("div", { className: p === self ? "me" : "" }, el("u", {}, String(i + 1)), head({ color: colorOf(p), skin: skinOf(content, p) }), el("b", {}, p.name), el("em", {}, money(p.kos)), el("small", {}, p.earned ? `+${money(p.earned)}` : "")); return r; });
      const things = [...state.shop].map((id, i) => { const g = content.gear[id]; return el("button", { className: self.picked === i + 1 ? "on" : "", onclick: (e: Event) => { this.pick = i + 1; (e.currentTarget as HTMLElement).blur(); } }, el("kbd", {}, String(i + 1)), el("b", {}, g?.name ?? id), el("span", {}, g?.says ?? "")); });
      this.shop.replaceChildren(el("h2", {}, el("span"), ...(w ? [el("small", {}, `Next: ${w[0]}. ${w[1]}`)] : [])), el("div", { className: "rows" }, ...rows), ...(things.length ? [el("h3", {}, "Something for your truck, on the house"), el("div", { className: "things" }, ...things)] : []));
    }
    setText(this.shop.querySelector("h2 span")!, `Back on the road in ${Math.max(1, Math.ceil(state.clock))}`);
  }
}
