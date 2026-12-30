import { aimStick, buttonName, findPad, hint, lent, menuButtons, padKeys, padList, padOn } from "../../../core/client/pad.ts";

/** A controller, with the buttons counted by place: 0 is the lowest of the four. The left stick walks and the right one aims. */
padKeys("breach", [["Dig, fight, place", "MouseLeft", 7], ["Bow, stop building", "MouseRight", 6], ["Dash, ride", "Space", 0, 4], ["Bomb", "KeyQ", 5], ["Forge and build", "KeyE", 3], ["Zoom", "KeyZ", 11]]);

/** What digs, and what shoots, for a text. */
export const digHint = (): string => (padOn() ? hint("Left click") : "left click");
export const bowHint = (): string => (padOn() ? hint("Right click") : "right click");

interface Vec { x: number; y: number }
let facing: Vec = { x: 1, y: 0 };
/**
 * Where a controller aims, relative to you. Null while nobody plays with one. How far the right stick goes says how far a bomb or a building goes.
 * Without it you look where you walk.
 */
export function padAim(walk: Vec, building: boolean, reach: number, throwing: number): { to: Vec; held: boolean } | null {
  if (!padOn()) return null;
  const a = aimStick(), way = a ?? walk, d = Math.hypot(way.x, way.y);
  if (d > 0.01) facing = { x: way.x / d, y: way.y / d };
  // The middle of the block has to be in reach, also when you point at its edge.
  const far = a ? d * (building ? reach - 0.7 : throwing) : building ? 1.2 : 5;
  return { to: { x: facing.x * far, y: facing.y * far }, held: !!a };
}

const NEXT = 260;
/** The buttons of a controller for what you choose from during the game: the wheel, and whom your ghost visits. Look once per frame while it is there. */
export class Choosing {
  private was: boolean[] | null = null; private again = 0;
  /** What is printed on the button that says yes. */
  get yes(): string { const pad = findPad(); return pad ? buttonName(menuButtons(pad)[0]) : ""; }
  stop(): void { this.was = null; }
  look(): { yes: boolean; back: boolean; /** One of the buttons for this key went down. */ key(code: string): boolean; /** To the next one, or the one before. */ step: -1 | 0 | 1 } | null {
    const pad = padOn() && !lent() && document.hasFocus() ? findPad() : null;
    if (!pad) { this.was = null; return null; }
    // A button that was already down when this came does not count.
    const { buttons: b, x, y } = pad, was = this.was ?? b, hit = (i: number) => b[i] && !was[i], [ok, no] = menuButtons(pad), now = performance.now();
    this.was = b;
    const way = b[13] || b[15] || x > 0.6 || y > 0.6 ? 1 : b[12] || b[14] || x < -0.6 || y < -0.6 ? -1 : 0, step = way && now > this.again ? way : 0;
    if (!way) this.again = 0; else if (step) this.again = now + NEXT;
    return { yes: hit(ok), back: hit(no) || hit(8) || hit(9), key: (code) => !!padList().find((k) => k.key === code)?.buttons.some(hit), step };
  }
}
