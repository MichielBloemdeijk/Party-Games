import { DOOR } from "../place.ts";
import type { Fx, HeistState } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { View } from "./view.ts";
import { tone, type ToneName } from "./sounds.ts";

const TONE: Partial<Record<Fx["k"], [ToneName, number]>> = {
  gate: ["lock", 0.9], clear: ["cash", 0.9], crash: ["ram", 0.85], closed: ["ram", 0.85], cover: ["free", 0.65],
  master: ["cash", 0.9], guard: ["lock", 0.7], saved: ["free", 1],
  drop: ["drop", 0.6], throw: ["throw", 0.7], catch: ["grab", 0.8], load: ["cash", 0.8], heave: ["heave", 0.7], honk: ["honk", 0.7], bite: ["honk", 1], wake: ["huh", 1], splash: ["splash", 0.7],
  open: ["lock", 1], ram: ["ram", 0.9], shove: ["shove", 0.8], caught: ["cuffs", 1], free: ["free", 0.9], wriggle: ["wriggle", 0.5], camera: ["camera", 0.8], phone: ["phone", 1], dark: ["dark", 1], alarm: ["alarm", 1],
  sit: ["sit", 0.8], pull: ["pull", 1], kick: ["shove", 1], go: ["engine", 1], bin: ["bin", 0.9], cling: ["grab", 1], fall: ["fall", 0.9], cone: ["throw", 0.6], hit: ["bonk", 0.9], tally: ["tally", 0.9], smash: ["ram", 1], laser: ["zap", 0.9], full: ["gasp", 1], shut: ["slam", 1],
  shortcut: ["throw", 1], tug: ["heave", 0.8], belt: ["free", 0.9], junk: ["throw", 0.9], block: ["ram", 1], spill: ["drop", 0.9],
};
/** These matter to everybody, wherever they are. */
const FAR = new Set<Fx["k"]>(["alarm", "phone", "dark", "go", "tally", "full", "shut"]);
export function hear(f: Fx, state: HeistState, me: string, content: Content | null, view: View): void {
  if (f.k === "say") return;
  const self = state.players.get(me), far = self && !FAR.has(f.k) ? Math.hypot(f.x - self.x, f.y - self.y) : 0, near = Math.max(0, 1 - far / 17), kind = state.loot.get(f.id)?.kind ?? "", def = content?.loot[kind];
  if (f.k === "open" && f.n === DOOR.VAULT) { view.heard = (k) => tone(k === "bolt" ? "lock" : "vault", Math.max(0.35, near)); return; }
  if (f.k === "tick") return tone("tick", 0.7);
  if (f.k === "prize") return tone(f.n ? "cash" : "tally", 0.9);
  if (near <= 0) return;
  if (f.k === "grab") return tone(def?.trick === "goose" ? "honk" : f.n > 1 ? "heavy" : "grab", near * 0.7);
  if (f.k === "bump") return tone(def?.trick === "piano" ? "piano" : def && ["vase", "tank", "chandelier"].includes(def.shape) ? "glass" : "bump", near * Math.min(1, 0.45 + f.n * 0.5));
  if (f.k === "steal") return tone(f.n ? "horn" : "grab", near * 0.7);
  if (f.k === "whistle") return tone(f.n ? "horn" : "whistle", near * 0.7);
  if (f.k === "spot") return tone(f.n ? "hey" : "huh", near * 0.8);
  const t = TONE[f.k];
  if (t) tone(t[0], near * t[1]);
}
