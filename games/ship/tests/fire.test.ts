import { expect, test } from "vitest";
import { stepPlayer, type Mover } from "../move.ts";
import { heightOf, PLACES } from "../places.ts";
import { defaultContent } from "../library.ts";

test("a fire throws you back, also when you keep walking into it", () => {
  const place = PLACES.find((p) => p.solids.some((s) => s.hot))!, on = PLACES.indexOf(place) + 1, fire = place.solids.find((s) => s.hot)!;
  const far = (p: Mover) => Math.acos(Math.min(1, (p.x * fire.at[0] + p.y * fire.at[1] + p.z * fire.at[2]) / Math.hypot(p.x, p.y, p.z))) * place.r;
  const a = 2.4 / place.r, u = [Math.sin(a) * 0.7071, Math.sin(a) * 0.7071, Math.cos(a)] as const, l = heightOf(place, ...u);
  // Straight at the fire: forwards is what is left of its direction after taking out up.
  const k = u[2], f = [-u[0] * k, -u[1] * k, 1 - u[2] * k], n = Math.hypot(...f);
  const p: Mover = { x: u[0] * l, y: u[1] * l, z: u[2] * l, vx: 0, vy: 0, vz: 0, aim: 0, pitch: 0, ground: true, on, seat: 0, tumble: false, fx: f[0] / n, fy: f[1] / n, fz: f[2] / n };
  let close = 9, back = 0, hops = 0;
  for (let i = 0; i < 180; i++) {
    const was = p.vz; stepPlayer(p, { mx: 1, my: 0, aim: 0, pitch: 0, jump: false } as never, { rules: defaultContent().world.main, frozen: false, deck: null, perks: 0, held: false }, 1 / 60);
    if (p.vz > 1.5 && was < 0.5) hops++;
    const d = far(p); close = Math.min(close, d); if (hops) back = Math.max(back, d);
  }
  expect(hops).toBeGreaterThan(0);
  expect(close).toBeGreaterThan(fire.r);
  expect(back).toBeGreaterThan(1.9);
});
