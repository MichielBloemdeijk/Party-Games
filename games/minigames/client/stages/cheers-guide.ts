import { partner, spout, stealAmount, toastPoints, toastZone } from "../../rules/cheers.ts";
import type { PartyState, Player } from "../../schema.ts";
import type { Entry } from "../../spec.ts";

export const TAP = "#ffca48", CENTRE = "#70ffbd", CLINK = "#87eaff";

export const pointLabel = (n: number) => `${n} ${n === 1 ? "pt" : "pts"}`;

interface Guide {
  destination?: { x: number; y: number; r: number; color: string };
  rival?: Player;
  hint: string;
  plate: string;
}

/** One destination for the floor arrow and its off-screen counterpart. A partly filled glass
 * can score immediately, even while the tap is running or when its owner holds Cover. */
export function cheersGuide(s: PartyState, id: string, C: Entry<"cheers">, practice: boolean): Guide {
  const p = s.players.get(id);
  if (!p?.alive || !p.inGame || s.phase !== "playing" || s.clock <= 0) return { hint: "", plate: "" };
  const target = !p.hold && p.stun <= 0 && p.dashCd <= 0 ? partner(s, p, C) : undefined;
  const rival = target && !target.hold && stealAmount(C, p.meter, target.meter) > 0 ? target : undefined;
  if (p.meter > 0) {
    const destination = { ...toastZone(s, C), color: CENTRE };
    const points = pointLabel(toastPoints(C, p.meter, s.beat + 1 >= C.toasts));
    const fill = p.meter >= 1 ? "Full" : `${Math.max(1, Math.floor(p.meter * 100))}%`;
    let pouring = false;
    for (const t of s.things.values()) if (t.kind === "tap" && t.n && t.owner === id && !p.hold && p.meter < 1) pouring = true;
    const hint = `Centre for ${points}`;
    let plate = pouring ? `Filling ${fill}` : fill;
    if (practice) plate = pouring ? `Filling · ${points}` : hint;
    return { destination, rival, hint, plate };
  }

  let nearest = Infinity, occupied = false, big = false, destination: Guide["destination"];
  for (const t of s.things.values()) {
    if (t.kind !== "tap" || !t.n) continue;
    const at = spout(t), d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d >= nearest) continue;
    nearest = d;
    destination = { ...at, r: at.r * C.tapRange, color: TAP };
    occupied = !!t.owner && t.owner !== id;
    big = t.target === "last";
  }
  // A full glass frees up the pour, but the rival may still be blocking the spout.
  if (destination && !occupied) for (const q of s.players.values()) {
    if (q !== p && q.alive && q.inGame && !q.hold && q.shield <= 0 && Math.hypot(q.x - destination.x, q.y - destination.y) < destination.r) {
      occupied = true; break;
    }
  }
  let hint = big ? "Fast tap!" : "Fill at a tap";
  if (occupied && nearest < C.reach + C.tapRange) hint = "Bump the rival!";
  if (p.hold) hint = "Release Cover";
  return { destination, rival, hint, plate: practice ? hint : "Empty" };
}
