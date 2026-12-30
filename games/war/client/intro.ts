import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { BRANCHES, TECHS, type Idea } from "../deck.ts";
import { defaultRules } from "../spec.ts";
import { art } from "./cards.ts";
import { icon } from "./icons.ts";
import type { WarView } from "./view.ts";
import { picks } from "./commands.ts";
import "./intro.css";

// How somebody learns the war: three drawings instead of a page of text, and a short flight that ends at the first thing to do.

const planet = (x: number, y: number, r: number, a: string, b: string, more = "") => `<g transform="translate(${x} ${y})" class="${more}"><circle r="${r}" fill="${a}"/><path d="M${-r * 0.9} ${-r * 0.3}q${r * 0.5} ${-r * 0.5} ${r} ${-r * 0.1}t${r * 0.75} ${r * 0.1}q${-r * 0.3} ${r * 0.5} ${-r * 0.9} ${r * 0.35}t${-r * 0.85} ${-r * 0.35}z" fill="${b}"/><path d="M${r * 0.35} ${r * 0.94}a${r} ${r} 0 0 0 ${r * 0.6} ${-r * 1.55}a${r * 1.25} ${r * 1.25} 0 0 1 ${-r * 0.6} ${r * 1.55}z" fill="#0003"/></g>`;
const rocket = (c: string, cls: string) => `<g class="${cls}"><path d="M-22 0q14 -13 34 0q-20 13 -34 0z" fill="${c}"/><path d="M-20 -3l-8 -8h10zM-20 3l-8 8h10z" fill="${c}" opacity=".7"/><circle cx="0" r="4" fill="#fff"/><path class="fire" d="M-23 -4l-13 4 13 4z" fill="#ffc94d"/></g>`;
export const HAND = `<g class="hand"><path d="M-6 -2v-26a6.5 6.5 0 0 1 13 0v17l16 4q8 2 7 11l-3 17q-1 8 -9 8h-15q-6 0 -10 -6l-14 -20q-3 -6 3 -8t9 2z" fill="#fff" stroke="#14182e" stroke-width="4" stroke-linejoin="round"/></g>`;
const stars = Array.from({ length: 18 }, (_, i) => `<circle cx="${(i * 67) % 238 + 4}" cy="${(i * 41) % 138 + 6}" r="${i % 3 ? 1 : 1.8}" fill="#fff" opacity="${0.25 + (i % 4) * 0.15}"/>`).join("");
const CARDS: [string, string][] = [
  ["Tap a planet and go there.", `${planet(64, 104, 24, "#80ed99", "#4cb86d")}<path d="M88 92Q120 70 146 66" class="way"/><circle cx="172" cy="56" r="38" class="ring"/><path d="M164 4h16l-8 10zm0 104h16l-8-10zM120 48v16l10-8zm104 0v16l-10-8z" fill="#ffd35c"/>${planet(172, 56, 28, "#5aa9ff", "#7be0a0")}<g transform="translate(184 74)">${HAND}</g>`],
  ["Everyone plays one game. Each person you beat is 1 Power.", `<circle cx="150" cy="70" r="46" class="ring"/>${planet(150, 70, 33, "#ff8a5c", "#ffc27a")}<rect x="134" y="54" width="32" height="32" rx="8" fill="#ffd35c"/><path d="M143 70h14M150 63v14" stroke="#14182e" stroke-width="5" stroke-linecap="round"/>${rocket("#ff6b6b", "go g1")}${rocket("#80ed99", "go g2")}${rocket("#c77dff", "go g3")}${planet(212, 122, 13, "#8a97bd", "#aab4d4")}`],
  ["More Power than its Defence? The planet is yours.", `${planet(120, 146, 66, "#5aa9ff", "#7be0a0")}<g class="flag"><path d="M120 82V22" stroke="#e8edff" stroke-width="5" stroke-linecap="round"/><path d="M122 24q18 -9 34 0t30 0v28q-14 8 -30 0t-34 0z" fill="#80ed99"/></g><path class="star" d="M58 30l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z" fill="#ffd35c"/>`],
];
export const TECH_PAGE = "Technology tree";

/** Each branch can offer different cards. Show examples from the real deck. */
function technology(masterpiece: number): HTMLElement {
  const example = (idea: Idea, use: string) => {
    const { branch, name, about } = TECHS[idea];
    return el("div", { className: branch, tip: { name, text: about } },
      art(idea), el("b", {}, BRANCHES[branch]), el("small", {}, use));
  };
  return el("section", { className: "war-tech" },
    el("p", {}, "Open ", el("b", {}, "Technology"), " and spend science on a glowing card. You keep the upgrade for the whole war."),
    el("div", { className: "war-branches" },
      example("guards", "Win fights"), example("settlers", "Build and earn"), example("scouts", "Explore and trade")),
    el("p", {}, "In one branch, learn ", el("b", {}, "one card"), " to unlock tier 2 and ", el("b", {}, "two"), " to unlock tier 3. Each tier 3 card earns ", el("b", { className: "tech-stars" }, String(masterpiece)), " stars per chapter before the chapter bonus."),
    el("p", {}, "The price rises with each upgrade and each planet after your third. Shuffling the cards also costs science."));
}

/** Use the same pages when the player opens Help again. The footer always stays in reach. */
export function shortHelp(eco: boolean, masterpiece = defaultRules().star.masterpiece): void {
  const box = document.getElementById("help"), next = box?.querySelector(".next"), first = box?.querySelector(".page");
  // Help reuses the same pages when a saved war has a different reward.
  const reward = box?.querySelector(".tech-stars");
  if (reward) setText(reward, String(masterpiece));
  if (!box || !next || !first || first.classList.contains("war-first")) return;
  first.classList.add("war-first");
  first.querySelector("ul")?.replaceWith(el("div", { className: "steps" }, ...CARDS.map(([text, svg], i) =>
    el("figure", {}, el("div", { innerHTML: `<svg viewBox="0 0 240 150" aria-hidden="true">${stars}${svg}</svg>` }),
      el("figcaption", {}, el("i", {}, String(i + 1)), picks(text))))));
  // This page is enough to begin, so a controller starts on the button that closes it.
  const done = box.querySelector<HTMLButtonElement>(".close"); if (done) done.autofocus = true;
  next.replaceChildren(el("span", { className: "more-rules" }, "All the rules"), el("span", { className: "next-page" }, "Next"));
  if (!eco) return;

  const tech = [...box.querySelectorAll(".page")].find(p => p.querySelector("h2")?.textContent === TECH_PAGE);
  const open = box.querySelector<HTMLButtonElement>(`.turn button[aria-label="${TECH_PAGE}"]`);
  if (!tech || !open) return;
  tech.classList.add("war-tree");
  tech.querySelector("ul")?.replaceWith(technology(masterpiece));
  first.append(el("p", { className: "war-ready" }, picks("Pick a leader when asked. Tap "), el("b", {}, "End turn"), " when you’re ready."),
    el("button", { className: "war-goods", type: "button", ariaLabel: "See tech tree", onclick: () => { open.click(); tech.scrollTop = 0; open.focus({ preventScroll: true }); } },
      el("span", {}, icon("energy"), "Energy", el("small", {}, "Gates")),
      el("span", {}, icon("minerals"), "Minerals", el("small", {}, "Fleets and buildings")),
      el("span", {}, icon("science"), "Science", el("small", {}, "Technology")),
      el("b", {}, "See tech tree", el("span", { ariaHidden: "true" }, " ›"))));
}

/** The start of a new war: a flight from the black hole over the galaxy to your own home, and then a hand that shows what to do. */
const LONG = 6.2, HAND_UP = 5, STAY = 3, calm = matchMedia("(prefers-reduced-motion: reduce)");
export class Opening {
  private t = -1; private says = el("div", { id: "opening", hidden: true }); private hand = el("div", { className: "tap", innerHTML: `<svg viewBox="-34 -44 68 84">${HAND}</svg>` }); private words = el("h1"); private rings = [0, 1].map(() => el("div", { className: "circle", hidden: true })); private wide = 13;
  private pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 40, to: new THREE.Vector3() }; private m = new THREE.Matrix4(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private home = -1; private near: number[] = []; private said = "";
  private readonly view: WarView; private readonly tone: (n: "reveal" | "choose") => void;
  constructor(view: WarView, tone: (n: "reveal" | "choose") => void) {
    this.view = view; this.tone = tone; this.says.append(...this.rings, this.words, this.hand); document.body.append(this.says);
    // Whoever has seen it can go on at once.
    for (const k of ["pointerdown", "keydown", "wheel"] as const) addEventListener(k, () => { if (this.t > 0.4) this.stop(); }, { capture: true, passive: true });
  }
  get on(): boolean { return this.t >= 0; }
  private hold = 0;
  /** Whoever just saw it first gets time to choose a planet, before the ship opens. */
  waits(chosen: boolean): boolean { const now = performance.now(); if (chosen && this.hold > now + 2500) this.hold = now + 2500; return this.on || now < this.hold; }
  start(side: number, near: number[]): boolean {
    if (this.on || software || calm.matches || document.hidden || !near.length) return false;
    this.home = -1 - side; const at = this.view.spot(this.home, new THREE.Vector3()); this.near = [...near].sort((x, y) => this.view.spot(x, this.a).distanceTo(at) - this.view.spot(y, this.a).distanceTo(at)).slice(0, 2);
    this.wide = Math.max(13, ...this.near.flatMap((i) => [at, this.view.spot(this.near[0], new THREE.Vector3())].map((p) => p.distanceTo(this.view.spot(i, this.a)) * 0.62))); this.t = 0; this.said = ""; this.says.hidden = false; this.hand.hidden = true; document.body.classList.add("opening"); this.place(0); this.view.jump(this.pose); return true;
  }
  stop(): void { if (!this.on) return; this.t = -1; this.hold = performance.now() + 15_000; this.says.hidden = true; document.body.classList.remove("opening"); this.view.hand(null, 1.1); }
  /** From low above the hole, out and up, to above your home. */
  private place(t: number): void {
    const e = t * t * (3 - 2 * t), home = this.view.spot(this.home, this.a), out = Math.atan2(home.x, home.z), far = Math.hypot(home.x, home.z), n = this.near, mid = this.b.set(0, 0, 0);
    for (const i of n) mid.add(this.view.spot(i, this.pose.p)); mid.divideScalar(Math.max(1, n.length)).lerp(home, 0.55);
    const turn = out + Math.PI * 0.85 * (1 - e), tall = innerHeight > innerWidth ? 1.5 : 1, r = 13 + (far + this.wide * 1.35 * tall - 13) * e, high = 5 + Math.sin(e * Math.PI) * 13 + (this.wide * 1.75 * tall - 5) * e;
    this.pose.to.set(0, 0, 0).lerp(mid, e ** 1.3); this.pose.p.set(Math.sin(turn) * r, high, Math.cos(turn) * r); this.pose.fov = 52 - 12 * e;
    this.pose.q.setFromRotationMatrix(this.m.lookAt(this.pose.p, this.pose.to, THREE.Object3D.DEFAULT_UP));
  }
  private say(text: string): void { if (text === this.said) return; this.said = text; this.words.textContent = text; this.words.classList.toggle("mid", /^(Tap|Pick)/.test(text)); this.words.classList.remove("in"); void this.words.offsetWidth; this.words.classList.add("in"); this.tone(/^(Tap|Pick)/.test(text) ? "choose" : "reveal"); }
  update(dt: number): void {
    if (this.t < 0) return;
    this.t += dt; const t = this.t; if (t > LONG + STAY) { this.stop(); return; }
    this.place(Math.min(1, t / LONG)); this.say(t < 3 ? "The war for the galaxy" : t < HAND_UP ? "Your home" : picks("Tap a planet with arrows"));
    const up = t > HAND_UP; this.hand.hidden = !up;
    this.rings.forEach((e, k) => { const i = this.near[k]; e.hidden = i === undefined || t < 3.6; if (e.hidden) return; const s = this.view.project(this.view.spot(i, this.a)), r = this.view.sizeOf(i) * 1.5; e.style.width = e.style.height = `${(r * 2).toFixed(1)}px`; e.style.transform = `translate(${(s.x - r).toFixed(1)}px, ${(s.y - r).toFixed(1)}px)`; });
    if (up) { const i = this.near[Math.floor((t - HAND_UP) / 1.5) % this.near.length], s = this.view.project(this.view.spot(i, this.a)), r = this.view.sizeOf(i); this.hand.style.transform = `translate(${(s.x + r * 0.2).toFixed(1)}px, ${(s.y + r * 0.2).toFixed(1)}px)`; }
  }
}
