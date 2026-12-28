import { el } from "../../../core/client/dom.ts";
import { sounds } from "../../../core/client/game-sounds.ts";

// What is drawn before a match: three pictures the first time, and the name of the place every time.

const INK = "#0b1030";
/** Somebody as a drawing: a round head with a dark visor, and a body. `eyes` is what the visor shows. */
const bean = (x: number, y: number, c: string, eyes: "calm" | "hurt" | "scared", turn = 0, limbs = "", size = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})" stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
${limbs.replaceAll("@", c)}<path d="M-17 -4 Q-21 30 -15 36 L15 36 Q21 30 17 -4z" fill="${c}"/><path d="M-13 20h26" stroke-width="4" opacity=".6"/>
<circle r="25" cy="-20" fill="${c}"/><path d="M-22 -31 A25 25 0 0 1 8 -44" stroke="#fff" stroke-width="5" fill="none" opacity=".55"/><rect x="-17" y="-32" width="38" height="24" rx="12" fill="#141a3c"/>
${eyes === "calm" ? '<path d="M-6 -20h5M9 -20h5" stroke="#fff" stroke-width="7"/>' : eyes === "hurt" ? '<path d="M-8 -25l7 5-7 5M15 -25l-7 5 7 5" stroke="#fff" stroke-width="4" fill="none"/>' : '<g stroke="none"><circle cx="-5" cy="-20" r="8" fill="#fff"/><circle cx="12" cy="-20" r="8" fill="#fff"/><circle cx="-4" cy="-18" r="3" fill="#141a3c"/><circle cx="12" cy="-18" r="3" fill="#141a3c"/></g>'}</g>`;
const legs = '<path d="M-9 34v13M9 34v13" stroke-width="13"/><path d="M-9 34v13M9 34v13" stroke="@" stroke-width="5"/>';
const arm = (d: string) => `<path d="${d}" stroke-width="15" fill="none"/><path d="${d}" stroke="@" stroke-width="7" fill="none"/>`;
const burst = (x: number, y: number, r: number, c: string) => { let d = ""; for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, k = i % 2 ? r * 0.56 : r * (i % 4 ? 0.86 : 1.1); d += `${i ? "L" : "M"}${(x + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}`; } return `<path d="${d}z" fill="${c}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`; };
const ground = (d: string, dirt: string) => `<path d="${dirt}" fill="#8a5a3c" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="${d}" fill="#7ed957" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
const flat = ground("M-10 168h330v26h-330z", "M-10 190h330v50h-330z");
const word = (x: number, y: number, size: number, c: string, text: string, turn = 0) => `<text x="${x}" y="${y}" transform="rotate(${turn} ${x} ${y})" font-size="${size}" fill="${c}" text-anchor="middle" stroke="${INK}" stroke-width="${size * 0.2}" paint-order="stroke" stroke-linejoin="round" font-weight="900" font-family="var(--title)">${text}</text>`;

const BLUE = "#43b8ff", RED = "#ff6257";
const PICTURES: [string, string, string][] = [
  ["Hit them", "#ffb52e", `${flat}<g class="b">${burst(212, 112, 56, "#fff4b8")}</g><path d="M108 124h22M142 118h26M120 138h34" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
    ${bean(62, 122, BLUE, "calm", 0, legs)}<g stroke="${INK}" stroke-width="5" stroke-linejoin="round"><rect x="62" y="122" width="34" height="19" rx="5" fill="#4a557d"/><rect x="92" y="125" width="16" height="12" rx="3" fill="#ffd84a"/></g>${bean(236, 120, RED, "hurt", 12, legs)}`],
  ["Their number grows", "#ff7a4a", `${flat}${bean(112, 122, RED, "hurt", 0, legs)}${word(44, 66, 30, "#fff", "20%")}<path d="M50 34q60-32 128 4" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" stroke-dasharray="2 17"/><g class="b">${word(222, 108, 60, "#ff5145", "140%", -7)}</g>`],
  ["They fly off!", "#43c3f0", `${ground("M-10 142h150l-18 28h-132z", "M-10 168h130l-26 34-22-8-30 46h-52z")}<g fill="#fff" opacity=".9"><circle cx="196" cy="222" r="22"/><circle cx="226" cy="214" r="30"/><circle cx="262" cy="222" r="24"/><rect x="190" y="220" width="80" height="24"/></g>
    <path d="M96 116Q150 40 212 70" stroke="${BLUE}" stroke-width="30" fill="none" stroke-linecap="round" opacity=".55"/><path d="M96 116Q150 40 212 70" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" opacity=".8"/>
    ${bean(48, 96, BLUE, "calm", 0, legs + arm("M12 8Q28 0 40 6"))}<g class="b">${bean(236, 92, RED, "scared", 38, arm("M-12 4L-38 -18") + arm("M12 4L40 -12") + arm("M-8 32L-24 52") + arm("M8 32L26 50"))}</g>${word(270, 44, 34, "#ffe14d", "KO!", 10)}`],
];

/** The same three pictures, for the question mark. */
export const howTo = (): string => `<div class="howto">${PICTURES.map(([text, color, svg], i) => `<figure style="--c:${color}"><svg viewBox="0 0 310 232" aria-hidden="true">${svg}</svg><figcaption>${i + 1}. ${text}</figcaption></figure>`).join("")}</div>`;

export class Intro {
  readonly root = el("div", { className: "story", hidden: true }); private name = el("div", { className: "place", hidden: true });
  private stage = "";
  get named(): boolean { return this.stage === "name"; }
  constructor(into: HTMLElement) {
    this.root.append(el("div", { className: "rays" }), ...PICTURES.map(([text, color, svg], i) => { const e = el("div", { className: "lesson" }); e.style.setProperty("--c", color); e.style.setProperty("--i", String(i)); e.innerHTML = `<i>${i + 1}</i><svg viewBox="0 0 310 232" preserveAspectRatio="xMidYMid slice">${svg}</svg><b>${text}</b>`; return e; }));
    into.append(this.root, this.name);
  }
  /** What to show: the pictures, the name, or nothing. */
  update(stage: "" | "how" | "name", title: string, goal: string, colors: [string, string, string]): void {
    if (stage === this.stage) return; const was = this.stage; this.stage = stage;
    document.body.classList.toggle("looking", stage === "how");
    if (stage === "how") { this.root.hidden = false; this.root.classList.remove("off"); sounds.card(); [0.5, 1.7, 2.9].forEach((s) => setTimeout(() => { if (this.stage === "how") sounds.stamp(); }, s * 1000)); }
    else if (was === "how") { this.root.classList.add("off"); sounds.away(); setTimeout(() => { if (this.stage !== "how") this.root.hidden = true; }, 340); }
    if (stage === "name") { this.name.replaceChildren(el("b", {}, title), el("span", {}, goal)); this.name.style.setProperty("--c", colors[2]); this.name.style.setProperty("--a", colors[0]); this.name.hidden = false; this.name.classList.remove("off"); if (was !== "how") sounds.card(); }
    else if (was === "name") { this.name.classList.add("off"); setTimeout(() => { if (this.stage !== "name") this.name.hidden = true; }, 300); }
  }
}
