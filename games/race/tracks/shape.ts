// Help for writing tracks.

/** The corners of a road that winds around a point: `turn` degrees in all, to the right when above 0. `heading` is the way the road goes when it arrives, in degrees. */
export function spiral(x: number, y: number, radius: number, heading: number, turn: number, parts: number): [number, number, number][] {
  const rad = Math.PI / 180, each = (turn / parts) * rad, side = Math.sign(turn), far = radius / Math.cos(each / 2);
  return Array.from({ length: parts }, (_, k) => { const a = heading * rad + each * (k + 0.5) - (side * Math.PI) / 2; return [x + Math.cos(a) * far, y + Math.sin(a) * far, radius]; });
}
/** Where a road with this heading touches the circle: the way in and out of a spiral. */
export function touching(x: number, y: number, radius: number, heading: number, side: number): [number, number] {
  const a = (heading * Math.PI) / 180 - (side * Math.PI) / 2;
  return [x + Math.cos(a) * radius, y + Math.sin(a) * radius];
}
