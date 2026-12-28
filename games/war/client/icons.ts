import { drawing } from "../../../core/client/drawing.ts";
import { el } from "../../../core/client/dom.ts";
import { KINDS, type Find, type Kind } from "../map.ts";

// All on a square of 24, filled with the colour of the text around it.
const PATHS = {
  energy: "M13.5 1 4 13.5h6L8.5 23 20 9.5h-7z",
  minerals: "M7 3h10l5 6.5L12 22 2 9.5zM7.9 5 5 8.7h4.3L10.7 5zM13.3 5l1.4 3.7H19L16.1 5zM5.7 10.7 10 16.2l-1.7-5.5zM15.7 10.7 14 16.2l4.3-5.5z",
  science: "M9 2h6v2h-1v5.5l6 9.7A2 2 0 0 1 18.3 22H5.7A2 2 0 0 1 4 19.2l6-9.7V4H9zM9.2 14l-2.4 4h10.4l-2.4-4z",
  fleet: "M12 1.5 14.5 8 22 15v2.5l-7-2 -.5 4 2.5 1.5v1.5h-10V21l2.5-1.5-.5-4-7 2V15l7.5-7z",
  star: "m12 1.5 3.1 6.9 7.4.8-5.5 5 1.5 7.3L12 17.8l-6.5 3.7L7 14.2l-5.5-5 7.4-.8z",
  crown: "M2 6.5 7.2 11 12 3l4.8 8L22 6.5 20 18H4zM4 19.5h16V22H4z",
  planet: "M12 5a7 7 0 0 1 6.6 4.6c2.7-.6 4.7-.5 5.2.5.8 1.6-2.8 4.6-7.8 7-5.2 2.5-10.2 3.5-11 1.8-.5-1 .6-2.6 2.7-4.3A7 7 0 0 1 12 5zM5.7 16.6c1.4.2 4.3-.6 8.2-2.4 4-1.9 6.4-3.7 7.1-4.9-.5-.1-1.2-.1-2.1.1",
  law: "M5 2h11l4 4v16H5zM8 8v1.8h9V8zm0 4v1.8h9V12zm0 4v1.8h5V16z",
  idea: "M12 1.5a7.5 7.5 0 0 1 4.3 13.6c-.8.6-1.3 1.4-1.3 2.4H9c0-1-.5-1.8-1.3-2.4A7.5 7.5 0 0 1 12 1.5zM9 19h6v1.5L13.5 22.5h-3L9 20.5z",
  deal: "M7 4 1.5 9.5 7 15v-3.5h10v-4H7zM17 9v3.5H7v4h10V20l5.5-5.5z",
  shield: "M12 1.5 21 5v6.5c0 5.5-3.7 9.3-9 11-5.3-1.7-9-5.5-9-11V5z",
  hammer: "m13.5 2 7 4.5-2 3-2.3-1.4L8.7 21a2.2 2.2 0 0 1-3.7-2.3L12.4 6 10 4.5z",
  target: "M11 1h2v3.1A8 8 0 0 1 19.9 11H23v2h-3.1A8 8 0 0 1 13 19.9V23h-2v-3.1A8 8 0 0 1 4.1 13H1v-2h3.1A8 8 0 0 1 11 4.1zm1 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  clock: "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1.2 4v7l5.2 3.2 1.1-1.9-3.9-2.4V6z",
  map: "M9 3 2 5.5V21l7-2.5 6 2.5 7-2.5V3l-7 2.5zM8.5 5.8v10.7L4 18V7zM15.5 7.5 20 6v10.5L15.5 18z",
  menu: "M3 5h18v2.8H3zm0 5.6h18v2.8H3zm0 5.6h18V19H3z",
  help: "M12 2.5c4 0 6.5 2.2 6.5 5.4 0 2.4-1.4 3.7-2.9 4.8-1.3 1-1.9 1.6-1.9 3.1h-3.6c0-2.9 1.2-4 2.8-5.2 1.2-.9 1.9-1.5 1.9-2.6 0-1.3-1-2.2-2.7-2.2-1.8 0-2.9 1-3.1 2.9H5.3C5.5 4.9 8 2.5 12 2.5zM10 18h4v3.8h-4z",
  check: "m9.5 19.5-7-7 2.7-2.7 4.3 4.3L18.8 4.8l2.7 2.7z",
  home: "M12 2.5 22.5 12H19v9h-5v-6h-4v6H5v-9H1.5z",
  ship: "M12 2c3 2.2 4.5 5.7 4.5 9.5V15l3 3v3l-5-1.5h-5L4.5 21v-3l3-3v-3.5C7.5 7.7 9 4.2 12 2zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  fuel: "M12 1.5c1 4 6.5 7 6.5 13a6.5 6.5 0 0 1-13 0c0-2.5 1-4.2 2.3-5.7.4 1.5 1 2.3 2 2.9C9.3 8 10 4.5 12 1.5z",
  steel: "M6 5h12l2 6h-16zM2.5 13h9l1.5 6H1zM13.5 13h8L23 19h-8z",
  spice: "M12 2 14 8l6-2-3 5.5 5 3.5-6 1 .5 6-4.5-4-4.5 4 .5-6-6-1 5-3.5L4 6l6 2z",
  coral: "M10.5 22v-7.5L5 11V5.5h2.5V9.5l3 2V2H13v7.5l3.5-2.2V3H19v5.7L13 13v3l4.5-2.5v-2H20v3.5l-7 4v3z",
  relic: "M12 2l8 5v2H4V7zM5.5 10.5H8V18H5.5zm5.2 0h2.6V18h-2.6zm5.3 0h2.5V18H16zM3.5 19.5h17V22h-17z",
  honk: "M3 9h4l8-5v16l-8-5H3zM17 8.2c1.6.8 2.5 2.2 2.5 3.8s-.9 3-2.5 3.8zM18.5 4.6c2.9 1.4 4.5 4.2 4.5 7.4s-1.6 6-4.5 7.4l-.9-1.9c2.1-1.1 3.4-3.1 3.4-5.5s-1.3-4.4-3.4-5.5z",
  wave: "M8 21c-2.6-1-4.2-3.6-5.5-6.6-.5-1.3 1-2.2 2-1.2l2 2L4.3 7c-.4-1.4 1.6-2 2.1-.7L9 12 8.2 4.4c-.1-1.5 2-1.7 2.2-.2l1.2 7.6.8-7.2c.2-1.4 2.2-1.2 2.1.2l-.2 8 2-5.4c.5-1.3 2.4-.7 2 .7l-2.2 8.5C15 20.500 11.800 22.400 8 21zM19.500 2.500c1.800.800 2.900 2.300 3.200 4.200l-1.600.3c-.3-1.500-1-2.400-2.300-3z",
  helm: "M21.8 2.200c.7 4.300-.6 7.900-3.700 10.900l-1.300 1.100.7 4.300-3.400 3.300-1.500-4.600-4.800-4.800L3.200 10.900l3.300-3.400 4.300.7 1.100-1.300C14.900 3.800 17.500 1.600 21.800 2.200zM15.700 6.100a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zM6.300 14.600l1.300 1.300-4.300 4.300-1.300-1.300zM9.300 17.600l1.300 1.300-3 3-1.300-1.300zM3.300 12.900l1.300 1.300-2 2-1.300-1.300z",
} as const;
export type Icon = keyof typeof PATHS;
export const icon = (name: Icon): SVGSVGElement => { const s = drawing(`hud-${name}`, () => ({ viewBox: "0 0 24 24", svg: `<path fill="currentColor" fill-rule="evenodd" d="${PATHS[name]}"/>` })); s.setAttribute("class", `ico ${name}`); return s; };
export const FIND_ICONS: Record<Find, Icon> = { fuel: "fuel", steel: "steel", spice: "spice", coral: "coral", relic: "relic" };
/** A number with what it is about. */
export const amount = (n: number | string, what: Icon): HTMLElement => el("span", { className: `amt ${what}` }, String(n), icon(what));
export const NAMES = { energy: "energy", minerals: "minerals", science: "science" } as const satisfies Record<Kind, string>;
export const eachKind = <T>(f: (k: Kind) => T): T[] => KINDS.map(f);
