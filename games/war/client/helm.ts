import * as THREE from "three";
import { $, el, setText } from "../../../core/client/dom.ts";
import { gameIcon, gameName } from "../../../core/client/long.ts";
import { save, saved } from "../../../core/client/session.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import type { Campaign } from "../campaign.ts";
import { DOES, FLIGHT, HELM, flyers, pack, type Pose } from "../helm.ts";
import type { Front, Mine, Order, Seen } from "../schema.ts";
import { cardOf, type Act } from "./helm-card.ts";
import { Crew, type Rider } from "./crew.ts";
import { Finds } from "./finds.ts";
import { Engine, helmTone } from "./helm-sounds.ts";
import { amount, icon } from "./icons.ts";
import type { Tag } from "./labels.ts";
import { Pilot, near, type World } from "./pilot.ts";
import type { WarView } from "./view.ts";

/** What the page knows and does for whoever flies. */
export interface Page { view: WarView; send(o: Order): void; seen(): Seen | null; front(): Front | null; mine(): Mine; me: string; side(): number; rules(): Campaign; choosing(): boolean; color(id: string): string; skin(id: string): SkinDef; colors(): string[]; visit(at: string): void; left(): void; calm(): boolean }
interface Other { rider: Rider; list: { t: number; p: Pose }[]; does: number; seen: number }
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
  private dust = 0; private found = new Set<string>(JSON.parse(saved("war-finds") || "[]") as string[]); private said = 0;
  private at: number | null = null; private cardKey = ""; private arrows = new Map<string, HTMLElement>(); private wing = 0; private bumped = 0; private still = 0;
  // ---- on the screen
  private pad = el("div", { id: "helm-pad", hidden: true });
  private root = el("div", { id: "helm", hidden: true });
  private card = el("div", { className: "helm-card", hidden: true });
  private knob = el("i"); private base = el("div", { className: "helm-stick", hidden: true }, this.knob);
  private boostButton = el("button", { className: "helm-boost", ariaLabel: "Boost" }, icon("fleet"), el("span", {}, "Boost"));
  private toast = el("p", { className: "helm-say", hidden: true });
  private count = el("span", { className: "helm-dust", hidden: true });
  private turnButton = el("button", { className: "helm-turn", hidden: true });
  private hint = el("div", { className: "helm-hint", hidden: true });
  private edge = el("div", { className: "helm-edge" });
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
    page.view.scene.add(this.crew.obj, this.finds.obj, this.lines);
    const small = (label: string, name: Parameters<typeof icon>[0], f: () => void) => el("button", { className: "helm-small", ariaLabel: label, title: label, onclick: f }, icon(name));
    this.root.append(this.edge, this.toast, this.count, this.card, this.hint, el("div", { className: "helm-right" }, this.turnButton, el("div", { className: "helm-fun" }, small("Honk", "honk", () => this.honk()), small("Wave", "wave", () => this.wave())), this.boostButton), this.base);
    $("hud").before(this.pad); $("hud").append(this.root);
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
      if (!this.on || !this.active || (e.target as HTMLElement).tagName === "INPUT") return;
      if (/^(Arrow|Key[WASDEQ]$|Space|Shift|Enter)/.test(e.code)) e.preventDefault(); else return;
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === "KeyE") this.honk(); if (e.code === "KeyQ") this.wave();
      if (e.code === "Enter") (this.card.querySelector("button:enabled") as HTMLButtonElement | null)?.click();
      if (/^(ArrowLeft|KeyA|ArrowRight|KeyD)$/.test(e.code)) { const now = performance.now(); if (now - this.pressed < 260 && this.last === e.code) this.spin(); this.pressed = now; this.last = e.code; }
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code)); addEventListener("blur", () => { this.keys.clear(); this.button = false; this.stick = null; this.base.hidden = true; });
  }
  private pressed = 0; private last = ""; private active = true;
  private spin(): void { if (this.pilot.roll < 1) return; this.pilot.spin(this.hands.turn < 0 ? -1 : 1); this.does |= DOES.roll; helmTone("roll", 0.5); this.page.view.burst(this.pilot.p, new THREE.Color(this.page.color(this.page.me)), 14); }
  honk(): void { this.does |= DOES.honk; helmTone("honk", 0.5); this.page.view.flash(this.pilot.p, new THREE.Color("#ffe9b0"), 0.35); }
  wave(): void { this.does |= DOES.wave; const me = this.crew.all.get(this.page.me); if (me) me.wave = 2.2; }
  private tap(x: number, y: number): void {
    let best: World["places"][number] | null = null, close = 60;
    for (const o of this.world.places) { const s = this.page.view.project(this.a.set(o.x, o.y, o.z)); if (s.z > 1) continue; const d = Math.hypot(s.x - x, s.y - y) - this.page.view.scaleAt(this.b.set(o.x, o.y, o.z)) * o.r; if (d < close) { close = d; best = o; } }
    if (best) { this.pilot.auto = { x: best.x, z: best.z, stop: best.r * 2.5 }; helmTone("open", 0.4); }
  }
  private read(): void {
    const k = this.keys, h = this.hands, s = this.stick, has = (...l: string[]) => l.some((c) => k.has(c));
    h.turn = Number(has("ArrowRight", "KeyD")) - Number(has("ArrowLeft", "KeyA")); h.go = Number(has("ArrowUp", "KeyW")) - Number(has("ArrowDown", "KeyS"));
    if (h.turn && !h.go) h.go = 0.45;
    if (s && !s.mouse) { h.turn = Math.sign(s.dx) * Math.abs(s.dx) ** 1.35; h.go = s.dy > 0.55 ? -s.dy : clamp(Math.hypot(s.dx, s.dy) * 1.15, 0, 1) * (s.dy > 0.2 ? 0.45 : 1); }
    else if (s && (s.far > 9 || performance.now() - s.at > 220)) { const x = s.dx || s.x, y = s.dy || s.y; h.turn = clamp((x - innerWidth / 2) / (innerWidth * 0.3), -1, 1); h.turn = Math.sign(h.turn) * Math.abs(h.turn) ** 1.4; h.go = y > innerHeight * 0.86 ? -1 : clamp(1.3 - y / innerHeight * 0.55, 0.4, 1); }
    h.boost = this.button || has("ShiftLeft", "ShiftRight", "Space");
  }

  // ---------------------------------------------------------------- on and off

  /** Off you go, from your own ship or from wherever the camera is. */
  start(): void {
    if (this.on) return;
    const { view, me } = this.page, side = this.page.side(), home = view.spot(-1 - Math.max(0, side)), out = Math.atan2(-home.x, -home.z);
    this.on = true; this.said = 0; this.at = null; this.cardKey = ""; this.carry = -1; this.dust = 0; this.still = 0;
    this.pilot.place(home.x + Math.sin(out) * 5, home.y + 2.4, home.z + Math.cos(out) * 5, out + 0.6); this.pilot.speed = 13; this.pilot.v.set(Math.sin(out), 0, Math.cos(out)).multiplyScalar(13);
    const s = this.page.seen(); if (s) this.lay(s.war.chapter * 31 + s.war.turn);
    this.crew.rider(me, this.page.color(me), this.page.skin(me)).path = [];
    this.eyeAt(true); view.hand(this.eye, 1.15);
    document.body.classList.add("helm"); this.pad.hidden = this.root.hidden = false;
    helmTone("boost", 0.5);
    const touch = document.body.classList.contains("touch"), seen = Number(saved("war-flown") || 0); save("war-flown", String(seen + 1));
    if (seen < 3) { this.hint.replaceChildren(...(touch ? [el("b", {}, "Drag anywhere to fly"), el("span", {}, "Tap a planet to go there by itself")] : [el("b", {}, "Hold the mouse where you want to go"), el("span", {}, "or use W A S D, and Shift to boost")])); this.hint.hidden = false;  }
  }
  /** Back to the map. */
  stop(): void {
    if (!this.on) return;
    this.on = false; this.page.send({ k: "helm", at: null });
    this.page.view.hand(null, 1); this.crew.drop(this.page.me); this.engine.set(false, 0, false); this.keys.clear(); this.stick = null; this.button = false;
    document.body.classList.remove("helm"); this.pad.hidden = this.root.hidden = this.base.hidden = true; this.card.hidden = true; this.lines.visible = false;
    this.page.left();
  }
  say(text: string, ms = 3600): void { this.toast.textContent = text; this.toast.hidden = false; this.said = performance.now() + ms; this.toast.style.animation = "none"; void this.toast.offsetWidth; this.toast.style.animation = ""; }

  // ---------------------------------------------------------------- the others

  hear(all: readonly number[]): void {
    const seen = this.page.seen(); if (!seen) return;
    const ids = Object.keys(seen.people), now = performance.now();
    for (const [i, p] of flyers(all)) {
      const id = ids[i]; if (!id || id === this.page.me) continue;
      let o = this.others.get(id);
      if (!o) { o = { rider: this.crew.rider(id, this.page.color(id), this.page.skin(id)), list: [], does: 0, seen: now }; o.rider.path = []; this.others.set(id, o); if (this.on) this.say(`${seen.people[id].name} flies too`); }
      o.list.push({ t: now, p }); if (o.list.length > 8) o.list.shift(); o.seen = now;
      const fresh = p.does & ~o.does; o.does = p.does;
      const far = this.on ? o.rider.p.distanceTo(this.pilot.p) : 60, loud = this.page.calm() ? 0 : clamp(1.1 - far / 60, 0, 1);
      if (fresh & DOES.honk) { helmTone("honk", 0.45 * loud); this.page.view.flash(o.rider.p, new THREE.Color("#ffe9b0"), 0.35); }
      if (fresh & DOES.wave) o.rider.wave = 2.2;
      if (fresh & DOES.roll) helmTone("roll", 0.35 * loud);
    }
    const here = new Set([...flyers(all)].map(([i]) => ids[i]));
    for (const id of [...this.others.keys()]) if (!here.has(id)) { this.others.delete(id); this.crew.drop(id); }
  }
  private qa = new THREE.Quaternion(); private e = new THREE.Euler();
  private moveOthers(dt: number): void {
    const now = performance.now() - LATE;
    for (const [id, o] of this.others) {
      if (now + LATE - o.seen > HELM.quiet * 1000) { this.others.delete(id); this.crew.drop(id); continue; }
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
    this.world.places = [...view.places()]; this.world.ways = view.ways; this.world.hole = view.holeSize;
    this.moveOthers(dt);
    if (this.on) {
      if (free) this.read(); else { this.hands.turn = this.hands.go = 0; this.hands.boost = false; }
      const boosted = p.boosting, start = view.k < 0.6;
      if (start) { this.hands.turn = 0; this.hands.go = 0.7; }
      p.update(dt, this.hands, this.world);
      if (p.boosting && !boosted) { helmTone("boost", 0.45); this.shake = 0.6; view.flash(this.a.copy(p.ahead).multiplyScalar(-1).add(p.p), new THREE.Color("#ffc27a"), 0.5); }
      this.shake = Math.max(0, this.shake - dt * 1.6);
      this.meet(dt);
      const r = this.crew.rider(me, this.page.color(me), this.page.skin(me)); r.p.copy(p.p); r.q.copy(p.q); r.speed = p.speed; r.boost = p.boosting || p.lane; r.turn = this.hands.turn;
      this.eyeAt(false, dt);
      this.engine.set(true, p.speed, p.boosting); this.streaks(dt);
      const got = this.finds.update(dt, T, p.p);
      if (got) { this.dust += got; helmTone("dust", 0.3); this.count.replaceChildren(el("i"), String(this.dust)); this.count.hidden = false; this.count.classList.remove("pop"); void this.count.offsetWidth; this.count.classList.add("pop"); view.burst(p.p, new THREE.Color("#ffd36b"), 5); }
      for (const f of this.finds.all) if (f.at.distanceTo(p.p) < f.r && !this.close.has(f.id)) { this.close.add(f.id); helmTone(f.id === "whale" ? "whale" : "find", 0.6); if (!this.told.has(f.id)) { this.told.add(f.id); this.say(f.text, 5000); } if (!this.found.has(f.id)) { this.found.add(f.id); save("war-finds", JSON.stringify([...this.found])); view.burst(f.at, new THREE.Color("#ffd36b"), 30); } } else if (f.at.distanceTo(p.p) > f.r * 2.5) this.close.delete(f.id);
      if (!this.hint.hidden && view.k > 0.9 && (this.still += this.hands.go > 0 ? dt : dt * 0.2) > 1.6) this.hint.hidden = true;
      this.sent += dt;
      if (this.sent >= HELM.every) { this.sent %= HELM.every; this.page.send({ k: "helm", at: pack({ x: p.p.x, y: p.p.y, z: p.p.z, yaw: p.yaw, pitch: p.pitch, bank: p.bank + (p.roll < 1 ? p.roll * Math.PI * 2 * p.rollWay : 0), does: this.does | (p.boosting || p.lane ? DOES.boost : 0) }) }); this.does = 0; }
      if (this.said && performance.now() > this.said) { this.toast.hidden = true; this.said = 0; }
      this.show();
    } else this.finds.update(dt, T, null);
    this.crew.update(dt, T);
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
    let best: number | null = null, close: number = FLIGHT.near;
    for (const o of this.world.places) { const d = Math.hypot(o.x - this.pilot.p.x, o.z - this.pilot.p.z) - (o.i === this.at ? 1.6 : 0); if (d < close) { close = d; best = o.i; } }
    return best;
  }
  private show(): void {
    const seen = this.page.seen(), side = this.page.side(); if (!seen) return;
    const at = this.pilot.speed > FLIGHT.boost * 0.62 ? null : this.closest(), mine = this.page.mine(), front = this.page.front(), choosing = this.page.choosing();
    if (at !== this.at) { this.at = at; if (at !== null) helmTone("open", 0.22); }
    const look = at === null ? null : cardOf({ seen, front, mine, me: this.page.me, side, rules: this.page.rules(), choosing, at, carry: this.carry }), key = JSON.stringify([at, look]);
    if (key !== this.cardKey) {
      const fresh = !this.cardKey.startsWith(`[${at},`); this.cardKey = key; this.card.hidden = !look;
      if (look) {
        const colors = this.page.colors(), color = look.side >= 0 ? colors[look.side] : "#aab6d8";
        this.card.style.setProperty("--own", color);
        const button = (a: Act) => el("button", { className: `${a.main ? "main" : ""}${a.on ? " on" : ""}`, disabled: !!a.off, onclick: () => this.act(a) }, icon(a.icon), el("span", {}, a.text), ...(a.cost ? [amount(a.cost[0], a.cost[1])] : a.n ? [el("em", {}, String(a.n))] : []));
        this.card.replaceChildren(el("header", {}, el("b", {}, look.title), el("small", {}, look.owner)),
          el("div", { className: "facts" }, ...(look.game ? [el("span", {}, gameIcon(look.game), gameName(look.game))] : []), ...(look.kind ? [el("span", {}, icon(look.kind as never), look.kind)] : []), ...look.facts.map(([i, t]) => el("span", {}, icon(i), t)), ...look.fleets.map(([k, n]) => { const e = el("i", { className: "ships" }, icon("fleet"), String(n)); e.style.background = colors[k]; return e; })),
          ...(look.text ? [el("p", {}, look.text)] : []), ...(look.acts.length ? [el("div", { className: "acts" }, ...look.acts.slice(0, 6).map(button))] : []));
        if (fresh) { this.card.style.animation = "none"; void this.card.offsetWidth; this.card.style.animation = ""; }
      }
    }
    // Your turn, so that nobody has to go back to the map to end it.
    const chosen = choosing && mine.planet >= 0, eco = seen.war.rules.economy, done = seen.go.includes(this.page.me); this.turnButton.hidden = !chosen || !eco;
    if (chosen && eco) { this.turnButton.classList.toggle("done", done); setText(this.turnButton, done ? "Turn ended" : "End turn"); this.turnButton.onclick = () => this.page.send({ k: "go" }); }
    this.point(seen);
  }
  private act(a: Act): void {
    if (a.order) { this.page.send(a.order); helmTone("open", 0.4); if (a.order.k === "send") this.carry = -1; }
    if (a.go && "carry" in a.go) { this.carry = a.go.carry; this.cardKey = ""; }
    if (a.go && "visit" in a.go) { helmTone("dock", 0.6); this.page.visit(a.go.visit); }
  }
  /** Friends outside the picture get an arrow at the edge. */
  private point(seen: Seen): void {
    for (const id of [...this.arrows.keys()]) if (!this.others.has(id)) { this.arrows.get(id)!.remove(); this.arrows.delete(id); }
    for (const [id, o] of this.others) {
      const s = this.page.view.project(this.a.copy(o.rider.p)), behind = s.z > 1, x = behind ? innerWidth - s.x : s.x, y = behind ? innerHeight + 200 : s.y, m = 34, off = behind || x < m || x > innerWidth - m || y < 70 || y > innerHeight - m;
      let e = this.arrows.get(id);
      if (!e) { e = el("div", { className: "helm-arrow" }, el("i"), el("b", {}, seen.people[id].name)); e.style.setProperty("--own", this.page.color(id)); this.edge.append(e); this.arrows.set(id, e); }
      e.hidden = !off; if (!off) continue;
      const cx = innerWidth / 2, cy = innerHeight / 2, dx = x - cx, dy = y - cy, k = Math.min((cx - m) / Math.max(1, Math.abs(dx)), (cy - 80) / Math.max(1, Math.abs(dy)));
      e.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k}px) translate(-50%, -50%)`; (e.firstChild as HTMLElement).style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    }
  }
  /** Names over everybody who flies, also for whoever looks at the map. */
  tags(): Tag[] {
    const seen = this.page.seen(); if (!seen) return [];
    return [...this.others].map(([id, o]) => { const s = this.page.view.project(this.a.copy(o.rider.p).setY(o.rider.p.y + 0.9)), name = seen.people[id]?.name ?? ""; return { id: `f${id}`, key: name, cls: "flyer", rank: 80, x: s.x, y: s.y - 12, r: 0, hidden: s.z > 1, fixed: true, build: () => { const b = el("b", { className: "own" }, name); b.style.setProperty("--own", this.page.color(id)); return [b]; } }; });
  }
  /** From the helm you read the names of what is around you, and not of what is far away or behind something else. */
  behind(i: number): boolean {
    const o = this.world.places.find((q) => q.i === i), e = this.page.view.camera.position; if (!o) return true;
    const d = this.a.set(o.x, o.y, o.z).sub(e).length(); if (d > 52) return true;
    this.a.divideScalar(d);
    for (const q of this.world.places) { if (q.i === i || q.i < 0) continue; this.b.set(q.x, q.y, q.z).sub(e); const along = this.b.dot(this.a); if (along > 0 && along < d - 2 && this.b.lengthSq() - along * along < q.r * q.r * 0.9) return true; }
    return false;
  }
}
