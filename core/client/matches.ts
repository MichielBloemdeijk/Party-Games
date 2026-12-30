import { MOST_PLANNED, type Planned } from "../shared/plan.ts";
import { el } from "./dom.ts";
import { icon } from "./wardrobe.ts";

interface Does { look(i: number): void; /** Left out for whoever may not choose. */ add?(): void; drop?(i: number): void }
/** Several matches after each other: a number for each, and a plus for another. On a phone they can be next to the edge, and then it says how many. */
export function matchTabs(plan: Planned[], on: number, name: (r: Planned) => string, does: Does): HTMLElement {
  const tabs = plan.map((r, i) => {
    const said = `Match ${i + 1}: ${name(r)}`, tab = el("button", { className: "nr" + (i === on ? " on" : "") + (r.won ? " done" : ""), ariaLabel: said, ariaPressed: String(i === on), tip: { name: said, text: r.won ? `Won by ${r.won}` : "" }, onclick: () => does.look(i) }, String(i + 1), ...(r.won ? [icon(CHECK)] : []));
    return i !== on || !does.drop ? tab : el("span", { className: "pair" }, tab, el("button", { className: "drop", ariaLabel: `Remove match ${i + 1}`, tip: `Remove match ${i + 1}`, onclick: () => does.drop!(i) }, "×"));
  });
  const row = el("div", { className: "row" }, ...tabs), more = el("button", { className: "rest", hidden: true, onclick: () => row.scrollBy({ left: row.clientWidth * 0.8, behavior: "smooth" }) });
  const look = () => {
    const edge = row.getBoundingClientRect().right + 2, out = !row.clientWidth ? 0 : tabs.filter((t) => t.getBoundingClientRect().right > edge).length;
    row.classList.toggle("cut", out > 0); row.classList.toggle("before", row.scrollLeft > 4); more.hidden = !out; more.replaceChildren(String(out), el("span", {}, " more"), " ›"); more.ariaLabel = `${out} more matches`;
  };
  row.onscroll = look;
  const reach = () => { const t = tabs[on]; if (t && row.scrollWidth > row.clientWidth) row.scrollLeft += t.getBoundingClientRect().left - row.getBoundingClientRect().left - 6; };
  // Only once it stands on the page is there something to measure. The words "2 more" take some of the room.
  // The card can also be behind the picker, and then that is not before the picker closes.
  let wide = 0; const seen = () => { const was = wide; wide = row.clientWidth; if (wide && !was) { reach(); look(); reach(); } look(); };
  requestAnimationFrame(() => new ResizeObserver(seen).observe(row));
  return el("div", { className: "matches" }, ...(plan.length ? [row, more] : []),
    ...(does.add && plan.length < MOST_PLANNED ? [el("button", { className: "nr plus", ariaLabel: "One more match after this", tip: { name: "One more match", text: "They are played after each other, and each can have its own mode, map and teams." }, onclick: does.add }, "+", ...(plan.length ? [] : [el("span", {}, "Match")]))] : []));
}
const CHECK = '<path d="M9.300 20.500L1.800 13l3.500-3.500 4 4L18.700 4l3.500 3.500z"/>';
