/** A move that the game credits to a particular opponent. In a race, for example, it is a hit. */
export interface RivalHit { game: string; mode: string; what: string; by: string; id: string }
/** A response goes only to the two people in the room where it happened. */
export interface RivalNews {
  k: "rival"; game: string; mode: string; room: string; by: string; id: string;
  /** A run of one here means the previous move went the other way. */
  run: number; score: number; against: number; nemesis: boolean;
  previous: { game: string; mode: string };
}
export interface RivalPerson { name: string; skin: string; color: number }
/** Every pair of numbers reads left to right on the board, you first. */
type Both = [you: number, them: number];
export interface RivalScore { hits: Both; wins: Both; ties: number }
export interface Rival extends RivalScore {
  who: RivalPerson;
  nemesis: boolean;
  last?: { game: string; mode: string };
  run: Both;
  best: Both;
  revenge: Both;
  games: (RivalScore & { game: string; mode: string; what: string })[];
}
export interface Rivals { me: RivalPerson; list: Rival[] }
