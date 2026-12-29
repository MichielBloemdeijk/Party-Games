import * as THREE from "three";
import { coinAt, ROW } from "../coins.ts";
import type { Country } from "../country.ts";
import type { TruckState } from "../schema.ts";
import { Many, Mold, glowing } from "./shapes.ts";

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), GOLD = new THREE.Color("#ffc93c"), LOST = new THREE.Color("#7dff8f");

/** The coins on the road: one shape, drawn many times. */
export class CoinRows {
  readonly many = new Many(new Mold().tube("#ffffff", 0, 0, 0, 0.75, 0.2, "z", 14).tube("#c98a10", 0, 0, 0, 0.5, 0.24, "z", 10).make(), glowing(1.1), 160, false);
  update(state: TruckState, C: Country, x: number, y: number, t: number): void {
    for (const c of state.coins.values()) {
      if (!c.left) continue;
      const mid = coinAt(C, c, 2);
      if (Math.abs(mid.x - x) + Math.abs(mid.y - y) > 190) continue;
      for (let i = 0; i < ROW; i++) if (c.left & (1 << i)) {
        const q = coinAt(C, c, i);
        this.many.put(M.compose(P.set(q.x, q.h + 1.15 + Math.sin(t * 3 + i * 0.8) * 0.12, q.y), Q.setFromAxisAngle(UP, t * 2.6 + i * 0.5), S.setScalar(c.lost ? 1.15 : c.n > 4 ? 1.1 : 0.95)), c.lost ? LOST : GOLD);
      }
    }
    this.many.end();
  }
}
