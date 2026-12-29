import * as THREE from "three";
import type { Country } from "../country.ts";
import type { Player, TruckState } from "../schema.ts";
import { Many } from "./shapes.ts";
import type { Spot } from "./trucks.ts";

/** From this close the arrows go to the trailer itself, and no longer to the yard. */
export const NEAR = 48;
const M = new THREE.Matrix4(), T = new THREE.Matrix4(), S = new THREE.Matrix4();
const flat = (order: number) => new THREE.MeshBasicMaterial({ toneMapped: false, depthWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order });

/** For an empty truck near a yard: a glowing ring in front of every load that waits, and fat arrows to the one you are looking at. */
export class Pickup {
  readonly obj = new THREE.Group();
  private arrows: Many; private edges: Many; private rings: Many; private rims: Many; private t = 0; private to = "";
  constructor() {
    const chevron = (d: number) => new THREE.ShapeGeometry(new THREE.Shape([[-1.2 - d, -1.5 - d], [0, 0], [-1.2 - d, 1.5 + d], [0.2 + d * 0.4, 1.5 + d], [1.5 + d * 1.5, 0], [0.2 + d * 0.4, -1.5 - d]].map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2);
    this.edges = new Many(chevron(0.3), flat(2), 10, false); this.arrows = new Many(chevron(0), flat(4), 10, false);
    this.rims = new Many(new THREE.RingGeometry(1.75, 2.75, 28).rotateX(-Math.PI / 2), flat(2), 8, false); this.rings = new Many(new THREE.RingGeometry(1.95, 2.55, 28).rotateX(-Math.PI / 2), flat(4), 8, false);
    [this.edges, this.rims, this.arrows, this.rings].forEach((m, i) => { m.mesh.renderOrder = 3 + i; this.obj.add(m.mesh); });
  }
  update(state: TruckState, C: Country, p: Player | undefined, s: Spot | null, dt: number): void {
    this.t += dt;
    if (p?.inGame && s && !p.trailer && state.phase === "playing" && state.stage === "shift") {
      let best = "", least = 1e9; const c = Math.cos(s.dir), z = Math.sin(s.dir), beat = 1 + 0.1 * Math.sin(this.t * 6), rings: [string, number, number][] = [];
      for (const [id, t] of state.trailers) {
        if (t.by) continue;
        // You hitch with your tail, so you stand in front of it.
        const x = t.x + Math.cos(t.a) * 2.6, y = t.y + Math.sin(t.a) * 2.6, dx = x - s.x, dy = y - s.y, far = Math.hypot(dx, dy);
        if (far > NEAR + 12) continue;
        rings.push([id, x, y]);
        // The one in front of you. Whoever has chosen keeps it, unless another one is much better.
        const cost = far - (dx * c + dy * z) * 0.5 - (id === this.to ? 8 : 0) - (id === p.what ? 30 : 0);
        if (cost < least && far < NEAR) { least = cost; best = id; }
      }
      this.to = best;
      for (const [id, x, y] of rings) { const k = id === best ? beat * 1.15 : 0.9; M.makeTranslation(x, C.height(x, y) + 0.2, y).multiply(S.makeScale(k, 1, k)); this.rims.put(M, "#0b1030"); this.rings.put(M, id === p.what && p.can === "hitch" ? "#7dff8f" : id === best ? "#ffe45c" : "#ffffff"); }
      const t = best ? state.trailers.get(best)! : null;
      if (t) {
        // A bend that starts the way you look and ends in front of the load.
        const x = t.x + Math.cos(t.a) * 2.6, y = t.y + Math.sin(t.a) * 2.6, far = Math.hypot(x - s.x, y - s.y), k = Math.min(16, far * 0.5), ax = s.x + c * k, ay = s.y + z * k, run = (this.t * 1.1) % 1, n = Math.max(0, Math.min(8, Math.floor((far - 7) / 5)));
        const at = (f: number) => { const g = 1 - f; return [g * g * s.x + 2 * g * f * ax + f * f * x, g * g * s.y + 2 * g * f * ay + f * f * y]; };
        for (let i = 0; i < n; i++) {
          const f = (6 + ((i + run) * (far - 8)) / n) / far, [px, py] = at(f), [qx, qy] = at(Math.min(1, f + 0.03)), size = Math.min(1, (i + run) * 1.5, (n - i - run) * 1.5);
          if (size <= 0.05) continue;
          M.makeTranslation(px, C.height(px, py) + 0.22, py).multiply(T.makeRotationY(-Math.atan2(qy - py, qx - px))).multiply(S.makeScale(size, 1, size)); this.edges.put(M, "#0b1030"); this.arrows.put(M, "#ffe45c");
        }
      }
    }
    for (const m of [this.arrows, this.edges, this.rings, this.rims]) m.end();
  }
}
