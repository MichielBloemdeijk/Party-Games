import { el } from "../../../../core/client/dom.ts";
import { head, nth, type Someone } from "../../../../core/client/game-bits.ts";

// The photo finish: the camera on the line, seen from the side. What is on it is exactly how far apart they were. The cars slide in, it flashes, and then a stamp says how it ended for you.

/** Metres that are on the picture, and how long a car is. */
const WIDE = 13, LONG = 4.2;
const car = (color: string, x: number, y: number, name: string) => {
  const k = 100 / WIDE;
  return `<g transform="translate(${x.toFixed(1)} ${y}) scale(${k.toFixed(3)})">
    <path d="M${-LONG} -.45l.1-.85h.55l.2.5 1-.1.5-.55q.45-.2.6.2l.15.4L0-.5v.35L-.6-.1H${-LONG}z" fill="${color}" stroke="#0b1030" stroke-width=".09" stroke-linejoin="round"/>
    <circle cx="-1.95" cy="-1.25" r=".34" fill="${color}" stroke="#0b1030" stroke-width=".09"/><path d="M-1.8-1.4h.22v.22h-.22z" fill="#0b1030"/>
    <circle cx="-3.35" cy="-.36" r=".42" fill="#181c34" stroke="#0b1030" stroke-width=".08"/><circle cx="-.85" cy="-.36" r=".36" fill="#181c34" stroke="#0b1030" stroke-width=".08"/><circle cx="-3.35" cy="-.36" r=".17" fill="#9fa8d8"/><circle cx="-.85" cy="-.36" r=".14" fill="#9fa8d8"/>
    <path d="M-.35-.08H.02v-.18" stroke="#0b1030" stroke-width=".1" fill="none"/></g>
    <text x="${Math.max(3, x - (LONG * k) / 2 - 8).toFixed(1)}" y="${y - 15}" font-size="5.500" text-anchor="start" fill="#fff" stroke="#0b1030" stroke-width="1.600" paint-order="stroke">${name}</text>`;
};
const plain = (s: string) => s.replace(/[&<>"]/g, "");

export class Photo {
  readonly root = el("div", { className: "race-photo", hidden: true });
  private left = 0; private time = 0;
  /** It is on the screen now, and for so many seconds more. */
  get on(): number { return this.left; }
  /** `gap` in seconds, and how fast the second one went. */
  show(first: Someone, second: Someone, gap: number, speed: number, place: number, stamp = "", seconds = 4): void {
    const metres = Math.min(WIDE - LONG - 0.6, gap * speed), line = 84, k = 100 / WIDE, squares = Array.from({ length: 22 }, (_, i) => (i % 2 ? "" : `<path d="M${line} ${i * 3}h3v3h-3zM${line + 3} ${i * 3 + 3}h3v3h-3z" fill="#0b1030"/>`)).join("");
    this.root.innerHTML = `<div class="paper"><svg viewBox="0 0 100 62" aria-hidden="true"><defs><linearGradient id="race-photo-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b93c4"/><stop offset="1" stop-color="#d7dcf5"/></linearGradient></defs>
      <path d="M0 0h100v62H0z" fill="url(#race-photo-sky)"/><path d="M0 24h100v38H0z" fill="#59608c"/><path d="M0 24h100M0 43h100" stroke="#ffffff55" stroke-width=".7"/>
      <g opacity=".5">${Array.from({ length: 14 }, (_, i) => `<path d="M${-6 + i * 9} ${7 + (i % 3) * 5}h${12 + (i % 4) * 5}" stroke="#fff" stroke-width="1.200"/>`).join("")}</g>
      <path d="M${line} 0h6v66h-6z" fill="#fff"/>${squares}
      <g class="cars">${car(first.color, line, 38, plain(first.name))}${car(second.color, line - metres * k, 58, plain(second.name))}</g>
      <path d="M${line} 0v62" stroke="#ff2f55" stroke-width=".9"/></svg><b>Photo finish!</b><p></p>${stamp ? "<strong></strong>" : ""}</div>`;
    if (stamp) this.root.querySelector("strong")!.textContent = stamp;
    // Names come from people, so they are text and never part of the drawing's code.
    this.root.querySelector("p")!.append(head(first), `${first.name} by ${gap < 0.01 ? "less than 0.01" : gap.toFixed(2)} s${place > 1 ? ` for ${nth(place)}` : ""}`);
    this.root.hidden = false; this.root.classList.remove("in"); void this.root.offsetWidth; this.root.classList.add("in"); this.left = seconds; this.time = 0;
  }
  /** Something else waits for this place. */
  hurry(): void { this.left = Math.min(this.left, 1.8); }
  clear(): void { this.left = 0; if (!this.root.hidden) this.root.hidden = true; }
  update(dt: number): void { if (this.left <= 0) return; this.time += dt; this.left -= dt; this.root.classList.toggle("out", this.left < 0.25); if (this.left <= 0) this.root.hidden = true; }
}
