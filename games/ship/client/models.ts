import type * as THREE from "three";
import { glowMat, toys, type Dyes, type Toy } from "../../../core/client/toys.ts";
import type { CUPS, Statue } from "../../../core/client/prizes.ts";
import { MODELS, group, mat, mesh } from "./kit.ts";

/** The furniture and things as real models, made by art/models/ship.py, and what came later, by rare.py. Until they are here everybody gets the simple shapes made in code. */
export const SHAPES = toys("ship"), RARE = toys("rare");
/** Changes when models come in, because then things have to be built again. */
export const packs = (): string => `${SHAPES.ready}${RARE.ready}`;
const SHINY = new Set(["bathtub", "toilet", "bottle", "balloon", "washer", "cap", "t_bottle", "t_duck", "t_skull", "t_egg", "castle", "fridge", "croc", "cab", "hoover"]), METAL = new Set(["anchor", "horn", "t_trophy", "t_wrench"]);
const [plain, shiny, metal] = [{ roughness: 0.62 }, { roughness: 0.25 }, { roughness: 0.38, metalness: 0.45 }].map((o) => mat("#ffffff", { ...o, vertexColors: true }));
for (const m of [plain, shiny, metal, glowMat]) m.userData.keep = true;
/** Glass, water and text are not in the models. */
const EXTRA = new Set(["fishtank", "phonebox", "booth", "t_globe"]);

function whole(t: Toy | null, look: THREE.Material): THREE.Group | null {
  if (!t) return null;
  const g = group();
  for (const geo of [t.body, t.glow]) if (geo) { geo.userData.keep = true; g.add(mesh(geo, geo === t.glow ? glowMat : look)); }
  return g;
}
/** A model in the colour of its owner, ready to be melted with the rest. Null when there is none, or not yet. `simple` still gives it its glass and text. */
export function toy(name: string, c: Dyes = [], simple?: () => THREE.Object3D): THREE.Group | null {
  const g = whole(SHAPES.get(name, c) ?? RARE.get(name, c), SHINY.has(name) ? shiny : METAL.has(name) ? metal : plain);
  if (!g) return null;
  if (simple && EXTRA.has(name)) g.add(...simple().children.filter((o) => ((o as THREE.Mesh).material as THREE.Material).transparent));
  return g;
}
/** What is on a square of a ship: the model, or else the simple shape. */
export const part = (id: string, c = "#4cc9f0"): THREE.Group => { const simple = () => (MODELS[id] ?? MODELS.plank)(c); return toy(id, c, simple) ?? simple(); };

/** Cups and statues on a home planet, see core/client/prizes.ts. They only come when somebody has one. */
export const prize = (name: Statue | (typeof CUPS)[number] | "base" | "cupbase", c: string): THREE.Group | null => whole(toys("prizes").get(name, c), plain);
const WON = new Set(["cup", "rocketcup", "prize"]);
/** The same as `packs`, for one piece. */
export const modern = (what: string): string => (WON.has(what) ? String(toys("prizes").ready) : packs());
