import type { LevelDef } from "../../spec.ts";
import type { Place } from "../place.ts";
import garden from "./garden.ts";

/** By the field `place` of a course. */
const PLACES: Record<string, Place> = { garden };
export const placeOf = (level: LevelDef): Place => PLACES[level.place] ?? garden;
