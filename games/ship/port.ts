import type { PortDef } from "../../core/shared/reference.ts";
import { START_ART } from "./art.ts";
import { C, PARTS, PART_IDS } from "./parts.ts";
import { PIECES, pieceOf, placed, spun, UNIT } from "./pieces.ts";
import { PLACES } from "./places.ts";
import type { Order } from "./schema.ts";
import type { ShipSim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** For other engines. See docs/porting.md. */
export default {
  levels: (content) => Object.fromEntries(Object.keys(content.levels).map((id) => [id, { room: C, parts: PARTS, pieces: PIECES, places: PLACES }])),
  reference: { mode: "tour", level: "violet", seconds: 40, seed: 7, players: { ann: { name: "Ann", color: 0 }, bob: { name: "Bob", color: 1 }, cat: { name: "Cat", color: 2 } } },
  autopilot(sim: ShipSim, rng) {
    const wait = new Map<string, number>(), any = <T>(a: readonly T[]): T => a[Math.floor(rng() * a.length)];
    return (id, dt): Order | null => {
      const left = (wait.get(id) ?? rng()) - dt;
      wait.set(id, left);
      if (left > 0) return null;
      wait.set(id, 0.4 + rng() * 1.2);
      const p = sim.state.players.get(id)!, ship = sim.state.ships.get(p.ship)!, d = sim.deck(p.ship)!, rooms = [...ship.rooms], own = sim.state.ships.get(id)!;
      if (p.on) return rng() < 0.5 ? { k: "in" } : { k: "touch", n: Math.floor(rng() * 3) };
      if (ship.at && rng() < 0.3) return { k: "out" };
      const dice = rng();
      if (dice < 0.3) {
        const [uid] = any(rooms), x = Math.round((rng() * 2 - 1) * 1200), side = rng() < 0.5 ? 1 : -1;
        return { k: "stick", to: Number(uid), art: any(START_ART), x, y: side * 1440, z: Math.round(600 + rng() * 1500), nx: 0, ny: -side * 127, nz: 0, turn: Math.floor(rng() * 256), size: 30 + Math.floor(rng() * 60) };
      }
      if (dice < 0.6) {
const near = [...ship.pieces].flatMap(([uid, q]) => (q.out ? [] : (pieceOf(q.what).uses ?? []).flatMap((u, n) => { const [x, y] = placed(q, [u.x, u.y, u.z]); return Math.hypot(x - (p.x - d.ox), y - p.y) < 2 ? [{ id: Number(uid), n }] : []; })));
        if (near.length) return { k: "use", ...any(near) };
      }
      if (dice < 0.7) return p.holds ? { k: "throw" } : { k: "visit", id: any([...sim.state.ships.keys()]) };
      if (dice < 0.8) { const q = any([...own.rooms.values()]); return { k: "add", part: any(PART_IDS), x: q.x + any([-1, 0, 1]), y: q.y + any([-1, 0, 1]) }; }
      if (dice < 0.85) { const q = any([...own.rooms.values()]); return { k: "remove", x: q.x, y: q.y }; }
      if (dice < 0.88) return { k: "shake" };
      if (dice < 0.91) return rng() < 0.7 ? { k: "undo" } : { k: "back" };
      if (dice < 0.95) {
        const q = any([...own.rooms.values()]), out = rng() < 0.5, [qx, qy, qz, qw] = spun(rng() * 6).map((v) => v * UNIT);
        return { k: "put", what: any(Object.keys(PIECES)), out, x: q.x * C * 1000 + rng() * 1800 - 900, y: q.y * C * 1000 + rng() * 1800 - 900, z: out ? 2950 : 0, qx, qy, qz, qw, size: 40 + rng() * 60, flip: rng() < 0.3, color: Math.floor(rng() * 8), look: Math.floor(rng() * 6) };
      }
      return { k: "go", to: 1 + Math.floor(rng() * PLACES.length) };
    };
  },
} satisfies PortDef<Content>;
