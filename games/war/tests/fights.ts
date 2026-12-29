import type { Fight, Force, Raid, Reason } from "../fight.ts";

/** Made-up fights, one of every kind, for everything that shows them. Side 0 is ann, 1 bob, 2 cas, 3 the pair dan and eva. */
export const NAMES = [["ann"], ["bob"], ["cas"], ["dan", "eva"]];
export const force = (parts: Partial<Record<Reason, number>>): Force => ({ n: Math.max(0, Object.values(parts).reduce((a, b) => a + b, 0)), parts: Object.entries(parts).map(([why, n]) => ({ why: why as Reason, n })) });
export const raid = (side: number, parts: Partial<Record<Reason, number>>, sunk: number[] = [], place = 1): Raid => ({ side, id: NAMES[side][0], place, power: force(parts), sunk });
const fight = (o: Partial<Fight>): Fight => ({ planet: 2, from: 1, to: 1, guest: "", defence: force({ base: 1 }), home: "", place: 0, raids: [], sunk: [], ...o });

export const FIGHTS = {
  won: fight({ from: 1, to: 0, home: "bob", place: 4, defence: force({ beaten: 2, guards: 1 }), raids: [raid(0, { beaten: 4, fleets: 1 })], sunk: [3] }),
  lost: fight({ from: 1, to: 1, home: "bob", place: 3, defence: force({ beaten: 3, guards: 2 }), raids: [raid(0, { beaten: 3 }, [], 3)] }),
  held: fight({ from: 0, to: 0, home: "ann", place: 2, defence: force({ beaten: 4, guards: 1 }), raids: [raid(2, { beaten: 2, fleets: 2 }, [4, 5])] }),
  fell: fight({ planet: 5, from: 0, to: 2, defence: force({ guards: 1 }), raids: [raid(2, { beaten: 5, fleets: 2 })], sunk: [1] }),
  tieOwner: fight({ from: 1, to: 1, home: "bob", place: 2, tie: "owner", defence: force({ beaten: 3 }), raids: [raid(0, { beaten: 2, fleets: 1 }, [2])] }),
  tieSmall: fight({ from: -1, to: 2, tie: "small", defence: force({}), raids: [raid(2, { beaten: 3 }), raid(0, { beaten: 2, fleets: 1 }, [2])] }),
  twoAttackers: fight({ from: 1, to: 2, home: "bob", place: 5, defence: force({ beaten: 1, guards: 1 }), raids: [raid(2, { beaten: 5, fleets: 1 }), raid(0, { beaten: 3, fleets: 1 }, [2])], sunk: [3] }),
  empty: fight({ from: 1, to: 0, defence: force({ base: 1 }), raids: [raid(0, { beaten: 3 })] }),
  free: fight({ from: -1, to: 0, defence: force({}), raids: [raid(0, { beaten: 1 })] }),
  monster: fight({ from: -1, to: -1, guest: "monster", defence: force({ guest: 3 }), raids: [raid(0, { beaten: 2 }, [2])] }),
  pirates: fight({ from: -1, to: 0, guest: "pirates", defence: force({ guest: 2 }), raids: [raid(0, { beaten: 2, fleets: 1 })] }),
  pair: fight({ from: 3, to: 1, home: "dan", place: 5, defence: force({ beaten: 3, big: -1 }), raids: [raid(1, { beaten: 3 })] }),
  others: fight({ planet: 7, from: 1, to: 2, defence: force({ base: 1 }), raids: [raid(2, { beaten: 4 })] }),
} satisfies Record<string, Fight>;
