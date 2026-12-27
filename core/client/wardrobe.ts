import type { SkinDef } from "../shared/common.ts";
import { NUM_COLORS } from "../shared/config.ts";
import type { Profile } from "../shared/match.ts";
import { COLORS } from "./character.ts";
import { el } from "./dom.ts";
import { face } from "./portraits.ts";

export interface Dressed { name: string; color: number; skin: string }
/** Where you choose who you are: a name, a colour and an outfit. Before a game, in the lobby, and at the mirror in your ship. */
export class Wardrobe {
  readonly root = el("div", { className: "wardrobe" });
  private name: HTMLInputElement;
  private colors = el("div", { className: "swatches" });
  private outfits = el("div", { className: "outfits" });
  private key = "";
  private act: (p: Profile) => void;

  constructor(act: (p: Profile) => void) {
    this.act = act;
    this.name = el("input", { className: "name", maxLength: 14, placeholder: "Your name", ariaLabel: "Your name", spellcheck: false, autocomplete: "off" });
    this.name.oninput = () => { if (this.name.value.trim()) act({ name: this.name.value.trim() }); };
    this.name.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") this.name.blur(); };
    this.root.append(el("h3", {}, "Name"), this.name, el("h3", {}, "Colour"), this.colors, el("h3", {}, "Outfit"), this.outfits);
  }

  show(me: Dressed, skins: Record<string, SkinDef>, taken: number[] = []): void {
    if (document.activeElement !== this.name && this.name.value !== me.name) this.name.value = me.name;
    const key = JSON.stringify([me.color, me.skin, taken, skins]);
    if (key === this.key) return;
    this.key = key;
    this.colors.replaceChildren(...Array.from({ length: NUM_COLORS }, (_, i) => {
      const b = el("button", { className: "swatch" + (i === me.color ? " on" : ""), disabled: taken.includes(i), ariaLabel: `Colour ${i + 1}`, title: taken.includes(i) ? "Taken" : "", onclick: () => this.act({ color: i }) });
      b.style.setProperty("--c", COLORS[i]);
      return b;
    }));
    this.outfits.replaceChildren(...Object.entries(skins).map(([id, s]) => el("button", { className: id === me.skin ? "on" : "", onclick: () => this.act({ skin: id }) }, face(COLORS[me.color % COLORS.length], s), el("span", {}, s.name))));
  }
}
