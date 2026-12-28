import type { Content, SkinId } from "../../spec.ts";
import { garden } from "./garden.ts";
import { pirates } from "./pirates.ts";
import { sea } from "./sea.ts";
import type { Skin } from "./skin.ts";
import { toys } from "./toys.ts";

/** Space is the game itself, so it has no skin. */
export const SKINS: Record<SkinId, Skin | null> = { space: null, pirates, sea, garden, toys };
export const skinOf = (c: Content): SkinId => (c.world.main.skin in SKINS ? c.world.main.skin : "space") as SkinId;
