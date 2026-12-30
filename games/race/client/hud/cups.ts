import { CUPS, cupOf, type Cup } from "../../cups.ts";
import type { Content } from "../../spec.ts";
import { el } from "../../../../core/client/dom.ts";

// The menu knows nothing about cups: it shows a card for every level, and a line about the one that is chosen. So it gets levels that suit the mode.
// One race is on a track, and then every card says to which cup it belongs. A Grand Prix is a whole cup, and then there is one card for each of them.

const racesOf = (c: Content | null, mode: string): number => Math.floor(c?.modes[mode]?.races ?? 1);
/** Is it about whole cups in this mode, and not about one track? */
export const wholeCups = (c: Content | null, mode: string): boolean => racesOf(c, mode) > 1;
/** The names of the tracks that a match drives, in their order. The console can ask for fewer or more races than a cup has tracks. */
const drives = (c: Content, cup: Cup, races: number): string[] => { const ids = cup.tracks.filter((id) => c.levels[id]); return ids.length ? Array.from({ length: races }, (_, i) => c.levels[ids[i % ids.length]].name) : []; };
const list = new Intl.ListFormat("en-GB");
let from: Content | null = null, key = "", made: Content | null = null;

/** The content for the menu. */
export function withCups(c: Content, mode: string, level: string): Content {
  const whole = wholeCups(c, mode), races = racesOf(c, mode), now = whole ? `${races} ${level}` : "tracks";
  if (from === c && key === now) return made!;
  const levels: Content["levels"] = {}, there = (cup: Cup) => cup.tracks.filter((id) => c.levels[id]);
  if (whole) for (const cup of Object.values(CUPS)) {
    const ids = there(cup); if (!ids.length) continue;
    // The card of the cup that is chosen has the name of the chosen level, so that the menu knows which one it is.
    levels[ids.includes(level) ? level : ids[0]] = { ...c.levels[ids[0]], name: cup.name, about: `${races} races in this order: ${list.format(drives(c, cup, races))}.` } as Content["levels"][string];
  }
  for (const [id, l] of Object.entries(c.levels)) { const cup = cupOf(id); if (!cup) levels[id] = l; else if (!whole) levels[id] = { ...l, about: `Race ${there(cup).indexOf(id) + 1} of the ${cup.name}.` } as typeof l; }
  document.body.classList.toggle("whole-cups", whole); signs(c, races);
  from = c; key = now; return (made = { ...c, levels });
}

const sheet = el("style");
/** What the cards need to know about their cup, for style.css. */
function signs(c: Content, races: number): void {
  if (!sheet.isConnected) document.head.append(sheet);
  const text = (s: string) => `"${s.replace(/["\\]/g, "\\$&").replace(/\n/g, "\\a ")}"`;
  sheet.textContent = Object.values(CUPS).map((cup) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">${cup.emblem}</svg>`, tracks = drives(c, cup, races).map((name, i) => `${i + 1}  ${name}`).join("\n");
    return `${cup.tracks.map((id) => `.picker .wall[data-step="place"] .pic[data-id="${id}"]`).join(", ")} { --cup: ${cup.color}; --cup-name: ${text(cup.name)}; --cup-tracks: ${text(tracks)}; --cup-sign: url("data:image/svg+xml,${encodeURIComponent(svg)}"); }`;
  }).join("\n");
}
