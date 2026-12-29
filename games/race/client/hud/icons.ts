import { el } from "../../../../core/client/dom.ts";
import type { Item } from "../../items.ts";

/** One drawing per item, inside an SVG of 24 by 24. Each has a shape of its own, so that you know it from the corner of your eye. */
export const ICONS: Record<Item, string> = {
  juice: '<path d="M6.500 4.500h11l1.500 4V21a2.500 2.500 0 0 1-2.500 2.500h-9A2.500 2.500 0 0 1 5 21V8.500z"/><path d="M12.500 4.500L15 0l2.500 1-2 3.500z"/><path fill="#0b1030" d="M13.800 8.500L7.500 16h3.700l-1.200 5.500L16.500 14h-3.700z"/>',
  cone: '<path d="M10 1h4l1.700 5H8.300zM7.300 9.200h9.400l1.500 4.500H5.800zM4.900 16.800h14.200l.9 2.700H23V23H1v-3.500h3z"/><path fill="#fff" d="M8.300 6h7.400l1 3.200H7.300zM5.800 13.700h12.400l.9 3.100H4.900z"/>',
  toy: '<path d="M1 12.500l5-1.300L9.500 6h6l3.700 5 3.800 1.500V18H1z"/><path fill="#0b1030" d="M10.300 7.700h2V11H8.200zM13.800 7.700h1.200L17.200 11h-3.400z"/><circle cx="6.500" cy="18.500" r="4"/><circle cx="17.500" cy="18.500" r="4"/><g fill="#0b1030"><circle cx="6.500" cy="18.500" r="1.600"/><circle cx="17.500" cy="18.500" r="1.600"/></g><path d="M20 1.500l1.500-1L23 2.500 21 6.500l1 6h-2z"/>',
  bag: '<path fill-rule="evenodd" d="M12 .5a11.500 11.500 0 0 1 0 23 11.500 11.500 0 0 1 0-23zM12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z"/><path d="M12 6.500a5.500 5.500 0 0 1 5.500 5.500H14a2 2 0 0 0-2-2z"/>',
  tow: '<path d="M1.500 3.500h7v2.200H6.200v2h11.600v-2h-2.300V3.500h7v2.200h-2.300V9l-2.700 3H6.500L3.800 9V5.700H1.500z"/><path fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" d="M12 12v5.500a3 3 0 1 1-3 3"/><circle cx="12" cy="9.200" r="1.500" fill="#0b1030"/>',
  safety: '<path d="M1 13l4-1.200L8.500 7h7.500l3.700 4.500L23 13v5.500H1z"/><path fill="#0b1030" d="M9.300 8.700h2.500V12H7.200zM13.300 8.700h2l2.700 3.300h-4.700z"/><circle cx="6.500" cy="18.500" r="3.800"/><circle cx="17.500" cy="18.500" r="3.800"/><g fill="#0b1030"><circle cx="6.500" cy="18.500" r="1.500"/><circle cx="17.500" cy="18.500" r="1.500"/></g><path fill="#ffb020" d="M9 1.500h6.500V5.700H9z"/><path fill="#ffb020" d="M4 .8l3 1.700-.8 1.400L3 2.300zM20.500.8l-3 1.700.8 1.400 3.200-1.600z"/>',
};
/** What the two other buttons do. Drift: a car from above that goes sideways and leaves marks. Boost: the same sign as on the battery. */
export const DRIFT = '<g transform="translate(15 9) rotate(48)"><path d="M-3-9.500h6L4.500-3v7L3 9.500h-6L-4.500 4v-7z"/><path d="M-8.200-8.500h3v6h-3zM5.200-8.500h3v6h-3zM-8.700 2.500h3.300v6.500h-3.300zM5.400 2.500h3.300v6.500H5.400z"/></g><path fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" opacity=".6" d="M1.500 14.500c1.500-.5 2.300-1.500 3-3M2 22c5 0 8-1.500 10-4"/>';
export const BOLT = '<path d="M14.500 0L3.500 13.800h6.700L8 24l12.500-14.500h-7.300z"/>';
/** A racing car with open wheels, for the card and the menu. */
export const CAR = '<path d="M0 5h5.500v2.600H4v2.400h4.500l1.300-1.500h.6a3 3 0 0 1 5.900 0h.5l1.700 2 4.500 1.500c.7.3 1 .8 1 1.500V17H0V9z"/><path fill-rule="evenodd" d="M5.400 12a4.400 4.400 0 1 1 0 8.800 4.400 4.400 0 0 1 0-8.800zm0 2.900a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM18.600 12.800a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 2.600a1.400 1.400 0 1 0 0 2.800 1.400 1.400 0 0 0 0-2.800z"/>';
export const TINTS: Record<Item, string> = { juice: "#5dffb0", cone: "#ff8a3a", toy: "#ff5a78", bag: "#9fe4ff", tow: "#ffd23d", safety: "#ffffff" };
export const picture = (inside: string, className = ""): HTMLElement => el("i", { className, innerHTML: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${inside}</svg>` });
export const icon = (item: string, className = ""): HTMLElement => { const e = picture(ICONS[item as Item] ?? "", className); e.style.color = TINTS[item as Item] ?? "#fff"; return e; };
