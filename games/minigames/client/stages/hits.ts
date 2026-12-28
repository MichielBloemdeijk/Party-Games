import { play } from "../../../../core/client/audio.ts";
import type { Fx } from "../../schema.ts";
import type { Stagehand } from "../stage.ts";

/** Two people who bump into each other. The star is small, behind them and gone at once, so that you see their face. */
export function softHit(k: Stagehand, f: Extract<Fx, { k: "hit" }>): true {
  const a = k.actor(f.id), F = k.fx, mine = f.id === k.me, near = k.near(f.x, f.y);
  if (a && f.power > 1) { a.hero.act("hit"); a.flash = Math.min(0.35, f.power * 0.2); }
  if (f.power > 0.8) F.star(f.x, 0.9, f.y - 0.45, 0.5, "#fff3cf", 0.08);
  F.sparks(f.x, 0.8, f.y, 3 + f.power * 4, "#ffd98a", { a: f.a, cone: 1.6, speed: 7, up: 3 }); F.dust(f.x, f.y, 2, { a: f.a, cone: 1.5, speed: 3 });
  play("wall", Math.min(1, f.power * 0.5) * (mine ? 1 : near * 0.5), 1.1); if (mine && f.power > 1) F.shake(0.16 * f.power); return true;
}
