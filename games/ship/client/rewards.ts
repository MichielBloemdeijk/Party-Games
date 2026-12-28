import { el, setText } from "../../../core/client/dom.ts";
import { CRATES, SHOW, nameOf } from "../crates.ts";
import { isPart, partOf } from "../parts.ts";
import type { Prize } from "../schema.ts";
import { partName, type Pictures } from "./pictures.ts";
import { note, tune } from "./sounds.ts";
import type { Desk } from "./tools.ts";
import "./rewards.css";

/** The lid, latch and case move separately. This draws no extra WebGL scene on a phone. */
export function chest(): HTMLElement {
  const box = el("div", { className: "chest", ariaHidden: "true" });
  box.innerHTML = `<svg viewBox="0 0 260 210" fill="none" stroke="#24154a" stroke-linejoin="round" stroke-width="5">
    <ellipse cx="130" cy="189" rx="112" ry="15" fill="#190c49" opacity=".6" stroke="none"/>
    <path d="M22 84 56 56H204L238 84 223 165 130 190 37 165Z" fill="#401a75"/>
    <path d="M23 85 60 60H200L237 85 130 115Z" fill="#fff492" stroke="#ffba32"/>
    <path d="M23 85 130 100 237 85 231 167Q230 176 221 178L130 198 39 178Q30 176 29 167Z" fill="#7246dd"/>
    <path d="M130 102 235 87 229 168 130 194Z" fill="#42258c" stroke="none"/>
    <path d="M29 145 130 163 231 145 229 171 130 197 31 173Z" fill="#e47722"/>
    <path d="M29 143 130 161 231 143 230 160 130 182 30 161Z" fill="#ffbf30"/>
    <path d="M30 147 130 165 230 147" stroke="#ffef93" stroke-width="4"/>
    <path d="M42 86 65 90 69 178 46 174ZM194 90 217 86 212 174 189 178Z" fill="#ffb02d"/>
    <path d="M48 102 51 164M200 100 196 168" stroke="#ffe88b" stroke-width="5"/>
    <path d="M76 118 101 123M159 123 183 118M76 131 101 136M159 136 183 131" stroke-linecap="round"/>
    <g class="case-lid">
      <path d="M17 56 54 18 204 18 243 56 242 97 130 115 18 97Z" fill="#ed7936"/>
      <path d="M17 55 54 16H204L243 55 130 68Z" fill="#ffdb4f"/>
      <path d="M25 51 58 22H201L232 51 130 61Z" fill="#fff18c" stroke="none"/>
      <path d="M17 56 130 68 243 56 242 87 130 104 18 87Z" fill="#ffb62b"/>
      <path d="M28 64 129 75 235 63" stroke="#ffe982" stroke-width="6"/>
      <path d="M36 58 67 16 90 16 66 62V104L37 100ZM194 62 170 16 193 16 224 58 223 100 194 104Z" fill="#9567ff"/>
      <path d="M42 61 71 20M200 62 178 20" stroke="#ceadff"/>
    </g>
    <g class="case-lock">
      <path d="M97 80 130 63 163 80 163 124 130 144 97 124Z" fill="#f97324"/>
      <path d="M97 74 130 57 163 74 163 116 130 136 97 116Z" fill="#ffda38"/>
      <path d="M130 71 137 87 155 89 142 102 145 120 130 111 115 120 118 102 105 89 123 87Z" stroke-width="4" fill="#fffbe0"/>
    </g>
  </svg>`;
  return box;
}

const label = (p: Prize) => p.kind === "stickers" ? "Stickers" : p.kind === "none" ? "Set complete" : isPart(p.what) ? partName(p.what) : nameOf(p).replace(/^./, c => c.toUpperCase());

/** Only the server picks a reward. Opening a box here reveals what is already yours. */
export class ShowView {
  private root = document.getElementById("show")!;
  private key = "";
  private waiting: Prize[] = [];
  private privateUntil = 0;
  private skipSession = -1;
  private openAt = 0;
  private meter = el("i");
  private status = el("span");
  private desk: Desk;
  private pics: Pictures;
  private gallery: () => void;

  constructor(desk: Desk, pics: Pictures, gallery: () => void) {
    this.desk = desk; this.pics = pics; this.gallery = gallery;
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-label", "Prizes");
  }

  /** Late bags wait behind the shared ceremony and menus. */
  own(list: Prize[]): void { this.waiting.push(...list); this.privateUntil = 0; }
  get visible(): boolean { return !this.root.hidden; }
  private get picks(): boolean {
    const s = this.desk.state.show;
    return s.step === "crate" && s.who === this.desk.me && !s.prizes.length && s.options.length > 1;
  }
  keyDown(code: string): void {
    if (this.picks && /^Digit[123]$/.test(code)) this.pick(Number(code[5]) - 1);
    else if (code === "Enter" && this.openAt) this.open();
    else if (!this.picks && (code === "Escape" || code === "KeyJ")) this.close(code === "KeyJ");
  }
  private pick(n: number): void {
    if (this.picks && n < this.desk.state.show.options.length) this.desk.order({ k: "pick", n });
  }
  private close(gallery: boolean): void {
    if (this.desk.state.show.step) this.skipSession = this.desk.state.session;
    else this.waiting = [];
    this.hide();
    if (gallery) this.gallery();
  }
  private hide(): void {
    this.key = ""; this.openAt = 0; this.root.hidden = true;
    this.root.replaceChildren();
  }
  private open(): void {
    if (!this.openAt) return;
    this.openAt = 0;
    this.root.classList.add("opened");
    const trigger = this.root.querySelector<HTMLButtonElement>(".unseal")!;
    trigger.disabled = true;
    this.root.querySelector<HTMLElement>(".contents")!.inert = false;
    note(135, 0.18, "triangle", 48);
    tune([392, 523, 659, 784, 1047], 0.073);
  }

  private reward(p: Prize, owner: string): HTMLElement {
    const art = p.kind === "stickers" ? p.what.split(",").map(n => this.pics.art(Number(n))) :
      p.kind === "thing" ? [this.pics.thing(p.what)] : isPart(p.what) ? [this.pics.part(p.what, true)] : [];
    const type = p.kind === "part" ? "Rare part" : p.kind === "gold" ? "Gold paint" : p.kind === "stickers" ? "Sticker pack" : p.kind === "none" ? "Nothing missing" : "Decoration";
    const text = p.kind === "stickers" ? nameOf(p) : p.kind === "part" && isPart(p.what) ? partOf(p.what).about : "";
    return el("div", { className: "card " + p.kind },
      el("small", {}, owner || type), el("div", { className: "art" }, ...art), el("strong", {}, label(p)), ...(text ? [el("p", {}, text)] : []));
  }

  update(now: number, active: boolean): void {
    const { state, me } = this.desk, s = state.show;
    const choosing = s.step === "crate" && !s.prizes.length;
    if (s.step || !active) this.privateUntil = 0;
    if (!s.step) this.skipSession = -1;
    if (this.picks) this.skipSession = -1;
    if (!active || s.step && this.skipSession === state.session) {
      if (this.visible) this.hide();
      return;
    }
    if (!s.step && this.privateUntil && now >= this.privateUntil) this.waiting = [];
    if (!s.step && !this.waiting.length) { if (this.visible) this.hide(); return; }
    const key = s.step ? [state.session, s.step, s.n, s.who, s.prizes.length, s.prizes[0]?.what, s.options.join()].join("/") : "personal/" + this.waiting.length;
    if (key !== this.key) {
      this.key = key;
      if (!s.step) this.privateUntil = now + SHOW * 1000;
      this.draw(now, choosing);
    }
    if (this.openAt && now >= this.openAt) this.open();
    const left = s.step ? s.left : (this.privateUntil - now) / 1000;
    const remaining = Math.max(0, left - (choosing ? 3 : 0));
    this.meter.style.transform = "scaleX(" + Math.min(1, remaining / (SHOW - (choosing ? 3 : 0))) + ")";
    setText(this.status, Math.ceil(remaining) + "s");
  }

  private draw(now: number, choosing: boolean): void {
    const { state, me } = this.desk, s = state.show;
    const name = (id: string) => id === me ? "You" : state.players.get(id)?.name ?? "A friend";
    const crate = s.step === "crate", mine = s.who === me, bags = s.step === "bags";
    const awarded = s.step ? [...s.prizes] : this.waiting;
    const watching = bags && !awarded.some(p => p.id === me);
    const owner = watching ? awarded[0]?.id : me;
    const prizes = bags ? awarded.filter(p => p.id === owner) : awarded;
    const part = crate && prizes[0]?.kind === "part";
    const title = choosing ? (mine ? "Pick a prize!" : name(s.who) + " is picking") :
      crate ? (mine ? "Your crate!" : name(s.who) + "’s crate") : s.step === "rest" ? "Bonus crates!" : watching ? "Crew rewards" : bags ? "Prize bags!" : "For you!";
    const tag = crate && s.n ? "Crate " + s.n + " of " + CRATES : bags ? "Everyone gets two" : "Special delivery";
    const headline = el("h2", { ariaLive: "polite" }, title);
    const head = el("header", {}, el("span", { className: "ribbon" }, tag), headline);
    const cards = el("div", { className: "cards" });
    if (choosing) {
      [...s.options].forEach((id, i) => {
        if (!isPart(id)) return;
        cards.append(el("button", { className: "pick card", disabled: !mine, onclick: () => this.pick(i) },
          el("small", {}, mine ? "Pick " + (i + 1) : "Option " + (i + 1)), el("div", { className: "art" }, this.pics.part(id, true)),
          el("strong", {}, partName(id)), el("p", {}, partOf(id).about)));
      });
    } else for (const p of prizes) cards.append(this.reward(p, s.step === "rest" || watching ? name(p.id) : ""));
    const contents = el("div", { className: "contents" + (crate && !choosing ? " reveal" : "") }, cards);
    if (part) {
      const shared = this.desk.content().world.main.shareNow;
      contents.append(el("p", { className: "hint" }, mine ? "Yours in gold! Find it in My prizes." : shared ? "You can build one too. The gold is theirs." : "You can build one next session."));
      const ship = state.ships.get(me);
      if (mine && ship) for (const room of ship.rooms.values()) if (isPart(room.part)) this.pics.preparePart(room.part, state.found.get(room.part) === me);
    } else if (choosing) {
      contents.append(el("p", { className: "hint" }, mine ? "Choose one before time runs out." : "Everyone will see the winning part."));
    } else if (bags) {
      if (watching && this.waiting.length) contents.append(el("p", { className: "hint" }, "Your bags will open after the show."));
      const summary = (id: string) => {
        const pair = awarded.filter(p => p.id === id);
        return pair.length > 1 && pair.every(p => p.kind === "stickers") ? pair.length + " sticker packs" :
          pair.map(p => p.kind === "gold" ? "Gold " + label(p) : label(p)).join(" + ");
      };
      const others = [...new Set(awarded.map(p => p.id))].filter(id => id !== owner);
      if (others.length) contents.append(el("div", { className: "others" }, ...others.map(id =>
        el("p", {}, el("b", {}, name(id)), "  ·  ", summary(id)))));
    }
    const left = el("div", { className: "time" }, el("div", { className: "track" }, this.meter), this.status);
    const footer = el("footer", {}, left);
    if (!this.picks) footer.append(
      el("button", { className: "skip", onclick: () => this.close(false) }, s.step ? "Skip show" : "Done"),
      el("button", { className: "collection", onclick: () => this.close(true) }, "My prizes"));
    const scene = el("div", { className: "stage" }, contents);
    // Never eat into the winner's choice time. A late viewer sees the result straight away.
    const animate = !choosing && prizes.length && (!s.step || s.left > 1.5);
    this.root.hidden = false;
    this.root.className = (choosing ? "choosing" : "awarded") + (prizes.length > 3 ? " many" : "") + (animate ? "" : " opened");
    this.openAt = 0;
    if (animate) {
      const chosen = crate && s.options.length === 1 && s.n === 1;
      const tap = !watching && (!crate || mine) && !chosen;
      const trigger = el("button", { className: "unseal", onclick: () => this.open(), ariaLabel: "Open prizes" },
        ...(bags ? this.pics.loot("lootbag", "#ff8a5b", "#4cc9f0") : [chest()]),
        el("span", {}, tap ? (bags || !s.step ? "Open bags" : "Open crate") : "Opening…"));
      this.openAt = now + (tap ? 1900 : 520);
      contents.inert = true;
      scene.append(trigger, el("div", { className: "burst", ariaHidden: "true" }, ...Array.from({ length: 14 }, (_, i) => {
        const ray = el("i"); ray.style.setProperty("--i", String(i)); return ray;
      })));
    }
    this.root.replaceChildren(head, scene, footer);
    this.root.scrollTop = 0;
    tune(choosing && mine ? [523, 659, 784, 1047] : [262, 330, 392], 0.07);
  }
}
