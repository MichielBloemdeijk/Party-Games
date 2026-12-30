import { TEAM_COLORS } from "../../../core/client/character.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { hint } from "../../../core/client/pad.ts";
import type { Ground } from "../ground.ts";
import { CELL, nodeOf, type Spot } from "../place.ts";
import { LIE, type HeistState, type Player } from "../schema.ts";
import "./route.css";

const MARK = {
  you: { name: "You", color: "#77ffdf", path: "M0-7L5 5L0 3L-5 5Z" },
  key: { name: "Master key", color: "#ffd34d", path: "M0-1.5A4 4 0 1 0 0 1.5H2V4H4V1.5H5V3H7V-1.5ZM-4-1.6a1.6 1.6 0 1 0 .1 0" },
  prize: { name: "Prize", color: "#ffe59b", path: "M0-7L2-2.5L7-2L3.5 1.5L4 6L0 4L-4 6L-3.5 1.5L-7-2L-2-2.5Z" },
  vault: { name: "Vault", color: "#d9b3ff", path: "M-6-6h12v12h-12ZM0-4a4 4 0 1 0 .1 0ZM0-2a2 2 0 1 0 .1 0" },
  car: { name: "Your car", color: "var(--car)", path: "M-7 4v-5l2-4h10l2 4v5h-2v2h-3v-2h-4v2h-3v-2ZM-4-1h8l-1-2h-6Z" },
  loot: { name: "Loot", color: "#ffca62", path: "M-4-6h8L2-3C10 6 5 6 0 6S-10 6-2-3Z" },
};
type Mark = keyof typeof MARK;
interface Target { kind: Exclude<Mark, "you">; at: Spot }

/** Follow the same flood as the game's walkers. Stay on a straight run until a turn is needed. */
export function pathTo(ground: Ground, from: Spot, to: Spot, keys: boolean): string {
  const p = ground.place, w = p.w, flow = ground.way(to, keys);
  let i = nodeOf(p, from);
  // A player can stand closer to a wall than the two-square-wide path.
  if (flow[i] >= 9999) {
    for (const n of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) {
      if (flow[n] < flow[i] && ground.sees(from.x, from.y, n % w, Math.floor(n / w))) i = n;
    }
  }
  if (flow[i] >= 9999) return "";
  const steps = [1, -1, w, -w];
  let d = `M${i % w} ${Math.floor(i / w)}`;
  while (flow[i] > 0) {
    const step = steps.find((s) => flow[i + s] === flow[i] - 1);
    if (!step) return "";
    do { i += step; } while (flow[i] > 0 && flow[i + step] === flow[i] - 1);
    d += Math.abs(step) === 1 ? `H${i % w}` : `V${Math.floor(i / w)}`;
  }
  return d;
}

/** Carrying anything, or hearing the alarm, always takes precedence over finding more. */
export function destination(state: HeistState, ground: Ground, p: Player): Target {
  const home = p.team - 1, car = state.cars[home];
  if (p.hold || state.stage === "alarm") return { kind: "car", at: ground.dock(home) };
  if (!car.hasKey && car.keyX >= 0 && car.keyY >= 0 && state.locks.some((n) => n > 0)) return { kind: "key", at: { x: car.keyX, y: car.keyY } };
  const vault = ground.place.rooms.find((room) => room.vault);
  let best: Target | null = null, nearest = Infinity;
  for (const l of state.loot.values()) {
    if (l.prize) return { kind: "prize", at: l };
    if (l.state !== LIE) continue;
    const inside = vault && l.x >= vault.x && l.x <= vault.x + vault.w && l.y >= vault.y && l.y <= vault.y + vault.h;
    const dist = Math.hypot(l.x - p.x, l.y - p.y);
    if (!best || (inside && best.kind !== "vault") || (!!inside === (best.kind === "vault") && dist < nearest)) {
      best = { kind: inside ? "vault" : "loot", at: l }; nearest = dist;
    }
  }
  return best ?? { kind: "car", at: ground.dock(home) };
}

const svg = <T extends keyof SVGElementTagNameMap>(name: T) => document.createElementNS("http://www.w3.org/2000/svg", name);
const glyph = (m: Mark) => `<path d="${MARK[m].path}" transform="rotate(${m === "key" ? -35 : 0})" fill="${MARK[m].color}" fill-rule="evenodd" stroke="#0a1230" stroke-width="2.6" paint-order="stroke" stroke-linejoin="round"/>`;

/** Rebuild the backdrop only when the building changes or furniture breaks. */
function blueprint(ground: Ground): string {
  const { w, h, rooms, cells } = ground.place;
  let wall = "", desks = "";
  for (let i = 0; i < cells.length; i++) {
    const k = cells[i];
    if (!ground.block[i]) continue;
    const square = `M${i % w} ${Math.floor(i / w)}h1v1h-1Z`;
    if (k === CELL.WALL) wall += square;
    if (k === CELL.LOW || k === CELL.TALL) desks += square;
  }
  return `<rect x="3" y="3" width="${w - 6}" height="${h - 6}" rx="3" fill="none" stroke="#7296cd" stroke-width=".34" stroke-dasharray="1 1"/>
    ${rooms.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${r.vault ? "#74519c" : "#274580"}"/>`).join("")}
    <path d="${desks}" fill="#192f5b"/><path d="${wall}" fill="#91c5f8"/>`;
}

/** A pocket floor plan. One trace points to the next destination, even when it is off-screen. */
export class RouteMap {
  private floor = svg("g"); private doors = svg("path"); private trace = svg("path");
  private markers = new Map<Mark, { pin: SVGGElement; item: HTMLElement }>();
  private key = el("kbd"); private label = el("b"); private tip = el("small");
  private legend = el("span", { className: "legend" });
  private map = svg("svg");
  private panel = el("button", { className: "hs-map", type: "button", hidden: true },
    this.map, el("span", { className: "to" }, this.label, this.key), this.legend);
  private site?: Ground;
  private locks?: string; private last = ""; private next = 0; private broken = -1;

  constructor() {
    this.map.setAttribute("aria-hidden", "true");
    this.doors.setAttribute("fill", "#ff8f54");
    this.trace.setAttribute("class", "trace");
    this.map.append(this.floor, this.trace, this.doors);
    for (const kind of ["vault", "prize", "loot", "key", "car", "you"] as const) {
      const pin = svg("g"); pin.innerHTML = glyph(kind);
      const item = el("span", { className: kind });
      item.innerHTML = `<svg viewBox="-8 -8 16 16" aria-hidden="true">${glyph(kind)}</svg>${MARK[kind].name}`;
      this.markers.set(kind, { pin, item }); this.map.append(pin);
      this.legend.append(item);
    }
    this.legend.append(this.tip);
    this.panel.setAttribute("aria-expanded", "false");
    this.panel.onpointerdown = (e) => e.stopPropagation();
    this.panel.onkeydown = (e) => { if (e.code === "Space") e.stopPropagation(); };
    this.panel.onclick = (e) => { e.stopPropagation(); this.toggle(); if (e.detail) this.panel.blur(); };
    document.getElementById("hud")!.append(this.panel);
  }

  toggle(): void {
    if (!this.panel.hidden) this.panel.setAttribute("aria-expanded", String(!this.open));
  }
  private get open(): boolean { return this.panel.getAttribute("aria-expanded") === "true"; }

  update(state: HeistState, ground: Ground, me: string, visible: boolean): void {
    const p = state.players.get(me), team = p?.team ?? 0, car = state.cars[team - 1], site = ground.place;
    if (!visible || !p?.inGame || !car || !site.cars[team - 1]) {
      if (!this.panel.hidden) { this.panel.hidden = true; this.panel.setAttribute("aria-expanded", "false"); this.next = 0; }
      return;
    }
    const now = performance.now();
    if (now < this.next && this.site === ground) return;
    this.next = now + 75;
    if (this.panel.hidden) this.panel.hidden = false;
    if (this.site !== ground || this.broken !== state.broken.length) {
      this.site = ground; this.last = ""; this.locks = undefined;
      this.broken = state.broken.length;
      this.map.setAttribute("viewBox", `-2 -2 ${site.w + 4} ${site.h + 4}`);
      this.floor.innerHTML = blueprint(ground);
    }
    const locks = state.locks.map((n) => n > 0 ? 1 : 0).join("");
    if (locks !== this.locks) {
      this.locks = locks;
      this.doors.setAttribute("d", site.doors.map((d, n) => state.locks[n] ? `M${d.x} ${d.y}h${d.flat ? 2 : 1}v${d.flat ? 1 : 2}h-${d.flat ? 2 : 1}Z` : "").join(""));
    }
    const { at, kind } = destination(state, ground, p);
    const key = [team, locks, state.broken.length, car.hasKey, car.gone, !!p.hold, kind, nodeOf(site, at), nodeOf(site, p)].join("/");
    const scale = Math.max(site.w, site.h) / 130;
    const show = (m: Mark, x: number, y: number, angle = 0) => {
      const { pin, item } = this.markers.get(m)!;
      item.hidden = false;
      pin.style.display = "";
      pin.setAttribute("transform", `translate(${x} ${y}) rotate(${angle}) scale(${scale})`);
    };
    if (this.last !== key) {
      this.last = key;
      const path = pathTo(ground, p, at, car.hasKey) || pathTo(ground, p, at, true);
      this.trace.setAttribute("d", path);
      this.panel.style.setProperty("--car", TEAM_COLORS[team]);
      this.panel.style.setProperty("--to", kind === "car" ? "#77ffdf" : MARK[kind].color);
      const name = kind === "car" && car.gone ? "Pickup bay" : MARK[kind].name;
      this.panel.setAttribute("aria-label", `Floor plan, route to ${name.toLowerCase()}`);
      setText(this.label, name);
      for (const { pin, item } of this.markers.values()) { pin.style.display = "none"; item.hidden = true; }
      const parked = site.cars[team - 1], dock = ground.dock(team - 1);
      show("car", parked.x + (parked.x - dock.x) * .75, parked.y + (parked.y - dock.y) * .75);
      const v = site.rooms.find((r) => r.vault);
      if (v && kind !== "vault" && Math.hypot(v.x + v.w / 2 - at.x, v.y + v.h / 2 - at.y) > 4) show("vault", v.x + v.w / 2, v.y + v.h / 2);
      if (kind !== "car") show(kind, at.x, at.y);
    }
    if (kind === "car") setText(this.tip, car.gone ? "Load here and zip into your seat." : p.hold ? "Bring loot close to load it." : state.stage === "alarm" ? "Get in before time runs out." : "Get in when the alarm rings.");
    else if (kind === "key") setText(this.tip, "Walk over it. Your crew gets a key.");
    else if (!locks.includes("1")) setText(this.tip, "All doors open. Follow the trail.");
    else if (!car.hasKey) setText(this.tip, "Pick the orange locks by hand.");
    else setText(this.tip, `${document.body.classList.contains("touch") ? "Tap Unlock" : "Press " + hint("Space")} at orange locks.`);
    setText(this.key, hint("M"));
    show("you", p.x, p.y, p.aim * 180 / Math.PI + 90);
  }
}
