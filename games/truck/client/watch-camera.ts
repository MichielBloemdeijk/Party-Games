import { Vector3 } from "three";
import { outOf } from "../drive.ts";
import { ChaseCamera } from "./camera.ts";

const UP = new Vector3(0, 1, 0);

/** Swing out to see the cab past the load. Rise over a delivery without drawing a route. */
export class RoadCamera extends ChaseCamera {
  depot = -1; tug = false;
  private swing = 0;

  constructor(private calm: boolean) { super(); }

  override cut(): void { super.cut(); this.swing = 0; }

  override update(...[camera, country, s, options, dt]: Parameters<ChaseCamera["update"]>): void {
    const yard = this.depot >= 0 && country.ground(s.x, s.y).depot === this.depot;
    super.update(camera, country, s, { ...options, yard, near: options.near * (yard ? 1 : this.tug ? 1.48 : 1.13) }, dt);
    if (this.calm) return;

    // On the open road, orbit the hitch. The same turn of the lens keeps it in frame.
    const want = options.tow && !yard ? Math.min(1, camera.aspect) * 0.48 * (1 - this.above) : 0;
    const eye = camera.position, dx = eye.x - s.x, dy = eye.z - s.y;
    if (!want && !this.swing) return;
    // The usual camera checks the road behind us. A house beside it can still hide this angle.
    const cab = country.height(s.x, s.y) + 2.4;
    const clear = (angle: number) => {
      const c = Math.cos(angle), z = Math.sin(angle), x = dx * c - dy * z, y = dx * z + dy * c;
      for (let i = 2; i <= 10; i++) {
        const t = i / 10, px = s.x + x * t, py = s.y + y * t, h = cab + (eye.y - cab) * t;
        for (const box of country.boxesAt(px, py)) {
          if (box.kind !== "post" && box.h + box.tall + 1 > h && outOf(box, px, py, 1.4)) return false;
        }
      }
      return true;
    };
    // Ease back behind the truck before a roof reaches the lens.
    const to = want && clear(want) ? want : 0;
    this.swing += (to - this.swing) * (1 - Math.exp(-dt * (to ? 1.8 : 5)));
    if (this.swing < 0.001 || !clear(this.swing)) { this.swing = 0; return; }
    const c = Math.cos(this.swing), z = Math.sin(this.swing), x = s.x + dx * c - dy * z, y = s.y + dx * z + dy * c;
    eye.set(x, Math.max(eye.y, country.height(x, y) + 3), y);
    camera.rotateOnWorldAxis(UP, -this.swing);
    camera.rotateX(-this.swing * 0.14);
  }
}
