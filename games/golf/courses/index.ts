import type { Entry } from "../spec.ts";
import castle from "./castle.ts";
import factory from "./factory.ts";
import fair from "./fair.ts";
import garden from "./garden.ts";
import jungle from "./jungle.ts";
import pirates from "./pirates.ts";
import snow from "./snow.ts";

/** A course is a place with its own look, and at least three holes. The order is the one in the menu. */
export interface Course extends Partial<Omit<Entry<"levels">, "holes" | "name">> {
  name: string;
  /** By id: small letters, numbers and dashes, and different from the holes of every other course. */
  holes: Record<string, { name: string; map: string }>;
}
export const COURSES: Record<string, Course> = { garden, fair, snow, castle, pirates, jungle, factory };
