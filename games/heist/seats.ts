import type { Car, HeistState, Player } from "./schema.ts";

/** Two partners share the escape. Bigger crews race for the last seat. */
export const seatsFor = (size: number): number => size === 2 ? 2 : Math.max(1, size - 1);

/** A duo stays together. Everybody else can take a seat in any open car. */
export const canBoard = (state: HeistState, p: Player, car: number): boolean =>
  p.team === car || (!state.cars[p.team - 1]?.duo && !state.cars[car - 1]?.duo);

export const lookout = (car: Car, id: string): boolean => car.duo && !!car.driver && car.driver !== id;
