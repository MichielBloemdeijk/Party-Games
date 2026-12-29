import { buzz as shake } from "../../../core/client/feel.ts";

let until = 0, power = 0;
/** Shakes the controller or the phone, once for everything that one hit does. The view shakes it for every bump, and a stage for what is special there: a small one never cuts a big one short. */
export function buzz(pattern: VibratePattern): void {
  const now = performance.now(), ms = typeof pattern === "number" ? pattern : pattern.reduce((n, t) => n + t, 0);
  if (now < until && ms <= power) return;
  until = now + Math.max(180, ms); power = ms;
  shake(pattern);
}
