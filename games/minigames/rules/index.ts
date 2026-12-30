import { SecondDate, dateMoves } from "./date.ts";
import { Walkies, walkMoves } from "./walkies.ts";
import { Tiles, tileMoves } from "./tiles.ts";
import { Lift, liftMoves } from "./lift.ts";
import { Photo, photoMoves } from "./photo.ts";
import { SwapShot, swapshotMoves } from "./swapshot.ts";
import { TooSlow, tooslowMoves } from "./tooslow.ts";
import type { PartySim } from "../sim.ts";
import type { MiniId } from "../spec.ts";
import type { Mini, Moves } from "./mini.ts";
import { Airlock, airlockMoves } from "./airlock.ts";
import { Behind, behindMoves } from "./behind.ts";
import { Bitterbal, bitterbalMoves } from "./bitterbal.ts";
import { Blanket, blanketMoves } from "./blanket.ts";
import { Chairs, chairMoves } from "./chairs.ts";
import { Cheers, cheersMoves } from "./cheers.ts";
import { Chute, chuteMoves } from "./chute.ts";
import { Magnets, magnetMoves } from "./magnets.ts";
import { Midnight, midnightMoves } from "./midnight.ts";
import { Rocket, rocketMoves } from "./rocket.ts";
import { Shade, shadeMoves } from "./shade.ts";
import { Sheep, sheepMoves } from "./sheep.ts";

export const MINIS: Record<MiniId, { rules: new (sim: PartySim) => Mini; moves: Moves }> = {
  rocket: { rules: Rocket, moves: rocketMoves },
  bitterbal: { rules: Bitterbal, moves: bitterbalMoves },
  magnets: { rules: Magnets, moves: magnetMoves },
  sheep: { rules: Sheep, moves: sheepMoves },
  airlock: { rules: Airlock, moves: airlockMoves },
  chairs: { rules: Chairs, moves: chairMoves },
  chute: { rules: Chute, moves: chuteMoves },
  blanket: { rules: Blanket, moves: blanketMoves },
  cheers: { rules: Cheers, moves: cheersMoves },
  tiles: { rules: Tiles, moves: tileMoves },
  behind: { rules: Behind, moves: behindMoves },
  midnight: { rules: Midnight, moves: midnightMoves },
  walkies: { rules: Walkies, moves: walkMoves },
  shade: { rules: Shade, moves: shadeMoves },
  swapshot: { rules: SwapShot, moves: swapshotMoves },
  photo: { rules: Photo, moves: photoMoves },
  lift: { rules: Lift, moves: liftMoves },
  tooslow: { rules: TooSlow, moves: tooslowMoves },
  date: { rules: SecondDate, moves: dateMoves },
};
