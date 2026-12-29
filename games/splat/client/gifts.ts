import type { Sign } from "../../../core/client/game-signs.ts";
import type { Reward } from "../streaks.ts";

const CRATE = '<path fill-rule="evenodd" d="M2 5h20v16H2zM5 8v10h14V8z"/><path d="M5 8l14 10h-4L5 11zM19 8L5 18h4l10-7z"/>';
const MISSILE = '<path fill-rule="evenodd" d="M21.500 2.500c.6 5-1.200 9-4.500 12.200L10.300 21l-1.800-5.500L3 13.700 9.300 7C12.500 3.700 16.500 1.900 21.500 2.500zM15 7a2 2 0 1 0 2 2a2 2 0 0 0-2-2z"/><path d="M5.500 16.500l2 2L2 22z"/>';
const HELI = '<path d="M3 2h18v2.500h-7.500V7H15c4.500 0 7 3 7 7.500V16H9.500L7 12.500 2.500 12 1 7h2l1.500 2.500H10.500V4.500H3zM16 9.500V13h3.500c-.2-2-1.500-3.300-3.500-3.500z" fill-rule="evenodd"/><path d="M8 19h13v2.500H8z"/>';
/** The sign of every reward, on its button and in the list. Apart from the rest of the screen, so that the buttons load no graphics. */
export const SIGN: Record<Reward, Sign | (string & {})> = { uav: "look", drop: CRATE, sentry: "aim", strike: "launch", missile: MISSILE, rain: "cloud", gold: "crown", heli: HELI, nuke: "bomb" };
