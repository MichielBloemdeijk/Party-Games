// Tiny films for the card before the start, one for every kind of round with its own goal. They look and move like those of
// core/client/game-demos.ts: two figures on a stage of 120 by 80, and you are the one with the arrow.

/** When, 0..1. Then where, turned how far, how large, how visible. */
type Key = [at: number, x: number, y: number, turn?: number, size?: number, seen?: number];
/** What is drawn around (0, 0), and how it moves. */
type Part = [art: string, ...keys: Key[]];

const INK = 'stroke="#0b1030" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"', GREEN = "#8bc34a";
const who = (color: string, more = "") => `<path d="M-10 0V-17a10 10 0 0 1 20 0V0q-5 3.500-10 0q-5 3.500-10 0z" fill="${color}" ${INK}/><rect x="-1.500" y="-18" width="10" height="7" rx="3.500" fill="#0b1030"/><circle cx="2" cy="-14.500" r="1.400" fill="#fff"/><circle cx="6" cy="-14.500" r="1.400" fill="#fff"/>${more}`;
const ME = who("var(--me)", `<path d="M-6 -40h12l-6 8z" fill="#fff" ${INK}/>`), FOE = `<g transform="scale(-1 1)">${who("#c9d3f5")}</g>`;
const ROLLER = `<path d="M8-8l10-8v-6" fill="none" stroke="#0b1030" stroke-width="3"/><rect x="11" y="-32" width="15" height="10" rx="4" fill="${GREEN}" ${INK}/>`, SICK = who(GREEN, ROLLER);
const FLOOR: Part = ['<path d="M8 66h104l8 12H0z" fill="#ffffff2e"/><path d="M8 66h104" stroke="#fff9" stroke-width="2.500"/>', [0, 0, 0]];
const BALL = `<circle r="4.500" fill="var(--me)" ${INK}/>`, GUN = `<path d="M8-13h13v4H14v4H9z" fill="#ffd34d" ${INK}/>`;
const BLOT = (c: string) => `<path d="M0-12c4-4 7 1 10-3 3-2 6 2 3 5-3 3 3 5 5 7 2 3-3 6-6 3-3-1-1 6-5 8s-6-2-7-5-5 2-8 0-2-5 1-7-5-4-4-7 7-1 11-1z" fill="${c}" ${INK}/>`;
const STAR = `<path d="M0-11l3.300 7 7.700 1-5.600 5.300L6.800 10 0 6.200-6.800 10l1.400-7.700L-11-3l7.700-1z" fill="#ffd34d" ${INK}/>`;
const FLAG = (c: string) => `<path d="M0 0V-34" stroke="#0b1030" stroke-width="7" stroke-linecap="round"/><path d="M0 0V-34" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M1-34l18 6-18 7z" fill="${c}" ${INK}/>`;
const plus = (text: string) => `<text text-anchor="middle" y="6" font-size="19" font-weight="900" font-family="var(--title)" fill="#fff" stroke="#0b1030" stroke-width="5" paint-order="stroke" stroke-linejoin="round">${text}</text>`;
const CAN = `<path d="M-7-9H7V9H-7z" fill="#40c9a2" ${INK}/><path d="M-7-3H7v5H-7z" fill="#fff"/>`;
/** Comes up at this moment, and is away a little later. */
const pop = (art: string, x: number, y: number, at: number, long = 0.24): Part => [art, [0, x, y, 0, 0], [at, x, y + 4, 0, 0], [at + 0.06, x, y, -6, 1.35], [at + 0.11, x, y, 0, 1.1], [at + long, x, y - 5, 0, 1.1], [Math.min(0.99, at + long + 0.05), x, y - 7, 0, 0], [1, x, y, 0, 0]];
/** You shoot somebody, who goes up in paint. `from` is when. */
const shot = (from: number, x = 94): Part[] => [
  [FOE, [0, x, 66], [from + 0.1, x, 66], [from + 0.18, x + 9, 58, 45], [from + 0.22, x + 9, 66, 80, 1, 0], [0.94, x, 66, 0, 0, 0], [1, x, 66]],
  [BALL, [0, 42, 55, 0, 0], [from, 42, 55, 0, 0], [from + 0.01, 42, 55], [from + 0.1, x - 8, 55], [from + 0.11, x - 8, 55, 0, 0], [1, 42, 55, 0, 0]],
];
/** Somebody walks onto a place, and it gets their colour. */
const PLACE: Part[] = [FLOOR, ['<ellipse rx="25" ry="6.500" fill="#0b103066" stroke="#fff" stroke-width="3" stroke-dasharray="6 5"/>', [0, 72, 70]], ['<ellipse rx="25" ry="6.500" fill="var(--me)" stroke="#fff" stroke-width="3"/>', [0, 72, 70, 0, 0, 0], [0.3, 72, 70, 0, 0], [0.55, 72, 70], [0.95, 72, 70], [1, 72, 70, 0, 1, 0]]];
const WALK: Part = [ME, [0, 16, 66], [0.28, 72, 68, 8], [0.34, 72, 68], [0.94, 72, 68], [0.95, 72, 68, 0, 1, 0], [0.96, 16, 66, 0, 1, 0], [1, 16, 66]];

export const FILMS: Record<string, Part[]> = {
  // One of them turns green, and then it is about you.
  infected: [FLOOR, [FOE, [0, 58, 66], [0.24, 58, 66], [0.26, 58, 66, 0, 1, 0], [0.97, 58, 66, 0, 1, 0], [1, 58, 66]], [SICK, [0, -14, 66], [0.24, 30, 66, 8], [0.36, 30, 66], [0.62, 62, 66, 8], [0.95, 140, 66, 8], [1, 140, 66, 0, 1, 0]],
    [who(GREEN), [0, 58, 66, 0, 1, 0], [0.24, 58, 66, 0, 1, 0], [0.27, 58, 66, 0, 1.25], [0.34, 58, 66], [0.6, 88, 66, 8], [0.88, 140, 66, 8], [1, 140, 66, 0, 1, 0]], pop(BLOT(GREEN), 58, 34, 0.24, 0.12), [ME, [0, 88, 66], [0.36, 88, 66], [0.42, 86, 60, -6], [0.48, 90, 66, 14], [0.74, 142, 66, 14], [0.98, 142, 66, 0, 1, 0], [1, 88, 66]]],
  // Hit, and then you have to go there.
  tags: [FLOOR, ...shot(0.1, 90), [BLOT("#ffd34d"), [0, 92, 58, 0, 0], [0.28, 92, 58, 0, 0], [0.36, 92, 56, 20, 0.95], [0.56, 92, 54, -10, 0.85], [0.6, 92, 50, 0, 0], [1, 92, 58, 0, 0]], [`<g>${ME}${GUN}</g>`, [0, 24, 66], [0.36, 24, 66], [0.58, 88, 66, 8], [0.88, 88, 66], [0.98, 24, 66], [1, 24, 66]], pop(plus("+1"), 88, 16, 0.6)],
  flags: [FLOOR, ['<ellipse rx="16" ry="4.500" fill="var(--me)" stroke="#fff" stroke-width="2.500"/>', [0, 20, 70]], [FLAG("#c9d3f5"), [0, 98, 66], [0.36, 98, 66], [0.42, 88, 58, -12], [0.8, 14, 58, -12], [0.94, 14, 58, -12], [0.95, 14, 58, 0, 0], [0.97, 98, 66, 0, 0], [1, 98, 66]], [ME, [0, 22, 66], [0.36, 92, 66, 8], [0.42, 92, 66], [0.8, 22, 66, -10], [0.86, 22, 66], [1, 22, 66]], pop(STAR, 44, 22, 0.78, 0.16)],
  zones: [...PLACE, WALK, pop(STAR, 72, 18, 0.55), [FLAG("var(--me)"), [0, 100, 68, 0, 0], [0.5, 100, 68, 0, 0], [0.6, 100, 68, 6, 1.1], [0.94, 100, 68], [0.98, 100, 68, 0, 0], [1, 100, 68, 0, 0]]],
  hill: [...PLACE, WALK, [STAR, [0, 72, 14, -8, 1], [0.3, 72, 12, 8, 1.1], [0.6, 72, 14, -8, 1.1], [0.8, 72, 12, 8, 1.1], [1, 72, 14, -8, 1]], pop(plus("+1"), 100, 34, 0.44, 0.14), pop(plus("+1"), 100, 34, 0.7, 0.14)],
  // Every hit, and the next gun is larger.
  ladder: [FLOOR, ...shot(0.26), [ME, [0, 24, 66], [0.26, 24, 66], [0.29, 20, 66, -6], [0.36, 24, 66], [1, 24, 66]], [GUN, [0, 24, 66], [0.4, 24, 66], [0.44, 24, 66, 0, 0], [1, 24, 66, 0, 0]], [`<path d="M4-16h20v5h7v5H18l-3 7H8z" fill="#ff7ad9" ${INK}/>`, [0, 24, 66, 0, 0], [0.42, 24, 64, 0, 0], [0.5, 24, 64, -8, 1.4], [0.58, 24, 64, 0, 1.15], [0.95, 24, 64, 0, 1.15], [1, 24, 64, 0, 0]], pop('<path d="M0-12 12 1H5v11H-5V1h-7z" fill="#7dff8f" stroke="#0b1030" stroke-width="3" stroke-linejoin="round"/>', 36, 20, 0.44)],
  lastball: [FLOOR, ...shot(0.26), [`<g>${ME}${GUN}</g>`, [0, 24, 66], [0.26, 24, 66], [0.29, 20, 66, -6], [0.36, 24, 66], [1, 24, 66]], [BALL, [0, 24, 14, 0, 1.3], [0.25, 24, 14, 0, 1.3], [0.27, 24, 14, 0, 0], [0.5, 94, 40, 0, 0], [0.54, 94, 34, 0, 1.3], [0.74, 24, 14, 0, 1.6], [0.8, 24, 14, 0, 1.3], [1, 24, 14, 0, 1.3]]],
  // The can hits, and all of their stars are gone.
  sticks: [FLOOR, [FOE, [0, 94, 66], [0.38, 94, 66], [0.46, 98, 66, 14], [0.56, 94, 66], [1, 94, 66]], [ME, [0, 22, 66], [0.12, 18, 66, -10], [0.2, 26, 66, 10], [0.3, 22, 66], [1, 22, 66]], [CAN, [0, 34, 48], [0.12, 28, 44, -30], [0.27, 62, 18, 160], [0.38, 90, 46, 300], [0.39, 90, 46, 300, 0], [0.94, 34, 48, 0, 0], [1, 34, 48]], pop(BLOT("#40c9a2"), 92, 50, 0.37, 0.12),
    ...[0, 1, 2].map((i): Part => [STAR, [0, 76 + i * 17, 18, 0, 0.62], [0.4, 76 + i * 17, 18, 0, 0.62], [0.62 + i * 0.04, 60 + i * 26, 4 + i * 6, 200, 0.8], [0.72, 50 + i * 34, 90, 400, 0.6], [0.73, 76 + i * 17, 18, 0, 0], [0.94, 76 + i * 17, 18, 0, 0], [1, 76 + i * 17, 18, 0, 0.62]])],
};
FILMS.battle = FILMS.zones;

/** Starts a film. `me` is your colour. It stops by itself when it leaves the page. */
export function filmOf(goal: string, me: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 120 80"); svg.setAttribute("class", "gh-film own"); svg.setAttribute("aria-hidden", "true"); svg.style.setProperty("--me", me);
  for (const [art, ...keys] of FILMS[goal]) {
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g"), css = ([, x, y, turn = 0, size = 1]: Key) => `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${size})`;
    g.innerHTML = art; svg.append(g);
    if (keys.length < 2) { g.style.transform = css(keys[0]); continue; }
    g.animate(keys.map((k) => ({ offset: k[0], transform: css(k), opacity: String(k[5] ?? 1), easing: "ease-in-out" })), { duration: 3000, iterations: Infinity });
  }
  return svg;
}
