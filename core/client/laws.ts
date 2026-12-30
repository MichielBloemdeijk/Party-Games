import type { Room } from "@colyseus/sdk";
import { Vector3, type Camera } from "three";
import { RULES, type LawEvent, type LawMessage, type LawNews } from "../shared/lawbook.ts";
import { LAWS, type SignedLaw } from "../shared/laws.ts";

import { colorOf } from "./character.ts";
import { el, setText } from "./dom.ts";
import { buzz } from "./feel.ts";
import * as sound from "./law-sounds.ts";
import { hint, hintsNow, padOn } from "./pad.ts";
import { openPane } from "./records.ts";
import { steer } from "./steer.ts";
import { Tattletale } from "./tattletale.ts";
import "./laws.css";

// What everybody sees and hears of the laws in a round. It works on top of any game: that only says where its camera is, and where people are.

interface Who { name: string; color: number; team: number; bot: boolean; inGame: boolean; alive: boolean; kos: number; falls: number; place?: number; score?: number; ghost?: boolean }
export interface Seen { phase: string; timer: number; players: { get(id: string): Who | undefined; [Symbol.iterator](): Iterator<[string, Who]> } }
/** Where somebody stands, in the numbers of the game: x and y on the ground, z for the height. */
export type Where = (id: string) => { x: number; y: number; z?: number; /** Behind a wall, so a chain must not give them away. */ hidden?: boolean } | null;
interface Dot { x: number; y: number; behind: boolean; /** Left or right of what you look at, from -1 to 1. */ side: number; far: number }

const v = new Vector3();
const nameOf = (p?: Who) => p?.name ?? "Somebody";

export class LawScreen {
  private news: LawNews = { written: [], judge: "", leader: "", chains: [], ill: "" };
  private readonly on: Set<string>;
  private readonly me: string;
  private readonly room: Room;
  private readonly state: Seen;
  private readonly cards = el("div", { id: "laws" });
  private readonly line = el("div", { id: "law-line", hidden: true, role: "status" });
  private readonly ink = el("canvas", { id: "law-ink" });
  private readonly g = this.ink.getContext("2d")!;
  /** The colours of people in a silent movie, painted over the grey picture. */
  private readonly paint?: CanvasRenderingContext2D;
  private readonly tale?: Tattletale;
  private readonly music = new sound.Music();
  private time = 0; private last = performance.now(); private playing = false;
  private rung = 0; private sway = 0;
  private lineUntil = 0;
  private swapAt = 0; private ticked = 9; private swapped = -9;
  private readonly cue = el("b");
  private readonly culprit = el("span");
  private readonly remaining = el("i");
  private readonly statues = el("div", { id: "statues", hidden: true, role: "status" }, this.cue, this.culprit, this.remaining);
  private goUntil = 0;
  private caughtUntil = 0;
  private caughtMe = false;
  private holdUntil = 0; private passes = 0;
  private ahAt = -9;
  private puffs: { x: number; y: number; at: number; color: string }[] = [];
  private marks = new Map<string, { how: string; at: number }>();
  private camera: Camera | null = null;
  private where: Where = () => null;
  private judging: Judge | null = null;
  private pass: HTMLElement | null = null;

  /** What was decreed, for the card before the start. */
  get written(): readonly SignedLaw[] { return this.news.written; }

  constructor(room: Room, me: string, laws: string[]) {
    this.room = room; this.me = me; this.on = new Set(laws);
    this.state = room.state as unknown as Seen;
    if (this.on.has("snitch")) this.tale = new Tattletale(me);
    if (this.on.has("silent")) { document.body.classList.add("silent"); this.judging = new Judge((id) => room.send("law", { point: id })); }
    // Under the names, buttons and scores, so that those can always be read.
    document.querySelector("#game")!.after(this.ink, ...(this.on.has("silent") ? [el("div", { id: "film" })] : []));
    if (this.on.has("silent")) { const c = el("canvas", { id: "law-paint" }); document.querySelector("#game")!.after(c); this.paint = c.getContext("2d")!; }
    document.body.append(this.cards, this.line);
    if (this.on.has("statues")) document.body.append(this.statues);
    room.onMessage("law", (m: LawMessage) => {
      if (m.news) {
        this.news = m.news;
        if (!this.cards.childElementCount) this.show();
      }
      if (m.event) this.happen(m.event);
    });
    room.send("law", {});
  }

  /** Every frame, after the game was drawn. `tall` is how high the head of somebody is. */
  look(camera: Camera, where: Where, tall = 1.75): void {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000), { state } = this;
    this.last = now; this.time += dt; this.camera = camera; this.where = where;
    if (this.time > this.lineUntil) this.line.hidden = true;
    if (this.playing && state.phase === "results" && this.passes) this.say("Give everybody their own device back", 9, "big");
    this.playing = state.phase === "playing";
    this.cards.classList.toggle("gone", state.phase !== "countdown" && (!this.playing || state.timer > 1.2));
    this.judging?.update(state, this.news, this.me, this.playing);
    this.tale?.update(state);
    if (this.on.has("statues")) this.signal();
    if (this.pass) { const left = Math.ceil(this.holdUntil - this.time); setText(this.pass.querySelector("i")!, String(Math.max(1, left))); if (left <= -2) this.release(); }
    this.draw(tall, dt);
  }

  // ---------------------------------------------------------------- texts

  private show(): void {
    const film = this.on.has("silent");
    this.cards.replaceChildren(...this.news.written.map((l) => el("div", { className: "law-card" },
      el("small", {}, film ? "A silent picture" : "The law"), el("h2", {}, `“${l.title || LAWS[l.law][0]}”`), el("p", {}, el("b", {}, LAWS[l.law][0]), ` ${LAWS[l.law][1]}`), ...(l.name ? [el("em", {}, `${film ? "Written and directed by" : "Written by"} ${l.name}`)] : []))));
  }
  private say(text: string, seconds: number, how = ""): void {
    this.line.className = how; setText(this.line, text); this.line.hidden = false; this.lineUntil = this.time + seconds;
  }
  private who(id: string): string { return id === this.me ? "You" : nameOf(this.state.players.get(id)); }

  /** The music stops for the room. Only people who can be caught have to freeze. */
  private signal(): void {
    const { playing: live, news: { freeze } } = this;
    this.music.play(live && !freeze && this.time > this.holdUntil);
    const stop = live && freeze !== undefined && freeze.who.includes(this.me);
    document.body.classList.toggle("stopped", stop);
    const go = live && !freeze && this.time < this.goUntil;
    this.statues.hidden = !stop && !go;
    if (this.statues.hidden) return;
    setText(this.cue, stop ? "Freeze!" : "Go!");
    if (!stop || this.time >= this.caughtUntil) setText(this.culprit, "");
    if (stop) {
      const left = (freeze.until - this.state.timer) / RULES.statues.stop;
      this.remaining.style.transform = `scaleX(${Math.max(0, Math.min(1, left))})`;
    }
  }

  private happen(e: LawEvent): void {
    const mine = "id" in e && e.id === this.me, pan = "id" in e ? this.side(e.id) : 0;
    if (e.k === "soon") { this.swapAt = this.time + e.in; this.ticked = 9; }
    if (e.k === "swap") { this.swapped = this.time; this.swapAt = 0; for (const id of e.who) this.puff(id, "#c9b6ff"); sound.whoosh(); if (e.who.includes(this.me)) this.say("You are here now", 1.2); else this.line.hidden = true; }
    if (e.k === "stop") sound.scratch();
    if (e.k === "go" && this.news.freeze?.who.includes(this.me)) { this.goUntil = this.time + 0.9; sound.resume(); }
    if (e.k === "caught") {
      this.puff(e.id, "#ffffff"); sound.boing(pan);
      if (mine || !this.caughtMe || this.time >= this.caughtUntil) {
        this.caughtMe = mine; this.caughtUntil = this.time + 1.2;
        setText(this.culprit, `${this.who(e.id)} moved!`);
      }
    }
    if (e.k === "ah") { this.ahAt = this.time; sound.ahh(pan, mine ? 1 : 0.6); if (mine) this.say("Ah... aaah...", 1.1); }
    if (e.k === "sneeze") { this.puff(e.id, "#b8f2a0"); this.ahAt = -9; sound.sneeze(pan, mine ? 1 : 0.7); if (e.to === this.me) this.say(`You caught it from ${this.who(e.id)}`, 1.8, "big"); else if (mine) this.say(e.to ? `${this.who(e.to)} has it now` : "Nobody close enough", 1.6); }
    if (e.k === "pass") this.hold(e.for);
    if (e.k === "on") { this.release(); const p = this.state.players.get(this.me); this.say(`You are ${nameOf(p)} now`, 2.2, "big"); }
    if (e.k === "vote") { sound.tick(); if (e.by === this.me) this.say("One more person has to point too", 1.6); else if (mine) this.say("Somebody heard you", 1.4); }
    if (e.k === "judged") {
      this.marks.set(e.id, { how: e.how, at: this.time }); this.judging?.used(e.id);
      sound.chord(true); if (e.how === "pie") sound.pie(); else sound.slip(pan);
      if (mine) { if (e.how === "pie") this.cream(); buzz(120); }
      this.say(`${this.who(e.id)} made a sound. ${e.how === "pie" ? "Pie is served." : "Mind the banana."}`, 2.6, "card");
    }
    this.tale?.happen(e);
  }
  private hold(seconds: number): void {
    this.release(); this.holdUntil = this.time + seconds; this.passes++; sound.horn();
    this.pass = el("div", { id: "law-pass" }, el("b", {}, "Pass it on!"), el("div", { className: "arrow", innerHTML: '<svg viewBox="0 0 120 60" aria-hidden="true"><path d="M44 4v14h70v24H44v14L6 30z" fill="currentColor"/></svg>' }), el("p", {}, "Give this device to the person on your left. Behind a computer? Move one seat to the left."), el("small", {}, "Everything waits for you. Then you play for whoever you get."), el("i", {}));
    document.body.append(this.pass);
  }
  private release(): void { this.pass?.remove(); this.pass = null; this.holdUntil = 0; }
  /** In your own face, so you see nothing for a moment. */
  private cream(): void {
    // One big blot with drips under it, in the middle of the screen.
    const blot = (r: number, wild: number) => Array.from({ length: 73 }, (_, i) => { const a = (i / 72) * Math.PI * 2, d = r * (1 + wild * (Math.sin(a * 5 + 1) * 0.5 + Math.sin(a * 9) * 0.35 + Math.sin(a * 14 + 2) * 0.2)); return `${i ? "L" : "M"}${(Math.cos(a) * d).toFixed(1)} ${(Math.sin(a) * d).toFixed(1)}`; }).join("") + "Z";
    const drip = (x: number, y: number, long: number, w: number) => `<path class="drip" d="M${x - w} ${y} L${x - w * 0.8} ${y + long} A${w * 0.9} ${w * 0.9} 0 0 0 ${x + w * 0.8} ${y + long} L${x + w} ${y}Z"/>`;
    const c = el("div", { id: "law-cream", innerHTML: `<svg viewBox="-100 -100 200 200" aria-hidden="true"><g fill="#fff4d6" stroke="#d9bd84" stroke-width="2" stroke-linejoin="round">${drip(-46, 30, 62, 7)}${drip(-14, 50, 74, 9)}${drip(22, 48, 52, 6)}${drip(50, 26, 66, 8)}<path d="${blot(68, 0.2)}"/></g><path d="${blot(42, 0.24)}" fill="#fffdf6"/><path d="${blot(20, 0.3)}" fill="#f7e6bb"/><circle cx="4" cy="-9" r="9" fill="#e5484d"/><circle cx="1" cy="-12" r="2.6" fill="#ffc9c4"/></svg>` });
    document.querySelector("#law-cream")?.remove(); document.body.append(c); setTimeout(() => c.remove(), 4200);
  }

  // ---------------------------------------------------------------- on top of the picture

  private dot(x: number, up: number, y: number): Dot {
    const c = this.camera!;
    v.set(x, up, y).applyMatrix4(c.matrixWorldInverse);
    const far = -v.z, side = v.x / (Math.hypot(v.x, v.z) || 1);
    v.applyMatrix4(c.projectionMatrix);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, behind: far < 0.25, side, far };
  }
  private at(id: string, up: number): Dot | null { const p = this.where(id); return p && this.camera ? this.dot(p.x, (p.z ?? 0) + up, p.y) : null; }
  private side(id: string): number { const d = this.at(id, 1); return !d ? 0 : d.behind ? d.side : Math.max(-1, Math.min(1, (d.x / innerWidth) * 2 - 1)); }
  private puff(id: string, color: string): void { const d = this.at(id, 0.8); if (d && !d.behind) this.puffs.push({ x: d.x, y: d.y, at: this.time, color }); }

  private draw(tall: number, dt: number): void {
    const { g, ink, news, time } = this, k = Math.min(1.5, devicePixelRatio), w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
    if (ink.width !== w || ink.height !== h) { ink.width = w; ink.height = h; }
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
    const live = this.state.phase === "playing";
    this.colour(tall);
    if (live || this.state.phase === "countdown") for (const c of news.chains) for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) this.chain(c[i], c[j]);
    if (live && news.leader) this.bell(news.leader, tall, dt);
    if (live && news.ill) this.germs(news.ill, tall);
    if (live && this.swapAt) {
      const left = this.swapAt - time, n = Math.ceil(left);
      if (n > 0) this.say(`Everybody swaps places in ${n}`, 0.4, "big");
      if (n !== this.ticked && n > 0) { this.ticked = n; sound.tick(n === 1); }
      for (const [id] of this.state.players) if (!this.where(id)?.hidden) this.ring(this.at(id, 0.1), time * 5, "#c9b6ff", 1);
    }
    if (time - this.swapped < 1.4) { const q = (time - this.swapped) / 1.4; this.ring(this.at(this.me, 0.1), time * 3, "#ffd166", 1 + 2.5 * (1 - q)); }
    for (const [id, m] of this.marks) { if (time - m.at > 3.2) { this.marks.delete(id); continue; } this.mark(id, tall, m.how, time - m.at); }
    this.puffs = this.puffs.filter((p) => time - p.at < 0.6);
    for (const p of this.puffs) for (let i = 0; i < 9; i++) { const q = (time - p.at) / 0.6, a = i * 0.7 + p.x, r = 12 + 60 * q; g.globalAlpha = 0.8 * (1 - q); g.fillStyle = p.color; g.beginPath(); g.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.7, 11 * (1 - q * 0.5), 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }

  /** Everybody in their own colour, with a soft edge, as if somebody did it with a brush. A quarter of the pixels is enough for that. */
  private colour(tall: number): void {
    const g = this.paint; if (!g) return;
    const c = g.canvas, k = 0.5, w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
    for (const [id, p] of this.state.players) {
      if (!p.inGame || this.where(id)?.hidden) continue;
      const feet = this.at(id, 0), head = this.at(id, tall);
      if (!feet || !head || feet.behind || head.behind || (id === this.me && feet.far < 1)) continue;
      const high = Math.max(10, Math.hypot(head.x - feet.x, head.y - feet.y)), wide = Math.max(high * 0.62, tall * 0.4 * innerHeight / Math.max(1, feet.far)), color = colorOf(p);
      g.save(); g.translate((head.x + feet.x) / 2, (head.y + feet.y) / 2); g.rotate(Math.atan2(head.y - feet.y, head.x - feet.x) + Math.PI / 2); g.scale(wide * 0.78, high * 0.74);
      const soft = g.createRadialGradient(0, 0, 0, 0, 0, 1); soft.addColorStop(0, color); soft.addColorStop(0.72, color); soft.addColorStop(1, `${color}00`);
      g.fillStyle = soft; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
    }
  }
  /** Links of iron that hang down when there is room. */
  private chain(a: string, b: string): void {
    if (a !== this.me && b !== this.me && (this.where(a)?.hidden || this.where(b)?.hidden)) return;
    const { g } = this, p = this.end(a), q = this.end(b);
    if (!p || !q) return;
    const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z), sag = Math.sqrt(Math.max(0, 3.2 ** 2 - d * d)) * 0.32, n = Math.max(6, Math.min(44, Math.round(Math.max(d, 2.6) / 0.21))), mine = a === this.me || b === this.me;
    let old: Dot | null = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, up = Math.max(0.05, p.z + (q.z - p.z) * t - sag * 4 * t * (1 - t)), o = this.dot(p.x + (q.x - p.x) * t, up, p.y + (q.y - p.y) * t);
      if (old && !old.behind && !o.behind) {
        const dx = o.x - old.x, dy = o.y - old.y, l = Math.min(46, Math.hypot(dx, dy)), wide = Math.min(26, l * (i % 2 ? 0.72 : 0.3)), a2 = Math.atan2(dy, dx), thick = Math.max(1.4, Math.min(7, l * 0.24));
        for (const [color, more] of [["#10131c", 2.2], [mine ? "#ffe08a" : "#c4cbdb", 0]] as const) { g.strokeStyle = color; g.lineWidth = thick + more; g.beginPath(); g.ellipse((o.x + old.x) / 2, (o.y + old.y) / 2, Math.max(1, l * 0.62), Math.max(0.6, wide * 0.5), a2, 0, 7); g.stroke(); }
      }
      old = o;
    }
  }
  /** Where a chain is tied. When you look through your own eyes, that is somewhere low in front of you. */
  private end(id: string): { x: number; y: number; z: number } | null {
    const p = this.where(id); if (!p) return null;
    const own = { x: p.x, y: p.y, z: (p.z ?? 0) + 0.75 }, c = this.camera!;
    if (id !== this.me || this.dot(own.x, own.z, own.y).far > 1.2) return own;
    v.set(0, -0.62, -1).applyMatrix4(c.matrixWorld);
    return { x: v.x, y: v.z, z: v.y };
  }

  private bell(id: string, tall: number, dt: number): void {
    const { g, time } = this, d = this.at(id, tall + 0.55), mine = id === this.me;
    if (!d) return;
    this.sway = Math.max(0, this.sway - dt * 1.6);
    if (time > this.rung) { this.rung = time + 0.95; this.sway = 1; sound.cowbell(mine ? 0 : this.side(id), mine ? 1 : Math.max(0.35, Math.min(0.85, 16 / Math.max(1, d.far)))); }
    const m = 34, off = d.behind || d.x < m || d.x > innerWidth - m || d.y < m || d.y > innerHeight - m, size = off ? 1.05 : Math.max(0.6, Math.min(1.5, 24 / Math.max(6, d.far)));
    // Out of the picture: at the edge, with an arrow.
    const x = off ? (d.behind ? (d.side < 0 ? m : innerWidth - m) : Math.max(m, Math.min(innerWidth - m, d.x))) : d.x, y = off ? (d.behind ? innerHeight * 0.5 : Math.max(m + 30, Math.min(innerHeight - m, d.y))) : d.y - 40;
    if (mine && off && d.behind) return this.bellAt(innerWidth / 2, 92, 1.1);
    if (off) { const a = Math.atan2((d.behind ? y : d.y) - innerHeight / 2, x - innerWidth / 2); g.fillStyle = "#ffd166"; g.save(); g.translate(x + Math.cos(a) * 25, y + Math.sin(a) * 25); g.rotate(a); g.beginPath(); g.moveTo(9, 0); g.lineTo(-4, -9); g.lineTo(-4, 9); g.fill(); g.restore(); }
    this.bellAt(x, y, size);
  }
  private bellAt(x: number, y: number, size: number): void {
    const { g } = this;
    g.save(); g.translate(x, y - 12 * size); g.rotate(Math.sin(this.time * 19) * 0.55 * this.sway); g.scale(size, size);
    g.lineJoin = "round"; g.lineWidth = 3; g.strokeStyle = "#2a1c05";
    g.beginPath(); g.arc(0, -2, 6, Math.PI, 0); g.stroke();
    g.fillStyle = "#8a5a12"; g.beginPath(); g.arc(Math.sin(this.time * 19 - 1) * 5 * this.sway, 25, 4.5, 0, 7); g.fill(); g.stroke();
    g.fillStyle = "#ffc233"; g.beginPath(); g.moveTo(-8, 0); g.lineTo(8, 0); g.lineTo(15, 23); g.lineTo(-15, 23); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#fff0b8"; g.beginPath(); g.moveTo(-5, 4); g.lineTo(-1, 4); g.lineTo(-4, 19); g.lineTo(-9, 19); g.fill();
    g.restore();
  }
  private germs(id: string, tall: number): void {
    const { g, time } = this, d = this.at(id, tall + 0.15), mine = id === this.me;
    if (!d || (d.behind && !mine) || this.where(id)?.hidden) return;
    const s = Math.max(0.55, Math.min(1.3, 22 / Math.max(5, d.far))), x = d.behind ? innerWidth / 2 : d.x, y = d.behind ? 120 : d.y, ah = Math.max(0, Math.min(1, time - this.ahAt)), big = this.ahAt > 0 ? ah : 0;
    for (let i = 0; i < 6; i++) {
      const a = time * 1.7 + i * 1.05, r = (24 + 6 * Math.sin(time * 3 + i * 2)) * s * (1 - big * 0.6), q = (4.5 + (i % 3) * 1.6) * s;
      g.fillStyle = "#8be36b"; g.strokeStyle = "#1f4a17"; g.lineWidth = 1.6; g.beginPath();
      for (let j = 0; j < 14; j++) { const b = (j / 14) * 6.283 + time * 2, l = j % 2 ? q * 1.35 : q * 0.85; g.lineTo(x + Math.cos(a) * r + Math.cos(b) * l, y + Math.sin(a) * r * 0.55 + Math.sin(b) * l); }
      g.closePath(); g.fill(); g.stroke();
    }
    if (big) { g.font = `900 ${(16 + 16 * big) * s}px system-ui, sans-serif`; g.textAlign = "center"; g.lineWidth = 5; g.strokeStyle = "#1f4a17"; g.fillStyle = "#d9ffcb"; const t = big > 0.5 ? "Aaah..." : "Ah..."; g.strokeText(t, x, y - 30 * s); g.fillText(t, x, y - 30 * s); }
  }
  private ring(d: Dot | null, turn: number, color: string, size: number): void {
    if (!d || d.behind) return;
    const { g } = this, r = size * Math.max(14, Math.min(60, 420 / Math.max(2, d.far)));
    g.save(); g.translate(d.x, d.y); g.scale(1, 0.6); g.lineCap = "round";
    for (const [c, w] of [["#10131c", 7], [color, 4]] as const) for (const a of [turn, turn + Math.PI]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, a, a + 2.2); g.stroke(); const e = a + 2.2; g.beginPath(); g.moveTo(Math.cos(e) * (r - 8), Math.sin(e) * (r - 8)); g.lineTo(Math.cos(e + 0.25) * r, Math.sin(e + 0.25) * r); g.lineTo(Math.cos(e) * (r + 8), Math.sin(e) * (r + 8)); g.stroke(); }
    g.restore();
  }
  private mark(id: string, tall: number, how: string, age: number): void {
    const d = this.at(id, how === "pie" ? tall * 0.85 : 0.1), { g } = this;
    if (!d || d.behind || (id === this.me && d.far < 1)) return;
    const s = Math.max(0.5, Math.min(1.6, 22 / Math.max(5, d.far)));
    g.save(); g.translate(d.x, d.y); g.scale(s, s); g.globalAlpha = Math.min(1, (3.2 - age) * 2);
    if (how === "pie") {
      const pop = Math.min(1, age * 7);
      g.fillStyle = "#fff6e0"; g.strokeStyle = "#caa86a"; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.283, r = (17 + 5 * Math.sin(a * 7) + 3 * Math.sin(a * 3)) * pop; g.lineTo(Math.cos(a) * r, Math.sin(a) * r + (Math.sin(a) > 0 ? age * 3 : 0)); }
      g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#e5484d"; g.beginPath(); g.arc(0, -4, 5 * pop, 0, 7); g.fill();
    } else { g.rotate(age * 5); g.fillStyle = "#ffe14d"; g.strokeStyle = "#5a4a08"; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.ellipse(13, 0, 14, 5.5, 0.3, 0, 7); g.fill(); g.stroke(); } }
    g.restore();
  }
}

/** A button for every person that you may point at. */
class Judge {
  private readonly open = el("button", { id: "judge", hidden: true });
  private readonly panel = el("div", { id: "judge-panel", hidden: true });
  private readonly point: (id: string) => void;
  private ids: string[] = []; private key = "";
  private wait = 0; private again = new Map<string, number>();
  constructor(point: (id: string) => void) {
    this.point = point;
    this.open.onclick = () => this.toggle();
    for (const e of [this.open, this.panel]) for (const k of ["pointerdown", "mousedown", "touchstart"]) e.addEventListener(k, (x) => x.stopPropagation(), { passive: true });
    document.body.append(this.open, this.panel);
    // While a game holds the mouse: J, and then the number of somebody.
    addEventListener("keydown", (e) => {
      if ((e.target as HTMLElement).matches?.("input, textarea") || this.open.hidden) return;
      if (e.code === "KeyJ") this.toggle();
      else if (!this.panel.hidden && /^(Digit\d|Escape|Minus|Equal)$/.test(e.code)) { const n = e.code === "Digit0" ? 9 : e.code === "Minus" ? 10 : e.code === "Equal" ? 11 : Number(e.code.slice(5)) - 1, id = this.ids[n]; if (id) this.pick(id); else this.toggle(false); }
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    // With a controller: Select, and then the buttons on the panel. The keyboard keeps its own keys.
    addEventListener("pad-practise", (e) => { if (e.defaultPrevented || !this.open.checkVisibility()) return; e.preventDefault(); this.toggle(); });
    const { classList } = document.body, close = () => this.toggle(false);
    steer({
      root: () => null, back: close, minus: close,
      pad: () => (this.panel.hidden || classList.contains("in-menu") || classList.contains("console") || openPane() ? null : this.panel),
      first: () => this.panel.querySelector<HTMLElement>("button:not(:disabled)"),
    });
  }
  private toggle(on = this.panel.hidden === true): void { this.panel.hidden = !on; }
  private pick(id: string): void { this.toggle(false); this.point(id); }
  used(id: string): void { const now = performance.now(); this.wait = now + 5000; this.again.set(id, now + 15_000); }
  update(state: Seen, news: LawNews, me: string, live: boolean): void {
    const mine = news.judge === me, now = performance.now(), here = !!state.players.get(me)?.inGame;
    this.ids = !live || !here ? [] : [...state.players].filter(([id, p]) => id !== me && !p.bot && p.inGame && (!news.judge || mine || id === news.judge)).map(([id]) => id);
    this.open.hidden = !this.ids.length;
    if (!this.ids.length) this.panel.hidden = true;
    const key = [hintsNow(), this.ids.join(), mine, news.judge, now < this.wait, ...this.ids.map((id) => now < (this.again.get(id) ?? 0))].join();
    if (key === this.key) return;
    this.key = key;
    this.open.disabled = now < this.wait;
    this.open.replaceChildren(el("b", {}, news.judge && !mine ? "The judge laughed!" : "Who laughed?"), el("small", { className: "key" }, padOn() ? hint("Esc") : "J"));
    this.panel.replaceChildren(el("h2", {}, mine ? "Who made a sound?" : news.judge ? "Did the judge make a sound?" : "Who made a sound?"), el("p", {}, mine ? "You are the judge." : "It counts when two people point at the same person."),
      el("div", {}, ...this.ids.map((id, i) => { const p = state.players.get(id)!, b = el("button", { disabled: now < this.wait || now < (this.again.get(id) ?? 0), onclick: () => this.pick(id) }, el("i"), el("span", {}, p.name), ...(padOn() ? [] : [el("small", { className: "key" }, "1234567890-="[i] ?? "")])); (b.firstChild as HTMLElement).style.background = colorOf(p); return b; })),
      el("button", { className: "nobody close", onclick: () => this.toggle(false) }, "Nobody"));
  }
}

/** In a silent movie the game makes no sound, so that everybody hears who laughs. */
export const quiet = (laws: string[]): boolean => laws.includes("silent");
