import { SKIN_FIELDS, type SkinDef } from "../shared/common.ts";
import { NUM_COLORS } from "../shared/config.ts";
import type { Profile } from "../shared/match.ts";
import { mixOf } from "../shared/outfit.ts";
import { COLORS } from "./character.ts";
import { el } from "./dom.ts";
import { menuSounds } from "./menu-sounds.ts";
import { face } from "./portraits.ts";

export interface Dressed { name: string; color: number; skin: string }
/** Colours for hats and capes. */
const DYES = ["#ffffff", "#20222e", "#ef476f", "#ff9f1c", "#ffcf33", "#7cffcb", "#4fd66b", "#9ad1ff", "#3f7bff", "#6a4cff", "#ff3df2", "#a8703f"];
const svg = (d: string) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.innerHTML = d; return s; };
export const LEFT = '<path d="M16.500 2.500c1.700 0 2.500 1.200 2.500 2.500v14c0 2.200-2.200 3.300-4 2L5 14c-1.700-1.200-1.700-2.800 0-4l10-7c.500-.300 1-.500 1.500-.500z"/>', RIGHT = '<path d="M7.500 2.500C5.800 2.500 5 3.700 5 5v14c0 2.200 2.200 3.300 4 2l10-7c1.700-1.200 1.700-2.800 0-4L9 3c-.500-.300-1-.500-1.500-.500z"/>';
const DICE = '<path fill-rule="evenodd" d="M5 1h14a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4zM7 5a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM17 5a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM12 10a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM7 15a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM17 15a2 2 0 1 0 0 4a2 2 0 1 0 0-4z"/>';
export const icon = svg;

type Part = "hat" | "face" | "shape" | "suit";
const PARTS: [Part, string][] = [["hat", "Hat"], ["shape", "Head"], ["face", "Face"], ["suit", "Suit"]];
const WORDS: Record<string, string> = { none: "Nothing", tophat: "Top hat", party: "Party hat", bear: "Bear hood", bunny: "Bunny hood", helmet: "Helmet", wizard: "Wizard hat", antenna: "Antenna", capsule: "Round", box: "Square", cone: "Pointy", ball: "Big", visor: "Visor", eyes: "Eyes", cyclops: "One eye", angry: "Angry", rogue: "Coat", knight: "Armour", barbarian: "Fur", mage: "Robe" };
const word = (v: string) => WORDS[v] ?? v[0].toUpperCase() + v.slice(1), text = (s: SkinDef) => [s.shape, s.face, s.hat, s.suit, s.cape, s.metal, s.accent.toLowerCase()].join();

/**
 * The dressing room: ready-made outfits, a part of your body between every pair of arrows, and pots of paint.
 * It lies over a scene where you stand in front of a mirror. Whoever is in a hurry takes one outfit and is done.
 */
export class Wardrobe {
  readonly root = el("div", { className: "ward" });
  private name: HTMLInputElement;
  private colors = el("div", { className: "pots" });
  private dyes = el("div", { className: "pots hat" });
  private outfits = el("div", { className: "outfits" });
  private rows: { part: Part; label: HTMLElement }[] = [];
  private cape: HTMLButtonElement; private shine: HTMLButtonElement;
  private key = "";
  private now: SkinDef | null = null;
  private skins: Record<string, SkinDef> = {};
  private act: (p: Profile) => void;

  constructor(act: (p: Profile) => void, done: () => void) {
    this.act = act;
    this.name = el("input", { className: "name", maxLength: 14, placeholder: "Your name", ariaLabel: "Your name", spellcheck: false, autocomplete: "off" });
    this.name.oninput = () => { if (this.name.value.trim()) act({ name: this.name.value.trim() }); };
    this.name.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") this.name.blur(); };
    const rows = el("div", { className: "parts" }, ...PARTS.map(([part, name]) => {
      const label = el("span"), to = (d: number) => el("button", { className: "arrow", ariaLabel: `${d < 0 ? "Previous" : "Next"} ${name.toLowerCase()}`, onclick: () => this.step(part, d) }, svg(d < 0 ? LEFT : RIGHT));
      this.rows.push({ part, label });
      return el("div", { className: "partrow" }, to(-1), label, to(1));
    }));
    this.swipe(rows);
    const flag = (label: string, k: "cape" | "metal") => el("button", { className: "candy small", onclick: () => { if (this.now) this.mix({ [k]: !this.now[k] }); } }, label);
    this.root.append(
      el("div", { className: "looks plate2" }, el("h2", {}, "Ready to go"), this.outfits), rows,
      el("div", { className: "paint plate2" }, this.name, el("h2", {}, "Paint"), this.colors, el("h2", {}, "Hat and cape"), this.dyes, el("div", { className: "extras" }, (this.cape = flag("Cape", "cape")), (this.shine = flag("Shiny", "metal"))),
        el("button", { className: "candy gold done", onclick: done }, "Done")));
  }
  /** Drags one part along with a finger or the mouse. */
  private swipe(box: HTMLElement): void {
    let from: { x: number; part: Part } | null = null;
    box.addEventListener("pointerdown", (e) => {
      if ((e.target as Element).closest("button")) return;
      const at = [...box.children].map((r) => { const b = r.getBoundingClientRect(); return Math.abs(b.top + b.height / 2 - e.clientY); });
      from = { x: e.clientX, part: PARTS[at.indexOf(Math.min(...at))][0] }; box.setPointerCapture(e.pointerId);
    });
    box.addEventListener("pointermove", (e) => { if (!from || Math.abs(e.clientX - from.x) < 54) return; this.step(from.part, e.clientX < from.x ? 1 : -1); from.x = e.clientX; });
    for (const end of ["pointerup", "pointercancel"]) box.addEventListener(end, () => { from = null; });
  }
  private step(part: Part, d: number): void {
    if (!this.now) return;
    const all = SKIN_FIELDS[part].options as readonly string[], i = (all.indexOf(this.now[part]) + d + all.length) % all.length;
    this.mix({ [part]: all[i] }, i);
  }
  /** Another part. When that makes one of the ready outfits, it is that one. */
  private mix(change: Partial<SkinDef>, note = 2): void {
    const s = { ...this.now!, ...change }, same = Object.entries(this.skins).find(([, o]) => text(o) === text(s));
    menuSounds.wear(note); this.act({ skin: same ? same[0] : mixOf(s) });
  }
  private dice(taken: number[]): void {
    const pick = <T>(all: readonly T[]) => all[Math.floor(Math.random() * all.length)], F = SKIN_FIELDS, free = COLORS.map((_, i) => i).filter((i) => !taken.includes(i));
    menuSounds.boing(); this.act({ color: pick(free), skin: mixOf({ name: "", shape: pick(F.shape.options), face: pick(F.face.options), hat: pick(F.hat.options.filter((h) => h !== "none")), suit: pick(F.suit.options), accent: pick(DYES), cape: Math.random() < 0.5, metal: Math.random() < 0.25 } as SkinDef) });
  }

  show(me: Dressed, skins: Record<string, SkinDef>, wears: SkinDef, taken: number[] = []): void {
    if (document.activeElement !== this.name && this.name.value !== me.name) this.name.value = me.name;
    const key = JSON.stringify([me.color, wears, taken, skins]);
    if (key === this.key) return;
    this.key = key; this.now = wears; this.skins = skins;
    const color = COLORS[me.color % COLORS.length];
    this.colors.replaceChildren(...Array.from({ length: NUM_COLORS }, (_, i) => {
      const b = el("button", { className: "pot" + (i === me.color ? " on" : ""), disabled: taken.includes(i), ariaLabel: `Colour ${i + 1}`, title: taken.includes(i) ? "Taken" : "", onclick: () => { menuSounds.paint(); this.act({ color: i }); } });
      b.style.setProperty("--c", COLORS[i]);
      return b;
    }));
    this.dyes.replaceChildren(...DYES.map((c, i) => {
      const b = el("button", { className: "pot" + (c === wears.accent.toLowerCase() ? " on" : ""), ariaLabel: `Hat colour ${i + 1}`, onclick: () => { menuSounds.paint(); this.mix({ accent: c }, i); } });
      b.style.setProperty("--c", c);
      return b;
    }));
    for (const r of this.rows) r.label.replaceChildren(el("b", {}, PARTS.find(([p]) => p === r.part)![1]), word(wears[r.part]));
    this.cape.classList.toggle("on", wears.cape); this.shine.classList.toggle("on", wears.metal);
    const scroll = this.outfits.scrollLeft;
    this.outfits.replaceChildren(...Object.entries(skins).map(([id, s], i) => el("button", { className: "look" + (id === me.skin ? " on" : ""), ariaLabel: s.name, onclick: () => { menuSounds.wear(i); this.act({ skin: id }); } }, face(color, s), el("span", {}, s.name))),
      el("button", { className: "look dice", ariaLabel: "Surprise me", onclick: () => this.dice(taken) }, svg(DICE), el("span", {}, "Surprise")));
    this.outfits.scrollLeft = scroll;
  }
}
