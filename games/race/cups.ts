// The tracks belong to cups. A Grand Prix drives those of one cup: it starts at the track that people choose, and goes round.

export interface Cup { name: string; /** Of its sign in the menu and its name on the screen. */ color: string; /** The levels, in the order of a Grand Prix. */ tracks: readonly string[] }

/** A new cup is one more entry here, and its levels in library.ts. */
export const CUPS: Record<string, Cup> = {
  sunset: { name: "Sunset Cup", color: "#ffb03d", tracks: ["harbour", "canyon", "funfair"] },
  wild: { name: "Wild Cup", color: "#6ff0a8", tracks: ["snow", "jungle", "volcano"] },
};

/** The cup of a level. A level that somebody made in the console has none. */
export const cupOf = (level: string): Cup | undefined => Object.values(CUPS).find((c) => c.tracks.includes(level));

/** The level of a race: `first` for race 0, and then the ones after it in the same cup. Levels without a cup take turns with each other. */
export function levelAt(levels: Record<string, unknown>, first: string, race: number): string {
  const cup = cupOf(first), ids = cup ? cup.tracks.filter((id) => Object.hasOwn(levels, id)) : Object.keys(levels).filter((id) => !cupOf(id));
  return ids.length ? ids[(Math.max(0, ids.indexOf(first)) + race) % ids.length] : Object.keys(levels)[0];
}
