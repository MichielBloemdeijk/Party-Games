import { goalTable, nearTap, nearestTap, points, readyToServe, serveReach, spout } from "../../cheers.ts";
import type { PartyState, Player } from "../../schema.ts";
import type { Entry } from "../../spec.ts";

export const TAP = "#ffca48", TABLE = "#70ffbd";

interface Guide {
  destination?: { x: number; y: number; r: number; color: string };
  table?: number;
  hint: string;
  plate: string;
}

const percent = (part: number) => `${Math.min(99, Math.round(part * 100))}%`;
export const mugs = (n: number) => `${n} ${n === 1 ? "mug" : "mugs"}`;

/** The arrow follows the last completed mug, even while the next one is pouring. */
export function cheersGuide(s: PartyState, id: string, C: Entry<"cheers">, practice: boolean): Guide {
  const p = s.players.get(id);
  if (!p?.alive || !p.inGame || s.phase !== "playing" || s.clock <= 0) return { hint: "", plate: "" };
  const target = goalTable(s, p), table = target?.n, atBar = nearTap(s, p, C);
  if (target && readyToServe(p, C)) {
    const destination = { x: target.x, y: target.y, r: serveReach(target, C), color: TABLE };
    const value = points(p.tray, C), hint = `Table ${table} · +${value} ${value === 1 ? "pt" : "pts"}`;
    let plate = mugs(p.tray);
    // Practice hides the clock and its hint. Keep the table number on the player's own badge.
    if (practice) plate = hint;
    else if (p.hold === "top" && p.meter > p.tray) plate = `Mug ${p.tray + 1} · ${percent(p.meter - p.tray)}`;
    else if (p.meter < p.tray) plate += ` · ${percent(p.meter / p.tray)}`;
    else if (atBar && p.tray < Math.floor(C.maxMugs)) plate = `${p.tray} ready · Hold Pour for ${p.tray + 1}`;
    else if (p.hold === "steady") plate = `Steady · ${plate}`;
    return { destination, table, hint, plate };
  }

  const tap = atBar ?? nearestTap(s, p);
  const destination = tap && { ...spout(tap, C), color: TAP };
  if (p.hold === "pour") return { destination, table, hint: "Keep holding Pour", plate: `Filling ${percent(p.meter)}` };
  const hint = atBar ? (p.meter ? "Hold Pour to refill" : "Hold Pour to fill") : (p.meter ? "Refill at a gold tap" : "Go to a gold tap");
  const plate = atBar ? "Hold Pour" : p.meter ? `Refill · ${percent(p.meter)}` : practice ? "Find a tap" : "Empty";
  return { destination, table, hint, plate };
}

/** At the finish, show the amount for both people if it decided their order. */
export function cheersTiebreak(s: PartyState, p: Player): string | undefined {
  for (const q of s.players.values()) {
    if (q.inGame && q.score === p.score && q.vz !== p.vz) return `${(p.vz / 100).toFixed(2)} ${p.vz === 100 ? "mug" : "mugs"}`;
  }
}
