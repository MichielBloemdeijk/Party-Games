// Flat pictures of what is on a trailer and what is in the shop, for the screen. All in a square of 64, with the thick dark line of core/client/game-hud.css.

const INK = "#0b1030", dot = (x: number, y: number, r: number, c = INK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="none"/>`;
const line = (d: string, w = 3, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const star = (x: number, y: number, r: number, c = "#fff") => `<path d="M${x} ${y - r}l${r * 0.28} ${r * 0.72} ${r * 0.72} ${r * 0.28}-${r * 0.72} ${r * 0.28}-${r * 0.28} ${r * 0.72}-${r * 0.28}-${r * 0.72}-${r * 0.72}-${r * 0.28} ${r * 0.72}-${r * 0.28}z" fill="${c}" stroke="none"/>`;

/** How a load is doing: `left` from 0 to 1, and for a giraffe how awake it is, 2 while it panics. */
type Draw = (left: number, mood: number) => string;

const giraffe = (skin: string, spot: string, nose: string, more = ""): Draw => (_left, mood) => {
  const wild = mood >= 2, up = mood > 0.6, eye = (x: number) => wild ? `<circle cx="${x}" cy="26" r="6.500" fill="#fff" stroke-width="2.200"/>${dot(x + 0.6, 26.5, 2)}` : up && x > 32 ? `<circle cx="${x}" cy="27" r="4.600" fill="#fff" stroke-width="2.200"/>${dot(x, 28, 2.1)}${line(`M${x - 5.5} 22.500l11 1.500`, 2.6)}` : line(`M${x - 5} 26q5 5.500 10 0`, 2.8);
  return `<path d="M22 66L25 40h15l4 26z" fill="${skin}"/><path d="M26 56l6-3 3 6-5 5zM37 50l5 1 1 7-5-1z" fill="${spot}" stroke="none"/>
    ${line("M26 12L24 4M38 12L40 4", 4.5)}${dot(24, 4, 4)}${dot(40, 4, 4)}
    <path d="M20 19C12 12 7 13 5 17c2 6 8 8 15 7zM44 19c8-7 13-6 15-2-2 6-8 8-15 7z" fill="${skin}"/>
    <path d="M32 9c11 0 15 8 13.500 18C44 35 45 38 45 43c0 9-6 13-13 13s-13-4-13-13c0-5 1-8-.5-16C17 17 21 9 32 9z" fill="${skin}"/>
    <path d="M28 12l8-.5 1.500 6L32 20l-5.500-3zM20 30l4 3-1 5-3.500-1zM44 30l-4 3 1 5 3.500-1z" fill="${spot}" stroke="none"/>
    <ellipse cx="32" cy="45.500" rx="13.500" ry="10" fill="${nose}"/>${dot(27.500, 41, 1.7)}${dot(36.500, 41, 1.7)}
    ${wild ? '<ellipse cx="32" cy="49.500" rx="6.500" ry="6" fill="#7a1f3a" stroke-width="2.200"/><path d="M28 52q4-3 8 0-4 4-8 0z" fill="#ff7f9c" stroke="none"/>' : line(up ? "M28 49.500h8" : "M27 48q5 4 10 0", 2.4)}
    ${eye(25)}${eye(39.500)}${more || wild ? "" : cap + (up ? '<path d="M17 15q15-7 30 0l-1 5q-14-6-28 0z" fill="#3f7ee8" stroke-width="2.200"/>' : '<path d="M17 21q15-5 30 0 2 11-6 11-6 0-9-5-3 5-9 5-8 0-6-11z" fill="#3f7ee8"/>' + line("M22 26q3 3 6 0M36 26q3 3 6 0", 2.200, "#cfe0ff"))}${mood < 0.35 && !more ? `<g class="zzz">${line("M50 8h6l-6 7h6", 2.6, "#fff")}${line("M57 0h4l-4 5h4", 2.2, "#fff")}</g>` : ""}${wild ? line("M4 6l5 5M60 6l-5 5M2 34h5M62 34h-5", 3, "#ffd34d") : ""}${more}`;
};
const cap = '<path d="M19 13C22-1 44-6 58 8q3 6 1 12-6-8-15-9z" fill="#fff"/><path d="M27 3l9 9M37-1l8 11M48 1l4 12" fill="none" stroke="#e2403a" stroke-width="4.500"/><path d="M19 13C22-1 44-6 58 8q3 6 1 12-6-8-15-9z" fill="none"/><circle cx="58" cy="22" r="4.500" fill="#fff"/>';
const eyes = (x: number, y: number, r = 3.400, gap = 11) => [x - gap / 2, x + gap / 2].map((e) => `<circle cx="${e}" cy="${y}" r="${r}" fill="#fff" stroke-width="2"/>${dot(e + 0.4, y + 0.5, r * 0.5)}`).join("");
const DRAW: Record<string, Draw> = {
  giraffe: giraffe("#f3b552", "#8d5230", "#ffe2ad"),
  gold: giraffe("#ffd23f", "#e08a12", "#fff0a0", star(10, 40, 8) + star(56, 48, 7) + star(54, 6, 6)),
  jelly: (left) => { const n = Math.max(1, Math.ceil(left * 4 - 0.05)); let s = '<ellipse cx="32" cy="57" rx="27" ry="5" fill="#e9f0ff"/>'; for (let i = 0; i < n; i++) { const y = 56 - i * 12, w = 22 - i * 3.6; s += `<path d="M${32 - w} ${y}q${w * 0.1}-13 ${w * 0.35}-13h${w * 1.3}q${w * 0.25} 0 ${w * 0.35} 13-${w} 4-${w * 2} 0z" fill="${i % 2 ? "#ff8fb5" : "#ff5d8f"}"/>${line(`M${32 - w * 0.55} ${y - 9}q-3 2-3 5`, 2.4, "#ffd6e4")}`; } return s + eyes(32, 49, 4, 13) + line(left > 0.7 ? "M28 55q4 3 8 0" : "M28 56q4-3 8 0", 2.200) + (n > 3 ? dot(32, 6, 4.5, "#d8232f") : line("M8 46l3-5M55 46l-3-5", 2.4, "#ff8fb5")); },
  piano: (left) => `<path d="M8 36c-7-3-5-11 1-11-1-7 7-9 10-5 5-3 10 2 7 7 5 3 3 9-2 9z" fill="#fff" stroke-width="2.600"/><path d="M12 25c0-5 9-5 9 0 0 6-1 9-4.500 9S12 31 12 25z" fill="#5b4a5a" stroke-width="2.200"/>${dot(14.800, 27, 1.3, "#fff")}${dot(18.400, 27, 1.3, "#fff")}<path d="M26 34L44 4q15-1 15 11-2 9-9 19z" fill="#3a3448"/><path d="M5 34h54v13H5z" fill="#2b2638"/><path d="M9 47v13M55 47v13M32 47v13" fill="none" stroke-width="5"/><path d="M8 38h48v7H8z" fill="#fff" stroke-width="2"/>${[13, 19, 27, 33, 39, 47].map((x, i) => (left < 0.7 && i % 3 === 1 ? "" : `<path d="M${x} 38h3.500v4.500h-3.500z" fill="${INK}" stroke="none"/>`)).join("")}${left < 0.5 ? line("M36 12l-4 7 6 3-5 8", 2.4, "#ffd34d") : ""}`,
  soup: (left) => `<path d="M8 20v32q24 12 48 0V20z" fill="#cfd6ea"/><path d="M8 ${54 - 30 * left}v${30 * left - 2}q24 12 48 0v-${30 * left - 2}q-24 9-48 0z" fill="#f08a3c" stroke="none"/><path d="M8 20v32q24 12 48 0V20" fill="none"/><ellipse cx="32" cy="19" rx="24" ry="9" fill="${left > 0.85 ? "#f7a052" : "#7b859f"}"/>${left > 0.85 ? `${dot(22, 18, 3, "#d8232f")}${dot(35, 21, 3, "#4f9a3f")}` : ""}<g transform="translate(${left > 0.85 ? "0 0" : "0 9"})"><path d="M23 20q-1-16 9-17 10 1 9 17-9 4-18 0z" fill="#fff" stroke-width="2.400"/><path d="M28 3q1-5 4-2 3-4 5 2z" fill="#e2403a" stroke-width="2"/><path d="M29 12h7l-3.500 4z" fill="#ffb02e" stroke-width="1.800"/>${dot(27.500, 9.500, 1.6)}${dot(37, 9.500, 1.6)}<path d="M18 20q14 8 28 0l-1 5q-13 6-26 0z" fill="#ff4f6d" stroke-width="2.200"/></g>${line("M9 5q-4 3 0 6M54 5q-4 3 0 6", 2.6, "#fff")}`,
  wheel: (left) => `<circle cx="32" cy="32" r="28" fill="#5b3a28"/>${Array.from({ length: 12 }, (_, i) => (i / 12 < left + 0.05 ? `<path d="M32 1.500h5v7h-5z" fill="#8a5a3a" stroke-width="2" transform="rotate(${i * 30} 32 32)"/>` : "")).join("")}<circle cx="32" cy="32" r="17" fill="#ffd27a"/><circle cx="22" cy="21" r="4.500" fill="#d9803a"/><circle cx="42" cy="21" r="4.500" fill="#d9803a"/><path d="M32 19c9 0 13 6 13 13s-5 13-13 13-13-6-13-13 4-13 13-13z" fill="#d9803a"/><ellipse cx="32" cy="38" rx="8" ry="6" fill="#fff1d6" stroke="none"/><path d="M20 25q12-5 24 0l.5 4q-12-5-25 0z" fill="#e2403a" stroke-width="2"/>${dot(26.500, 32.500, 2)}${dot(37.500, 32.500, 2)}${dot(32, 36, 1.8, "#ff7f9c")}${line(left > 0.5 ? "M29 40q3 2.500 6 0" : "M29 41q3-2.500 6 0", 2)}`,
  rockets: (left) => { const all = [[14, "#5bbf4a", "#fff"], [26, "#3d7fe8", "#ffd34d"], [38, "#e2403a", "#fff"], [50, "#ff9a3d", "#8fe0ff"]] as const; return `<path d="M49 42c0-18 3-24 9-24s9 6 9 24z" fill="#2a3145" stroke-width="2.600"/><path d="M52 42c0-11 1-15 6-15s6 4 6 15z" fill="#fff" stroke="none"/><path d="M48 21c1-9 5-12 10-12s9 3 10 12z" fill="#e2403a" stroke-width="2.600"/>${dot(55, 26, 1.6)}${dot(61, 26, 1.6)}<path d="M55.500 29h5l-2.500 4z" fill="#ffb02e" stroke-width="1.600"/><g transform="translate(-4 0) scale(.94 1)">${all.slice(0, Math.max(1, Math.round(left * 4))).map(([x, a, b], i) => { const y = i % 2 ? 12 : 6; return `<path d="M${x - 5} ${y + 9}h10v34h-10z" fill="${b}"/><path d="M${x - 7.5} ${y + 10}L${x} ${y - 5}l7.500 15z" fill="${a}"/>`; }).join("")}</g><path d="M5 40h54v19H5z" fill="#b9793f"/>${line("M5 49.500h54", 2.4)}${line("M29 44l6 5-6 5", 2.6, "#ffd34d")}`; },
  crate: () => `<path d="M8 12h48v44H8z" fill="#c98f55"/>${line("M8 24h48M8 44h48M14 24l36 20", 3)}`,
};
const GEAR: Record<string, string> = {
  ram: `<path d="M8 14h48v10H8z" fill="#cfd6ea"/><path d="M10 24h44L62 54H2z" fill="#e2403a"/>${line("M20 24L15 54M32 24v30M44 24l5 30", 3.4)}`,
  tank: `<path d="M16 14h32v42q-16 6-32 0z" fill="#3fc3ff"/><ellipse cx="32" cy="14" rx="16" ry="5.500" fill="#dfe8ff"/><path d="M34 22c1 6 8 8 8 16a10 10 0 0 1-20 0c0-5 3-7 5-11 0 4 1 5 3 5 2-3 4-6 4-10z" fill="#ff8a2c"/>${dot(12, 8, 3, "#fff")}${dot(50, 5, 3.500, "#fff")}${dot(56, 14, 2.200, "#fff")}`,
  tyres: `<circle cx="32" cy="32" r="28" fill="#3a3f57"/><circle cx="32" cy="32" r="14" fill="#dfe8ff"/><circle cx="32" cy="32" r="5" fill="#7b859f"/>${Array.from({ length: 10 }, (_, i) => `<path d="M32 4.500l4 8" fill="none" stroke-width="2.600" transform="rotate(${i * 36} 32 32)"/>`).join("")}${star(48, 14, 8)}`,
  magnet: `<path d="M8 10h15v22a9 9 0 0 0 18 0V10h15v22a24 24 0 0 1-48 0z" fill="#e2403a"/><path d="M8 10h15v11H8zM41 10h15v11H41z" fill="#eef3ff"/>${line("M15 2v3M48 2v3M4 4l2 3M60 4l-2 3", 3, "#ffd34d")}`,
  luck: `<path d="M8 40c-6-2-6 14 6 18h26c14 0 20-14 14-24-4 6-12 6-17 4 6-3 9-8 8-15C44 12 36 6 28 8 18 10 14 20 18 30c-3 6-5 9-10 10z" fill="#ffd23f"/><path d="M17 22L3 24q3 8 14 6z" fill="#ff8a2c"/>${dot(26, 19, 3)}${line("M28 46q8 6 16-2", 3)}`,
  engine: `<path d="M12 28h11v34H12zM38 22h11v40H38z" fill="#cfd6ea"/><path d="M10 26q8-5 15 0M36 20q8-5 15 0" fill="none"/><circle cx="18" cy="14" r="8" fill="#fff"/><circle cx="44" cy="9" r="7" fill="#fff"/><circle cx="55" cy="6" r="5" fill="#fff"/>`,
};
GEAR.horn = `<path d="M4 26h14L54 8v48L18 38H4z" fill="#ffc93c"/><path d="M12 38h10l4 18H16z" fill="#d98a1a"/><ellipse cx="54" cy="32" rx="6" ry="24" fill="#8a5a1a"/>`;
GEAR.leak = `<path d="M10 22h44v24q0 8-8 8H18q-8 0-8-8z" fill="#cfd6ea"/><ellipse cx="32" cy="22" rx="22" ry="7" fill="#f08a3c"/><path d="M2 28h8M54 28h8" fill="none" stroke-width="6"/><path d="M40 42q9 0 9 9t-3 12h-9q-3-4-1-10t4-11z" fill="#f08a3c"/>${dot(24, 21, 2.600, "#4f9a3f")}${dot(38, 23, 2.600, "#d8232f")}`;
GEAR.pillow = `<path d="M8 16q24 7 48 0 6-2 5 4-5 14 0 27 1 6-5 4-24-7-48 0-6 2-5-4 5-13 0-27-1-6 5-4z" fill="#eef3ff"/>${line("M20 27l7 5-7 5M44 27l-7 5 7 5", 2.600, "#8f9cc9")}${star(52, 8, 7, "#ffd34d")}`;
/** The goose in your cab. */
export const goosePicture = `<svg viewBox="-3 -5 70 72" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M20 66q-2-22 4-32C16 26 18 6 34 5c14-1 19 10 16 19-3 8-9 9-9 16l5 26z" fill="#fff"/><path d="M47 14l18-4-12 10 11 6-16-1z" fill="#ff8a2c"/><circle cx="38" cy="16" r="3" fill="${INK}" stroke="none"/><path d="M31 8l12 4" fill="none"/></g></svg>`;
const GIFT = '<path d="M8 26h48v32H8z" fill="#8f6bff"/><path d="M5 17h54v11H5z" fill="#a98bff"/><path d="M27 17h10v41H27z" fill="#ffd34d"/><path d="M32 17C22 17 16 11 20 6s11 2 12 11c1-9 8-16 12-11s-2 11-12 11z" fill="#ffd34d"/>';
const art = (inside: string) => `<svg viewBox="-3 -5 70 72" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round">${inside}</g></svg>`;

/** What somebody can choose between two shifts. */
export const gearPicture = (id: string): string => art(GEAR[id] ?? GIFT);
/** A load, and how it is doing. The same text as long as nothing changes that you could see. */
export function loadPicture(looks: string, left = 1, mood = 0): string {
  const l = Math.max(0.05, Math.round(left * 10) / 10), m = mood >= 2 ? 2 : mood > 0.6 ? 0.7 : mood > 0.35 ? 0.4 : 0;
  const key = `${looks}|${l}|${m}`; let s = made.get(key);
  if (!s) made.set(key, (s = art((DRAW[looks] ?? DRAW.crate)(l, m))));
  return s;
}
const made = new Map<string, string>();
/** Puts it in an element, but only when it is another one. */
export function show(e: HTMLElement, picture: string): boolean { if ((e as { was?: string }).was === picture) return false; (e as { was?: string }).was = picture; e.innerHTML = picture; return true; }
