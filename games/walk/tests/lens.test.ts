import { describe, expect, it } from "vitest";
import { BUS, VIEW, behind } from "../client/lens.ts";

/** Does something between the camera and a place on you go through the bus? */
function hidden(gap: number, back: number, high: number, at: number): boolean {
  for (let i = 0; i <= 400; i++) { const u = i / 400, x = -back + back * u, z = high + (at - high) * u; if (x < -gap && x > -gap - BUS.long && z < BUS.high) return true; }
  return false;
}
/** The part of the picture that is bus. */
function share(gap: number, s: ReturnType<typeof behind>, aspect: number): number {
  const t = Math.tan((s.fov * Math.PI) / 360), n = 40; let hit = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const u = ((i + 0.5) / n * 2 - 1) * t * aspect, v = ((j + 0.5) / n * 2 - 1) * t, dx = Math.cos(s.down) + v * Math.sin(s.down), dz = -Math.sin(s.down) + v * Math.cos(s.down);
    for (let d = 0.1; d < 14; d += 0.08) { const x = -s.back + dx * d, z = s.high + dz * d; if (z < 0) break; if (x < -gap && x > -gap - BUS.long && z < BUS.high && Math.abs(u * d) < BUS.wide) { hit++; break; } }
  }
  return hit / (n * n);
}
const SIZES = [["a big screen", 16 / 9], ["a phone on its side", 780 / 390], ["a phone upright", 390 / 780]] as const;
describe("the camera behind a walker", () => {
  for (const [name, aspect] of SIZES) for (const [where, lid, race] of [["outside", Infinity, 0], ["in the tunnel", VIEW.vault, 0], ["in the last street", Infinity, 1]] as const) {
    const L = (gap: number) => { const v = VIEW.walk(aspect, race); return behind(gap, v.back, v.high, v.fov, v.feet, 0, lid); };
    it(`never has the bus in front of you, on ${name} ${where}`, () => {
      for (let gap = 1; gap <= 14; gap += 0.25) for (const at of [0.8, 1.2, 1.7]) { const s = L(gap); expect(hidden(gap, s.back, s.high, at), `bus ${gap} m behind, ${at} m up`).toBe(false); }
    });
    it(`shows more road than bus, on ${name} ${where}`, () => { for (let gap = 1; gap <= 10; gap += 1) expect(share(gap, L(gap), aspect), `bus at ${gap} m`).toBeLessThan(0.3); });
    it(`keeps you in the picture and never jumps, on ${name} ${where}`, () => {
      let was = L(14);
      for (let gap = 14; gap > 0.6; gap -= 0.05) {
        const s = L(gap), y = Math.tan(Math.atan2(s.high - 1, s.back) - s.down) / Math.tan((s.fov * Math.PI) / 360);
        expect(Math.abs(y)).toBeLessThan(0.85); expect(Math.abs(s.back - was.back)).toBeLessThan(0.3); expect(Math.abs(s.high - was.high)).toBeLessThan(0.3); expect(s.high).toBeLessThanOrEqual(lid); was = s;
      }
    });
  }
});
