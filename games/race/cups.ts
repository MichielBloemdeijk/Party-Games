// The tracks belong to cups. A Grand Prix drives those of one cup, from its first track to its last.

export interface Cup { name: string; /** Of its sign in the menu and its name on the screen. */ color: string; /** A small drawing on that sign, inside of an svg of 24 by 24. */ emblem: string; /** The levels, in the order of a Grand Prix. */ tracks: readonly string[] }

const INK = "#1b1240";
/** A new cup is one more entry here, and its levels in library.ts. */
export const CUPS: Record<string, Cup> = {
  // One day out, from the first flight to the last ferry. The emblem is a sun that is half a stopwatch.
  day: { name: "One Day Cup", color: "#ffc93d", tracks: ["airport", "siesta", "canyon", "harbour"],
    emblem: `<path d="M12 1v4M4.200 4.200L7 7M1 12h4M4.200 19.800L7 17M12 19v4" stroke="${INK}" stroke-width="2.600" stroke-linecap="round"/><circle cx="12" cy="12" r="6.500" fill="#ff8a1f" stroke="${INK}" stroke-width="2"/><path d="M12 5.500a6.500 6.500 0 0 1 0 13z" fill="#fff"/><path d="M12 12V7.500M12 12l3.500 2M18.500 4l2 2" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` },
  // Ice, stone, water and fire. The emblem is a warning sign with a small car in it that screams.
  wild: { name: "Wild Cup", color: "#ff6a2b", tracks: ["snow", "jungle", "deep", "volcano"],
    emblem: `<path d="M12 2.500L22.500 21h-21z" fill="#ffd23d" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/><path d="M7.500 18v-3.500l1.700-.5 1.300-2.500h3l1.300 2.500 1.700.5V18z" fill="${INK}"/><circle cx="12" cy="15.600" r="1.400" fill="#fff"/>` },
  // You are ten centimetres tall. The emblem is a tiny car next to a huge thumb.
  shrunk: { name: "Shrunk Cup", color: "#2ec4c6", tracks: ["aisle", "house", "bath", "nap"],
    emblem: `<path d="M12 23V8a5 5 0 0 1 10 0v15z" fill="#ffd9b0" stroke="${INK}" stroke-width="2"/><path d="M14.500 9.500V7a2.500 2.500 0 0 1 5 0v2.500z" fill="#fff" stroke="${INK}" stroke-width="1.200"/><path d="M1 20.500v-3l1.800-.5 1.400-2.200h2.600L8.200 17l1.800.5v3z" fill="#ffd60a" stroke="${INK}" stroke-width="1.400" stroke-linejoin="round"/><circle cx="3.500" cy="21" r="1.600" fill="${INK}"/><circle cx="7.600" cy="21" r="1.600" fill="${INK}"/>` },
  // Nothing is what it seems. The emblem is a star with the mark of a tyre over it.
  fake: { name: "Make-Believe Cup", color: "#ff4fb0", tracks: ["funfair", "popup", "soup", "moon"],
    emblem: `<path d="M12 1.500l3.200 6.800 7.300.9-5.400 5.100 1.400 7.400L12 18l-6.500 3.700 1.400-7.400L1.500 9.200l7.300-.9z" fill="#ffd23d" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M4 20L20 5" stroke="${INK}" stroke-width="4.500" stroke-dasharray="2.200 1.300"/>` },
};

/** The cup of a level. A level that somebody made in the console has none. */
export const cupOf = (level: string): Cup | undefined => Object.values(CUPS).find((c) => c.tracks.includes(level));

/**
 * The level of a race. One race is on the `chosen` level. More of them (`races`) are a whole cup, and always start at its first track.
 * Levels without a cup take turns with each other, from the chosen one.
 */
export const levelAt = (levels: Record<string, unknown>, chosen: string, race: number, races: number): string => (races > 1 && cupOf(chosen) ? turnOf(levels, chosen, race) : after(levels, chosen, race));
/** The level that comes after this one in a match of more races. */
export const nextLevel = (levels: Record<string, unknown>, level: string): string => after(levels, level, 1);

const ring = (levels: Record<string, unknown>, level: string): string[] => cupOf(level)?.tracks.filter((id) => Object.hasOwn(levels, id)) ?? Object.keys(levels).filter((id) => !cupOf(id));
const pick = (levels: Record<string, unknown>, ids: string[], n: number): string => (ids.length ? ids[n % ids.length] : Object.keys(levels)[0]);
const turnOf = (levels: Record<string, unknown>, chosen: string, race: number): string => pick(levels, ring(levels, chosen), race);
function after(levels: Record<string, unknown>, level: string, steps: number): string { const ids = ring(levels, level); return pick(levels, ids, Math.max(0, ids.indexOf(level)) + steps); }
