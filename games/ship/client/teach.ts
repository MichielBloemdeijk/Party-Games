import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import { el } from "../../../core/client/dom.ts";
import { padOn } from "../../../core/client/pad.ts";
import { save, saved } from "../../../core/client/session.ts";
import { FREE_ART } from "../art.ts";
import { bridgeOf } from "../bridge.ts";
import { C } from "../parts.ts";
import { isSeat } from "../pieces.ts";
import type { Order, Player, Ship } from "../schema.ts";
import type { Aim } from "./aim.ts";
import { ball, cone, cyl, fab, fuse, group, mesh } from "./kit.ts";
import { note, tune, unpeel } from "./sounds.ts";
import { axes, sheet, stickerInk, underside } from "./stickers.ts";
import type { Desk } from "./tools.ts";
import type { At, ShipView } from "./view.ts";
import { calls } from "./war.ts";

// What somebody new has to know, without a page of rules: three pictures to do, and a hand, a balloon and arrows of light at the places where it happens.

type Lesson = "walk" | "stick" | "fly";
const INK = 'stroke="#0b1030" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';
const mitten = (x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-9 30V6c-7 3-12-1-13-6-1-4 3-6 6-4l7 3v-14c0-10 24-10 24 0v24l-2 21z" fill="#fff" ${INK}/><path d="M-11 28h28v10h-28z" fill="#ff7a59" ${INK}/><path d="M-1-14v8M7-14v8" ${INK} fill="none"/></g>`;
const cap = (x: number, y: number, t: string, on = "") => `<g class="${on}"><rect x="${x}" y="${y}" width="26" height="26" rx="6" fill="#fff" ${INK}/><text x="${x + 13}" y="${y + 19}" text-anchor="middle" font-size="17" font-weight="900" fill="#0b1030">${t}</text></g>`;
type Hand = "touch" | "pad" | "keys";
const PICTURES: Record<Lesson, (hand: Hand) => string> = {
  walk: (hand) => hand === "pad"
    ? `<circle cx="50" cy="50" r="33" fill="#7fa0ff55" ${INK}/><g class="roams"><circle cx="50" cy="50" r="19" fill="#fff" ${INK}/><circle cx="50" cy="50" r="11" fill="none" ${INK}/></g>`
    : hand === "touch"
    ? `<circle cx="50" cy="48" r="33" fill="#7fa0ff55" ${INK}/><g class="roams"><circle cx="50" cy="48" r="15" fill="#fff" ${INK}/>${mitten(54, 62, 0.95)}</g>`
    : `${cap(37, 12, "W", "press")}${cap(7, 44, "A")}${cap(37, 44, "S")}${cap(67, 44, "D", "press late")}<path d="M22 86c14-8 42-8 56 0" ${INK} fill="none"/><path d="M71 79l9 7-11 5" ${INK} fill="none"/>`,
  stick: () => `<path d="M8 8h84v84H8z" fill="#4c8d5a"/><path d="M8 66h84" stroke="#2d5f3a" stroke-width="4"/><g class="slaps"><path d="M44 14l9 19 21 3-15 15 4 21-19-10-19 10 4-21-15-15 21-3z" fill="#ffd23f" stroke="#fff" stroke-width="13" stroke-linejoin="round"/><path d="M44 14l9 19 21 3-15 15 4 21-19-10-19 10 4-21-15-15 21-3z" fill="#ffd23f" ${INK}/><g fill="#0b1030"><circle cx="38" cy="42" r="3.4"/><circle cx="51" cy="42" r="3.4"/></g><path d="M37 50c4 5 11 5 15 0" ${INK} fill="none"/></g><g class="hand">${mitten(70, 58, 1)}</g>`,
  fly: () => `<path d="M8 8h84v84H8z" fill="#2a2f6e"/><g fill="#fff"><circle cx="20" cy="22" r="2"/><circle cx="80" cy="70" r="2"/><circle cx="26" cy="74" r="1.600"/><circle cx="60" cy="18" r="1.600"/></g><g class="flies"><path d="M22 60c-10 2-14 10-15 20 8-2 14-4 19-12z" class="fire" fill="#ffb02e" ${INK}/><path d="M22 52l-9-14 17 2zM42 72l12 11 0-17z" fill="#f0453c" ${INK}/><path d="M20 60c2-24 26-42 58-44 0 30-20 52-46 54z" fill="#fff6e2" ${INK}/><path d="M61 17c8-1 13-1 17-1 0 5-1 11-2 16z" fill="#f0453c" ${INK}/><circle cx="50" cy="43" r="9" fill="#7fd6ff" ${INK}/></g>`,
};
const WORDS: Record<Lesson, string> = { walk: "Walk", stick: "Stick it on", fly: "Fly" }, LESSONS = Object.keys(WORDS) as Lesson[];

export class Teach {
  private box = el("div", { id: "teach", hidden: true });
  private done: Set<string>;
  private hand: Hand | null = null;
  private showing: Lesson | null = null;
  private stamp = 0;
  /** The loose sticker is in reach. */
  private close = false;
  private from: { x: number; y: number } | null = null;
  private far = 0;
  private bye = 0;
  /** The sticker that is half off the wall, with a hand that shows what to do with it. */
  private loose: { o: THREE.Group; g: THREE.PlaneGeometry; rest: Float32Array; hand: THREE.Group; at: THREE.Vector3; n: THREE.Vector3; send: Order; gone: number; half: number } | null = null;
  private tries = 0;
  private aboard = "";
  private balloon: { o: THREE.Group; seat: string; string: THREE.Line } | null = null;
  private arrows: THREE.InstancedMesh | null = null;
  private path: { x: number; y: number; a: number; n: number }[] = [];
  private pathKey = "";
  private t = 0;
  /** Seconds that the cards were there. Who does not do what the card says, gets the rest of the ship after a while. */
  private since = 0;
  private desk: Desk; private view: ShipView;

  constructor(desk: Desk, view: ShipView, old: boolean) {
    this.desk = desk; this.view = view;
    this.done = new Set(old ? [...LESSONS, "bridge"] : (saved("ship-learned") ?? "").split(",").filter(Boolean));
    // Who leaves before the first step still gets to learn it the next time.
    if (!old && !this.done.size) save("ship-learned", "new");
    document.getElementById("hud")!.append(this.box);
  }
  private get all(): boolean { return LESSONS.every((l) => this.done.has(l)); }
  /** The only thing to do right now, for who is here for the first time. */
  private get first(): "walk" | "stick" | "" { return !this.done.has("walk") && this.since < 12 ? "walk" : !this.done.has("stick") && this.since < 40 ? "stick" : ""; }
  /** Whoever did it knows it. */
  learn(what: Lesson | "bridge"): void {
    if (this.done.has(what)) return;
    this.done.add(what); save("ship-learned", [...this.done].join());
    const tile = what === this.showing ? (this.box.firstElementChild as HTMLElement | null) : null; if (tile) this.stamp = 1.3;
    if (what !== "bridge") { tile?.classList.add("done"); tune([660, 880, 1320], 0.08); if (this.all) { this.bye = 1.4; setTimeout(() => tune([523, 659, 784, 1047, 1319], 0.1), 380); } }
  }
  /** What you can do with the loose sticker. */
  aim(at: At, ship: Ship): Aim | null {
    this.close = false;
    const l = this.loose; if (!l || l.gone) return null;
    const px = at.x - ship.slot * 100, d = [l.at.x - px, l.at.z - at.y, l.at.y - (at.z + 1.42)], far = Math.hypot(...d), c = Math.cos(at.pitch), on = (d[0] * Math.cos(at.aim) * c + d[1] * Math.sin(at.aim) * c + d[2] * Math.sin(at.pitch)) / far;
    this.close = far < 2.7 && on > 0.8; return this.close ? { label: "Slap it on!", order: { k: "slap" } as unknown as Order } : null;
  }
  /** A finger may press the loose corner itself. */
  tap(x: number, y: number): boolean {
    const l = this.loose;
    if (!l || l.gone || this.box.hidden) return false;
    const target = l.o.getWorldPosition(new THREE.Vector3()), c = this.view.screen(target);
    if (!c || c.z > 5.5) return false;
    const half = l.half * innerHeight / (2 * c.z * Math.tan(this.view.camera.fov * Math.PI / 360));
    if (Math.hypot(x - c.x, y - c.y) > Math.max(28, half * 1.4)) return false;
    // A precise tap can reach across the room, but never through a wall.
    const eye = this.view.camera.position;
    if (this.view.near.along(eye, target.sub(eye).normalize(), c.z - 0.02)) return false;
    this.slap();
    return true;
  }
  slap(): void { const l = this.loose; if (!l || l.gone) return; l.gone = 0.001; note(300, 0.12, "sine", 700); setTimeout(() => this.desk.order(l.send), 130); this.learn("stick"); }

  update(dt: number, show: boolean, touch: boolean, self: Player, ship: Ship, at: At): void {
    this.t += dt;
    const home = show && !self.on && !this.view.orbit, teach = home && !self.seat && !calls();
    if (teach && !this.all) this.since += dt;
    const first = teach ? this.first : ""; if ((document.body.dataset.first ?? "") !== first) document.body.dataset.first = first;
    if (this.aboard !== self.ship) {
      this.aboard = self.ship; this.clear(); this.tries = 0; this.from = null;
    }
    if (!this.all || this.bye > 0) {
      this.card(dt, teach, touch);
      if (this.showing === "stick" && this.loose && !this.stamp) {
        const d = this.loose.at, x = d.x - (at.x - ship.slot * 100), y = d.z - at.y, a = Math.atan2(y, x) - at.aim;
        const turn = this.close ? "" : Math.cos(a) < 0.94 ? Math.sin(a) > 0 ? "right" : "left" : "near";
        if (this.box.dataset.turn !== turn) this.box.dataset.turn = turn;
      } else if (this.box.dataset.turn) delete this.box.dataset.turn;
    } else if (!this.box.hidden) this.box.hidden = true;
    if (home && !self.seat && !this.done.has("walk")) { if (this.from) this.far += Math.min(0.5, Math.hypot(at.x - this.from.x, at.y - this.from.y)); this.from = { x: at.x, y: at.y }; if (this.far > 2.2) this.learn("walk"); }
    if (this.view.flies && ship.burn) this.learn("fly");
    const bridge = bridgeOf(ship); if (home && bridge && Math.hypot(at.x - ship.slot * 100 - bridge.x * C, at.y - bridge.y * C) < 1.4) this.learn("bridge");
    this.sticker(dt, teach && !this.done.has("stick") && first !== "walk", at, ship);
    this.float(dt, teach && !this.done.has("fly") && !first, ship);
    this.lead(home && !self.seat && (calls() || (this.all && !this.done.has("bridge"))), at, ship);
  }

  /** One small card at a time, at the top: the thing to do now. What you did gets a stamp first. */
  private card(dt: number, show: boolean, touch: boolean): void {
    this.stamp = Math.max(0, this.stamp - dt); if (this.bye > 0) this.bye -= dt;
    const l0 = this.loose, now = this.stamp > 0 ? this.showing : l0 && !l0.gone && this.close ? "stick" : (LESSONS.find((l) => !this.done.has(l) && (l !== "stick" || this.loose || this.tries < 160)) ?? null);
    this.box.hidden = !show || !now; const hand = touch ? "touch" : padOn() ? "pad" : "keys"; if (this.hand === hand && this.showing === now) return;
    this.hand = hand; this.showing = now; this.box.replaceChildren(); if (!now) return;
    const e = el("div", { className: `l-${now}` }, el("i"), el("b", {}, WORDS[now])); (e.firstChild as HTMLElement).innerHTML = `<svg viewBox="0 0 100 100">${PICTURES[now](hand)}</svg>`; this.box.append(e);
  }

  private sticker(dt: number, on: boolean, at: At, ship: Ship): void {
    const work = this.view.near;
    if (!on && this.loose && !this.loose.gone) this.clear();
    if (on && !this.loose && this.tries < 160 && work.deck) this.search(at, ship);
    const l = this.loose; if (!l) return;
    if (l.gone) { l.gone += dt; if (l.gone > 0.16) { this.clear(); return; } }
    // The top corner hangs loose and trembles. The hand comes, almost presses it down, and goes back.
    const k = (this.t * 0.62) % 1, push = l.gone ? 1 : k < 0.45 ? Math.sin((k / 0.45) * Math.PI) ** 2 : 0, h = l.half, P = l.g.attributes.position as THREE.BufferAttribute, f = h * (-0.25 + push * 1.05 + Math.sin(this.t * 2.3) * 0.04), r = h * 0.62;
    for (let i = 0; i < P.count; i++) {
      const x = l.rest[i * 3], y = l.rest[i * 3 + 1], q = (x + y) * 0.7071, d = q - f;
      if (d <= 0) { P.setXYZ(i, x, y, 0.004); continue; }
      const a = Math.min(d / r, 2.1), e = (f + r * Math.sin(a) + (d - a * r) * Math.cos(a) - q) * 0.7071;
      P.setXYZ(i, x + e, y + e, 0.004 + r * (1 - Math.cos(a)) + (d - a * r) * Math.sin(a));
    }
    P.needsUpdate = true; l.g.computeVertexNormals();
    l.hand.position.set(h * 0.62, h * 0.3 - 0.06, 0.34 - push * 0.24); l.hand.rotation.x = -0.25 + push * 0.25; l.hand.visible = !l.gone;
    const pop = Math.min(1, l.o.scale.x + dt * 3); l.o.scale.setScalar(pop);
  }
  /** Looks, one direction in a frame, for a flat and empty piece of wall. The closest to where you look wins. */
  private search(at: At, ship: Ship): void {
    const i = this.tries++, a = at.aim + (i % 2 ? 1 : -1) * Math.ceil((i % 40) / 2) * 0.155, near = this.view.near, from = new THREE.Vector3(at.x - ship.slot * 100, at.z + 1.42, at.y), to = new THREE.Vector3(Math.cos(a), i < 40 ? 0 : -0.08, Math.sin(a)), world = (v: THREE.Vector3) => near.obj.localToWorld(v.clone()), dir = (v: THREE.Vector3) => v.clone().transformDirection(near.obj.matrixWorld);
    if (at.x === 0 && at.y === 0) return;
    const hit = near.along(world(from), dir(to), 5.5);
    if (!hit || hit.kind !== "room" || hit.loose || Math.abs(hit.n.y) > 0.05 || hit.far < 1) return;
    const spot = hit.point.clone(), half = 0.24, side = new THREE.Vector3(hit.n.z, 0, -hit.n.x), back = hit.n.clone().negate();
    for (let k = 0; k < 9; k++) {
      const p = spot.clone().addScaledVector(side, ((k % 3) - 1) * half * 1.15).add(new THREE.Vector3(0, (Math.floor(k / 3) - 1) * half * 1.15, 0)).addScaledVector(hit.n, 0.4), q = near.along(p, back, 0.6);
      if (!q || q.kind !== "room" || q.id !== hit.id || Math.abs(q.far - 0.4) > 0.02 || q.n.dot(hit.n) < 0.98) return;
    }
    const l = near.local(hit); if (!l) return;
    const art = FREE_ART[2], round = (v: number, k: number) => Math.round(v * k), size = Math.round((half * 200) / l.k);
    const n = [round(l.n.x, 127), round(l.n.z, 127), round(l.n.y, 127)] as const;
    const g = sheet(art, half, 16), o = group(), front = new THREE.Mesh(g, stickerInk()), rear = new THREE.Mesh(g, underside()), hand = group(this.mitt());
    front.renderOrder = rear.renderOrder = 2; front.castShadow = true; hand.scale.setScalar(1.15);
    const at2 = near.obj.worldToLocal(spot.clone()), n2 = near.obj.worldToLocal(spot.clone().add(hit.n)).sub(at2).normalize(), [r, u] = axes([n2.x, n2.y, n2.z], 0);
    o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...r), new THREE.Vector3(...u), n2)); o.position.copy(at2).addScaledVector(n2, 0.006); o.scale.setScalar(0.01);
    o.add(front, rear, hand); near.obj.add(o); unpeel(3, half);
    this.loose = { o, g, rest: (g.attributes.position.array as Float32Array).slice(), hand, at: at2, n: n2, gone: 0, half, send: { k: "stick", to: hit.id, art, x: round(l.at.x, 1000), y: round(l.at.z, 1000), z: round(l.at.y, 1000), nx: n[0], ny: n[1], nz: n[2], turn: 0, size } };
  }
  private mitt(): THREE.Group {
    const p = this.desk.state.players.get(this.desk.me)!, felt = fab(colorOf(p), "felt"), g = group(mesh(ball(0.075, 18), felt, [0, 0.02, 0], [0, 0, 0], [0.95, 1.2, 0.55]), mesh(ball(0.032, 12), felt, [-0.072, -0.01, 0.01], [0, 0, 0.7], [0.9, 1.7, 0.8]), mesh(cyl(0.056, 0.062, 0.05, 18), fab("#fff4d6", "felt"), [0, -0.09, 0.005], [0, 0, 0], [1, 1, 0.75]), mesh(ball(0.06, 14), felt, [0, -0.17, 0.02], [0.3, 0, 0], [0.9, 1.7, 0.7]), ...[-1, 0, 1].map((i) => mesh(cyl(0.004, 0.004, 0.05, 6), fab("#23315c", "cloth"), [i * 0.024, 0.055, 0.042 - Math.abs(i) * 0.004])));
    fuse(g); return g;
  }
  private clear(): void { const l = this.loose; if (!l) return; l.o.removeFromParent(); l.g.dispose(); l.hand.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.loose = null; this.close = false; }

  /** A balloon on the seat with a note: this is where you fly. */
  private float(dt: number, on: boolean, ship: Ship): void {
    const near = this.view.near, seat = on ? [...ship.pieces].find(([, p]) => isSeat(p.what) && !p.out) : undefined;
    if (this.balloon && (!seat || seat[0] !== this.balloon.seat)) { this.balloon.o.removeFromParent(); this.balloon = null; }
    if (!seat) return;
    if (!this.balloon) {
      const red = fab("#f0453c", "rubber", { roughness: 0.22 }), skin = group(mesh(ball(0.2, 22), red, [0, 0.46, 0], [0, 0, 0], [1, 1.16, 1]), mesh(cone(0.04, 0.06, 12), red, [0, 0.215, 0])), paper = tag(); fuse(skin); paper.position.set(0, -0.06, 0.02);
      const string = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9 * 3), 3)), new THREE.LineBasicMaterial({ color: "#fff4d6" })); string.frustumCulled = false;
      this.balloon = { o: group(skin, paper), seat: seat[0], string }; this.balloon.o.add(string); near.obj.add(this.balloon.o);
    }
    const b = this.balloon, p = seat[1], x = p.x / 1000, y = p.z / 1000, z = p.y / 1000, k = p.size / 100, up = y + 1.62 + Math.sin(this.t * 1.3) * 0.05, sway = Math.sin(this.t * 0.9) * 0.1, eye = this.view.camera.position;
    b.o.position.set(x + sway, up, z + Math.cos(this.t * 0.7) * 0.06); b.o.rotation.set(Math.sin(this.t * 1.7) * 0.05, Math.atan2(eye.x - x, eye.z - z), Math.sin(this.t * 0.9 + 0.8) * 0.09);
    const s = b.string.geometry.attributes.position as THREE.BufferAttribute, q = new THREE.Vector3(x + 0.42 * k, y + 0.62 * k, z).applyMatrix4(new THREE.Matrix4().compose(b.o.position, b.o.quaternion, b.o.scale).invert());
    for (let i = 0; i < 9; i++) { const t = i / 8; s.setXYZ(i, q.x * t, 0.19 + (q.y - 0.19) * t, q.z * t - Math.sin(t * Math.PI) * 0.09); } s.needsUpdate = true; void dt;
  }

  /** Arrows of light on the floor, through the doors to the bridge. */
  private lead(on: boolean, at: At, ship: Ship): void {
    if (!on) { if (this.arrows) this.arrows.visible = false; return; }
    const rooms = [...ship.rooms.values()], to = bridgeOf(ship), px = at.x - ship.slot * 100, x = Math.round(px / C), y = Math.round(at.y / C), key = `${x},${y}|${rooms.map((r) => `${r.x},${r.y}`).join()}|${to?.x},${to?.y}`;
    if (!this.arrows) {
      const s = new THREE.Shape(); s.moveTo(-0.2, -0.16).lineTo(0, 0.02).lineTo(0.2, -0.16).lineTo(0.2, -0.02).lineTo(0, 0.17).lineTo(-0.2, -0.02).closePath();
      this.arrows = new THREE.InstancedMesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 48);
      this.arrows.frustumCulled = false; this.arrows.renderOrder = 3; this.arrows.raycast = () => {}; this.view.near.obj.add(this.arrows);
    }
    if (key !== this.pathKey) {
      this.pathKey = key; this.path = [];
      const from = new Map<string, string>([[`${x},${y}`, ""]]), line = [`${x},${y}`], has = new Set(rooms.map((r) => `${r.x},${r.y}`));
      for (let i = 0; i < line.length && to; i++) { const [a, b] = line[i].split(",").map(Number); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = `${a + dx},${b + dy}`; if (has.has(n) && !from.has(n)) { from.set(n, line[i]); line.push(n); } } }
      const way: number[][] = []; if (to && from.has(`${to.x},${to.y}`)) for (let n = `${to.x},${to.y}`; n; n = from.get(n)!) way.unshift(n.split(",").map(Number));
      let n = 0; for (let i = 1; i < way.length; i++) { const [ax, ay] = way[i - 1], [bx, by] = way[i]; for (const k of [0.3, 0.4, 0.5, 0.6, 0.7]) this.path.push({ x: (ax + (bx - ax) * k) * C, y: (ay + (by - ay) * k) * C, a: Math.atan2(bx - ax, by - ay), n: n++ }); }
      const o = new THREE.Object3D(); this.arrows.count = Math.min(48, this.path.length); this.path.slice(0, 48).forEach((q, i) => { o.position.set(q.x, 0.035, q.y); o.rotation.y = q.a; o.updateMatrix(); this.arrows!.setMatrixAt(i, o.matrix); }); this.arrows.instanceMatrix.needsUpdate = true;
    }
    const c = new THREE.Color(); this.path.slice(0, 48).forEach((q, i) => { const w = Math.max(0, Math.sin(this.t * 5 - q.n * 0.75)) ** 3; this.arrows!.setColorAt(i, c.setRGB(1, 0.72, 0.24).multiplyScalar(0.35 + w * 1.5)); });
    if (this.arrows.instanceColor) this.arrows.instanceColor.needsUpdate = true; this.arrows.visible = this.path.length > 0;
  }
}
/** A paper note with a drawn rocket on it. */
function tag(): THREE.Mesh {
  const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = 256; c.height = 160;
  g.fillStyle = "#fff3cf"; g.beginPath(); g.roundRect(4, 4, 248, 152, 16); g.fill(); g.strokeStyle = "#22305a"; g.lineWidth = 6; g.setLineDash([14, 10]); g.beginPath(); g.roundRect(15, 15, 226, 130, 10); g.stroke(); g.setLineDash([]);
  g.fillStyle = "#e2433f"; g.font = "900 58px 'Lilita One', 'Arial Rounded MT Bold', system-ui, sans-serif"; g.textAlign = "center"; g.fillText("FLY ME", 128, 76); g.strokeStyle = "#22305a"; g.lineWidth = 9; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(128, 92); g.lineTo(128, 128); g.moveTo(108, 112); g.lineTo(128, 131); g.lineTo(148, 112); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.29), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, side: THREE.DoubleSide, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.25 })); return m;
}
