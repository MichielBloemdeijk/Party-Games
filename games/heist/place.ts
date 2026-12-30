import type { LevelDef } from "./spec.ts";

/** What a square of the ground is. */
export const CELL = { EDGE: 0, ROAD: 1, YARD: 2, FLOOR: 3, WALL: 4, TALL: 5, LOW: 6 } as const;
/** An open door is just a hole in the wall. */
export const DOOR = { OPEN: 0, LOCKED: 1, VAULT: 2 } as const;
/** From the edge of the ground: one square that stops everybody, the road, and the pavement around the building. */
export const ROAD = 4, PAVEMENT = 3, OUTSIDE = 1 + ROAD + PAVEMENT;
/** The middle of the road, from the edge. */
export const LANE = 3;
/** Half of the length and the width of a car. It covers exactly these squares. */
export const CAR = { long: 2, wide: 1 };

export interface Room { x: number; y: number; w: number; h: number; vault: boolean }
/** Two squares wide. x and y are the first of the two, and `flat` doors are in a wall that runs from left to right. */
export interface Door { x: number; y: number; flat: boolean; kind: number; rooms: [number, number] }
export interface Spot { x: number; y: number }
export interface Parking extends Spot { side: number; /** Which way it drives, as a corner in radians. */ a: number; /** Where on the round the car stands. */ s: number }
export interface Camera extends Spot { a: number; phase: number }
/** A beam of light from wall to wall. It goes on and off. */
export interface Laser { x: number; y: number; x2: number; y2: number; phase: number }
export interface Item extends Spot { kind: string; a: number; prize?: boolean }
/**
 * Everybody walks over the corners of the squares, called nodes. A node is free when the four squares around it are,
 * so whoever goes from node to node always has a way of two squares wide. That fits a piano.
 */
export interface Place {
  w: number; h: number; cells: Uint8Array; rooms: Room[]; doors: Door[]; cars: Parking[]; cameras: Camera[]; lasers: Laser[]; items: Item[];
  /** Where each guard walks around. */
  rounds: Spot[][];
  phone: Spot & { a: number }; fuse: Spot & { a: number };
  /** Where the prize stands, on its own stage. */
  stage: Spot | null;
  /** One big thing in the middle of a room, over several squares. Run into it, and all of it breaks. */
  islands: { x: number; y: number; w: number; h: number }[];
  /** Things that block one half of the road, for the cars that leave. */
  bins: { s: number; side: number }[];
}

type Rng = () => number;
const int = (rng: Rng, from: number, to: number) => from + Math.floor(rng() * (to - from + 1));
const some = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)];
export function shuffle<T>(rng: Rng, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

/** Reads a list such as "bag 3, piano 1". */
export function parseLoot(text: string): string[] {
  return text.split(",").flatMap((part) => {
    const [, kind, n] = /^\s*([\w-]+)\s*(\d*)\s*$/.exec(part) ?? [];
    return kind ? Array<string>(Math.min(20, Number(n || 1))).fill(kind) : [];
  });
}
export interface Sizes { long: number; wide: number; people: number; value: number }

/** A new building. The same numbers always give the same one, so the pages build it again by themselves. */
export function buildPlace(level: LevelDef, rng: Rng, crews: number, sizes: (kind: string) => Sizes | undefined): Place {
  let best: Place | null = null, least = Infinity;
  const shared = parseLoot(level.loot).some((kind) => sizes(kind)?.people === 2);
  // Every crew should be about as close to the loot.
  for (let n = 0; n < 14; n++) {
    const p = draw(level, rng, crews, sizes);
    const shut = new Set(p.doors.filter((d) => d.kind !== DOOR.OPEN).flatMap((d) => [d.y * p.w + d.x, (d.flat ? d.y : d.y + 1) * p.w + (d.flat ? d.x + 1 : d.x)]));
    // Every car connects to the same pavement. Check the first trips with all locks shut.
    const path = flood(p, nodeOf(p, dock(p.cars[0])), (x, y) => shut.has(Math.floor(y) * p.w + Math.floor(x)));
    const easy = p.items.filter((i) => path[nodeOf(p, i)] < 9999);
    const poor = easy.length < 4 || (shared && !easy.some((i) => !i.prize && sizes(i.kind)?.people === 2));
    // The door of the vault should face the camera, because everybody wants to see it open.
    const seen = p.doors.every((d) => d.kind !== DOOR.VAULT || (d.flat && p.rooms[d.rooms[0]].vault));
    const off = unfair(p, sizes) + (poor ? 2 : 0) + (seen ? 0 : 0.6);
    if (off < least) { least = off; best = p; }
    if (least < 0.12) break;
  }
  return best!;
}

/** How much closer the luckiest crew is to the loot, as a part of the way. */
export function unfair(p: Place, sizes: (kind: string) => Sizes | undefined): number {
  if (p.cars.length < 2 || !p.items.length) return 0;
  const paths = p.cars.map((c) => flood(p, nodeOf(p, dock(c))));
  const far = paths.map((f) => p.items.reduce((a, i) => a + f[nodeOf(p, i)] / Math.max(1, sizes(i.kind)?.people ?? 1), 0));
  // Nobody should have the big prize next to the car.
  const star = p.items.find((i) => i.prize), way = star ? paths.map((f) => f[nodeOf(p, star)]) : [1];
  return Math.max(...far) / Math.min(...far) - 1 + Math.max(0, 0.75 - Math.min(...way) / Math.max(...way)) * 1.5;
}

function draw(level: LevelDef, rng: Rng, crews: number, sizes: (kind: string) => Sizes | undefined): Place {
  const grow = crews > 2 ? level.grow : 1, bw = Math.round(level.width * grow), bh = Math.round(level.height * grow), w = bw + OUTSIDE * 2, h = bh + OUTSIDE * 2;
  const cells = new Uint8Array(w * h), set = (x: number, y: number, c: number) => { cells[y * w + x] = c; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y);
    set(x, y, e < 1 ? CELL.EDGE : e <= ROAD ? CELL.ROAD : e < OUTSIDE ? CELL.YARD : e === OUTSIDE ? CELL.WALL : CELL.FLOOR);
  }

  // Rooms: cut the largest one in two, until there are enough.
  const SMALL = 5, rooms: Room[] = [{ x: OUTSIDE + 1, y: OUTSIDE + 1, w: bw - 2, h: bh - 2, vault: false }], want = Math.round(level.rooms * (crews > 2 ? grow * grow : 1));
  // In a packed building like the hotel, make rows of matching rooms instead of long galleries.
  const suites = want >= Math.round(rooms[0].w * rooms[0].h / (SMALL + 1) ** 2);
  while (rooms.length < want) {
    const order = rooms.filter((r) => Math.max(r.w, r.h) >= SMALL * 2 + 1).sort((a, b) => b.w * b.h - a.w * a.h), r = order[rng() < 0.75 ? 0 : Math.min(1, order.length - 1)];
    if (!r) break;
    const tall = r.h > r.w || (r.h === r.w && rng() < 0.5), size = tall ? r.h : r.w, at = suites ? Math.floor((size - 1) / 2) : int(rng, SMALL, size - SMALL - 1);
    if (tall) { for (let x = r.x; x < r.x + r.w; x++) set(x, r.y + at, CELL.WALL); rooms.push({ x: r.x, y: r.y + at + 1, w: r.w, h: r.h - at - 1, vault: false }); r.h = at; }
    else { for (let y = r.y; y < r.y + r.h; y++) set(r.x + at, y, CELL.WALL); rooms.push({ x: r.x + at + 1, y: r.y, w: r.w - at - 1, h: r.h, vault: false }); r.w = at; }
  }

  // Doors: every room can be reached, and there are enough rounds to run away from a guard.
  const could: Door[] = [];
  rooms.forEach((a, i) => rooms.forEach((b, j) => {
    if (b.x === a.x + a.w + 1) { const lo = Math.max(a.y, b.y), hi = Math.min(a.y + a.h, b.y + b.h); if (hi - lo >= 4) could.push({ x: a.x + a.w, y: int(rng, lo + 1, hi - 3), flat: false, kind: DOOR.OPEN, rooms: [i, j] }); }
    if (b.y === a.y + a.h + 1) { const lo = Math.max(a.x, b.x), hi = Math.min(a.x + a.w, b.x + b.w); if (hi - lo >= 4) could.push({ x: int(rng, lo + 1, hi - 3), y: a.y + a.h, flat: true, kind: DOOR.OPEN, rooms: [i, j] }); }
  }));
  const linked = (without: number): Door[] | null => {
    const group = rooms.map((_, i) => i), of = (i: number): number => (group[i] === i ? i : of(group[i])), tree: Door[] = [];
    for (const d of shuffle(rng, [...could])) { const [a, b] = d.rooms; if (a === without || b === without || of(a) === of(b)) continue; group[of(a)] = of(b); tree.push(d); }
    return new Set(rooms.map((_, i) => i).filter((i) => i !== without).map(of)).size === 1 ? tree : null;
  };
  // The vault is a small room that nobody needs to go through. Preferably without a wall to the street.
  const inner = (r: Room) => r.x > OUTSIDE + 1 && r.y > OUTSIDE + 1 && r.x + r.w < w - OUTSIDE - 1 && r.y + r.h < h - OUTSIDE - 1;
  let vault = -1, tree: Door[] | null = null;
  // Its door is in the wall at the bottom, because that is the one that everybody can see well.
  const front = (i: number) => could.filter((d) => d.flat && d.rooms[0] === i);
  for (const i of rooms.map((_, i) => i).sort((a, b) => Math.min(1, front(b).length) - Math.min(1, front(a).length) || Number(inner(rooms[b])) - Number(inner(rooms[a])) || rooms[a].w * rooms[a].h - rooms[b].w * rooms[b].h)) {
    // A vault must not take up a whole side of the building and leave a car without an entrance.
    if (!could.some((d) => d.rooms.includes(i)) || (rooms.length > 3 && (rooms[i].w === bw - 2 || rooms[i].h === bh - 2))) continue;
    tree = linked(i);
    if (tree) { vault = i; break; }
  }
  if (!tree) tree = linked(-1)!;
  const doors = [...tree];
  // Keep the side passages. A locked shortcut can be worth opening on the way back.
  for (const d of could) if (!doors.includes(d) && !d.rooms.includes(vault)) doors.push(d);
  if (vault >= 0) { rooms[vault].vault = true; const best = front(vault); doors.push({ ...some(rng, best.length ? best : could.filter((d) => d.rooms.includes(vault))), kind: DOOR.VAULT }); }

  // Park in line with a wide entrance. Prefer a different room for every crew.
  const sides = crews === 1 ? [int(rng, 0, 3)] : crews === 2 ? (rng() < 0.5 ? [0, 2] : [1, 3]) : shuffle(rng, [0, 1, 2, 3]).slice(0, crews), cars: Parking[] = [];
  const entries: number[] = [];
  const wayIn = (side: number, kind: number): Spot | null => {
    const flat = side % 2 === 0;
    const edge = rooms.map((r, i) => ({ r, i })).filter(({ r }) => !r.vault && (
      side === 0 ? r.y === OUTSIDE + 1 : side === 1 ? r.x + r.w === w - OUTSIDE - 1 :
      side === 2 ? r.y + r.h === h - OUTSIDE - 1 : r.x === OUTSIDE + 1));
    for (const { r, i } of shuffle(rng, edge).sort((a, b) => Number(entries.includes(a.i)) - Number(entries.includes(b.i)))) {
      const d: Door = {
        x: flat ? int(rng, r.x + 1, r.x + r.w - 3) : side === 1 ? w - OUTSIDE - 1 : OUTSIDE,
        y: flat ? (side === 0 ? OUTSIDE : h - OUTSIDE - 1) : int(rng, r.y + 1, r.y + r.h - 3),
        flat, kind, rooms: [i, -1],
      };
      if (doors.some((o) => o.flat === flat && (flat ? o.y === d.y && Math.abs(o.x - d.x) < 4 : o.x === d.x && Math.abs(o.y - d.y) < 4))) continue;
      doors.push(d);
      if (kind === DOOR.OPEN) entries.push(i);
      return flat ? { x: d.x + 1, y: d.y } : { x: d.x, y: d.y + 1 };
    }
    return null;
  };
  for (const side of sides) {
    const { x, y } = wayIn(side, DOOR.OPEN) ?? { x: Math.floor(w / 2), y: Math.floor(h / 2) };
    const spot = [{ x, y: LANE, a: 0 }, { x: w - LANE, y, a: Math.PI / 2 }, { x, y: h - LANE, a: Math.PI }, { x: LANE, y, a: -Math.PI / 2 }][side];
    cars.push({ ...spot, side, s: along({ w, h }, spot.x, spot.y) });
  }
  const lobbies = new Set(entries.map((i) => rooms[i]));
  // With only one car there is still a second exit to shake off a guard.
  if (crews === 1) {
    for (const turn of [2, 1, 3]) if (wayIn((sides[0] + turn) % 4, DOOR.OPEN)) break;
  } else for (let n = 0; n < (crews > 2 ? 2 : 1); n++) wayIn(int(rng, 0, 3), rng() < level.locks ? DOOR.LOCKED : DOOR.OPEN);

  // Keep the paths between the entrances open. Locks guard side rooms and shortcuts.
  const links = doors.filter((d) => d.rooms[1] >= 0 && d.kind === DOOR.OPEN);
  const route = throughDoors(links, entries);
  const optional = shuffle(rng, links.filter((d) => !route.has(d) || level.locks >= 1));
  for (const d of optional.slice(0, Math.round(links.length * level.locks))) d.kind = DOOR.LOCKED;
  for (const d of doors) { set(d.x, d.y, CELL.FLOOR); if (d.flat) set(d.x + 1, d.y, CELL.FLOOR); else set(d.x, d.y + 1, CELL.FLOOR); }

  // A clear first delivery from just inside the entrance straight back to the car.
  const depth = OUTSIDE + 3;
  const lanes = cars.map((c) => c.side % 2 === 0
    ? { x: c.x, y: c.side === 0 ? depth : h - depth }
    : { x: c.side === 3 ? depth : w - depth, y: c.y });
  const aisle = (x: number, y: number) => lanes.some((l) => Math.abs(l.x - x) < 1 && Math.abs(l.y - y) < 1);
  const place: Place = { w, h, cells, rooms, doors, cars, cameras: [], lasers: [], items: [], rounds: [], phone: { x: 0, y: 0, a: 0 }, fuse: { x: 0, y: 0, a: 0 }, stage: null, islands: [], bins: [] };
  // The prize stands in the middle of a large room, about as far from every car, with nothing else around it.
  const worth = (r: Room) => { const far = cars.map((c) => Math.hypot(c.x - r.x - r.w / 2, c.y - r.y - r.h / 2)); return Math.min(r.w, r.h, 9) * 9 + r.w * r.h - (Math.min(r.w, r.h) < 6 ? 40 : 0) - (Math.max(...far) - Math.min(...far)) * 4; };
  const open = rooms.filter((r) => !r.vault), innerHalls = open.filter((r) => !lobbies.has(r));
  const hall = level.guarded && vault >= 0 ? rooms[vault] : [...(innerHalls.length ? innerHalls : open)].sort((a, b) => worth(b) - worth(a))[0], prized = !!sizes(level.prize);
  if (prized) place.stage = { x: Math.round(hall.x + hall.w / 2), y: Math.round(hall.y + hall.h / 2) };
  const byDoor = (x: number, y: number, far: number) => doors.some((d) => Math.hypot(d.x + (d.flat ? 1 : 0.5) - x, d.y + (d.flat ? 0.5 : 1) - y) < far);
  // Something to hide behind, most of it along the walls, as in a real room. It never makes a way narrower than two squares.
  // First one big piece in the middle of every room that has space for people to walk around it.
  for (const r of rooms) {
    if (r.vault || (place.stage && r === hall) || Math.min(r.w, r.h) < 6) continue;
    const long = Math.max(r.w, r.h) >= 7 ? 3 : 2, w_ = r.w >= r.h ? long : 2, h_ = r.w >= r.h ? 2 : long, x0 = r.x + Math.round((r.w - w_) / 2), y0 = r.y + Math.round((r.h - h_) / 2);
    let fits = true;
    for (let y = y0; y < y0 + h_; y++) for (let x = x0; x < x0 + w_; x++) if (cells[y * w + x] !== CELL.FLOOR || aisle(x + 0.5, y + 0.5) || byDoor(x + 0.5, y + 0.5, 2.3)) fits = false;
    if (!fits) continue;
    for (let y = y0; y < y0 + h_; y++) for (let x = x0; x < x0 + w_; x++) set(x, y, CELL.LOW);
    if (roomy(place, r)) place.islands.push({ x: x0, y: y0, w: w_, h: h_ }); else for (let y = y0; y < y0 + h_; y++) for (let x = x0; x < x0 + w_; x++) set(x, y, CELL.FLOOR);
  }
  const isle = (r: Room) => place.islands.some((i) => i.x >= r.x && i.x < r.x + r.w && i.y >= r.y && i.y < r.y + r.h);
  for (const r of rooms) for (let n = Math.floor(r.w * r.h * 1.3), left = Math.floor(r.w * r.h / 6.5), mid = isle(r) ? 0 : Math.floor(r.w * r.h / 26); n > 0 && left > 0; n--) {
    let x = int(rng, r.x, r.x + r.w - 1), y = int(rng, r.y, r.y + r.h - 1);
    if (n > r.w * r.h / 3) { const k = int(rng, 0, 4); if (k < 2) y = r.y; else if (k === 2) y = r.y + r.h - 1; else if (k === 3) x = r.x; else x = r.x + r.w - 1; }
    const back = y === r.y, wall = x === r.x || back || x === r.x + r.w - 1 || y === r.y + r.h - 1;
    if (cells[y * w + x] !== CELL.FLOOR || aisle(x + 0.5, y + 0.5) || byDoor(x + 0.5, y + 0.5, 2.6) || (place.stage && r === hall && Math.hypot(place.stage.x - x - 0.5, place.stage.y - y - 0.5) < (r.vault ? 1.9 : 2.7)) || (!wall && mid <= 0)) continue;
    set(x, y, !wall || rng() < (back ? 0.4 : 0.8) ? CELL.LOW : CELL.TALL);
    if (!roomy(place, r)) set(x, y, CELL.FLOOR); else { left--; if (!wall) mid--; }
  }

  // Loot. Something big goes where it fits.
  const taken: { x: number; y: number; r: number }[] = [];
  const put = (kind: string, where: Room[], at?: Spot): boolean => {
    const size = sizes(kind);
    if (!size) return false;
    for (let n = 0; n < (at ? 1 : 40); n++) {
      const r = some(rng, where), up = rng() < 0.5;
      const x = at?.x ?? int(rng, r.x + 1, r.x + r.w - 1), y = at?.y ?? int(rng, r.y + 1, r.y + r.h - 1);
      const dx = (up ? size.wide : size.long) / 2, dy = (up ? size.long : size.wide) / 2, big = Math.max(dx, dy);
      // A heavy piece beside the first pickup can steal the Grab prompt on the way in.
      if (size.people > 1 && lanes.some((l) => Math.hypot(l.x - x, l.y - y) < big + 2)) continue;
      if (!free(place, x, y) || byDoor(x, y, big + 1.2) || taken.some((t) => Math.hypot(t.x - x, t.y - y) < t.r + big + 0.35)) continue;
      let fits = true;
      for (let yy = Math.floor(y - dy); yy <= Math.floor(y + dy - 0.01); yy++) for (let xx = Math.floor(x - dx); xx <= Math.floor(x + dx - 0.01); xx++) if (cells[yy * w + xx] !== CELL.FLOOR) fits = false;
      if (!fits) continue;
      place.items.push({ kind, x, y, a: up ? Math.PI / 2 : 0 });
      taken.push({ x, y, r: big });
      return true;
    }
    return false;
  };
  const deck: string[] = [];
  if (place.stage) { const size = sizes(level.prize)!; place.items.push({ kind: level.prize, x: place.stage.x, y: place.stage.y, a: 0, prize: true }); taken.push({ ...place.stage, r: Math.max(size.long, size.wide) / 2 + 0.4 }); }
  if (vault >= 0) for (const kind of parseLoot(level.vault)) put(kind, [rooms[vault]]);
  const heavy = crews + 1, many = place.items.length + heavy + 4 + crews * 3;
  let big = 0;
  const draws = parseLoot(level.loot);
  // Same offer to every crew. Use the middle value so even the first trip is worth taking.
  const singles = draws.filter((k) => sizes(k)?.people === 1).sort((a, b) => sizes(a)!.value - sizes(b)!.value);
  const small = singles[Math.floor(singles.length / 2)];
  if (small) lanes.forEach(({ x, y }, i) => {
    const flat = cars[i].side % 2 === 0;
    for (const n of [0, 1, -1]) if (put(small, open, { x: flat ? x + n : x, y: flat ? y : y + n })) break;
  });
  // Put the first shared load in a room reached along the open route.
  const pairs = draws.filter((k) => sizes(k)?.people === 2), through = [...new Set([...route].flatMap((d) => d.rooms))];
  if (pairs.length && through.length && put(some(rng, pairs), through.map((i) => rooms[i]))) big++;
  for (let n = 0; n < 90 && place.items.length < many && draws.length; n++) {
    if (!deck.length) deck.push(...shuffle(rng, [...draws]));
    // First enough big things, and small ones after that.
    const at = deck.findIndex((k) => ((sizes(k)?.people ?? 1) > 1) === big < heavy), kind = at >= 0 ? deck.splice(at, 1)[0] : deck.pop()!, isBig = (sizes(kind)?.people ?? 1) > 1;
    if (at < 0 && isBig !== big < heavy && big >= heavy) continue;
    if (put(kind, open) && isBig) big++;
    else if (isBig && n > 40) big++;
  }

  // Guards, cameras, a telephone and the fuse box.
  const middle = (r: Room): Spot => { let at = { x: r.x + 1, y: r.y + 1 }, near = Infinity; for (let y = r.y + 1; y < r.y + r.h; y++) for (let x = r.x + 1; x < r.x + r.w; x++) { const d = Math.hypot(x - r.x - r.w / 2, y - r.y - r.h / 2); if (d < near && free(place, x, y)) { near = d; at = { x, y }; } } return at; };
  const guards = Math.max(level.guards > 0 ? 1 : 0, Math.round(level.guards * (0.4 + crews * 0.3)));
  // Give people a clear look at the first job before a patrol reaches the door.
  const patrol = () => shuffle(rng, [...open]).sort((a, b) => Number(lobbies.has(a)) - Number(lobbies.has(b)));
  for (let n = 0; n < guards; n++) {
    const [start, ...rest] = patrol();
    place.rounds.push([start, ...shuffle(rng, rest).slice(0, 3)].map(middle));
  }
  for (const r of patrol().slice(0, Math.round(level.cameras * (crews > 2 ? 1.3 : 1)))) {
    const left = rng() < 0.5, top = rng() < 0.5, x = left ? r.x + 0.25 : r.x + r.w - 0.25, y = top ? r.y + 0.25 : r.y + r.h - 0.25;
    place.cameras.push({ x, y, a: Math.atan2(r.y + r.h / 2 - y, r.x + r.w / 2 - x), phase: rng() * 6 });
  }
  const onWall = (): Spot & { a: number } => {
    for (let n = 0; n < 60; n++) {
      const r = some(rng, open), top = rng() < 0.6, x = top ? int(rng, r.x + 1, r.x + r.w - 1) : rng() < 0.5 ? r.x + 1 : r.x + r.w - 1, y = top ? r.y + 1 : int(rng, r.y + 1, r.y + r.h - 1), a = top ? Math.PI / 2 : x === r.x + 1 ? 0 : Math.PI;
      if (free(place, x, y) && !byDoor(x, y, 2) && taken.every((t) => Math.hypot(t.x - x, t.y - y) > t.r + 1)) { taken.push({ x, y, r: 0.5 }); return { x, y, a }; }
    }
    return { ...middle(open[0]), a: Math.PI / 2 };
  };
  // Beams go from wall to wall, first of all in front of the vault.
  const before = doors.find((d) => d.kind === DOOR.VAULT)?.rooms.find((r) => r !== vault);
  for (const r of [...(before === undefined ? [] : [rooms[before]]), ...shuffle(rng, open.filter((r) => r !== rooms[before ?? -1]))]) {
    if (place.lasers.length >= Math.round(level.lasers * (crews > 2 ? 1.3 : 1))) break;
    const tall = r.h > r.w, lines: number[] = [];
    for (let i = 2; i < (tall ? r.h : r.w) - 2; i++) {
      let clear = true;
      for (let k = 0; k < (tall ? r.w : r.h) && clear; k++) {
        const x = tall ? r.x + k : r.x + i, y = tall ? r.y + i : r.y + k;
        clear = cells[y * w + x] === CELL.FLOOR && !aisle(x + 0.5, y + 0.5) && !(place.stage && Math.hypot(place.stage.x - x - 0.5, place.stage.y - y - 0.5) < 2.2);
      }
      const x = tall ? r.x - 0.5 : r.x + i + 0.5, y = tall ? r.y + i + 0.5 : r.y - 0.5;
      if (clear && !byDoor(x, y, 1.6) && !byDoor(tall ? r.x + r.w + 0.5 : x, tall ? y : r.y + r.h + 0.5, 1.6)) lines.push(i);
    }
    if (!lines.length) continue;
    const i = some(rng, lines) + 0.5;
    place.lasers.push({ ...(tall ? { x: r.x, y: r.y + i, x2: r.x + r.w, y2: r.y + i } : { x: r.x + i, y: r.y, x2: r.x + i, y2: r.y + r.h }), phase: Math.round(rng() * 60) / 10 });
  }
  place.phone = onWall();
  place.fuse = onWall();
  const round = lap(place);
  // Never right in front of a car that leaves, and mostly on another side than the one before.
  for (let s = 5, side = 1; s < round - 4; s += 7.5 + rng() * 3) if (cars.every((c) => { const d = (((s - c.s) % round) + round) % round; return d > 8 && d < round - 4.5; }) && !corner(place, s)) { if (rng() < 0.7) side = -side; place.bins.push({ s, side }); }
  return place;
}

/** Connect every unlocked street entrance to the first, using as few doors as possible. */
function throughDoors(links: Door[], entries: number[]): Set<Door> {
  const parent = new Map<number, Door>(), visit = entries.slice(0, 1);
  const other = (d: Door, room: number) => d.rooms[0] === room ? d.rooms[1] : d.rooms[0];
  for (const room of visit) for (const d of links) {
    if (!d.rooms.includes(room)) continue;
    const next = other(d, room);
    if (next === entries[0] || parent.has(next)) continue;
    parent.set(next, d);
    visit.push(next);
  }
  const route = new Set<Door>();
  for (let room of entries) while (parent.has(room)) {
    const d = parent.get(room)!;
    route.add(d);
    room = other(d, room);
  }
  return route;
}

/** Whether every free square of a room still has a way of two squares wide to the rest of it. */
function roomy(p: Place, r: Room): boolean {
  const { cells, w } = p, seen = new Set<number>(), nodes: number[] = [];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (cells[y * w + x] === CELL.FLOOR && ![[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => free(p, x + a, y + b))) return false;
  for (let y = r.y; y <= r.y + r.h; y++) for (let x = r.x; x <= r.x + r.w; x++) if (free(p, x, y)) nodes.push(y * w + x);
  const todo = nodes.slice(0, 1), all = new Set(nodes);
  while (todo.length) { const i = todo.pop()!; if (seen.has(i) || !all.has(i)) continue; seen.add(i); todo.push(i + 1, i - 1, i + w, i - w); }
  return seen.size === nodes.length;
}

// ---------------------------------------------------------------- walking around

const FREE = (c: number) => c === CELL.ROAD || c === CELL.YARD || c === CELL.FLOOR;
export const free = (p: Place, x: number, y: number): boolean => x > 0 && y > 0 && x < p.w && y < p.h && FREE(p.cells[(y - 1) * p.w + x - 1]) && FREE(p.cells[(y - 1) * p.w + x]) && FREE(p.cells[y * p.w + x - 1]) && FREE(p.cells[y * p.w + x]);
export const nodeOf = (p: Place, at: Spot): number => Math.max(1, Math.min(p.h - 1, Math.round(at.y))) * p.w + Math.max(1, Math.min(p.w - 1, Math.round(at.x)));
/** Where you stand to load a car: on the pavement next to it. */
export const dock = (c: Parking, off = 0): Spot => [{ x: c.x + off, y: c.y + 2 }, { x: c.x - 2, y: c.y + off }, { x: c.x + off, y: c.y - 2 }, { x: c.x + 2, y: c.y + off }][c.side];
/** Whether these squares are under a car that has not left yet. */
export const underCar = (c: Parking, x: number, y: number): boolean => { const flat = c.side % 2 === 0; return Math.abs(x - c.x) < (flat ? CAR.long : CAR.wide) && Math.abs(y - c.y) < (flat ? CAR.wide : CAR.long); };
/** How far a point is from the side of a parked car. */
export function carGap(c: Parking, x: number, y: number): number {
  const flat = c.side % 2 === 0;
  return Math.hypot(Math.max(0, Math.abs(x - c.x) - (flat ? CAR.long : CAR.wide)), Math.max(0, Math.abs(y - c.y) - (flat ? CAR.wide : CAR.long)));
}

/** How many steps it is from every node to this one, 9999 when there is no way. `shut` says which squares are in the way besides walls, or with `only` instead of them. */
export function flood(p: Place, to: number, shut?: (x: number, y: number) => boolean, only = false): Uint16Array {
  const { w, h } = p, far = new Uint16Array(w * h).fill(9999), can = new Int8Array(w * h), queue = [to];
  const ok = (i: number) => {
    if (!can[i]) { const x = i % w, y = Math.floor(i / w); can[i] = (only ? x > 0 && y > 0 : free(p, x, y)) && !(shut && (shut(x - 0.5, y - 0.5) || shut(x + 0.5, y - 0.5) || shut(x - 0.5, y + 0.5) || shut(x + 0.5, y + 0.5))) ? 1 : -1; }
    return can[i] > 0;
  };
  far[to] = 0;
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n], d = far[i] + 1;
    for (const j of [i - 1, i + 1, i - w, i + w]) if (j >= 0 && j < far.length && far[j] > d && ok(j)) { far[j] = d; queue.push(j); }
  }
  return far;
}

// ---------------------------------------------------------------- the road around the building

/** The corners of the road are quarters of a circle. */
const BEND = 3;
type Ground = { w: number; h: number };
/** How long the round over the road is. */
export const lap = (g: Ground): number => 2 * (g.w + g.h - LANE * 4) - 8 * BEND + 2 * Math.PI * BEND;
/** Where the round is after `s` units, clockwise from the top left. `side` goes to the outside of the road. */
export function onRoad(g: Ground, s: number, side = 0): Spot & { a: number } {
  const L = g.w - LANE * 2 - BEND * 2, H = g.h - LANE * 2 - BEND * 2, Q = Math.PI * BEND / 2, all = lap(g);
  s = ((s % all) + all) % all;
  const x0 = LANE + BEND, y0 = LANE, turns = [L, H, L, H], corners = [[g.w - LANE - BEND, LANE + BEND], [g.w - LANE - BEND, g.h - LANE - BEND], [LANE + BEND, g.h - LANE - BEND], [LANE + BEND, LANE + BEND]];
  const starts = [[x0, y0], [g.w - LANE, LANE + BEND], [g.w - LANE - BEND, g.h - LANE], [LANE, g.h - LANE - BEND]];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    if (s < turns[i]) return { x: starts[i][0] + Math.cos(a) * s + Math.sin(a) * side, y: starts[i][1] + Math.sin(a) * s - Math.cos(a) * side, a };
    s -= turns[i];
    if (s < Q) { const b = a + s / BEND; return { x: corners[i][0] + Math.sin(b) * (BEND + side), y: corners[i][1] - Math.cos(b) * (BEND + side), a: b }; }
    s -= Q;
  }
  return { x: x0, y: y0, a: 0 };
}
/** Where a car that starts at `s` leaves town: at the third corner it goes straight on. */
export function wayOut(g: Ground, s: number): number {
  const L = g.w - LANE * 2 - BEND * 2, H = g.h - LANE * 2 - BEND * 2, Q = Math.PI * BEND / 2, all = lap(g), bends = [L, L + Q + H, L + Q + H + Q + L, all - Q].map((b) => s + ((((b - s) % all) + all) % all)).sort((a, b) => a - b);
  return bends[2];
}
/** The same as `onRoad` for a car that leaves town at `out`. */
export function onWay(g: Ground, s: number, side: number, out: number): Spot & { a: number } {
  if (s <= out) return onRoad(g, s, side);
  const at = onRoad(g, out - 0.001, side), far = s - out;
  return { x: at.x + Math.cos(at.a) * far, y: at.y + Math.sin(at.a) * far, a: at.a };
}
export function corner(g: Ground, s: number): boolean { const a = onRoad(g, s - 2).a, b = onRoad(g, s + 2).a; return Math.abs(a - b) > 0.01; }
/** Which part of the round is closest to a point. */
export function along(g: Ground, x: number, y: number): number {
  let best = 0, near = Infinity;
  for (let s = 0; s < lap(g); s += 0.5) { const p = onRoad(g, s), d = Math.hypot(p.x - x, p.y - y); if (d < near) { near = d; best = s; } }
  return best;
}

// ---------------------------------------------------------------- over the network

/** The building as text for the pages. The loot is not in it, because that moves. */
export function packPlace(p: Place): string {
  let cells = "";
  for (let i = 0, n = 1; i < p.cells.length; i += n, n = 1) { while (i + n < p.cells.length && p.cells[i + n] === p.cells[i]) n++; cells += "abcdefg"[p.cells[i]] + (n > 1 ? n : ""); }
  const r = (v: number) => Math.round(v * 100) / 100;
  return JSON.stringify({ ...p, cells, items: [], rounds: [], cameras: p.cameras.map((c) => ({ x: c.x, y: c.y, a: r(c.a), phase: r(c.phase) })), bins: p.bins.map((b) => ({ s: r(b.s), side: b.side })) });
}
export function readPlace(text: string): Place {
  const p = JSON.parse(text) as Omit<Place, "cells"> & { cells: string }, cells = new Uint8Array(p.w * p.h);
  let i = 0;
  for (const [, c, n] of p.cells.matchAll(/([a-g])(\d*)/g)) { const to = i + Number(n || 1); cells.fill("abcdefg".indexOf(c), i, to); i = to; }
  return { ...p, cells };
}
