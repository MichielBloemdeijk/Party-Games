import type { SkinId } from "../../spec.ts";
import { astronauts } from "./astronauts.ts";
import { dwarves } from "./dwarves.ts";
import { penguins } from "./penguins.ts";
import type { Look } from "./shapes.ts";

export const LOOKS: Record<SkinId, Look> = { dwarves, penguins, astronauts };
