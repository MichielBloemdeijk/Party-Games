import type { LevelDef } from "../../spec.ts";
import type { Place } from "../place.ts";
import castle from "./castle.ts";
import fair from "./fair.ts";
import factory from "./factory.ts";
import garden from "./garden.ts";
import jungle from "./jungle.ts";
import pirates from "./pirates.ts";
import snow from "./snow.ts";

/** By the field `place` of a course. */
const PLACES: Record<string, Place> = { garden, fair, snow, castle, pirates, jungle, factory };
export const placeOf = (level: LevelDef): Place => PLACES[level.place] ?? garden;
