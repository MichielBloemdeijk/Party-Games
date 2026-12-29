/** Public results for this evening. References into people only make sense in this one reply.
 * A game is its room id, or "room/mode" for a named round in a collection. */
export interface Night {
  date: string;
  games: { game: string; matches: number }[];
  people: NightPlayer[];
  comeback?: { player: number; place: number; from: string; to: string };
  pact?: { by: number[]; against: number[]; game: string; cost: number; times: number };
  betrayal?: { player: number; victim: number; together: string; game: string; kind: string; times: number };
}

export interface NightPlayer {
  name: string;
  color: number;
  skin: string;
  matches: number;
  wins: number;
  best?: { game: string; place: number };
  stat?: { game: string; label: string; value: number; unit: string };
}
