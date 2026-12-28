import { apart, within, spot } from "./road.ts";
import { CAR, CROW, FAN, type Player, type WalkState } from "./schema.ts";
import type { World } from "./spec.ts";

/** What the three buttons do right now. The rules and the labels on the screen use the same one. */
export interface Offer {
  a: "step" | "help" | "carry" | "putdown" | "jump" | "shake" | "shoo" | "push" | "lamp" | "umbrella" | "bike" | "drop" | "blind" | "five" | "horn";
  aTo: string;
  b: "push" | "trip" | "throw" | "peel" | "fly" | "hose" | "";
  bTo: string;
  c: "arm" | "loose" | "form" | "";
  cTo: string;
}
export const LABEL: Record<string, string> = {
  step: "Step", help: "Help up", carry: "Carry", putdown: "Put down", jump: "Jump off", shake: "Shake!", shoo: "Shoo!", lamp: "Take lamp", umbrella: "Umbrella", bike: "Hop on",
  push: "Push", trip: "Trip", throw: "Throw", arm: "Arm in arm", loose: "Let go", drop: "Bottle", blind: "Blind him", fly: "Carry", five: "High five", horn: "Honk", peel: "Peel", hose: "Hose", form: "Change",
};

/** A piano is pushed from behind. */
export const atPiano = (p: { x: number; y: number }, t: { x: number; y: number }) => p.x < t.x - 0.5 && p.x > t.x - 2.3 && Math.abs(p.y - t.y) < 1.7;

export function offer(state: WalkState, id: string, p: Player, W: World): Offer {
  const o: Offer = { a: "step", aTo: "", b: "", bTo: "", c: "", cTo: "" };
  if (!p.alive) {
    if (p.form === CROW) {
      // In front of his windscreen, or above a friend.
      o.a = state.hunt > 0 && Math.abs(p.x - state.bus) < 4.5 && p.dashCd <= 0 ? "blind" : "drop"; o.b = "peel"; let most = 1.9;
      for (const [i, q] of state.players) { if (!q.alive || !q.inGame || q.by || q.z > 0.6) continue; const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < most) { most = d; o.b = "fly"; o.bTo = i; } }
    } else if (p.form === CAR) o.a = "horn"; else if (p.form === FAN) { o.a = "five"; o.b = "hose"; }
    if (p.form && p.form !== CAR) o.c = "form";
    return o;
  }
  if (p.by) { o.a = "jump"; return o; }
  if (p.down > 0) return o;
  const reach = W.reach * (0.6 + 0.4 * W.size);
  let down = reach + 0.5, near = reach, push = reach;
  for (const [i, q] of state.players) {
    if (i === id || !q.alive || !q.inGame || q.by) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d > reach + 0.5 || apart(state.route, W, p, q)) continue;
    if (q.down > 0) { if (d < down && q.z < 0.6) { down = d; o.a = "help"; o.aTo = i; } continue; }
    if (d < near && !q.arm && !q.hold && q.snake <= 0) { near = d; o.cTo = i; }
    // In front of you or next to you, not behind your back.
    if (d < push && dx > -0.7 && i !== p.arm) { push = d; o.bTo = i; }
  }
  o.b = "push";
  if (p.arm) {
    o.b = "trip"; o.bTo = p.arm; o.c = "loose"; o.cTo = p.arm;
    const q = state.players.get(p.arm);
    if (q && o.a === "step" && q.legs < 30 && q.legs < p.legs && !p.hold) { o.a = "carry"; o.aTo = p.arm; }
  } else if (o.cTo && !p.hold && p.snake <= 0) o.c = "arm";
  else o.cTo = "";
  if (p.hold) {
    const person = state.players.has(p.hold);
    o.b = "throw"; o.bTo = p.hold; o.c = ""; o.cTo = "";
    if (o.a !== "help" || person) { o.a = "putdown"; o.aTo = p.hold; }
    if (!person && o.a === "putdown") { o.a = "step"; o.aTo = ""; }
  }
  for (const [i, t] of state.things) {
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (t.kind === "dog" && t.owner && (t.owner === id || d < reach + 0.6)) { o.a = t.owner === id ? "shake" : "shoo"; o.aTo = i; break; }
    if (o.a !== "step" && o.a !== "carry") continue;
    if (t.kind === "lamp" && !t.owner && !p.hold && !p.arm && d < reach + 0.4) { o.a = "lamp"; o.aTo = i; }
    if (t.kind === "umbrella" && !t.owner && !p.hold && !p.arm && d < reach + 0.4) { o.a = "umbrella"; o.aTo = i; }
    if (t.kind === "bike" && t.n === 0 && !p.hold && d < reach + 0.8) { o.a = "bike"; o.aTo = i; }
    if (t.kind === "piano" && atPiano(p, t) && within(spot(state.route, W, p.x), "piano", W)) { o.a = "push"; o.aTo = i; }
  }
  return o;
}

/** The hearts that somebody has left, for the score and for every text about them: 0 is on the bus. */
export const heartsOf = (p: { alive: boolean; cards: number; hearts: number }, warnings: number): number => (p.alive ? Math.max(1, warnings - p.cards) + p.hearts : 0);
