import type { PartId } from "./parts.ts";
import type { Fx, ShipState } from "./schema.ts";
import type { Rules } from "./spec.ts";

// Something to do together: every small thing that people catch aboard (see moments.ts) is a star for everybody. Enough stars make a party on every ship,
// with a photo of everybody and a new room that all may use from then on. How many stars there are stays when the server stops.

export interface EveningHost {
  readonly state: ShipState; readonly rules: Rules; emit(fx: Fx): void; say(id: string, text: string): void;
  /** Puts the camera on a tripod in every ship with people in it. */
  photo(): void;
  /** A part that nobody has yet, for everybody. Nothing when they have them all. */
  gift(): PartId | undefined;
  /** A sticker that somebody does not have yet, for when all rooms are found. */
  sticker(id: string): void;
  here(): string[]; save(n: number): void;
}
/** So long before the end the camera comes. */
const PHOTO = 25;

export class Evening {
  private host: EveningHost;
  private shot = false;
  private left = 0;
  constructor(host: EveningHost) { this.host = host; }
  get party(): boolean { return this.left > 0; }
  /** What was saved. */
  load(n: unknown): void { const { state, rules } = this.host; state.eve.of = rules.party; state.eve.n = Math.max(0, Math.min(Math.max(0, rules.party - 1), Math.floor(Number(n)) || 0)); }
  /** Somebody caught one. */
  star(): void {
    const { state, rules } = this.host, e = state.eve; if (rules.party <= 0 || this.party) return;
    e.of = rules.party; e.n = Math.min(e.of, e.n + 1); this.host.emit({ k: "party", does: "star", n: e.n, what: "" });
    if (e.n >= e.of) { this.left = rules.partyLasts; this.shot = false; e.left = Math.ceil(this.left); this.host.emit({ k: "party", does: "start", n: e.n, what: "" }); }
    this.host.save(this.party ? 0 : e.n);
  }
  tick(dt: number): void {
    const e = this.host.state.eve; if (e.of !== this.host.rules.party) e.of = this.host.rules.party;
    if (!this.party) return;
    this.left = Math.max(0, this.left - dt); const left = Math.ceil(this.left); if (e.left !== left) e.left = left;
    if (!this.shot && this.left < PHOTO) { this.shot = true; this.host.photo(); }
    if (this.left > 0) return;
    e.n = 0; const part = this.host.gift(); if (!part) for (const id of this.host.here()) this.host.sticker(id);
    this.host.emit({ k: "party", does: "gift", n: 0, what: part ?? "" });
  }
}
