/** A direction from the middle of a planet: `lat` is how far up, `lon` how far round. */
export const dirOf = (lat: number, lon: number): [number, number, number] => [Math.cos(lat) * Math.sin(lon), Math.cos(lat) * Math.cos(lon), Math.sin(lat)];
