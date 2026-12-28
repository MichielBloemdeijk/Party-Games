import type { Sign } from "../../../core/client/game-signs.ts";
import type { Build, Gear, Kind, Material, SkinId } from "../spec.ts";

// Drawn symbols in full colour, with a thick dark line around them: what lies in the pile, and what the forge makes.

const INK = "#0b1030";
const svg = (inside: string) => `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="${INK}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round" fill="none">${inside}</g></svg>`;
/** A shape without a line: light or shade on another one. */
const flat = (d: string, fill: string, opacity = 1) => `<path d="${d}" fill="${fill}" stroke="none" opacity="${opacity}"/>`;
const part = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;

// ---------------------------------------------------------------- materials

const LOG = (c: string, cut: string) => part("M14 22L40 10Q54 8 56 20Q58 32 48 37L23 50Z", c) + flat("M20 24L42 14Q50 13 52 18L24 32Z", "#ffffff", 0.22) + `<ellipse cx="18" cy="36" rx="11" ry="14.500" fill="${cut}" transform="rotate(-14 18 36)"/><path d="M18 29q5 6 0 13q-4-5 0-13" stroke-width="3" stroke="#0b103099"/>`;
const ROCK = (c: string, light: string) => part("M8 42L14 22 32 11 51 19 57 40 45 54 19 54Z", c) + flat("M14 24L32 13.500 49 20.500 38 31 20 34Z", light) + flat("M20 34L38 31 54 40 44 52 21 52Z", "#000000", 0.12) + `<path d="M20 34L38 31M38 31L44 45" stroke-width="3" stroke="#0b103055"/>`;
const NUGGET = (c: string, light: string) => part("M9 40L17 26 31 28 37 14 53 19 57 38 45 52 18 53Z", c) + flat("M38 17L51 21 46 30 34 30Z", light) + flat("M18 29L30 31 26 40 13 40Z", light) + flat("M34 34L54 36 44 49 28 49Z", "#000000", 0.14);
const GEM = (c: string, light: string) => part("M17 12H47L59 28 32 57 5 28Z", c) + flat("M19 15H45L42 27H22Z", light) + flat("M8 28H22L30 51Z", "#ffffff", 0.2) + flat("M42 28H56L34 52Z", "#000000", 0.16) + `<path d="M7 28H57M22 28L32 55 42 28 32 13Z" stroke-width="2.500" stroke="#0b103066"/>`;
const PEARL = (c: string) => `<circle cx="32" cy="33" r="22" fill="${c}"/>` + flat("M17 27Q22 15 34 16Q26 21 22 32Q17 32 17 27Z", "#ffffff", 0.75) + flat("M52 38Q46 53 30 53Q45 48 48 33Q53 32 52 38Z", "#000000", 0.14);
const FISH = (c: string, light: string) => part("M6 33Q20 12 40 24Q46 28 48 30L59 19Q55 33 59 46L47 37Q22 54 6 33Z", c) + flat("M12 31Q22 19 36 26Q24 27 18 34Z", light) + `<circle cx="17" cy="31" r="2.800" fill="${INK}" stroke="none"/>`;
const ATOM = (c: string) => part("M20 10H44L56 32 44 54H20L8 32Z", c) + `<circle cx="32" cy="32" r="5" fill="${INK}" stroke="none"/><path d="M32 22V15M23.500 37L17.500 40.500M40.500 37L46.500 40.500" stroke-width="7"/>`;
const mix = (color: string, white: number) => "#" + [1, 3, 5].map((n) => Math.round(parseInt(color.slice(n, n + 2), 16) * (1 - white) + 255 * white).toString(16).padStart(2, "0")).join("");

/** What you dig up. The colour comes from the settings. */
export function materialIcon(m: Material, color: string, skin: SkinId): string {
  const light = mix(color, 0.45);
  if (m === "wood") return svg(LOG(color, mix(color, 0.55)));
  if (m === "stone") return svg(ROCK(skin === "dwarves" ? "#9aa3b8" : color, skin === "dwarves" ? "#d3daea" : light));
  if (m === "iron") return svg(skin === "penguins" ? FISH(color, light) : skin === "astronauts" ? ATOM(color) : NUGGET(color, light));
  return svg(skin === "penguins" ? PEARL(color) : GEM(color, light));
}

// ---------------------------------------------------------------- what the forge makes

/** The metal of every level: what it is, its light side, and its edge. */
const METAL: [string, string][] = [["#8e98ad", "#cdd5e6"], ["#a9b6cf", "#e6ecfa"], ["#ff9a4a", "#ffd2a0"], ["#3fe0c4", "#b8fff0"]];
const STICK = "#a8703c";
const pick = (a: string, b: string) => `<path d="M16 54L42 22" stroke-width="13"/><path d="M16 54L42 22" stroke="${STICK}" stroke-width="5.500"/>` + part("M12 21Q30 1 52 14Q63 24 58 47Q52 32 43 25Q30 15 12 21Z", a) + flat("M20 17Q34 7 49 17Q55 23 56.500 33Q50 24 43 20Q32 14 20 17Z", b);
const sword = (a: string, b: string) => part("M56 6L54 20 28 46 18 36 44 10Z", a) + flat("M54 9L44 13 21 36 25 40Z", b) + part("M12 32L32 52 27 56 8 37Z", "#ffc03d") + part("M17 43L21 47 11 58 5 52Z", STICK);
const fishSword = (a: string, b: string) => `<g transform="rotate(-45 32 32)">${part("M2 33Q20 17 44 25L60 16Q56 32 60 47L44 39Q20 48 2 33Z", a)}${flat("M8 31Q22 22 40 28Q24 28 14 34Z", b)}<circle cx="14" cy="31" r="2.800" fill="${INK}" stroke="none"/></g>`;
/** Drawn, and ready to shoot up to the right. */
const bow = (a: string, b: string) => `<g transform="rotate(-45 32 32)"><path d="M33 1Q62 14 58 32Q62 50 33 63" stroke-width="13"/><path d="M33 1Q62 14 58 32Q62 50 33 63" stroke="#b0683a" stroke-width="6"/><path d="M57 25Q59 32 57 39" stroke="${a}" stroke-width="7"/><path d="M33 1L13 32 33 63" stroke-width="6"/><path d="M33 1L13 32 33 63" stroke="#f3e2c0" stroke-width="2.200"/><path d="M6 32H62" stroke-width="9.500"/><path d="M6 32H60" stroke="#f3e2c0" stroke-width="4"/>${part("M58 22L76 32 58 42Z", a)}${flat("M60 26L70 31.500H60Z", b)}${part("M-4 22L8 22 15 32 8 42 -4 42 3 32Z", "#e0483a")}</g>`;
const blaster = (a: string, b: string) => part("M5 18H46L58 23V32H46L42 38H30L26 56H12L16 38H5Z", a) + flat("M9 21H45L52 24H9Z", b) + `<circle cx="21" cy="30" r="4" fill="${b}" stroke-width="3"/>`;
/** A breastplate: chest and belly plates, a round piece on each shoulder, and rivets. */
const armour = (a: string, b: string) => part("M17 16L25 12Q32 21 39 12L47 16V34Q47 41 43 45V56Q32 62 21 56V45Q17 41 17 34Z", a) + flat("M21 19L25 16Q29 22 31 22V40Q23 39 21 33Z", b, 0.8) + `<path d="M32 23V41M19 37Q32 47 45 37M22 49Q32 55 42 49" stroke-width="3.200" fill="none"/>` + part("M19 13Q4 9 3 28Q10 34 17 29Q21 21 19 13Z", b) + part("M45 13Q60 9 61 28Q54 34 47 29Q43 21 45 13Z", b) + `<circle cx="10" cy="22" r="2.400" fill="${INK}" stroke="none"/><circle cx="54" cy="22" r="2.400" fill="${INK}" stroke="none"/><circle cx="37" cy="28" r="1.800" fill="${INK}" stroke="none"/>`;
const bomb = `<circle cx="28" cy="38" r="20" fill="#3b4664"/>` + flat("M14 33Q17 22 28 21Q21 27 20 36Q14 38 14 33Z", "#8fa0cc") + part("M38 17L48 26 43 31 33 22Z", "#8e98ad") + `<path d="M44 20Q48 9 55 12" stroke-width="9"/><path d="M44 20Q48 9 55 12" stroke="#f3e2c0" stroke-width="3.500"/><path d="M56 2l1.500 6 6 1.500-5 3.500 1 6-5-3.500-5.500 3 2-6-4-4.500h6z" fill="#ffc03d" stroke-width="2.500"/>`;
const puffer = `<path d="M30 13l2-9 5 8 7-5v9l9-2-3 8 8 3-6 6" fill="#ffb84a"/><circle cx="30" cy="35" r="21" fill="#ffc94d"/>` + flat("M13 40Q30 50 47 40Q42 54 30 54Q18 54 13 40Z", "#fff3cf") + part("M49 31L61 23V46L49 39Z", "#ff9a3c") + `<circle cx="20" cy="31" r="4.500" fill="#fff" stroke-width="3"/><path d="M18 42h8" stroke-width="4"/>`;
const peek = part("M3 32Q17 11 32 11T61 32Q47 53 32 53T3 32Z", "#ffffff") + `<circle cx="32" cy="32" r="13" fill="#54d6ff"/><circle cx="32" cy="32" r="5" fill="${INK}" stroke="none"/><circle cx="37" cy="26.500" r="3.500" fill="#fff" stroke="none"/>`;
const barricade = part("M7 14L18 8 29 14V54H7Z", "#b67b42") + part("M35 14L46 8 57 14V54H35Z", "#c98b4e") + part("M4 24H60V33H4Z", "#7e5029") + part("M4 41H60V50H4Z", "#7e5029") + `<path d="M13 28.500h.1M51 28.500h.1M13 45.500h.1M51 45.500h.1" stroke="#ffc03d" stroke-width="4"/>`;
const spikes = part("M4 45H60V57H4Z", "#7e5029") + part("M8 45L15 11 22 45Z", "#d5ddf0") + part("M25 45L32 6 39 45Z", "#eef2ff") + part("M42 45L49 11 56 45Z", "#d5ddf0") + flat("M33 14L37 43H33Z", "#8e98ad") + flat("M16 19L20 43H16Z", "#8e98ad") + flat("M50 19L54 43H50Z", "#8e98ad");
const turret = part("M15 40H43L49 57H9Z", "#8e98ad") + part("M14 20Q14 8 28 8T42 20V41H14Z", "#b67b42") + part("M37 15H56V29H37Z", "#5b6684") + part("M53 12H61V32H53Z", "#8e98ad") + flat("M18 20Q18 12 27 12V37H18Z", "#ffffff", 0.25) + `<circle cx="28" cy="24" r="5" fill="#ffc03d" stroke-width="3.500"/>`;
const snowman = `<circle cx="32" cy="43" r="16" fill="#f2f8ff"/><circle cx="32" cy="22" r="12" fill="#fff"/>` + part("M20 13H44L40 3H24Z", "#46548a") + part("M34 23L52 27 34 28Z", "#ff9a3c") + `<path d="M28 20h.1M32 40v.1M32 48v.1" stroke-width="5"/>`;

/** What a skin has instead. */
const OWN: Partial<Record<SkinId, Partial<Record<Kind, (a: string, b: string) => string>>>> = { penguins: { sword: fishSword, bomb: () => puffer, turret: () => snowman }, astronauts: { bow: blaster } };
const GEAR: Record<Gear, (a: string, b: string) => string> = { pick, sword, bow, armour };
const REST: Record<Build | "bomb" | "peek", string> = { bomb, peek, barricade, spikes, turret };
/** A thing of the forge, in the metal of its level. */
export function goodIcon(k: Kind, level: number, skin: SkinId): string {
  const [a, b] = METAL[Math.max(0, Math.min(3, level))], own = OWN[skin]?.[k];
  return svg(own ? own(a, b) : k in GEAR ? GEAR[k as Gear](a, b) : REST[k as Build]);
}

// ---------------------------------------------------------------- the rest

/** A sack with a strap. */
export const BAG_ICON = svg(part("M20 20Q32 26 44 20Q58 34 55 48Q52 58 32 58T9 48Q6 34 20 20Z", "#c98b4e") + flat("M20 25Q14 34 14 45Q16 50 21 52Q17 38 25 26Z", "#ffffff", 0.3) + part("M18 8Q25 12 32 7Q39 12 46 8L44 20Q32 26 20 20Z", "#e0a566") + `<path d="M19 20Q32 27 45 20" stroke="#7e5029" stroke-width="5"/>`);
/** The big gem that a clan lives on. */
export const CORE_ICON = svg(`<path d="M32 4L49 22 43 47H21L15 22Z" fill="currentColor"/>` + flat("M32 8L22 23 26 44H30Z", "#ffffff", 0.5) + flat("M34 8L46 23 41 44H35Z", "#000000", 0.14) + part("M10 47H54L58 59H6Z", "#8e98ad"));
/** One colour, for the round buttons of the kit: 24 by 24. The kit draws any SVG, but only says so for its own names. */
export const HAMMER = '<path d="M7 1h10.500l5 4.500-2 3-4-1.500V10H7z"/><path d="M9.500 11.500H14V23H9.500z" opacity=".75"/>' as Sign;
export const BOW = '<g fill="none" stroke="currentColor" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round"><path d="M7.500 1.700Q21 3 22.300 16.500"/><path d="M7.500 1.700L6.300 17.700 22.300 16.500" stroke-width="1.500"/><path d="M3 21L15 9"/></g><path d="M13 5.500l7.500-2-2 7.500zM1 19.500l3.500-3.200 3.200 3.200L4.500 23z"/>' as Sign;
