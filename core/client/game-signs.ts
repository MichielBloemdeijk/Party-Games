import type { Law } from "../shared/laws.ts";
import { el } from "./dom.ts";

// Drawn symbols for buttons and scores. One colour, inside an SVG of 24 by 24, in the style of the icons in game.json.

const HAND = '<path d="M5.600 11.200h13.800v4a7.300 7.300 0 0 1-7.300 7.300c-3 0-5-1.300-6.400-3.700L2.300 13c-.9-1.600 1.400-3 2.500-1.600l.8 1z"/>', finger = (x: number, y: number, to = 13) => `<rect x="${x}" y="${y}" width="3" height="${to - y}" rx="1.500"/>`;
export const SIGNS = {
  dash: '<path d="M10 3h5l8 9-8 9h-5l7-9z"/><path d="M4 3h4l7 9-7 9H4l6.500-9z" opacity=".7"/><path d="M0 7h4v2.500H0zM0 14.500h4V17H0z" opacity=".5"/>',
  push: `${HAND}${finger(5.6, 4.6)}${finger(9.2, 1.8)}${finger(12.8, 2.2)}${finger(16.4, 5)}`,
  grab: `<path d="M4 9.500A2.500 2.500 0 0 1 8.200 8a2.300 2.300 0 0 1 4-.8 2.300 2.300 0 0 1 4 .8A2.400 2.400 0 0 1 20.500 10v5.500a7 7 0 0 1-7 7h-2.200a7 7 0 0 1-6-3.500L2.600 14c-.6-1.200.3-2.400 1.400-2.400z"/><path d="M2 1.500h20V5H2z" opacity=".6"/>`,
  five: `${HAND}${finger(5.6, 4.6)}${finger(9.2, 1.8)}${finger(12.8, 2.2)}${finger(16.4, 5)}<path d="M20 1l1 2.500L23.500 4.500 21 5.500 20 8l-1-2.500-2.500-1L19 3.500z" opacity=".7"/>`,
  kick: '<path d="M6 1h8v10.500l6 2.700c2.400 1.100 3 2.400 3 4.800H6z"/><path d="M6 20h17v3H6z" opacity=".6"/><path d="M0 8h4v2.500H0zM1.500 13h2.500v2.500H1.500z" opacity=".5"/>',
  jump: '<path d="M12 1l9 10h-5.500v6h-7v-6H3z"/><path d="M4 19.500h16V23H4z" opacity=".6"/>',
  launch: '<path fill-rule="evenodd" d="M12 0c3.600 3 5 6.600 5 10v7H7v-7c0-3.400 1.400-7 5-10zM10 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0z"/><path d="M6 11l-4 5v5l4-3zM18 11l4 5v5l-4-3zM9 18h6l-3 6z" opacity=".65"/>',
  boo: '<path fill-rule="evenodd" d="M3 22.500V11a9 9 0 0 1 18 0v11.500l-3.500-3-2.700 3-2.800-3-2.800 3-2.700-3zM7.500 10a1.700 2.300 0 1 0 3.400 0a1.700 2.300 0 1 0-3.400 0zM13.100 10a1.700 2.300 0 1 0 3.400 0a1.700 2.300 0 1 0-3.400 0zM9.500 14.500h5c0 3.400-5 3.400-5 0z"/>',
  dodge: '<path d="M2 19C2 10 7 6.500 13.500 6.500V1.500L23 9.700l-9.500 8.200v-5C9 12.900 5 14 2 19z"/>',
  cut: '<g fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"><circle cx="6" cy="18.500" r="3"/><circle cx="18" cy="18.500" r="3"/><path d="M7.600 15.800L17 2M16.400 15.800L7 2"/></g>',
  chute: '<path d="M1 11a11 10 0 0 1 22 0c-2-1.600-4-1.600-5.500 0-1.700-1.600-3.800-1.600-5.500 0-1.700-1.600-3.800-1.600-5.500 0C5 9.400 3 9.400 1 11z"/><path d="M2.500 12.500l8 7M21.500 12.500l-8 7M12 12.500v6" stroke="currentColor" stroke-width="1.500" fill="none"/><circle cx="12" cy="20.500" r="2.800"/>',
  look: '<path fill-rule="evenodd" d="M0 12c3.300-5.400 7.500-8 12-8s8.700 2.600 12 8c-3.300 5.400-7.500 8-12 8S3.300 17.400 0 12zM7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0z"/><circle cx="12.800" cy="11.200" r="2.600"/>',
  spray: '<path d="M8 7h7a2.500 2.500 0 0 1 2.500 2.500V21A2.500 2.500 0 0 1 15 23.500H8A2.500 2.500 0 0 1 5.500 21V9.500A2.500 2.500 0 0 1 8 7zM9.500 3h4v3h-4z"/><path d="M9 0h9v3H9z"/><path d="M19.500 1l4.500-1v5l-4.500-1.500zM20 7l3.500 2-1 1.500L19.300 8z" opacity=".6"/>',
  cheers: '<path fill-rule="evenodd" d="M4 7h12v2h3.500A2.500 2.500 0 0 1 22 11.500v5a2.500 2.500 0 0 1-2.500 2.500H16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM16 11.500v5h3.500v-5z"/><path d="M4 5.500a3 3 0 0 1 4.500-3 3 3 0 0 1 5 0A3 3 0 0 1 16 5.500z" opacity=".65"/>',
  cover: '<path fill-rule="evenodd" d="M12 .5l10 3.500v7.500c0 6-4 10-10 12.500C6 21.500 2 17.500 2 11.500V4zM12 4v16c4.300-2 7-5 7-9V6.400z"/>',
  magnet: '<path d="M2 9h6.500v4a3.500 3.500 0 0 0 7 0V9H22v4a10 10 0 0 1-20 0z"/><path d="M2 1.500h6.500V7H2zM15.500 1.500H22V7h-6.500z" opacity=".6"/>',
  turn: '<path d="M12 2a10 10 0 1 1-9.500 7l3.800 1.200A6 6 0 1 0 12 6v4.200L4.800 5 12 0z"/>',
  photo: '<path fill-rule="evenodd" d="M8 3h8l2 3h3.500A2.500 2.500 0 0 1 24 8.500v11a2.500 2.500 0 0 1-2.500 2.500h-19A2.500 2.500 0 0 1 0 19.500v-11A2.500 2.500 0 0 1 2.500 6H6zM6.500 13.500a5.500 5.500 0 1 0 11 0a5.500 5.500 0 1 0-11 0z"/><circle cx="12" cy="13.500" r="3"/>',
  swap: '<path d="M8 1v4.500h15v5H8V15L0 8z"/><path d="M16 23v-4.500H1v-4h6l3 2.500v-3.500h6V9l8 7z" opacity=".7"/>',
  aim: '<path fill-rule="evenodd" d="M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0zM5.500 12a6.500 6.500 0 1 0 13 0a6.500 6.500 0 1 0-13 0z"/><path d="M10.500 0h3v7h-3zM10.500 17h3v7h-3zM0 10.500h7v3H0zM17 10.500h7v3h-7z"/>',
  sausage: '<path d="M3.500 16.500c-2 2-2 4.500-.5 6s4 1.500 6-.5L20.500 10.500c2-2 2-4.500.5-6s-4-1.500-6 .5z"/><path d="M20 5l3-4M4 19l-3.500 3.500" stroke="currentColor" stroke-width="2.200"/><path d="M1 8q5-6 9-6" fill="none" stroke="currentColor" stroke-width="2" opacity=".55"/>',
  cloud: '<path d="M6.500 20A6 6 0 0 1 5.300 8.200 7.500 7.500 0 0 1 19.700 9.800 5.200 5.200 0 0 1 18.500 20z"/>',
  wait: '<path d="M4 0h16v3h-1.500c0 5-2.500 7-4.500 9 2 2 4.500 4 4.500 9H20v3H4v-3h1.500c0-5 2.500-7 4.500-9C8 10 5.500 8 5.500 3H4z"/>',
  pull: '<path d="M0 12l8-8v5h16v6H8v5z"/>',
  hit: '<path d="M12 0l2.800 7L22 3.500 18 10l6 3.500-7 1.300 2 7.200-6-4.500L8 24l-.5-7L0 17l5.500-5L1 6l7.500 1.500z"/>',
  shoot: '<path d="M1 6h20v3h2v4h-9.500l-1 3H9l-1.500 7H1.500l2-9H1z"/>',
  bomb: '<circle cx="10" cy="14.500" r="9"/><path d="M14 3.500l5 5-2.500 2.500-5-5z"/><path d="M18 5q1-4 5-3" fill="none" stroke="currentColor" stroke-width="2" opacity=".7"/>',
  star: '<path d="M12 .5l3.500 7.600 8.300 1-6.100 5.700 1.600 8.200L12 19l-7.300 4 1.600-8.200L.2 9.100l8.300-1z"/>',
  heart: '<path d="M12 22.500C5 17 .8 13 .8 7.800A6 6 0 0 1 12 4.700a6 6 0 0 1 11.200 3.100C23.200 13 19 17 12 22.500z"/>',
  crown: '<path d="M1 5l6 4.500L12 1l5 8.500L23 5l-2.500 13h-17z"/><path d="M3.500 19.500h17V23h-17z" opacity=".75"/>',
  skull: '<path fill-rule="evenodd" d="M12 1a10 10 0 0 1 10 10c0 3.500-1.700 5.700-4 7v4.500h-3V20h-1.500v2.500h-3V20H9v2.500H6V18c-2.300-1.300-4-3.500-4-7A10 10 0 0 1 12 1zM5.500 12a2.700 2.700 0 1 0 5.400 0a2.700 2.700 0 1 0-5.400 0zM13.100 12a2.700 2.700 0 1 0 5.400 0a2.700 2.700 0 1 0-5.400 0z"/>',
  flag: '<path d="M3 1h3v22.500H3z"/><path d="M7.500 2c5-2 8 3 14.500.5v11C15.500 16 12.500 11 7.500 13z"/>',
  menu: '<path d="M5 4h17l-1 4H4zM4 10h17l-1 4H3zM3 16h17l-1 4H2z"/>',
  mouse1: '<path fill-rule="evenodd" d="M12 1a8 8 0 0 1 8 8v6a8 8 0 0 1-16 0V9a8 8 0 0 1 8-8zm1.200 2.200V10H18V9a6 6 0 0 0-4.800-5.800zM6 12v3a6 6 0 0 0 12 0v-3z"/>',
  mouse2: '<path fill-rule="evenodd" d="M12 1a8 8 0 0 1 8 8v6a8 8 0 0 1-16 0V9a8 8 0 0 1 8-8zm-1.200 2.200V10H6V9a6 6 0 0 1 4.800-5.800zM6 12v3a6 6 0 0 0 12 0v-3z"/>',
};
export type Sign = keyof typeof SIGNS;

const svg = (inside: string) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${inside}</svg>`;
/** A symbol from the list, or the inside of any other SVG of 24 by 24. */
export const sign = (what: Sign | (string & {}), className = ""): HTMLElement => el("i", { className: `gh-sign ${className}`, innerHTML: svg(SIGNS[what as Sign] ?? what) });

/** Which symbol fits a word on a button. The first that is found counts. */
const WORDS: [RegExp, Sign][] = [
  [/five|hand up/, "five"], [/boo/, "boo"], [/flip/, "magnet"], [/launch|rocket/, "launch"], [/dash|sprint|run/, "dash"], [/dodge|roll/, "dodge"], [/kick/, "kick"], [/jump|leap|climb/, "jump"],
  [/\bcut\b/, "cut"], [/open|chute/, "chute"], [/grab|hold|let go|take|pick|\beat\b/, "grab"], [/push|shove/, "push"], [/look/, "look"], [/spray|brake/, "spray"], [/cheers|drink/, "cheers"], [/cover|shield|block|barrier/, "cover"],
  [/turn|spin/, "turn"], [/pose|photo/, "photo"], [/swap/, "swap"], [/sausage|throw/, "sausage"], [/cloud/, "cloud"], [/wait|chew|reload/, "wait"], [/pull/, "pull"], [/shoot|fire|gun/, "shoot"], [/bomb|blast/, "bomb"], [/aim/, "aim"], [/hit|smash|punch|swing/, "hit"],
];
/** The symbol for a word like "Push". */
export function signFor(word: string): Sign {
  // "Hold: spray" is about spraying.
  const w = word.toLowerCase().replace(/^hold: /, "");
  return WORDS.find(([r]) => r.test(w))?.[1] ?? "star";
}

/** A symbol for every law of core/shared/laws.ts. */
export const LAW_SIGNS: Record<Law, string> = {
  rink: '<path d="M4 1h7v9l8 3c2 .8 3 2 3 4H4z"/><path d="M1 20.500h19c2 0 3-1 3-2.500h-2c0 .6-.4.700-1 .700H1zM6 17h2.500v3H6zM16 17h2.500v3H16z" opacity=".7"/>',
  tiny: '<path d="M12 9a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM8.500 10h7v7h-1.300v5H9.800v-5H8.500z" transform="translate(5.500 9) scale(.55)"/><path d="M1 1h3l5 5V2.500h3V11H3.500V8H7L1 3zM23 1h-3l-5 5V2.500h-2V11h7.500V8H17l6-5z" opacity=".75"/>',
  huge: '<path d="M12 6.500a3.200 3.200 0 1 1 0-6.400 3.200 3.200 0 0 1 0 6.400zM6.500 7.500h11v8.500h-2V24h-7v-8H6.500z"/><path d="M0 8h2.500v-3L6 9.500 2.500 14v-3H0zM24 8h-2.500v-3L18 9.500l3.500 4.500v-3H24z" opacity=".6" transform="translate(0 2)"/>',
  coffee: '<path fill-rule="evenodd" d="M2 9h15v2h2.500a3.500 3.500 0 0 1 0 8H16a5 5 0 0 1-4.500 3.500h-4A5.500 5.500 0 0 1 2 17zM17 13.500v3h2.300a1.500 1.500 0 0 0 0-3z"/><path d="M5 1q2 2 0 6M9.500 1q2 2 0 6M14 1q2 2 0 6" fill="none" stroke="currentColor" stroke-width="2" opacity=".6"/>',
  rubber: '<path d="M4 20l16-3.500v3L4 23zM4 13.500L20 10v3L4 16.500zM4 7L20 3.500v3L4 10z"/><path d="M4 9.500l16 3v-2L4 7zM4 16l16 3v-2L4 13.500z" opacity=".55"/>',
  bob: '<path d="M12 11a5 5 0 1 1 0-10 5 5 0 0 1 0 10zM3 23a9 10 0 0 1 18 0z"/><path d="M3.500 9.500a3 3 0 1 1 0-6M20.500 9.500a3 3 0 1 0 0-6" opacity=".6"/>',
  loud: '<path d="M7 5h10l3.500 14h-17zM10 1h4v3h-4z"/><circle cx="12" cy="21" r="2.500" opacity=".7"/>',
  cuffs: '<path fill-rule="evenodd" d="M.5 14.500a6 6 0 1 0 12 0 6 6 0 1 0-12 0zm3 0a3 3 0 1 1 6 0 3 3 0 1 1-6 0zM11.500 9.500a6 6 0 1 0 12 0 6 6 0 1 0-12 0zm3 0a3 3 0 1 1 6 0 3 3 0 1 1-6 0z"/>',
  silent: '<path d="M1 8.500h5L13 3v18l-7-5.500H1z"/><path d="M15.500 8l2-2 6 6.500-6 6-2-2 2.200-4z" opacity="0"/><path d="M15 8.500L17 6.500l3 3 2.500-3 1.500 2-2.500 3.500 2.500 3-2 2-2.500-3-3 3-2-2 3-3.500z"/>',
  wrong: '<path d="M0 7l6-6v4h12v4H6v4zM24 17l-6 6v-4H6v-4h12v-4z"/>',
  swap: '<path d="M12 2a10 10 0 0 1 9.500 7L24 8.500 20.500 15 15 10.500l3-.7A6.500 6.500 0 0 0 7 7.600L4.500 5A10 10 0 0 1 12 2z"/><path d="M12 22a10 10 0 0 1-9.500-7L0 15.500 3.500 9 9 13.500l-3 .7a6.500 6.500 0 0 0 11 2.200l2.500 2.600A10 10 0 0 1 12 22z" opacity=".7"/>',
  dark: '<path d="M14.500 1A11 11 0 1 0 23 15.500 9 9 0 0 1 14.500 1z"/>',
  statues: '<path d="M3 3h6.500v18H3zM14.500 3H21v18h-6.500z"/>',
  cold: '<path d="M12 1c4 6 7 9 7 13.500a7 7 0 0 1-14 0C5 10 8 7 12 1z"/><path d="M1 3l4 3-1 1.500-4-2.500zM23 3l-4 3 1 1.500 4-2.500z" opacity=".6"/>',
  snitch: '<path d="M1 9h5l12-6.500v18L6 14.500l1.500 7H4L2.500 15H1z"/><path d="M20 7.500a5 5 0 0 1 0 8z" opacity=".65"/>',
  pass: '<path d="M9 1h11a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H9z" opacity=".6"/><path d="M0 12l7-6v4h9v4H7v4z"/>',
};
