import { $, el, setText } from "../../../core/client/dom.ts";
import { drawing } from "../../../core/client/drawing.ts";
import type { BreachState, Fx, Player } from "../schema.ts";
import { SPIRIT_PAUSE } from "../spec.ts";
import { Choosing } from "./controls.ts";
import { tone } from "./sounds.ts";
import type { BreachView } from "./view.ts";

/** Two faces of the same little ghost in a hard hat. */
function face(cheer: boolean): SVGSVGElement {
  return drawing(cheer ? "spirit-cheer" : "spirit-boo", () => ({
    viewBox: "0 0 84 80",
    svg: `<g stroke="#211832" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path fill="${cheer ? "#b1fae0" : "#dfcaff"}" d="M17 37C17 5 66 6 66 37Q83 23 79 39Q77 48 67 50L71 67Q71 72 64 69L55 65L48 73Q44 77 39 73L32 67L20 72Q13 75 15 64L17 50Q6 48 4 38Q1 23 17 37Z"/>
      <path fill="#fff" opacity=".55" stroke="none" d="M21 39L22 30H62V43Q59 59 42 57Q21 55 21 39Z"/>
      <path fill="#ffb747" d="M18 28Q19 9 40 8Q62 7 65 28Z"/>
      <path fill="#e78330" d="M16 25Q42 20 68 25L69 31Q43 27 15 31Z"/>
      <circle cx="42" cy="17" r="10" fill="#604366"/><circle cx="42" cy="17" r="6" fill="#fff6ad" stroke="none"/>
      ${cheer ? `<path fill="none" d="M25 42Q29 33 34 41M50 41Q55 33 59 42"/>
        <path fill="#f35177" d="M35 44H49Q44 58 35 44Z"/>
        <path fill="#ff5381" d="M64 17Q51 5 61 3Q65 2 67 6Q74 0 78 7Q80 13 65 20Z"/>`
      : `<path d="M25 36L35 40M59 36L49 40" fill="none"/><path stroke-width="5" d="M31 40V43M53 40V43"/>
        <ellipse cx="42" cy="50" rx="5" ry="7" fill="#44214f"/><path stroke="#ffca65" stroke-width="4" d="M69 21L77 17M67 14L71 6"/>`}
    </g>`,
  }));
}

type Visit = Extract<Fx, { k: "spirit" }>;
export class Spirits {
  private root = el("div", { id: "spirits", hidden: true });
  private key = "";
  private sent?: Visit;
  /** With a controller: whom it chose, and until when a press still belongs to the fight. */
  private pad = new Choosing(); private chosen = -1; private calm = 0;
  private bubble?: { id: string; node: HTMLElement };
  constructor(private send: (color: number) => void) { $("hud").append(this.root); }

  event(f: Visit, state: BreachState, me: string): void {
    if (f.id !== me && f.to !== me) return;
    const by = state.players.get(f.id)?.name ?? "A ghost";
    const e = el("div", { className: f.cheer ? "spirit cheer" : "spirit boo" }, face(f.cheer),
      el("b", {}, f.cheer ? `${by} cheers!` : `${by} says Boo!`));
    this.bubble?.node.remove();
    this.bubble = { id: f.to, node: e };
    $("plates").append(e);
    if (f.id === me) this.sent = f;
    tone(f.cheer ? "cheer" : "boo", 0.55);
    e.onanimationend = () => { if (this.bubble?.node === e) this.bubble = undefined; e.remove(); };
  }

  /** Watch the person you picked until the next visit or your return. */
  update(state: BreachState, self: Player): Player | undefined {
    const down = state.phase === "playing" && self.inGame && !self.alive;
    if (this.root.hidden === down) { this.root.hidden = !down; this.calm = performance.now() + 600; }
    this.steer(down);
    if (!down) { this.key = ""; this.sent = undefined; return; }
    if (this.sent && state.timer >= this.sent.until) this.sent = undefined;
    if (this.sent) {
      const f = this.sent, target = state.players.get(f.to);
      const key = `sent ${f.to}`;
      if (key !== this.key) {
        this.key = key;
        this.root.replaceChildren(el("div", { className: "sent " + (f.cheer ? "cheer" : "boo") }, face(f.cheer),
          el("b", {}, `You ${f.cheer ? "cheered" : "booed"} ${target?.name ?? "someone"}!`), el("small")));
      }
      const remaining = Math.min(SPIRIT_PAUSE, f.until - state.timer);
      setText(this.root.querySelector("small")!, (state.cores[self.team] > 0 || self.lives > 0) && self.back <= remaining ? "" : `Ready in ${Math.ceil(remaining)}s`);
      return target?.alive && target.inGame ? target : undefined;
    }
    const living = [...state.players.values()].filter((p) => p.inGame && p.alive && (p.team === self.team || state.open));
    const key = JSON.stringify(living.map((p) => [p.color, p.name, p.team === self.team]));
    if (key === this.key) return;
    this.key = key;
    this.root.replaceChildren();
    for (const cheer of [true, false]) {
      const side = living.filter((p) => (p.team === self.team) === cheer);
      if (!side.length) continue;
      const label = cheer ? "Cheer" : "Boo";
      // Somebody can fall between pressing and lifting a finger, changing the entire row.
      const names = side.map((p) => el("button", {
        ariaLabel: `${label} ${p.name}`, value: String(p.color),
        onpointerdown: (e) => { if (e.button === 0) this.send(p.color); },
        onclick: (e) => { if (!e.detail) this.send(p.color); },
      }, p.name));
      this.root.append(el("div", { className: cheer ? "cheer" : "boo" },
        el("strong", {}, face(cheer), label), el("div", { className: "names" }, ...names)));
    }
    if (!living.length) this.root.append(el("div", {}, "Waiting for a teammate"));
  }

  private steer(down: boolean): void {
    if (!down || this.sent || performance.now() < this.calm || document.body.classList.contains("in-menu")) { this.pad.stop(); return; }
    const pad = this.pad.look(), names = [...this.root.querySelectorAll("button")];
    if (!pad || !names.length) return;
    const n = names.findIndex((b) => Number(b.value) === this.chosen), now = names[n < 0 ? 0 : (n + pad.step + names.length) % names.length];
    this.chosen = Number(now.value);
    for (const b of names) { b.classList.toggle("on", b === now); b.dataset.key = this.pad.yes; }
    if (pad.yes || pad.key("MouseLeft")) this.send(this.chosen);
  }

  place(state: BreachState, view: BreachView, pos: (p: Player) => { x: number; y: number }): void {
    if (!this.bubble) return;
    const { id, node } = this.bubble, p = state.players.get(id);
    if (!p?.alive || !p.inGame || state.phase !== "playing") { node.remove(); this.bubble = undefined; return; }
    const at = pos(p), screen = view.toScreen(at.x, at.y, 1.35);
    node.style.translate = `${screen.x}px ${screen.y - 20}px`;
  }
}
