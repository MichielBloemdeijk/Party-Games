import { TEAM_COLORS, colorOf } from "../../../core/client/character.ts";
import { buzz } from "../../../core/client/feel.ts";
import { BLOCKS, CELL, teamOf } from "../cave.ts";
import type { BreachState, Fx } from "../schema.ts";
import type { Content } from "../spec.ts";
import { SKINS, skinOf } from "./skins.ts";
import { tone } from "./sounds.ts";
import { SAFE_COLOR, type BreachView, type Known } from "./view.ts";

export interface Scene { view: BreachView; state: BreachState; content: Content; known: Known; me: string }
/** What a strike on this does: how many sparks, their colour, and how hard it feels. */
const HARD: Record<string, { sparks: number; color: string; hard: number }> = {
  dirt: { sparks: 2, color: "#ffd9a0", hard: 0.5 }, stone: { sparks: 7, color: "#fff0c8", hard: 0.8 }, wood: { sparks: 0, color: "#ffffff", hard: 0.6 },
  iron: { sparks: 10, color: "#ffb35a", hard: 0.9 }, gem: { sparks: 8, color: "#b8fff0", hard: 0.9 }, chest: { sparks: 4, color: "#ffe08a", hard: 0.8 },
};

/** Everything you see, hear and feel when something happens. What it says on the screen is in hud.ts. */
export function impact(f: Fx, { view, state, content, known, me }: Scene): void {
  const { fx, rubble } = view, C = SKINS[skinOf(content)].colors, self = state.players.get(me);
  const buyer = f.k === "bought" ? state.players.get(f.id) : undefined;
  const x = "i" in f ? f.i % known.w + 0.5 : "x" in f ? f.x : buyer?.x ?? 0, y = "i" in f ? Math.floor(f.i / known.w) + 0.5 : "y" in f ? f.y : buyer?.y ?? 0;
  const near = self ? Math.max(0, 1 - Math.hypot(self.x - x, self.y - y) / 18) : 0, close = near > 0.25;
  const colorAt = (c: number) => (teamOf(c) ? TEAM_COLORS[teamOf(c)] : c === CELL.DIRT ? content.levels[state.level]?.rockColor ?? "#8a5c33" : content.blocks[BLOCKS[c] ?? ""]?.blockColor ?? "#8a5c33");
  /** Who struck here: whoever stands closest. Chips fly back at them. */
  const striker = () => { let id = "", best = 2.1, a = Math.random() * 6.28; for (const [k, p] of state.players) { const d = Math.hypot(p.x - x, p.y - y); if (p.alive && p.inGame && d < best) { best = d; id = k; a = Math.atan2(p.y - y, p.x - x); } } return { id, a }; };

  switch (f.k) {
    case "chip": case "gone": {
      const broke = f.k === "gone", c = broke ? f.was : known.cells[f.i], kind = BLOCKS[c] ?? "dirt", H = HARD[kind] ?? HARD.stone, by = striker(), mine = by.id === me, color = colorAt(c);
      if (by.id) view.strike(by.id);
      if (!broke) { view.chip(f.i, f.left); view.knock(f.i, c < 16 && kind !== "dirt" && kind !== "stone"); }
      if (!close) break;
      // Where the pick lands: on the side of the one who swings.
      const px = x + Math.cos(by.a) * 0.42, py = y + Math.sin(by.a) * 0.42, up = 0.62;
      if (H.sparks) fx.sparks(px, up, py, broke ? H.sparks + 4 : H.sparks, H.color, { a: by.a, cone: 2.4, speed: 5, up: 4, size: 0.045, life: 0.4 });
      view.light(px, py, broke ? 3.4 : 2.5, H.color, broke ? 1.7 : 1.1, 0.13);
      // Chips of this rock jump back at you, and the last strike leaves it in a few real lumps that roll.
      const rock = c === CELL.WOOD ? "#a8703c" : c >= 16 ? color : content.levels[state.level]?.rockColor ?? color;
      rubble.throw(px, up, py, mine || broke ? 7 : 4, rock, { a: by.a, cone: broke ? 5 : 2.3, speed: 3.1, up: 4.4, size: 0.105, life: 1.5, spread: 0.14 });
      if (broke) rubble.throw(x, 0.55, y, 5, rock, { a: by.a, cone: 4.2, speed: 2.1, up: 3.4, size: 0.33, life: 3.4, spread: 0.32 });
      if (c < 16 && kind !== "dirt" && kind !== "stone") rubble.throw(px, up, py, broke ? 5 : 2, color, { a: by.a, cone: 2.6, speed: 2.8, up: 5, size: 0.12, life: 1.6, spread: 0.12 });
      fx.dust(x + Math.cos(by.a) * 0.3, y + Math.sin(by.a) * 0.3, broke ? 5 : 2, { color: C.dust, y: 0.3, alpha: broke ? 0.3 : 0.2, size: broke ? 0.55 : 0.34, life: broke ? 0.85 : 0.5 });
      if (kind !== "dirt" && c < 16) { fx.burst(px, up, py, broke ? 9 : 3, color, { a: by.a, cone: 3, speed: 3.4, up: 5, size: broke ? 0.15 : 0.09, life: 0.7, glow: kind === "gem" ? 1.9 : 1.1 }); if (broke && kind === "gem") { fx.ring(x, y, 1.5, color, 0.4, 0.4, 1.4); view.light(x, y, 5, color, 3.2, 0.5); tone("loot", 0.5 * near); } }
      if (mine) { view.kick(-Math.cos(by.a), -Math.sin(by.a), (broke ? 0.14 : 0.075) * H.hard); view.feel.hit(broke ? 0.06 * H.hard : 0.04 * H.hard); if (broke) fx.shake(0.12 * H.hard); }
      tone(broke ? "gone" : H.sparks > 5 ? "strike" : "dig", (mine ? 0.62 : 0.34) * near);
      break;
    }
    case "fuse": view.fuse(f.i, content.world.main.kegFuse); tone("fuse", Math.max(0.15, near)); break;
    case "sack": fx.star(x, 0.5, y, 0.6, "#c8fff4", 0.2); fx.ring(x, y, 0.9, "#5cf2d6", 0.3); tone("loot", (f.id === me ? 0.7 : 0.25) * near); break;
    case "bank": { const p = state.players.get(f.id); if (f.id === me) tone("bank", 0.6); if (p) { const col = TEAM_COLORS[p.team]; fx.ring(p.x, p.y, 1.6, col, 0.45, 0.06, 1.4); view.light(p.x, p.y, 4, "#ffd58a", 1.6, 0.4); } break; }
    case "load": tone("load", (f.id === me ? 0.7 : 0.35) * near); fx.dust(x, y, 3, { color: C.dust, y: 0.7, alpha: 0.3 }); fx.ring(x, y, 0.9, "#ffd58a", 0.3); break;
    case "roll": tone("clack", 0.9 * near); fx.dust(x, y, 6, { color: C.dust, alpha: 0.45, size: 0.5, speed: 2 }); break;
    case "rob": tone(f.id === me ? "loot" : "alarm", f.id === me ? 0.7 : f.team === self?.team ? 0.7 : 0.2 * near); fx.star(x, 0.7, y, 0.7, "#ffe08a", 0.2); fx.ring(x, y, 1.2, TEAM_COLORS[state.players.get(f.id)?.team ?? 0] ?? "#ffffff", 0.4); break;
    case "unload": tone("bank", 0.5); tone("load", 0.6 * near); fx.ring(x, y, 1.6, TEAM_COLORS[f.team], 0.45, 0.06, 1.4); fx.dust(x, y, 6, { color: C.dust, alpha: 0.4 }); view.light(x, y, 4, "#ffd58a", 1.6, 0.4); break;
    case "full": if (f.id === me) tone("full", 0.5); break;
    case "built": fx.dust(x, y, 9, { color: C.dust, alpha: 0.55, size: 0.6, speed: 2.4 }); fx.ring(x, y, 1, "#ffffff", 0.3); rubble.throw(x, 0.4, y, 4, "#a8703c", { speed: 2.4, up: 3, size: 0.1, life: 1.4 }); tone("built", 0.75 * near); break;
    case "bought": {
      const p = state.players.get(f.id);
      if (p && close) { const col = ["#cdd5e6", "#cdd5e6", "#ffb066", "#5cf2d6"][f.level] ?? "#ffc94d"; fx.sparks(p.x, 0.9, p.y, 26, "#ffb04a", { speed: 4, up: 6.5, life: 0.8 }); fx.star(p.x, 1, p.y, 1.1, col, 0.22); fx.ring(p.x, p.y, 1.7, col, 0.5); view.light(p.x, p.y, 7, "#ffa040", 3.4, 0.55); if (f.id === me) { view.punch(0.35); view.feel.hit(0.05); } }
      tone("bought", f.id === me ? 0.75 : 0.25); break;
    }
    case "hit": {
      // Everything flies the way of the blow, from where it lands, in the colour of who did it. No flash: you want to see who is who.
      const by = state.players.get(f.by), a = by ? Math.atan2(y - by.y, x - by.x) : 0, mine = f.id === me || f.by === me, col = by ? TEAM_COLORS[by.team] ?? "#ffd9a0" : "#ffd9a0", px = x - Math.cos(a) * 0.36, py = y - Math.sin(a) * 0.36;
      view.hit(f.id, col, by ? Math.cos(a) : 0, by ? Math.sin(a) : 0); if (!close) break;
      fx.sparks(px, 0.85, py, 6, "#ffe0a0", { a, cone: 1.1, speed: 6.5, up: 3, size: 0.05, life: 0.24 }); fx.sparks(px, 0.8, py, 5, col, { a, cone: 1.5, speed: 5, up: 4.5, size: 0.075, life: 0.4 }); rubble.throw(px, 0.7, py, 2, content.levels[state.level]?.rockColor ?? C.rubble, { a, cone: 1.3, speed: 4, up: 3.5, size: 0.08, life: 1 });
      fx.dust(x + Math.cos(a) * 0.2, y + Math.sin(a) * 0.2, 2, { color: C.dust, a, cone: 1, speed: 2.6, alpha: 0.4 });
      if (f.by === me && f.id !== me) { fx.star(px, 0.85, py, 0.58, "#fff8ad", 0.12); view.light(px, py, 2.2, "#ffc677", 1.5, 0.12); }
      if (mine) { view.kick(Math.cos(a), Math.sin(a), f.id === me ? 0.3 : 0.16); view.feel.hit(0.07); }
      if (f.id === me) { fx.shake(0.26); buzz(60); }
      tone("hit", 0.75 * near); break;
    }
    case "block": {
      // Straight back at whoever struck, so nobody takes it for a hit.
      view.block(f.id); if (!close) break;
      const a = f.a ?? Math.random() * 6.28, px = x - Math.cos(a) * 0.4, py = y - Math.sin(a) * 0.4, mine = f.id === me || f.by === me;
      fx.sparks(px, 0.85, py, 10, SAFE_COLOR, { a: a + Math.PI, cone: 1.2, speed: 6, up: 4.5, size: 0.05, life: 0.35 }); fx.star(px, 0.85, py, 0.5, SAFE_COLOR, 0.14); fx.ring(x, y, 0.95, SAFE_COLOR, 0.28);
      view.light(px, py, 2.6, SAFE_COLOR, 1.8, 0.14); if (f.by === me && f.id !== me) view.kick(-Math.cos(a), -Math.sin(a), 0.08);
      tone("clink", (mine ? 0.8 : 0.45) * near); break;
    }
    case "clink": { if (!close) break; const by = striker(); fx.sparks(x + Math.cos(by.a) * 0.3, 0.7, y + Math.sin(by.a) * 0.3, 9, C.spark, { a: by.a, cone: 2, speed: 6, up: 4, life: 0.35 }); view.light(x, y, 2.6, "#fff0c8", 2, 0.12); if (by.id === me) view.kick(Math.cos(by.a), Math.sin(by.a), 0.08); tone("clink", 0.45 * near); break; }
    case "twang": tone("twang", 0.5 * near); break;
    case "boom": {
      fx.boom(x, 0.5, y, f.r, C.boom[0]); view.light(x, y, f.r * 4.2, C.boom[0], 7, 0.6); view.light(x, y, f.r * 2, "#fff3c4", 6, 0.16);
      rubble.throw(x, 0.4, y, f.keg ? 26 : 14, content.levels[state.level]?.rockColor ?? C.rubble, { speed: f.r * 3.2, up: 8, size: 0.27, life: 4.5, spread: 0.7 });
      fx.dust(x, y, 12, { color: C.dust, alpha: 0.5, size: 1.2, speed: f.r * 1.8, life: 1.5 });
      if (near > 0.5) { const a = self ? Math.atan2(self.y - y, self.x - x) : 0; view.kick(Math.cos(a), Math.sin(a), 0.5 * near); view.feel.hit(0.07); view.punch(0.4 * near); buzz(90); }
      tone("boom", (f.keg ? 1.15 : 0.95) * Math.max(0.12, near)); break;
    }
    case "burn": fx.burst(x, 0.3, y, 14, SKINS[skinOf(content)].hazard.hot, { speed: 2, up: 6, size: 0.14, glow: 2 }); fx.smoke(x, 0.9, y, 2, "#8a7f8f", { up: 3, size: 0.34, alpha: 0.4 }); view.hit(f.id); tone("burn", 0.8 * near); if (f.id === me) { fx.shake(0.2); buzz(50); } break;
    case "quake":
      fx.shake(1); buzz(200); tone("quake", 1); view.punch(0.3);
      for (const i of f.at) { const a = i % known.w + 0.5, b = Math.floor(i / known.w) + 0.5; if (self && Math.hypot(a - self.x, b - self.y) < 13) { rubble.throw(a, 0.5, b, 5, content.levels[state.level]?.rockColor ?? C.rubble, { speed: 1.8, up: 5, size: 0.22, life: 4 }); fx.dust(a, b, 3, { color: C.dust, size: 0.9, life: 1.3, alpha: 0.5 }); } }
      break;
    case "vein": tone("vein", 0.8); view.light(x, y, 8, content.blocks.gem.blockColor, 4, 2); break;
    case "ko": {
      const p = state.players.get(f.id), col = colorOf(p), by = state.players.get(f.by), a = by ? Math.atan2(y - by.y, x - by.x) : 0;
      view.knockOut(f.id, by ? Math.cos(a) : 0, by ? Math.sin(a) : 0); if (!close && f.by !== me) break;
      // Chips of stone, sparks and tufts of beard. The dust is lit from inside, so that it is brighter than the floor.
      const rock = content.levels[state.level]?.rockColor ?? C.rubble;
      rubble.throw(x, 0.7, y, 9, rock, { a, cone: 2.6, speed: 4.6, up: 5, size: 0.12, life: 1.6, spread: 0.2 }); fx.sparks(x, 0.95, y, 16, "#ffe3a0", { a, cone: 2, speed: 8, up: 5, size: 0.06, life: 0.45 }); fx.sparks(x, 0.9, y, 8, col, { a, cone: 6.3, speed: 6, up: 6, size: 0.07, life: 0.6 });
      fx.burst(x, 1.05, y, 7, ["#e8762c", "#f1c453", "#c4552a", "#efe9dd"][(p?.color ?? 0) % 4], { a, cone: 2.4, speed: 3.6, up: 4.5, size: 0.15, life: 1.1, kind: "feathers" });
      fx.star(x, 0.95, y, 1.25, "#fff3cf", 0.14); fx.ring(x, y, 2, col, 0.42, 0.06, 1.5); fx.smoke(x, 0.45, y, 7, C.dust, { speed: 2.4, up: 1.1, size: 0.5, life: 0.75, alpha: 0.42, glow: 1.01 });
      view.light(x, y, 5, "#ffd9a0", 1.4, 0.3);
      view.feel.hit(0.08); if (f.id === me || f.by === me) { view.feel.hit(0.13); view.punch(0.6); view.kick(Math.cos(a), Math.sin(a), 0.5); fx.shake(0.4); buzz(f.id === me ? 200 : 60); }
      tone("ko", 0.85 * Math.max(near, f.by === me ? 0.8 : 0)); break;
    }
    case "crack": {
      const at = view.coreAt(f.team), col = TEAM_COLORS[f.team]; fx.shake(0.45 * Math.max(0.3, near)); tone("core", 0.45);
      if (at) { fx.burst(at.x, 1.1, at.y, 26, col, { speed: 7, up: 9, size: 0.2, life: 1, glow: 1.4 }); rubble.throw(at.x, 1.1, at.y, 7, col, { speed: 4, up: 6, size: 0.2, life: 3 }); fx.ring(at.x, at.y, 3, col, 0.5, 0.06, 1.4); view.light(at.x, at.y, 8, col, 2.6, 0.5); view.hurtCore(f.team, f.left); }
      break;
    }
    case "alarm": tone("alarm", f.team === self?.team ? 0.8 : 0.25); break;
    case "core": {
      fx.shake(0.9); view.punch(0.5); buzz(160); tone("core", 1);
      const at = view.coreAt(f.team);
      if (at) { const col = TEAM_COLORS[f.team]; fx.boom(at.x, 0.9, at.y, 3.2, col); fx.burst(at.x, 1, at.y, 50, col, { speed: 9, up: 11, size: 0.26, life: 1.3, glow: 1.8 }); view.light(at.x, at.y, 14, col, 7, 1); for (let n = 0; n < 3; n++) fx.ring(at.x, at.y, 3 + n * 1.6, col, 0.5 + n * 0.2, 0.06, 1.8); }
      break;
    }
    case "knock": fx.dust(x, y, 3, { color: C.knock, y: 1.4, alpha: 0.4 }); rubble.throw(x, 1.4, y, 2, C.rubble, { speed: 1, up: 1.5, size: 0.1 }); tone("knock", Math.max(0.12, near) * 0.9); break;
    case "peek": tone("peek", 0.7); break;
    case "open": fx.shake(1); buzz(250); view.fall(); view.feel.hit(0.12); tone("open", 1); setTimeout(() => tone("horn", 0.8), 650); break;
    case "cave": fx.shake(0.9); buzz(250); tone("cave", 1); setTimeout(() => tone("horn", 0.6), 500); break;
  }
}
