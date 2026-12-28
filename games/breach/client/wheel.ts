import { el, setText } from "../../../core/client/dom.ts";
import { KINDS, isBuild, type Kind } from "../spec.ts";

/** What the wheel shows of one thing. */
export interface Slice {
  icon: string;
  /** What you get: "Iron pickaxe". */
  name: string;
  /** Its level, for the dots below it, or 0. */
  level: number;
  /** How many you have already, or 0. */
  have: number;
  /** A picture, how much of it, and whether you have that. Empty when there is nothing better. */
  price: { icon: string; much: number; paid: boolean }[];
  /** You can have it right now. */
  can: boolean;
  /** Only the distance to the forge is in the way. */
  far: boolean;
}
const ABOUT: Record<Kind, string> = {
  pick: "Dig faster", sword: "Hit harder", bow: "Shoot from far", armour: "Take less damage", bomb: "Blow up rock and walls", peek: "See their side", barricade: "Block the way", spikes: "Hurt who walks here", turret: "Shoots by itself",
};
const R = 100, IN = 41, STEP = 40;
const point = (a: number, r: number) => `${(Math.sin(a * Math.PI / 180) * r).toFixed(2)} ${(-Math.cos(a * Math.PI / 180) * r).toFixed(2)}`;
/** Degrees from the top, clockwise. What you wear is at the top, what you build at the bottom. */
const middle = (n: number) => (n < 6 ? (n - 2.5) * STEP : 140 + (n - 6) * STEP);
/** The things to build lie from left to right, like the keys. */
const PLACE = KINDS.map((_, n) => middle(n < 6 ? n : 14 - n));

/** Everything that the forge makes, in a circle around your finger. The game goes on behind it. */
export class Wheel {
  open = false;
  private root = el("div", { className: "wheel", hidden: true });
  private slices = KINDS.map((k, n) => {
    const icon = el("i", { className: "icon" }), price = el("span", { className: "price" }), dots = el("span", { className: "dots" }), key = el("kbd", {}, String(n + 1)), have = el("b", { className: "have" });
    const box = el("div", { className: `slice ${isBuild(k) ? "build" : "wear"}` }, el("div", { className: "in" }, icon, have, dots, price), key), a = PLACE[n] * Math.PI / 180;
    box.style.setProperty("--x", (Math.sin(a) * 0.71).toFixed(4)); box.style.setProperty("--y", (-Math.cos(a) * 0.71).toFixed(4));
    box.style.setProperty("--kx", (Math.sin(a) * 1.03).toFixed(4)); box.style.setProperty("--ky", (-Math.cos(a) * 1.03).toFixed(4));
    return { box, icon, price, dots, have, path: document.createElementNS("http://www.w3.org/2000/svg", "path"), key: "" };
  });
  private name = el("b"); private about = el("span"); private cost = el("div", { className: "price big" }); private hub = el("div", { className: "hub" }, this.name, this.about, this.cost);
  private over = -1; private shown = "";
  private now: Slice[] = [];
  /** What you asked for and cannot have: the middle shows for a moment what is missing. */
  private lack = { n: -1, until: 0 };
  /** Shakes the slice of this thing and shows what is missing, in the wheel itself. */
  no(n: number): void {
    const s = this.slices[n]; if (!s) return;
    s.box.classList.remove("yes", "nope"); s.path.classList.remove("nope"); void s.box.offsetWidth; s.box.classList.add("nope"); s.path.classList.add("nope");
    if (this.now[n]?.price.some((p) => !p.paid)) { this.lack.n = n; this.lack.until = performance.now() + 1500; }
  }

  /** `pick` takes the place of a thing in KINDS. */
  constructor(into: HTMLElement, private pick: (k: Kind) => void, private closed: () => void, private denied: (n: number) => void) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "-106 -106 212 212");
    this.slices.forEach((s, n) => {
      const a = PLACE[n] - STEP / 2 + 1.1, b = PLACE[n] + STEP / 2 - 1.1;
      s.path.setAttribute("d", `M${point(a + 1.2, IN)}L${point(a, R)}A${R} ${R} 0 0 1 ${point(b, R)}L${point(b - 1.2, IN)}A${IN} ${IN} 0 0 0 ${point(a + 1.2, IN)}Z`);
      s.path.setAttribute("class", isBuild(KINDS[n]) ? "build" : "wear");
      svg.append(s.path);
    });
    this.root.append(svg, ...this.slices.map((s) => s.box), this.hub);
    into.append(this.root);
    const at = (e: PointerEvent): number => {
      const r = this.root.getBoundingClientRect(), x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2), d = Math.hypot(x, y) / (r.width / 2);
      if (d < IN / 106) return -1;
      if (d > 1.12) return -2;
      const a = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
      return PLACE.findIndex((p) => Math.abs(((a - p + 540) % 360) - 180) <= STEP / 2);
    };
    // The whole screen belongs to the wheel while it is open, so that a click next to it closes it.
    const back = this.back;
    into.insertBefore(back, this.root);
    back.addEventListener("pointermove", (e) => { this.over = Math.max(-1, at(e)); });
    back.addEventListener("pointerdown", (e) => {
      e.preventDefault(); e.stopPropagation();
      const n = e.button === 0 ? at(e) : -2;
      this.over = Math.max(-1, n);
      if (n === -2 || n === -1) { this.close(); return; }
      const s = this.slices[n]; if (!this.now[n]?.can) { this.no(n); this.denied(n); return; }
      this.lack.until = 0; s.box.classList.remove("yes", "nope"); void s.box.offsetWidth; s.box.classList.add("yes"); this.pick(KINDS[n]);
    });
    back.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  private back = el("div", { className: "wheel-back", hidden: true });

  toggle(): void { if (this.open) this.close(); else { this.open = true; this.over = -1; } }
  close(): void { if (this.open) { this.open = false; this.closed(); } }

  update(slices: Slice[] | null, say: (t: string) => string, atForge: boolean): void {
    if (!slices) this.open = false;
    if (this.root.hidden === this.open) { this.root.hidden = this.back.hidden = !this.open; document.body.classList.toggle("wheeling", this.open); }
    if (!this.open || !slices) return;
    this.now = slices;
    slices.forEach((s, n) => {
      const e = this.slices[n], over = n === this.over, key = JSON.stringify([s.icon.length, s.name, s.level, s.have, s.price.map((p) => [p.much, p.paid]), s.can, s.far, over]);
      if (key === e.key) return;
      e.key = key;
      e.icon.innerHTML = s.icon;
      e.price.replaceChildren(...(s.price.length ? s.price.map(chip) : [el("em", {}, "Best!")]));
      e.dots.replaceChildren(...(s.level ? [1, 2, 3].map((l) => el("i", { className: l <= s.level ? "on" : "" })) : []));
      setText(e.have, s.have ? `×${s.have}` : "");
      for (const o of [e.box, e.path]) { o.classList.toggle("can", s.can); o.classList.toggle("far", s.far); o.classList.toggle("over", over); }
      if (over) e.path.parentNode!.append(e.path);
    });
    const lacks = performance.now() < this.lack.until, n = lacks ? this.lack.n : this.over, s = slices[n], short = lacks && !!s?.price.some((p) => !p.paid), key = short ? `lack ${n} ${s.price.map((p) => p.much)}` : s ? `${n} ${s.name} ${s.can} ${s.price.map((p) => [p.much, p.paid])}` : `none ${atForge}`;
    if (key === this.shown) return;
    this.shown = key;
    this.hub.classList.toggle("lack", short);
    if (short) { setText(this.name, say("You need")); setText(this.about, ""); this.cost.replaceChildren(...s.price.filter((p) => !p.paid).map(chip)); return; }
    setText(this.name, s ? s.name : say(atForge ? "Forge" : "Build"));
    setText(this.about, s ? (s.far && !isBuild(KINDS[n]) ? say("Go to your forge") : !s.can && s.price.length ? "Not enough yet" : say(ABOUT[KINDS[n]])) : atForge ? "Pick something" : say("Go to your forge for more"));
    this.cost.replaceChildren(...(s?.price ?? []).map(chip));
  }
}
const chip = (p: Slice["price"][number]): HTMLElement => { const i = el("i"); i.innerHTML = p.icon; return el("span", { className: p.paid ? "" : "no" }, i, String(p.much)); };
