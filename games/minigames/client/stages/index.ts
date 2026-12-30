import { DateStage } from "./date.ts";
import { TileStage } from "./tiles.ts";
import { WalkiesStage } from "./walkies.ts";
import type * as THREE from "three";
import type { MiniId } from "../../spec.ts";
import type { Stage, Stagehand } from "../stage.ts";
import { AirlockStage } from "./airlock.ts";
import { BitterbalStage } from "./bitterbal.ts";
import { BehindStage } from "./behind.ts";
import { BlanketStage } from "./blanket.ts";
import { ChairStage } from "./chairs.ts";
import { CheersStage } from "./cheers.ts";
import { ChuteStage } from "./chute.ts";
import { MagnetStage } from "./magnets.ts";
import { MidnightStage } from "./midnight.ts";
import { RocketStage } from "./rocket.ts";
import { ShadeStage } from "./shade.ts";
import { SheepStage } from "./sheep.ts";
import { LiftStage } from "./lift.ts";
import { PhotoStage } from "./photo.ts";
import { SwapShotStage } from "./swapshot.ts";
import { TooSlowStage } from "./tooslow.ts";

export const STAGES: Record<MiniId, new (root: THREE.Group, k: Stagehand) => Stage> = {
  rocket: RocketStage,
  bitterbal: BitterbalStage,
  magnets: MagnetStage,
  sheep: SheepStage,
  airlock: AirlockStage,
  chairs: ChairStage,
  chute: ChuteStage,
  blanket: BlanketStage,
  cheers: CheersStage,
  tiles: TileStage,
  behind: BehindStage,
  midnight: MidnightStage,
  walkies: WalkiesStage,
  shade: ShadeStage,
  swapshot: SwapShotStage,
  photo: PhotoStage,
  lift: LiftStage,
  tooslow: TooSlowStage,
  date: DateStage,
};
