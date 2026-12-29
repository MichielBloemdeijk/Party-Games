import { tagged } from "./commands.ts";
import * as THREE from "three";
import { $, el, setText } from "../../../core/client/dom.ts";
import { gameIcon, gameName } from "../../../core/client/long.ts";
import { face as portrait } from "../../../core/client/portraits.ts";
import { hint as keyHint, hintsNow, padOn, stick as padStick, walkHint } from "../../../core/client/pad.ts";
import { save, saved } from "../../../core/client/session.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import type { Campaign } from "../campaign.ts";
import { DOES, FLIGHT, HELM, flyers, hornOf, pack, style, trailOf, type Pose } from "../helm.ts";
import type { Front, Mine, Order, Seen } from "../schema.ts";
import { planetName } from "../spec.ts";
import { withOrders } from "./destinations.ts";
import { cardOf, type Act } from "./helm-card.ts";
import { Crew, type Rider } from "./crew.ts";
import { Beams } from "./beams.ts";
import { emblem } from "./emblems.ts";
import { Finds } from "./finds.ts";
import { Garage } from "./garage.ts";
import { RACE, Race, type Raced } from "./race.ts";
import { STAR, Star } from "./star.ts";
import { Engine, helmTone } from "./helm-sounds.ts";
import { amount, icon } from "./icons.ts";
import type { Tag } from "./labels.ts";
import { Pilot, near, type World } from "./pilot.ts";
import { Shouts, type Shout } from "./shouts.ts";
import type { WarView } from "./view.ts";

/** What the page knows and does for whoever flies. */
export interface Page { view: WarView; send(o: Order): void; seen(): Seen | null; front(): Front | null; mine(): Mine; me: string; side(): number; rules(): Campaign; choosing(): boolean; color(id: string): string; skin(id: string): SkinDef; colors(): string[]; visit(at: string): void; canBoard(): boolean; left(): void; calm(): boolean }
interface Other { /** They are at your home now. */ door?: boolean; waved: number; rider: Rider; list: { t: number; p: Pose }[]; does: number; seen: number }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const LATE = 160;

/** Flying over the map yourself: the ship, the camera behind it, everybody else who flies, and the card of whatever is close. */
export class Helm {
  on = false;
  readonly pilot: Pilot;
  readonly crew = new Crew();
  private finds = new Finds(); private engine = new Engine();
  private others = new Map<string, Other>();
  private hands = { turn: 0, go: 0, boost: false };
  private keys = new Set<string>();
  private stick: { id: number; x: number; y: number; dx: number; dy: number; at: number; mouse: boolean; far: number } | null = null;
  private button = false;
  private sent = 0; private does = 0; private carry = -1;
  private eye = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 58 };
  private aim = new THREE.Vector3(); private m = new THREE.Matrix4(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private shake = 0; private roll = 0;
  private world: World = { places: [], ways: [], hole: 1 };
  private found = new Set<string>(JSON.parse(saved("war-finds") || "[]") as string[]); private said = 0;
  private at: number | null = null; private cardKey = ""; private arrows = new Map<string, HTMLElement>(); private wing = 0; private bumped = 0; private still = 0;
  // ---- on the screen
  private pad = el("div", { id: "helm-pad", hidden: true });
  private root = el("div", { id: "helm", hidden: true });
  private card = el("div", { className: "helm-card", hidden: true });
  private knob = el("i"); private base = el("div", { className: "helm-stick", hidden: true }, this.knob);
  private boostButton = el("button", { className: "helm-boost", ariaLabel: "Boost" }, icon("fleet"), el("span", {}, "Boost"));
  private toast = el("p", { className: "helm-say", hidden: true });
  private count = el("button", { className: "helm-dust", ariaLabel: "Stardust shop", tip: { name: "Stardust shop", text: "Spend stardust on trails and horns for your ship." }, onclick: () => this.shop.toggle() });
  private shop = new Garage((horn) => { this.counted(); if (horn) this.honk(); else helmTone("open", 0.4); });
  private board = el("div", { className: "helm-race", hidden: true }); private boarded = "";
  private race = new Race(); private star = new Star(); private beams = new Beams(); private house = el("div", { className: "helm-arrow house" }, el("i"), icon("home"));
  /** Who has the star, since when, and how long you had it. */
  private holder = ""; private since = -1e9; private keeps = 0;
  private turnButton = el("button", { className: "helm-turn", hidden: true });
  private hint = el("div", { className: "helm-hint", hidden: true });
  private edge = el("div", { className: "helm-edge" }); private stamp = el("p", { className: "helm-stamp", hidden: true }); private shouts = new Shouts();
  /** A line from the card to what it is about, and a ring around that. */
  private link = (() => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("class", "helm-link"); s.innerHTML = "<path/>"; return s; })();
  private halo = new THREE.Mesh(new THREE.RingGeometry(0.985, 1.012, 96), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  private lines: THREE.LineSegments; private specks: THREE.Vector3[] = [];

  constructor(private page: Page) {
    this.pilot = new Pilot((what) => {
      helmTone(what, what === "lane" ? 0.35 : 0.6);
      if (what === "hole") { this.say("The black hole ate you, and spat you out."); this.shake = 1; }
    });
    const g = new THREE.BufferGeometry(), n = 130;
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.lines.frustumCulled = false; this.lines.visible = false;
    for (let i = 0; i < n; i++) this.specks.push(new THREE.Vector3(Math.random() * 40, Math.random() * 18, Math.random() * 40));
    this.halo.visible = false; page.view.scene.add(this.halo, this.crew.obj, this.finds.obj, this.lines, this.race.obj, this.star.obj, this.beams.obj);
    try { this.race.best = JSON.parse(saved("war-race") || "null") as Race["best"]; } catch { /* nobody raced yet */ }
    const small = (label: string, name: Parameters<typeof icon>[0], f: () => void, key: string, pad: string) => { const cap = el("kbd", {}, key); this.caps.push(() => { cap.textContent = padOn() ? keyHint(pad) : key; }); return el("button", { className: "helm-small", ariaLabel: label, tip: { name: label, key }, onclick: f }, icon(name), cap); };
    $("labels").after(this.shouts.root);
    this.card.addEventListener("pointerenter", () => { this.held = 1e12; }); this.card.addEventListener("pointerleave", () => { this.held = performance.now() + 400; }); this.card.addEventListener("pointerdown", () => { this.held = Math.max(this.held, performance.now() + FLIGHT.calm * 1000); });
    this.root.append(this.link as unknown as HTMLElement, this.edge, this.stamp, this.toast, this.board, this.count, this.shop.root, this.card, this.hint, el("div", { className: "helm-right" }, this.turnButton, el("div", { className: "helm-fun" }, small("Honk", "honk", () => this.honk(), "E", ","), small("Wave", "wave", () => this.wave(), "Q", "F")), this.boostButton), this.base);
    $("hud").before(this.pad); $("hud").append(this.root, this.bell);
    this.listen();
  }

  // ---------------------------------------------------------------- hands

  private listen(): void {
    const pad = this.pad, down = (e: PointerEvent) => {
      if (this.stick) return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      const mouse = e.pointerType === "mouse"; if (mouse && e.button === 2) { this.button = true; return; }
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, at: performance.now(), mouse, far: 0 };
      try { pad.setPointerCapture(e.pointerId); } catch { /* already gone */ }
      if (!mouse) { this.base.hidden = false; this.base.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; this.knob.style.transform = ""; }
    };
    pad.addEventListener("pointerdown", down);
    pad.addEventListener("pointermove", (e) => {
      const s = this.stick; if (!s || s.id !== e.pointerId) return;
      let dx = e.clientX - s.x, dy = e.clientY - s.y; const d = Math.hypot(dx, dy); s.far = Math.max(s.far, d);
      if (s.mouse) { s.dx = e.clientX; s.dy = e.clientY; return; }
      const most = 58; if (d > most) { dx *= most / d; dy *= most / d; if (d > most * 1.7) { s.x += (e.clientX - s.x) * (1 - most * 1.7 / d); s.y += (e.clientY - s.y) * (1 - most * 1.7 / d); this.base.style.transform = `translate(${s.x}px, ${s.y}px)`; } }
      s.dx = dx / most; s.dy = dy / most; this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    const up = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button === 2) this.button = false;
      const s = this.stick; if (!s || s.id !== e.pointerId) return;
      this.stick = null; this.base.hidden = true;
      // A short tap on something flies there by itself.
      if (e.type === "pointerup" && s.far < 9 && performance.now() - s.at < 260) this.tap(e.clientX, e.clientY);
    };
    for (const k of ["pointerup", "pointercancel"] as const) pad.addEventListener(k, up);
    pad.addEventListener("contextmenu", (e) => e.preventDefault());
    const boost = (on: boolean) => (e: Event) => { e.preventDefault(); this.button = on; this.boostButton.classList.toggle("on", on); if (on) { const now = performance.now(); if (now - this.pressed < 320) this.spin(); this.pressed = now; } };
    this.boostButton.addEventListener("pointerdown", boost(true)); for (const k of ["pointerup", "pointercancel", "pointerleave"]) this.boostButton.addEventListener(k, boost(false));
    addEventListener("keydown", (e) => {
      if (!this.on || !this.active || e.ctrlKey || e.metaKey || e.altKey || e.isComposing ||
        document.querySelector("#help:not([hidden]), #battle-keys[open]") || (e.target as HTMLElement).matches?.("input,textarea,select,[contenteditable]")) return;
      if (this.page.front() && !this.card.hidden && /^Digit[123]$/.test(e.code)) {
        e.preventDefault();
        if (!e.repeat) this.card.querySelectorAll<HTMLButtonElement>(".acts button")[Number(e.code[5]) - 1]?.click();
        return;
      }
      const pad = !e.isTrusted && padOn();
      if (/^(Arrow|Key[WASDEQ]$|Space|Shift|Enter)/.test(e.code) || pad && /^(Key[FR]|Comma|Equal|MouseLeft)$/.test(e.code)) e.preventDefault(); else return;
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === "KeyE" || pad && e.code === "Comma") this.honk(); if (e.code === "KeyQ" || pad && e.code === "KeyF") this.wave(); if (pad && e.code === "KeyR") this.spin();
      if (e.code === "Enter" || e.code === "MouseLeft") ((this.card.querySelector("button.main:enabled") ?? this.card.querySelector("button:enabled")) as HTMLButtonElement | null)?.click();
      if (/^(ArrowLeft|KeyA|ArrowRight|KeyD)$/.test(e.code)) { const now = performance.now(); if (now - this.pressed < 260 && this.last === e.code) this.spin(); this.pressed = now; this.last = e.code; }
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code)); addEventListener("blur", () => { this.keys.clear(); this.button = false; this.stick = null; this.base.hidden = true; });
  }
  /** Puts the names of the keys, or of the buttons of a controller, on the small buttons. */
  private caps: (() => void)[] = []; private named = "";
  private pressed = 0; private last = ""; private active = true;
  private spin(): void { if (this.pilot.roll < 1) return; this.pilot.spin(this.hands.turn < 0 ? -1 : 1); this.does |= DOES.roll; helmTone("roll", 0.5); this.page.view.burst(this.pilot.p, new THREE.Color(this.page.color(this.page.me)), 14); }
  honk(): void { this.does |= DOES.honk; this.loud(this.page.me, this.pilot.p, 0.5); if (this.rides) { helmTone("whale", 0.7, 1.15); this.page.view.burst(this.a.set(0, 2.6, 3).applyQuaternion(this.finds.whale.quaternion).add(this.finds.whale.position), new THREE.Color("#9fe8ff"), 70, 0.5); } }
  /** A honk of anybody: a bubble, a ring, and everything close to it wobbles. */
  private loud(id: string, p: THREE.Vector3, gain: number): void {
    const horn = id === this.page.me ? this.shop.own.horn : this.crew.all.get(id)?.horn ?? 0; helmTone(horn === 1 ? "horn1" : horn === 2 ? "horn2" : horn === 3 ? "horn3" : "honk", gain); this.shout(id, "honk"); this.page.view.honk(p, new THREE.Color(this.page.color(id)));
    for (const [k, r] of this.crew.all) if (k !== id && r.p.distanceTo(p) < 13) { r.wobble = 1; if (k === this.page.me && this.on) this.shake = 0.7; }
  }
  private shout(id: string, kind: Shout): void { if (!this.page.calm()) this.shouts.add(id, kind, this.page.color(id)); }
  private waved = -1e9;
  wave(): void { this.does |= DOES.wave; const me = this.crew.all.get(this.page.me); if (me) me.wave = 2.2; this.waved = performance.now(); this.shout(this.page.me, "wave"); helmTone("open", 0.3); this.five(); }
  /** Two who wave close to each other clap their hands. */
  private five(): void {
    const now = performance.now();
    for (const [id, o] of this.others) if (now - this.waved < 2200 && now - o.waved < 2200 && o.rider.p.distanceTo(this.pilot.p) < 10) {
      this.waved = o.waved = -1e9; this.shout(this.page.me, "five"); this.shout(id, "five"); helmTone("five", 0.6);
      const mid = this.a.copy(o.rider.p).lerp(this.pilot.p, 0.5); this.page.view.burst(mid, new THREE.Color("#ffd36b"), 44, 0.4); this.page.view.flash(mid, new THREE.Color("#ffe9b0"), 0.8);
      this.say(`High five with ${this.page.seen()?.people[id]?.name ?? "a friend"}!`, 2400); return;
    }
  }
  private tap(x: number, y: number): void {
    let best: World["places"][number] | null = null, close = 60;
    for (const o of this.world.places) { const s = this.page.view.project(this.a.set(o.x, o.y, o.z)); if (s.z > 1) continue; const d = Math.hypot(s.x - x, s.y - y) - this.page.view.scaleAt(this.b.set(o.x, o.y, o.z)) * o.r; if (d < close) { close = d; best = o; } }
    if (best) {
      this.pilot.auto = { x: best.x, z: best.z, stop: best.r * 2.5 };
      this.hint.hidden = true;
      const owner = this.page.seen()?.war.sides[-1 - best.i]?.people[0];
      const name = best.i >= 0 ? planetName(best.i) : -1 - best.i === this.page.side() ? "home" : `the ship of ${this.page.seen()?.people[owner ?? ""]?.name ?? "a friend"}`;
      this.say(`Flying to ${name}`, 1600);
      this.page.view.ripple(best.i, "#7deaff");
      helmTone("open", 0.4);
    }
  }
  private read(): void {
    const k = this.keys, h = this.hands, s = this.stick, has = (...l: string[]) => l.some((c) => k.has(c));
    h.turn = Number(has("ArrowRight", "KeyD")) - Number(has("ArrowLeft", "KeyA")); h.go = Number(has("ArrowUp", "KeyW")) - Number(has("ArrowDown", "KeyS"));
    if (h.turn && !h.go) h.go = 0.45;
    if (s && !s.mouse) { h.turn = Math.sign(s.dx) * Math.abs(s.dx) ** 1.35; h.go = s.dy > 0.55 ? -s.dy : clamp(Math.hypot(s.dx, s.dy) * 1.15, 0, 1) * (s.dy > 0.2 ? 0.45 : 1); }
    else if (s && (s.far > 9 || performance.now() - s.at > 220)) { const x = s.dx || s.x, y = s.dy || s.y; h.turn = clamp((x - innerWidth / 2) / (innerWidth * 0.3), -1, 1); h.turn = Math.sign(h.turn) * Math.abs(h.turn) ** 1.4; h.go = y > innerHeight * 0.86 ? -1 : clamp(1.3 - y / innerHeight * 0.55, 0.4, 1); }
    // A controller steers like a finger does.
    const c = padStick(); if (c) { h.turn = Math.sign(c.x) * Math.abs(c.x) ** 1.35; h.go = c.y > 0.55 ? -c.y : clamp(Math.hypot(c.x, c.y) * 1.15, 0, 1) * (c.y > 0.2 ? 0.45 : 1); }
    h.boost = this.button || has("ShiftLeft", "ShiftRight", "Space", "Equal");
  }

  // ---------------------------------------------------------------- on and off

  /** Off you go, from your own ship or from wherever the camera is. */
  start(): void {
    if (this.on) return;
    const { view, me } = this.page, side = this.page.side(), home = view.spot(-1 - Math.max(0, side)), out = Math.atan2(-home.x, -home.z);
    this.dock = -1; this.on = true; this.said = 0; this.at = null; this.cardKey = ""; this.carry = -1; this.still = 0; this.holder = this.holder === me ? "" : this.holder; this.shop.toggle(false); this.counted(); this.root.style.setProperty("--own", this.page.color(me));
    this.pilot.place(home.x + Math.sin(out) * 5, home.y + 2.4, home.z + Math.cos(out) * 5, out + 0.6); this.pilot.speed = 13; this.pilot.v.set(Math.sin(out), 0, Math.cos(out)).multiplyScalar(13);
    const s = this.page.seen(); if (s) this.lay(s.war.chapter * 31 + s.war.turn);
    this.crew.rider(me, this.page.color(me), this.page.skin(me)).path = [];
    this.eyeAt(true); view.hand(this.eye, 1.15);
    document.body.classList.add("helm"); this.pad.hidden = this.root.hidden = false;
    helmTone("boost", 0.5);
    const touch = document.body.classList.contains("touch"), seen = Number(saved("war-flown") || 0); save("war-flown", String(seen + 1));
    if (seen < 3) { this.hint.replaceChildren(...(padOn() ? [el("b", {}, "The left stick flies"), el("span", {}, `${keyHint("=")} boosts, ${keyHint("Left click")} does what the card says, ${keyHint("Right click")} goes back to the map`)] : touch ? [el("b", {}, "Drag anywhere to fly"), el("span", {}, "Tap a planet to go there by itself")] : [el("b", {}, "Hold the mouse where you want to go"), el("span", {}, `or use ${walkHint()}. ${keyHint("Shift")} boosts, ${keyHint("E")} honks, ${keyHint("Q")} waves`)])); this.hint.hidden = false;  }
  }
  /** Back to the map. */
  stop(keep = false): void {
    if (!this.on) return;
    this.on = false; this.page.send({ k: "helm", at: null }); this.race.drop(this.page.me); if (this.holder === this.page.me) this.holder = "";
    this.page.view.hand(null, 1); if (!keep) this.crew.drop(this.page.me); this.engine.set(false, 0, false); this.keys.clear(); this.stick = null; this.button = false;
    document.body.classList.remove("helm"); this.pad.hidden = this.root.hidden = this.base.hidden = true; this.card.hidden = true; this.lines.visible = this.halo.visible = false;
    this.page.left();
  }
  /** The home where your rocket holds on to the rim, while you go inside. */
  get parked(): boolean { return this.dock >= 0; }
  private dock = -1;
  park(side: number): void { if (side < 0 && this.dock >= 0 && !this.on) this.crew.drop(this.page.me); this.dock = side; }
  private moor(dt: number): void {
    const r = this.crew.all.get(this.page.me); if (!r) return;
    // On the side that the camera sees when it comes to the door.
    const o = this.page.view.spot(-1 - this.dock, this.a), x = Math.sin(1.75), z = Math.cos(1.75), rim = 3.0, k = 1 - Math.exp(-dt * 4.2);
    this.b.set(o.x + x * rim, o.y + 0.35, o.z + z * rim); r.speed = r.p.distanceTo(this.b) * 3; r.boost = false; r.turn = 0;
    // In a curve from above, and it ends with its nose to the ship.
    this.b.y += Math.min(2, r.p.distanceTo(this.b) * 0.25); r.p.lerp(this.b, k); this.qa.setFromEuler(this.e.set(0, Math.atan2(-x, -z), 0, "YXZ")); r.q.slerp(this.qa, k * 0.8);
  }
  say(text: string, ms = 3600): void { this.toast.textContent = text; this.toast.hidden = false; this.said = performance.now() + ms; this.toast.style.animation = "none"; void this.toast.offsetWidth; this.toast.style.animation = ""; }

  // ---------------------------------------------------------------- the others

  hear(all: readonly number[]): void {
    const seen = this.page.seen(); if (!seen) return;
    const ids = Object.keys(seen.people), now = performance.now();
    for (const [i, p] of flyers(all)) {
      const id = ids[i]; if (!id || id === this.page.me) continue;
      let o = this.others.get(id);
      if (!o) { o = { waved: -1e9, rider: this.crew.rider(id, this.page.color(id), this.page.skin(id)), list: [], does: 0, seen: now }; o.rider.path = []; this.others.set(id, o); if (this.on) this.say(`${seen.people[id].name} flies too`); }
      o.rider.trail = trailOf(p.does); o.rider.horn = hornOf(p.does);
      o.list.push({ t: now, p }); if (o.list.length > 8) o.list.shift(); o.seen = now;
      const fresh = p.does & ~o.does; o.does = p.does;
      const far = this.on ? o.rider.p.distanceTo(this.pilot.p) : 60, loud = this.page.calm() ? 0 : clamp(1.1 - far / 60, 0, 1);
      // Somebody who comes right up to your home stands at your door.
      const mine = this.page.view.spot(-1 - Math.max(0, this.page.side()), this.a), by = Math.hypot(p.x - mine.x, p.z - mine.z);
      if (by < 11 && !o.door) { o.door = true; this.call(id); } else if (by > 22) o.door = false;
      if (fresh & DOES.star) this.takes(id); else if (this.holder === id && !(p.does & DOES.star)) this.holder = "";
      if (fresh & DOES.honk) this.loud(id, o.rider.p, 0.45 * loud);
      if (fresh & DOES.wave) { o.rider.wave = 2.2; o.waved = now; this.shout(id, "wave"); if (this.on) this.five(); }
      if (fresh & DOES.roll) helmTone("roll", 0.35 * loud);
    }
    const here = new Set([...flyers(all)].map(([i]) => ids[i]));
    for (const id of [...this.others.keys()]) if (!here.has(id)) this.leaves(id);
  }
  private leaves(id: string): void { this.others.delete(id); this.crew.drop(id); this.race.drop(id); if (this.holder === id) this.holder = ""; }
  // ---------------------------------------------------------------- games between friends

  /** Somebody else has the star now. When two take it at once, the first name on the list gets it. */
  private takes(id: string): void {
    const me = this.page.me, name = this.page.seen()?.people[id]?.name ?? "Somebody"; if (this.holder === me && performance.now() - this.since < 400 && me < id) return;
    if (this.on) { this.say(this.holder === me ? `${name} took the star. Get it back!` : `${name} has the star. Touch them!`, 2600); helmTone(this.holder === me ? "bump" : "find", 0.5); }
    this.holder = id; this.since = performance.now();
  }
  private play(dt: number, T: number): void {
    const { me, view } = this.page, p = this.pilot, now = performance.now();
    if (this.others.size || this.holder === me) {
      const at = this.holder ? this.crew.all.get(this.holder)?.p : this.star.home;
      if (this.holder !== me && at && at.distanceTo(p.p) < STAR.touch + (this.holder ? 0 : 0.8) && now - this.since > STAR.safe * 1000) {
        const from = this.holder && this.page.seen()?.people[this.holder]?.name; this.holder = me; this.since = now; this.keeps = 0; p.gift = STAR.push; helmTone("arc", 0.6); view.burst(p.p, new THREE.Color("#ffd36b"), 40); view.flash(p.p, new THREE.Color("#ffe9b0"), 0.7); this.say(from ? `You took the star from ${from}!` : "You have the star. Fly!", 3000);
      }
      if (this.holder === me) this.keeps += dt;
    }
    this.race.lay(this.world.places);
    // A soft hand in the back, so that a gate that you almost hit is a hit.
    const goal = this.race.gates[this.race.runners.get(me)?.next ?? -1];
    if (goal) { const x = goal.p.x - p.p.x, z = goal.p.z - p.p.z, d = Math.hypot(x, z), side = x * goal.z - z * goal.x; if (d < 16 && x * goal.x + z * goal.z > 0 && x * p.ahead.x + z * p.ahead.z > d * 0.6) { const k = Math.min(1, dt * 1.5) * Math.min(1, Math.max(0, Math.abs(side) - 0.8) / 3); p.p.x += goal.z * side * k; p.p.z -= goal.x * side * k; } }
    this.race.fly(me, p.p, T, this.raced); for (const [id, o] of this.others) this.race.fly(id, o.rider.p, T, this.raced);
    const list = this.race.order(me), run = this.race.runners.get(me), text = list.length ? JSON.stringify([list, run!.done]) : this.holder === me ? "star" : "";
    if (text !== this.boarded) {
      this.boarded = text; this.board.hidden = !text;
      if (list.length) this.board.replaceChildren(el("b", { className: "clock" }), el("span", {}, `Gate ${run!.done}/${RACE.gates}`), ...(list.length > 1 ? list.slice(0, 4).map((id, i) => { const e = el("em", {}, `${i + 1} ${id === me ? "You" : this.page.seen()?.people[id]?.name ?? ""}`); e.style.setProperty("--own", this.page.color(id)); return e; }) : this.race.best?.key === this.race.key ? [el("em", {}, `Best ${this.race.best.time.toFixed(1)}`)] : []));
      else if (text) this.board.replaceChildren(icon("star"), el("b", { className: "clock" }), el("span", {}, "You have the star"));
    }
    if (text) setText(this.board.querySelector(".clock")!, (list.length ? T - run!.from : this.keeps).toFixed(1));
  }
  /** Let go close to the whale, and it takes you along on its back. There is room for everybody, one behind the other. */
  private ride(dt: number): void {
    const p = this.pilot, w = this.finds.whale, k = Math.max(0, Object.keys(this.page.seen()?.people ?? {}).indexOf(this.page.me)) % 5, free = this.hands.go <= 0.05 && Math.abs(this.hands.turn) < 0.05 && !p.boosting && !p.auto;
    const z = 2.2 - k * 1.35, seat = this.b.set((k % 2 ? 0.55 : -0.55) * Math.min(1, k), 2.5 + this.finds.back(z), z).applyQuaternion(w.quaternion).add(w.position), on = free && this.finds.obj.visible && seat.distanceTo(p.p) < (this.seat > 0 ? 9 : 6.5);
    this.seat = on ? Math.min(1, this.seat + dt * 0.9) : Math.max(0, this.seat - dt * 4); if (!on) { this.rides = false; return; }
    const e = 1 - Math.exp(-dt * (1.5 + this.seat * 9)); p.p.lerp(seat, e); p.v.multiplyScalar(1 - e); p.speed *= 1 - e; p.yaw += near(p.yaw, w.rotation.y) * e; p.pitch *= 1 - e;
    if (!this.rides && this.seat > 0.6) { this.rides = true; helmTone("whale", 0.6); this.say("You ride the whale. Honk, and it sings", 3000); }
  }
  private seat = 0; private rides = false;
  private raced = (e: Raced): void => {
    const { me, view } = this.page, mine = e.id === me, name = mine ? "You" : this.page.seen()?.people[e.id]?.name ?? "Somebody", gate = this.race.gates[e.gate]?.p;
    if (e.k === "lap" && e.best) { this.race.best = { key: this.race.key, name: this.page.seen()?.people[e.id]?.name ?? "", time: e.time }; save("war-race", JSON.stringify(this.race.best)); }
    if (e.k === "start") { if (mine) { helmTone("open", 0.5); this.pilot.gift = RACE.push; const n = this.race.order(me).length; if (n > 1) this.say(`${this.names(this.race.order(me).filter((x) => x !== me))} races you!`); else if (!this.told.has("race")) { this.told.add("race"); this.say("Follow the gold gates, all around the map", 3200); } } else if (this.race.order(me).includes(e.id)) { this.say(`${name} races you!`); helmTone("find", 0.4); } }
    if (e.k === "gate" && mine) { this.pilot.gift = RACE.push; helmTone("five", 0.4, 0.8 + this.race.runners.get(me)!.done * 0.05); view.burst(gate, new THREE.Color("#ffd36b"), 16, RACE.r * 0.8); }
    if (e.k === "lap" && (mine || this.race.order(me).includes(e.id))) { helmTone(mine ? "arc" : "find", 0.6); if (mine) { this.pilot.gift = 1; view.burst(gate, new THREE.Color(this.page.color(me)), 60, RACE.r * 0.8); this.shop.earn(10); this.counted(); this.mark(e.best ? `Best time ${e.time.toFixed(1)}` : `Lap ${e.time.toFixed(1)}`); } else this.say(`${name}: ${e.time.toFixed(1)}`); }
  };
  private names(ids: string[]): string { return ids.map((id) => this.page.seen()?.people[id]?.name ?? "").join(" and "); }
  private counted(): void { this.count.replaceChildren(el("i"), String(this.shop.own.dust)); }

  /** For whoever is on the map or at the helm. Aboard, the ship tells it. */
  private call(id: string): void { const text = `${this.page.seen()?.people[id]?.name ?? "Somebody"} is at your door`; helmTone("open", 0.45); this.shout(id, "wave"); if (this.on) { this.say(text); return; } this.bell.textContent = text; this.bell.style.setProperty("--own", this.page.color(id)); this.bell.hidden = false; clearTimeout(this.rung); this.rung = window.setTimeout(() => { this.bell.hidden = true; }, 4200); }
  private bell = el("p", { className: "at-door", hidden: true }); private rung = 0;
  private qa = new THREE.Quaternion(); private e = new THREE.Euler();
  private moveOthers(dt: number): void {
    const now = performance.now() - LATE;
    for (const [id, o] of this.others) {
      if (now + LATE - o.seen > HELM.quiet * 1000) { this.leaves(id); continue; }
      const l = o.list; let i = l.length - 1; while (i > 0 && l[i - 1].t > now) i--;
      const b = l[i], a = l[Math.max(0, i - 1)], t = b === a ? 1 : clamp((now - a.t) / (b.t - a.t), 0, 1.6), r = o.rider, x = a.p.x + (b.p.x - a.p.x) * t, y = a.p.y + (b.p.y - a.p.y) * t, z = a.p.z + (b.p.z - a.p.z) * t, k = r.path.length && r.p.distanceTo(this.a.set(x, y, z)) < 14 ? 1 - Math.exp(-dt * 16) : 1;
      this.b.copy(r.p); r.p.lerp(this.a.set(x, y, z), k); r.speed += (this.b.distanceTo(r.p) / Math.max(dt, 0.001) - r.speed) * Math.min(1, dt * 6);
      const turn = near(a.p.yaw, b.p.yaw);
      this.qa.setFromEuler(this.e.set(a.p.pitch + near(a.p.pitch, b.p.pitch) * t, a.p.yaw + turn * t, a.p.bank + near(a.p.bank, b.p.bank) * t, "YXZ")); r.q.slerp(this.qa, k); r.boost = !!(b.p.does & DOES.boost); r.turn = clamp(-turn * 4, -1, 1);
    }
  }

  // ---------------------------------------------------------------- every picture

  private swing = 0; private lift = 0; private away = 6; private pull = new THREE.Vector3();
  /** The camera hangs on a stiff arm behind the ship. The arm swings a little late in a turn, so that you see the ship lean into it. */
  private eyeAt(now: boolean, dt = 0): void {
    const p = this.pilot, fast = clamp((p.speed - FLIGHT.speed * 0.8) / (FLIGHT.boost - FLIGHT.speed * 0.8), 0, 1), tall = innerHeight > innerWidth, e = (k: number) => (now ? 1 : 1 - Math.exp(-dt * k)), back = (tall ? 7.8 : 5.7) + fast * 1.9, up = (tall ? 2.7 : 1.95) - fast * 0.5;
    this.swing += near(this.swing, p.yaw) * e(5.2); this.away += (back - this.away) * e(3.2); this.lift += (p.p.y + up + Math.sin(p.pitch) * 1.8 - this.lift) * e(9);
    const sx = Math.sin(this.swing), sz = Math.cos(this.swing), hx = Math.sin(p.yaw), hz = Math.cos(p.yaw);
    this.eye.p.set(p.p.x - sx * this.away, this.lift, p.p.z - sz * this.away);
    this.b.set(p.p.x + sx * 5 + hx * 4, p.p.y + 0.75 - Math.sin(p.pitch) * 3.2, p.p.z + sz * 5 + hz * 4);
    // Something close pulls the eye towards it.
    const o = this.at === null ? null : this.world.places.find((q) => q.i === this.at), k = o ? 0.3 * clamp(1.2 - p.speed / FLIGHT.speed, 0.12, 1) : 0;
    this.pull.lerp(o ? this.aim.set(o.x - this.b.x, o.y - this.b.y, o.z - this.b.z).multiplyScalar(k) : this.aim.set(0, 0, 0), e(3)); this.b.add(this.pull);
    for (const q of this.world.places) { this.a.set(this.eye.p.x - q.x, this.eye.p.y - q.y, this.eye.p.z - q.z); const d = this.a.length(), r = q.r * 1.25; if (d < r && d > 0.01) this.eye.p.addScaledVector(this.a, (r - d) / d); }
    this.roll += (-p.bank * 0.26 - this.roll) * e(6);
    this.m.lookAt(this.eye.p, this.b, this.aim.set(0, 1, 0)); this.eye.q.setFromRotationMatrix(this.m); this.qa.setFromAxisAngle(this.aim.set(0, 0, 1), this.roll + (this.shake > 0 ? Math.sin(performance.now() * 0.05) * this.shake * 0.04 : 0)); this.eye.q.multiply(this.qa);
    this.eye.fov += ((tall ? 68 : 56) + fast * 20 - this.eye.fov) * e(4);
  }
  /** Before every picture of the map. `free` is false when a panel or a page is in front. */
  update(dt: number, T: number, free: boolean): void {
    const { view, me } = this.page, p = this.pilot;
    this.active = free;
    if (this.named !== hintsNow()) { this.named = hintsNow(); for (const f of this.caps) f(); }
    this.world.places = [...view.places()]; this.world.ways = view.ways; this.world.hole = view.holeSize;
    this.moveOthers(dt);
    if (this.on) {
      if (free) this.read(); else { this.hands.turn = this.hands.go = 0; this.hands.boost = false; }
      const boosted = p.boosting, start = view.k < 0.6;
      if (start) { this.hands.turn = 0; this.hands.go = 0.7; }
      p.update(dt, this.hands, this.world);
      if (p.boosting && !boosted) { helmTone("boost", 0.45); this.shake = 0.6; view.flash(this.a.copy(p.ahead).multiplyScalar(-1).add(p.p), new THREE.Color("#ffc27a"), 0.5); }
      this.shake = Math.max(0, this.shake - dt * 1.6);
      this.meet(dt); this.ride(dt);
      const r = this.crew.rider(me, this.page.color(me), this.page.skin(me)); r.p.copy(p.p); r.q.copy(p.q); r.speed = p.speed; r.boost = p.boosting || p.lane; r.turn = this.hands.turn; r.trail = this.shop.own.trail; r.horn = this.shop.own.horn;
      this.play(dt, T);
      this.eyeAt(false, dt);
      this.engine.set(true, p.speed, p.boosting); this.streaks(dt);
      this.finds.update(dt, T, p.p, this.eye.p); const { n: got, rows } = this.finds.caught;
      // Every next piece sounds a bit higher, as long as you keep catching.
      if ((this.quiet += dt) > 1.3) this.streak = 0;
      if (rows) { this.shop.earn(5 * rows); helmTone("arc", 0.45); this.say("The whole row! 5 extra", 1500); view.burst(p.p, new THREE.Color("#fff0b8"), 26); }
      if (got) { this.shop.earn(got); this.quiet = 0; helmTone("dust", 0.3, 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19][Math.min(8, this.streak++)] / 12) * 0.8); this.counted(); this.count.classList.remove("pop"); void this.count.offsetWidth; this.count.classList.add("pop"); view.burst(p.p, new THREE.Color("#ffd36b"), 4); }
      for (const f of this.finds.all) if (f.at.distanceTo(p.p) < f.r && !this.close.has(f.id)) { this.close.add(f.id); helmTone(f.id === "whale" ? "whale" : "find", 0.6); if (!this.told.has(f.id)) { this.told.add(f.id); this.say(f.text, 5000); } if (!this.found.has(f.id)) { this.found.add(f.id); save("war-finds", JSON.stringify([...this.found])); view.burst(f.at, new THREE.Color("#ffd36b"), 30); } } else if (f.at.distanceTo(p.p) > f.r * 2.5) this.close.delete(f.id);
      if (!this.hint.hidden && view.k > 0.9 && (this.still += this.hands.go > 0 ? dt : dt * 0.2) > 1.6) this.hint.hidden = true;
      this.sent += dt;
      if (this.sent >= HELM.every) { this.sent %= HELM.every; this.page.send({ k: "helm", at: pack({ x: p.p.x, y: p.p.y, z: p.p.z, yaw: p.yaw, pitch: p.pitch, bank: p.bank + (p.roll < 1 ? p.roll * Math.PI * 2 * p.rollWay : 0), does: this.does | (p.boosting || p.lane ? DOES.boost : 0) | (this.holder === me ? DOES.star : 0) | style(this.shop.own.trail, this.shop.own.horn) }) }); this.does = 0; }
      if (this.said && performance.now() > this.said) { this.toast.hidden = true; this.said = 0; }
      this.show();
    } else this.finds.update(dt, T, null);
    if (this.page.seen()) this.tinted.set(this.page.color(me));
    this.race.update(dt, T, me, this.on, this.tinted, view.camera.position);
    const has = this.holder ? this.crew.all.get(this.holder) : null; this.star.update(dt, T, (this.on && this.others.size > 0) || !!has, has?.p ?? null, has?.speed ?? 0, view.camera.position);
    const goes = this.on && this.page.choosing() && this.page.mine().planet < 0; if ((this.looked -= dt) < 0) { this.looked = 0.4; this.near = goes ? this.page.rules().reach(this.page.side()) : []; } this.beams.update(dt, T, this.on ? this.near : [], this.tinted, view, p.p);
    if (!this.on && this.dock >= 0) this.moor(dt);
    this.crew.update(dt, T); this.shouts.update(dt, (id) => this.whereIs(id));
  }
  private tinted = new THREE.Color(); private near: number[] = []; private looked = 0; private streak = 0; private quiet = 9;
  /** Where somebody is on the screen, or at which edge. */
  private whereIs(id: string): { x: number; y: number; edge: boolean } | null {
    const r = this.crew.all.get(id); if (!r) return null;
    const s = this.page.view.project(this.a.copy(r.p).setY(r.p.y + 0.7)), out = this.on ? this.rim(s) : null;
    return out ? { ...out, edge: true } : s.z > 1 ? null : { x: s.x, y: s.y - 16, edge: false };
  }
  private rim(s: THREE.Vector3): { x: number; y: number; dx: number; dy: number } | null {
    const behind = s.z > 1, x = behind ? innerWidth - s.x : s.x, y = behind ? innerHeight + 200 : s.y, m = 34; if (!behind && x >= m && x <= innerWidth - m && y >= 70 && y <= innerHeight - m) return null;
    const cx = innerWidth / 2, cy = innerHeight / 2, dx = x - cx, dy = y - cy, k = Math.min((cx - m) / Math.max(1, Math.abs(dx)), (cy - 80) / Math.max(1, Math.abs(dy))); return { x: cx + dx * k, y: cy + dy * k, dx, dy };
  }
  private close = new Set<string>(); private told = new Set<string>();
  lay(seed: number): void { this.finds.lay(seed, this.world.places); }
  /** Friends: a soft bump, and a place next to them when you fly the same way. */
  private meet(dt: number): void {
    const p = this.pilot; let wing: Other | null = null, best = 9;
    this.bumped = Math.max(0, this.bumped - dt);
    for (const o of this.others.values()) {
      this.a.subVectors(p.p, o.rider.p); const d = this.a.length();
      if (d < 1.25 && d > 0.01 && !this.bumped) { this.bumped = 0.4; p.push(this.a.x / d, this.a.z / d, 9); this.shake = 0.5; this.page.view.burst(this.b.copy(p.p).lerp(o.rider.p, 0.5), new THREE.Color("#fff3c4"), 10); }
      this.b.set(0, 0, 1).applyQuaternion(o.rider.q);
      if (d < best && o.rider.speed > 6 && this.b.dot(p.ahead) > 0.86 && p.speed > 6) { best = d; wing = o; }
    }
    if (wing && Math.abs(this.hands.turn) < 0.5 && !p.auto) {
      const f = this.b.set(0, 0, 1).applyQuaternion(wing.rider.q).setY(0).normalize(), side = Math.sign((p.p.x - wing.rider.p.x) * f.z - (p.p.z - wing.rider.p.z) * f.x) || 1, x = wing.rider.p.x + f.z * side * 1.9 - f.x * 1.2 - p.p.x, z = wing.rider.p.z - f.x * side * 1.9 - f.z * 1.2 - p.p.z;
      p.p.x += x * dt * 1.4; p.p.z += z * dt * 1.4; p.yaw += near(p.yaw, Math.atan2(f.x, f.z)) * dt * 1.6; p.speed += (wing.rider.speed - p.speed) * dt * 1.5;
      if ((this.wing += dt) > 1.5 && this.wing < 90) { this.wing = 100; helmTone("open", 0.4); const id = [...this.others].find(([, o]) => o === wing)![0]; this.say(`In formation with ${this.page.seen()!.people[id].name}`); }
    } else this.wing = Math.max(0, this.wing > 50 ? this.wing - dt * 20 : this.wing - dt);
  }
  /** Small lights that fly past, so that you feel how fast you go. */
  private streaks(dt: number): void {
    const { position, color } = this.lines.geometry.attributes as Record<string, THREE.BufferAttribute>, p = this.pilot, e = this.page.view.camera.position, k = clamp(p.speed / 30, 0.05, 1.6), wrap = (v: number, mid: number, size: number) => mid + ((((v - mid) % size) + size * 1.5) % size) - size / 2;
    this.lines.visible = true;
    this.specks.forEach((s, i) => { s.set(wrap(s.x, e.x, 40), wrap(s.y, e.y, 18), wrap(s.z, e.z, 40)); const d = s.distanceTo(e), a = clamp((d - 1.5) / 4, 0, 1) * clamp((20 - d) / 8, 0, 1) * (0.1 + 0.5 * k) * (0.4 + 0.6 * ((i * 0.618) % 1)); position.setXYZ(i * 2, s.x, s.y, s.z); position.setXYZ(i * 2 + 1, s.x - p.v.x * 0.035 * k, s.y, s.z - p.v.z * 0.035 * k); color.setXYZ(i * 2, a * 0.75, a * 0.9, a); color.setXYZ(i * 2 + 1, 0, 0, 0); });
    position.needsUpdate = color.needsUpdate = true; void dt;
  }

  // ---------------------------------------------------------------- the card and the edges

  /** What is the closest thing, with a bit of patience before it changes. */
  private closest(): number | null {
    let best: number | null = null, close: number = FLIGHT.near, now = 1e9; const p = this.pilot, t = performance.now();
    // What is in front of you counts as closer than what is behind you.
    for (const o of this.world.places) { const x = o.x - p.p.x, z = o.z - p.p.z, d = Math.hypot(x, z), seen = d * (1.12 - 0.12 * (x * p.ahead.x + z * p.ahead.z) / Math.max(1, d)); if (o.i === this.at) now = seen; if (seen < close) { close = seen; best = o.i; } }
    if (best === this.at) { this.other = 0; return best; }
    if (this.at !== null && t < this.held) return this.at;
    // The same card stays until you are really gone, or something else is much closer for a while.
    if (this.at !== null && now < FLIGHT.near * 1.35) { if (best === null || close > now * FLIGHT.closer) { this.other = 0; return this.at; } if (!this.other) this.other = t; if (t - this.other < FLIGHT.patience * 1000) return this.at; }
    this.other = 0; return best;
  }
  /** Until when the card may not change, and since when something else is closer. */
  private held = 0; private other = 0;
  /** What the card is about. Its name is already on the card. */
  get seen(): number | null { return this.card.hidden ? null : this.at; }
  /** Draws the ring around what the card is about, and the line to it. */
  private tie(): void {
    const at = this.seen, on = at !== null; this.link.style.display = on ? "" : "none"; this.halo.visible = on; if (!on) return;
    const { view } = this.page, e = view.camera.position, o = view.spot(at, this.a), far = o.distanceTo(e), size = 2.78, gold = this.page.mine().planet === at && this.page.choosing();
    // The ring turns to the camera and is just as big as the edge of the planet that you see.
    this.halo.position.copy(o); this.halo.lookAt(e); this.halo.scale.setScalar(size * far / Math.sqrt(Math.max(1, far * far - size * size))); (this.halo.material as THREE.MeshBasicMaterial).color.set(gold ? "#ffc94d" : this.card.style.getPropertyValue("--own")).multiplyScalar(1.15);
    const s = view.project(o.clone()), b = this.card.getBoundingClientRect(), l = this.link.children[0]; this.link.style.setProperty("--own", gold ? "#ffc94d" : this.card.style.getPropertyValue("--own"));
    const low = innerWidth < 560, x0 = low ? Math.max(b.left + 20, Math.min(b.right - 20, s.x)) : b.right, y0 = low ? b.bottom : b.top + 26, q = this.b; let best = 1e9, x1 = 0, y1 = 0;
    for (let i = 0; i < 20 && s.z < 1; i++) { const t = i / 20 * Math.PI * 2; view.project(this.halo.localToWorld(q.set(Math.cos(t), Math.sin(t), 0))); const d = Math.hypot(q.x - x0, q.y - y0); if (q.z < 1 && d < best) { best = d; x1 = q.x; y1 = q.y; } }
    l.setAttribute("d", best < 1e9 && best > 12 && !(x1 > b.left && x1 < b.right && y1 > b.top && y1 < b.bottom) ? this.tail(x0, y0, x1, y1, low) : "");
  }
  /** A short tail on the card, that bends towards what it is about. The ring says the rest. */
  private tail(x0: number, y0: number, x1: number, y1: number, low: boolean): string {
    const d = Math.hypot(x1 - x0, y1 - y0) || 1, long = Math.min(44, d - 6), x = x0 + (x1 - x0) / d * long, y = y0 + (y1 - y0) / d * long, f = (n: number) => n.toFixed(1), w = 11;
    return low ? `M${f(x0 - w)} ${f(y0 - 2)}Q${f(x0 - w * 0.2)} ${f(y0 + long * 0.4)} ${f(x)} ${f(y)}Q${f(x0 + w * 0.6)} ${f(y0 + long * 0.3)} ${f(x0 + w)} ${f(y0 - 2)}Z` : `M${f(x0 - 2)} ${f(y0 - w)}Q${f(x0 + long * 0.4)} ${f(y0 - w * 0.2)} ${f(x)} ${f(y)}Q${f(x0 + long * 0.3)} ${f(y0 + w * 0.6)} ${f(x0 - 2)} ${f(y0 + w)}Z`;
  }
  private mark(text: string): void { this.stamp.textContent = text; this.stamp.hidden = false; this.stamp.style.animation = "none"; void this.stamp.offsetWidth; this.stamp.style.animation = ""; clearTimeout(this.stamped); this.stamped = window.setTimeout(() => { this.stamp.hidden = true; }, 1500); }
  private stamped = 0; private flag = el("div", { className: "helm-arrow gate" }, el("i"));
  private show(): void {
    const seen = this.page.seen(), side = this.page.side(); if (!seen) return;
    const run = this.race.runners.get(this.page.me), at = this.pilot.speed > FLIGHT.boost * 0.62 || (run && run.next >= 0) ? null : this.closest(), mine = this.page.mine(), front = this.page.front(), choosing = this.page.choosing();
    const o = at === null ? null : this.world.places.find((q) => q.i === at); this.pilot.orbit = o ? { x: o.x, z: o.z, r: o.r } : null;
    if (at !== this.at) { this.at = at; if (at !== null) helmTone("open", 0.22); }
    const look = at === null ? null : cardOf({ seen, front, mine, me: this.page.me, side, rules: choosing ? withOrders(seen, side, mine) : this.page.rules(), choosing, canBoard: this.page.canBoard(), at, carry: this.carry }), key = JSON.stringify([at, look]);
    if (key !== this.cardKey) {
      const fresh = !this.cardKey.startsWith(`[${at},`); this.cardKey = key; this.card.hidden = !look;
      if (look) {
        const colors = this.page.colors(), color = look.side >= 0 ? colors[look.side] : "#aab6d8";
        this.card.style.setProperty("--own", color);
        const small = (a: Act) => (a.cost ? [amount(a.cost[0], a.cost[1])] : a.n ? [el("em", {}, String(a.n))] : []), button = (a: Act) => el("button", { className: `${a.main ? "main" : "wide"}${a.on ? " on" : ""}`, disabled: !!a.off, tip: a.cost && { name: a.text, stats: a.cost.join(" ") }, onclick: () => this.act(a) }, icon(a.icon), el("span", {}, a.text), ...small(a));
        const round = (a: Act) => el("button", { className: `round${a.on ? " on" : ""}`, disabled: !!a.off, tip: { name: a.text, stats: a.cost?.join(" ") }, ariaLabel: a.text, onclick: () => this.act(a) }, el("i", {}, icon(a.icon), ...(a.n ? small(a) : [])), el("span", {}, a.short!), ...(a.cost ? small(a) : []));
        const lord = look.side >= 0 ? seen.war.sides[look.side].people[0] : "", wide = look.acts.filter((a) => !a.short), rest = look.acts.filter((a) => a.short).slice(0, 5);
        this.card.replaceChildren(
          el("header", {}, ...(look.game ? [gameIcon(look.game)] : []), el("div", {}, el("b", {}, look.title), el("small", {}, look.game ? gameName(look.game) : look.owner)), ...(lord ? [el("figure", { ariaLabel: look.owner }, portrait(this.page.color(lord), this.page.skin(lord)))] : [])),
          el("div", { className: "facts" }, ...(look.kind ? [el("span", {}, icon(look.kind as never))] : []), ...look.facts.map(([i, t]) => el("span", {}, icon(i), t)), ...look.fleets.map(([k, n]) => { const e = el("i", { className: "ships" }, emblem(colors[k]), icon("fleet"), String(n)); e.style.background = colors[k]; return e; })),
          ...(look.text ? [el("p", {}, look.text)] : []), ...(wide.length ? [el("div", { className: "acts" }, ...wide.map((a, i) => front ? tagged(button(a), String(i + 1)) : button(a)))] : []), ...(rest.length ? [el("div", { className: `rounds${rest.length < 4 ? " few" : ""}` }, ...rest.map(round))] : []));
        if (fresh) { this.card.style.animation = "none"; void this.card.offsetWidth; this.card.style.animation = ""; }
      }
    }
    // Your turn, so that nobody has to go back to the map to end it.
    const chosen = choosing && mine.planet >= 0, eco = seen.war.rules.economy, done = seen.go.includes(this.page.me); this.turnButton.hidden = !chosen || !eco;
    if (chosen && eco) { this.turnButton.classList.toggle("done", done); setText(this.turnButton, done ? "Turn ended" : "End turn"); this.turnButton.onclick = () => this.page.send({ k: "go" }); }
    this.point(seen); this.tie();
  }
  private act(a: Act): void {
    this.held = Math.max(this.held, performance.now() + FLIGHT.calm * 1000);
    if (a.order) {
      this.page.send(a.order); helmTone(a.order.k === "choose" ? "stamp" : "open", 0.5);
      if (a.order.k === "choose") { const name = planetName(a.order.planet); this.mark(a.text === "Defend it" ? `You defend ${name}` : `You go to ${name}`); this.page.view.burst(this.page.view.spot(a.order.planet, this.a), new THREE.Color("#ffc94d"), 40, 2.6); }
      else if (a.order.k === "escort") this.say(`A fleet goes to ${planetName(a.order.planet)}`, 1800); else if (a.order.k === "build") this.say(`${a.text.replace(/ \d+$/, "")} ordered`, 1800); if (a.order.k === "send") this.carry = -1;
    }
    if (a.go && "carry" in a.go) { this.carry = a.go.carry; this.cardKey = ""; }
    if (a.go && "visit" in a.go) { helmTone("dock", 0.6); this.page.visit(a.go.visit); }
  }
  /** Friends outside the picture get an arrow at the edge, and so do your home and the next gate. */
  private point(seen: Seen): void {
    if (!this.house.parentNode) this.edge.append(this.house, this.flag);
    const run = this.race.runners.get(this.page.me), next = run && run.next >= 0 ? this.race.gates[run.next].p : null, side = this.page.side();
    for (const [e, p, c] of [[this.house, side >= 0 ? this.page.view.spot(-1 - side, this.a) : null, this.page.color(this.page.me)], [this.flag, next, "#ffc94d"]] as const) {
      const at = p && this.rim(this.page.view.project(this.b.copy(p))); e.hidden = !at; if (!at) continue;
      e.style.setProperty("--own", c); e.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`; (e.firstChild as HTMLElement).style.transform = `rotate(${Math.atan2(at.dy, at.dx)}rad)`;
    }
    for (const id of [...this.arrows.keys()]) if (!this.others.has(id)) { this.arrows.get(id)!.remove(); this.arrows.delete(id); }
    for (const [id, o] of this.others) {
      const at = this.rim(this.page.view.project(this.a.copy(o.rider.p)));
      let e = this.arrows.get(id);
      if (!e) { e = el("div", { className: "helm-arrow" }, el("i"), el("b", {}, seen.people[id].name)); e.style.setProperty("--own", this.page.color(id)); this.edge.append(e); this.arrows.set(id, e); }
      e.hidden = !at; if (!at) continue;
      e.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`; (e.firstChild as HTMLElement).style.transform = `rotate(${Math.atan2(at.dy, at.dx)}rad)`;
    }
  }
  /** Names over everybody who flies, also for whoever looks at the map. */
  tags(): Tag[] {
    const seen = this.page.seen(); if (!seen) return [];
    const best = this.race.best, i = this.on && this.race.key ? this.race.gateOf(this.page.me, this.pilot.p) : -1, gate = i >= 0 ? this.race.gates[i].p : null, idle = (this.race.runners.get(this.page.me)?.next ?? -1) < 0, far = gate ? gate.distanceTo(this.pilot.p) : 99, s = gate && idle && far < 34 && far > 5 ? this.page.view.project(this.a.copy(gate).setY(gate.y + RACE.r + 0.7)) : null, time = best && best.key === this.race.key ? `${best.name} ${best.time.toFixed(1)}` : "Race";
    return [...(s ? [{ id: "race", key: time, cls: "flyer race", rank: 70, x: s.x, y: s.y, r: 0, hidden: s.z > 1, fixed: true, build: () => [icon("clock"), el("b", {}, time)] } as Tag] : []), ...[...this.others].map(([id, o]) => { const s = this.page.view.project(this.a.copy(o.rider.p).setY(o.rider.p.y + 0.9)), name = seen.people[id]?.name ?? ""; return { id: `f${id}`, key: name, cls: "flyer", rank: 80, x: s.x, y: s.y - 12, r: 0, hidden: s.z > 1, fixed: true, build: () => { const b = el("b", { className: "own" }, name); b.style.setProperty("--own", this.page.color(id)); return [b]; } }; })];
  }
  /** From the helm you only read the names of what is around you. */
  far(i: number): boolean { return this.page.view.spot(i, this.a).distanceTo(this.page.view.camera.position) > 52; }
}
