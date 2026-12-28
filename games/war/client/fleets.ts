import { el } from "../../../core/client/dom.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { UNIT_IDS, UNITS, sizeOf, type Army, type Unit } from "../finale.ts";

const names = { dart: "Darts", tank: "Tanks", bomber: "Bombers" } as const;
// Top views of the three models. Keep the nose, tracks and wings clear at 14 pixels.
const shapes = {
  dart: "M12 1 23 22 12 17 1 22Z",
  tank: "M10 0H14V9H16V21H8V9H10Z M1 5H6V23H1Z M18 5H23V23H18Z",
  bomber: "M9 6Q12 -4 15 6L16 8 24 11V16L15 14 14 19 18 21V23H6V21L10 19 9 14 0 16V11L8 8Z",
};
const icon = (u: Unit) => drawing("war-" + u, () => ({ viewBox: "0 0 24 24", svg: `<path fill="currentColor" d="${shapes[u]}"/>` }));

export function unitKey(u: Unit): Node[] {
  return [icon(u), el("b", {}, names[u]), el("small", {}, `beat ${names[UNITS[u].beats].toLowerCase()}`)];
}

export function fleet(a: Army) {
  const lead = UNIT_IDS.reduce((best, u) => a[u] > a[best] ? u : best);
  return { lead, total: Math.round(sizeOf(a)) };
}

export function badge({ lead, total }: ReturnType<typeof fleet>, color: string) {
  const b = el("b", { className: "army" }, icon(lead), String(total));
  b.setAttribute("aria-label", total === 1 ? `1 ${lead}` : `${total} ships, most common type is ${names[lead].toLowerCase()}`);
  b.style.background = color;
  return b;
}

/** At phone scale keep the player's fleet visible when several share a planet. */
export function fleetMarks(armies: (ReturnType<typeof fleet> & { color: string; mine: boolean })[], compact: boolean) {
  if (!compact || armies.length < 2) return armies.map((a) => badge(a, a.color));
  const first = armies.find((a) => a.mine) ?? armies.reduce((a, b) => b.total > a.total ? b : a);
  const others = armies.filter((a) => a !== first).map((a) => {
    const dot = el("i"); dot.style.background = a.color; return dot;
  });
  return [badge(first, first.color), el("span", { className: "rivals" }, ...others)];
}

/** Keep the total and the three columns in agreement as ships take damage. */
export function counts(a: Army): Army {
  const result = { dart: Math.floor(a.dart), tank: Math.floor(a.tank), bomber: Math.floor(a.bomber) };
  const left = Math.round(sizeOf(a)) - sizeOf(result);
  const fraction = (u: Unit) => a[u] - result[u];
  const order = [...UNIT_IDS].sort((x, y) => fraction(y) - fraction(x));
  for (let i = 0; i < left; i++) result[order[i]]++;
  return result;
}

/** Show a representative formation at map scale. Put the most numerous type in front. */
export function formation(a: Army, limit: number): number[] {
  const total = sizeOf(a);
  if (total < 0.5) return [];
  const scale = Math.min(1, limit / total);
  const ships = counts({ dart: a.dart * scale, tank: a.tank * scale, bomber: a.bomber * scale });
  const result: number[] = [];
  for (const u of [...UNIT_IDS].sort((x, y) => a[y] - a[x])) {
    for (let i = 0; i < ships[u]; i++) result.push(UNIT_IDS.indexOf(u));
  }
  return result;
}

export function roster(armies: Record<number, Army>, side: number, name: (k: number) => string, colors: string[]) {
  const rows = Object.keys(armies).map(Number).filter((k) => sizeOf(armies[k]) >= 0.5).sort((a, b) => Number(b === side) - Number(a === side));
  if (!rows.length) return [el("span", { className: "note" }, "No ships here")];
  const heading = el("div", { className: "types" }, el("span", {}, "Fleet"), ...UNIT_IDS.map((u) => el("span", {}, icon(u), names[u])));
  return [heading, ...rows.map((k) => {
    const who = el("b", {}, name(k)), mix = counts(armies[k]);
    who.style.color = colors[k];
    return el("div", {}, who, ...UNIT_IDS.map((u) => el("span", { className: mix[u] ? "" : "zero" }, String(mix[u]))));
  })];
}
