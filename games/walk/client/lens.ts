/**
 * Where the camera is while you walk, as plain numbers so that a test can check it. The bus is right behind you, so there are
 * two ways to lose yourself: it stands in front of you, or you are inside of it. That can not happen here: the camera looks over
 * the front edge of its roof, and the closer it gets, the higher and the nearer the camera is.
 */
export const BUS = { high: 3.8, long: 9.3, wide: 1.42 };
/** You are never hidden behind the bus from here up, in metres. */
const KNEE = 0.12;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export interface Shot { /** Metres behind you. */ back: number; high: number; /** How far down it looks, as an angle. */ down: number; fov: number }
/**
 * `gap` is from you to the front of the bus, or Infinity when it is not on your side. `far` and `high` are where the camera likes
 * to be, `roof` how much higher the road below the bus is, and `lid` how high it may go. `feet` is where you stand in the picture: 0 is the middle and 1 the bottom.
 */
export function behind(gap: number, far: number, high: number, fov: number, feet: number, roof = 0, lid = Infinity): Shot {
  const top = BUS.high + roof - KNEE + 0.15, most = Math.min(lid, high + 1.7), g = Math.max(0.6, gap);
  let back = far, h = Math.min(high, lid);
  // Only when the bus reaches below the camera: to see you over the edge, the camera must be on this line or above it.
  if (gap < far + 1.6) {
    const need = KNEE + (far * top) / g; h = Math.min(most, Math.max(h, need));
    back = clamp(((h - KNEE) * g) / top, 1.3, far);
  }
  // Make room for the thumb buttons, then lower the feet as the bus roof enters the frame.
  const frame = Math.max(feet, 0.5 - clamp(g - 6, 0, 3) * 0.05);
  const wide = fov + clamp(1 - back / far, 0, 1) * 11, look = Math.atan2(h, back) - Math.atan(frame * Math.tan((wide * Math.PI) / 360));
  return { back, high: h, down: look, fov: wide };
}
export const VIEW = {
  /** The highest a camera can be below the bricks of the tunnel. */ vault: 6.4,
  /** `race` goes to 1 in the last street, where everything is lower, closer and wider. */
  walk(aspect: number, race: number, v: { back: number; height: number } = { back: 8.4, height: 4.9 }): { back: number; high: number; fov: number; feet: number } {
    const tall = aspect < 1; return { back: v.back + (tall ? 1.6 : 0) - race * 1.2, high: v.height + (tall ? 1.1 : 0) - race * 0.8, fov: (tall ? 66 : 50) + race * 8, feet: tall ? 0.35 : 0.63 - race * 0.06 };
  },
};
