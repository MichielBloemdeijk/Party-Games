import { el } from "../../../core/client/dom.ts";
import { drawing } from "../../../core/client/drawing.ts";
import type { Front } from "../schema.ts";
import { chip, emblem } from "./emblems.ts";
import { gripOf, planetsOf } from "./grip.ts";
import { UNIT_IDS, UNITS, shielded, sizeOf, type Army, type Unit } from "../finale.ts";

const names = { dart: "Darts", tank: "Tanks", bomber: "Bombers" } as const;
// Top views of the three models. Keep the nose, tracks and wings clear at 14 pixels.
const shapes = {
  dart: "M12 1 23 22 12 17 1 22Z",
  tank: "M10 0H14V9H16V21H8V9H10Z M1 5H6V23H1Z M18 5H23V23H18Z",
  bomber: "M9 6Q12 -4 15 6L16 8 24 11V16L15 14 14 19 18 21V23H6V21L10 19 9 14 0 16V11L8 8Z",
};
const icon = (u: Unit) => drawing("war-" + u, () => ({ viewBox: "0 0 24 24", svg: `<path fill="currentColor" d="${shapes[u]}"/>` }));

// The hangar view keeps the same silhouette as the tiny fleet counters.
const hulls = {
  dart: '<path fill="#638be6" d="M12 1 11 15 1 22Z M12 1 13 15 23 22Z"/><path fill="#122761" d="M12 6 14 14 12 16 10 14Z"/><path fill="#87fcff" d="M12 8 13 13 11 13Z"/>',
  tank: '<path fill="#a56846" d="M1 5H3V23H1Z M18 5H20V23H18Z M8 16H16V21H8Z"/><path stroke="#88422a" stroke-width="1" d="M1 9H6M1 14H6M1 19H6 M18 9H23M18 14H23M18 19H23"/><circle fill="#332541" cx="12" cy="13" r="3"/><circle fill="#fff3ba" cx="12" cy="13" r="1.5"/>',
  bomber: '<path fill="#793fa4" d="M0 13 10 9 10 15 0 16Z M24 13 14 9 14 15 24 16Z M6 21 18 21 18 23 6 23Z"/><path fill="#281854" d="M10 6Q12 1 14 6V12L12 15 10 12Z"/><path fill="#ffa8e6" d="M11 6H13V10H11Z"/>',
};
const hull = (u: Unit) => drawing("hangar-" + u, () => ({ viewBox: "-3 -3 30 30", svg:
  `<path d="${shapes[u]}" fill="${{ dart: "#c5f8ff", tank: "#ffda85", bomber: "#e5baff" }[u]}" stroke="#100f38" stroke-width="2.5" stroke-linejoin="round"/>${hulls[u]}` }));

export function unitKey(u: Unit): Node[] {
  return [hull(u), el("b", {}, names[u]), el("small", {}, `beat ${names[UNITS[u].beats].toLowerCase()}`)];
}

export function fleet(a: Army) {
  const lead = UNIT_IDS.reduce((best, u) => a[u] > a[best] ? u : best);
  return { lead, total: Math.round(sizeOf(a)) };
}

export function badge({ lead, total }: ReturnType<typeof fleet>, color: string, who = true, brave = false) {
  const b = el("b", { className: `army${brave ? " brave" : ""}` }, ...(who ? [el("i", { className: "who" }, emblem(color))] : []), icon(lead), String(total));
  b.setAttribute("aria-label", total === 1 ? `1 ${lead}` : `${total} ships, most common type is ${names[lead].toLowerCase()}`);
  b.style.background = color; b.style.setProperty("--own", color);
  return b;
}

/** At phone scale keep the player's fleet visible when several share a planet. */
export function fleetMarks(armies: (ReturnType<typeof fleet> & { color: string; mine: boolean; brave?: boolean })[], compact: boolean) {
  if (!compact || armies.length < 2) return armies.map((a) => badge(a, a.color, true, a.brave));
  const first = armies.find((a) => a.mine) ?? armies.reduce((a, b) => b.total > a.total ? b : a);
  const others = armies.filter((a) => a !== first).map((a) => {
    return chip(a.color);
  });
  return [badge(first, first.color, true, first.brave), el("span", { className: "rivals" }, ...others)];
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

/** What leaves on the next tap. The slowest ship sets the pace for the whole group. */
export function launch(army: Army | undefined, share: number) {
  let total = 0, speed = Infinity;
  if (army) for (const u of UNIT_IDS) {
    const n = share === 1 ? army[u] : Math.floor(army[u] * share);
    if (n > 0) { total += n; speed = Math.min(speed, UNITS[u].speed); }
  }
  return total >= 1 ? { total: Math.round(total), speed } : null;
}

/** Seconds of flight on the simulation map, before the camera stretches it to fit the screen. */
export function flightTime(front: Front, from: number, to: number, speed: number) {
  const a = front.nodes[from], b = front.nodes[to];
  return Math.max(0.5, Math.hypot(a.x - b.x, a.y - b.y)) / speed;
}

export function destinations(front: Front, from: number, side: number, share: number) {
  const a = front.nodes[from], group = launch(a?.armies[side], share);
  const routes = new Map<number, { seconds: number; late: boolean }>(), grip = gripOf(front), hurry = grip && grip.side !== side ? grip.left : Infinity;
  if (!group || front.pause > 0 || front.phase !== "map") return routes;
  // Without a planet your ship can land anywhere.
  const near = a.home && !planetsOf(front, side) ? [...new Set([...a.next, ...front.nodes.keys()])].filter((i) => i !== from && !front.nodes[i].home) : a.next;
  for (const i of near) {
    const b = front.nodes[i];
    if (b.gone || (b.home && b.owner !== side) || shielded(front, b, side)) continue;
    const time = flightTime(front, from, i, group.speed);
    // A surviving lane stays open across acts, even if the origin disappears.
    routes.set(i, { seconds: Math.ceil(time), late: ((front.act === front.acts || b.doomed) && time >= front.left) || time >= hurry });
  }
  return routes;
}

export function crownRace(front: Front, side: number) {
  if (side < 0) return `×${front.act} crowns`;
  const gap = Math.round((front.crowns[side] - Math.max(...front.crowns.filter((_, i) => i !== side))) * 10) / 10;
  return !gap ? "Level on crowns" : `${Math.abs(gap)} ${Math.abs(gap) === 1 ? "crown" : "crowns"} ${gap > 0 ? "ahead" : "behind"}`;
}
