import { play } from "../../../core/client/audio.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { hint, padOn } from "../../../core/client/pad.ts";
import { practising } from "../../../core/client/practice.ts";
import { PART, pairOf, shotOf, turnOf } from "../oneball.ts";
import { STAGE, type Command, type GolfState, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { Controls, Pull } from "./controls.ts";

// One Ball: your half of a shot, and the panel that says which half that is.

const ICONS = {
  [PART.aim]: '<circle cx="24" cy="24" r="14" fill="none" stroke="#0b1030" stroke-width="9"/><circle cx="24" cy="24" r="14" fill="none" stroke="#fff" stroke-width="4"/><path d="M24 3v13M24 32v13M3 24h13M32 24h13" stroke="#0b1030" stroke-width="8" stroke-linecap="round"/><path d="M24 4v11M24 33v11M4 24h11M33 24h11" stroke="#fff" stroke-width="3.500" stroke-linecap="round"/><circle cx="24" cy="24" r="3" fill="#ff3b5c"/>',
  [PART.power]: '<g stroke="#0b1030" stroke-width="3" stroke-linejoin="round"><path d="M5 34h8v9H5z" fill="#fff4c2"/><path d="M16 26h8v17h-8z" fill="#ffd23f"/><path d="M27 16h8v27h-8z" fill="#ff9f1c"/><path d="M38 5h8v38h-8z" fill="#ff3b30"/></g>',
};
/** How hard the dots are drawn for as long as nobody pulls. */
const GUESS = 0.45;

export class Crew {
  /** The shot as both of you see it now. */
  pull: Pull | null = null;
  faint = false; busy = false;
  private state: GolfState | null = null; me = ""; private mine: Pull | null = null; private done = false; private turn = -1; private part = 0;
  private aim = 0; private power = 0; private second = 9; private nap = 0;
  private icon = el("i", { className: "pic" }); private role = el("b"); private about = el("span"); private bar = el("i", { className: "gp-time" });
  private root = el("div", { className: "gp-pair", role: "status", hidden: true }, this.icon, el("div", {}, this.role, this.about), this.bar);
  constructor() { document.getElementById("hud")!.append(this.root); }

  /** `shown` is null when this is not One Ball, or when the menu is open. */
  update(shown: GolfState | null, content: Content, me: string, controls: Controls, dt: number): void {
    const self = shown?.players.get(me); this.state = shown; this.me = me; this.pull = null; this.busy = this.faint = false;
    if (!shown || !self?.inGame || !self.part) { this.root.hidden = true; this.mine = null; this.done = false; return; }
    // The next shot is a new one, and the other half of it is yours.
    const turn = turnOf(shown, self), playing = shown.phase === "playing" && shown.stage === STAGE.play;
    if (turn !== this.turn || self.part !== this.part || !playing) { if (turn !== this.turn || !playing) controls.reset(); this.turn = turn; this.part = self.part; this.mine = null; this.done = false; }
    if (playing) {
      if (controls.pull) { this.mine = controls.pull; this.done = false; }
      else { const shot = controls.take(true); if (shot) { this.mine = shot; this.done = true; play("chip", 0.6); } else if (!this.done) this.mine = null; }
    }

    const shot = shotOf(shown, content, me), aims = self.part === PART.aim, mate = pairOf(shown, me).find(([id]) => id !== me)?.[1];
    if (shot) {
      const aim = aims && this.mine ? this.mine.aim : shot.aim, power = !aims && this.mine ? this.mine.power : shot.power, own = !!this.mine, k = 1 - Math.exp(-14 * dt), off = Math.atan2(Math.sin(aim - this.aim), Math.cos(aim - this.aim));
      // What your partner does comes in steps over the network. What you do yourself has to be there at once.
      this.aim = own && aims ? aim : this.aim + off * k; this.power = own && !aims ? power : this.power + (power - this.power) * k;
      this.faint = power < 0.01; this.pull = { aim: this.aim, power: this.faint ? GUESS : this.power };
      this.busy = own || !!mate?.set || power > 0.01;
    } else { this.aim = self.part === PART.aim && this.mine ? this.mine.aim : shown.players.get(me)!.aim; this.power = 0; }
    this.say(shown, content, self, mate, aims, dt);
  }

  private say(s: GolfState, content: Content, self: Player, mate: Player | undefined, aims: boolean, dt: number): void {
    const on = s.phase === "playing" && s.stage === STAGE.play && !self.sunk; this.root.hidden = !on; if (!on) return;
    const left = self.until ? Math.max(0, self.until - s.clock) : 0, name = mate?.name ?? "your partner", key = `${self.part}`;
    if (this.root.dataset.part !== key) {
      this.root.dataset.part = key; this.icon.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${ICONS[aims ? PART.aim : PART.power]}</svg>`;
      this.root.classList.remove("in"); void this.root.offsetWidth; this.root.classList.add("in");
    }
    const practice = practising();
    this.root.classList.toggle("try", practice); this.bar.hidden = practice;
    this.nap = Math.max(0, this.nap - dt);
    setText(this.role, aims ? "You aim" : "You set the power");
    const go = padOn() ? `Press ${hint("Space")} when it's right` : "Let go when it's right";
    if (practice && !this.mine) setText(this.about, aims ? "Aim the dots at the cup" : "Pull farther to hit harder");
    else setText(this.about, this.nap ? `${name} fell asleep!` : this.done ? `Waiting for ${name}` : mate?.set ? `${name} is ready. ${padOn() ? `Press ${hint("Space")}` : "Let go"}!` : aims ? (this.mine ? go : "Pull back to turn the line") : this.mine ? go : "The further back, the harder");
    this.root.classList.toggle("done", this.done); this.root.classList.toggle("late", left > 0 && left < 3 && !this.done);
    this.bar.style.scale = `${left ? Math.min(1, left / content.modes[s.mode].turnTime) : 1} 1`;
    const now = left > 0 && left < 3 && !this.done ? Math.ceil(left) : 9; if (now < this.second) play("wall", 0.4); this.second = now;
  }

  /** Your half of the next shot, for the server. */
  fill(d: Command): void {
    const p = this.state?.players.get(this.me), m = this.mine; d.hit = !!m && !this.done; d.done = !!m && this.done;
    d.aim = Math.fround(m?.aim ?? 0); d.power = Math.fround(m?.power ?? 0); d.turn = this.state && p ? turnOf(this.state, p) : 0;
  }

  /** The time was up, and somebody did nothing. */
  slept(id: string, s: GolfState, me: string, hud: { tell(id: string, text: string): void }): void {
    const two = pairOf(s, id), own = two.some(([o]) => o === me);
    if (own && id !== me) this.nap = 2.5; else if (!own && two[0]) hud.tell(two[0][0], "overslept");
  }
}
