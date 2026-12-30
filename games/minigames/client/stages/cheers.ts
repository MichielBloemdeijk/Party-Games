import * as THREE from "three";
import type { Mood } from "../../../../core/client/film.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { distance, nearTap, orderSize, points, readyToServe, spout, yard } from "../../cheers.ts";
import { sizeOf } from "../../move.ts";
import { detour } from "../../pub-route.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { buzz } from "../shake.ts";
import { drawn } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { TABLE, TAP, cheersGuide, mugs } from "./cheers-guide.ts";
import { DiningTable, draught, patron } from "./cheers-fixtures.ts";
import { furnish } from "./cheers-room.ts";
import { Tray } from "./cheers-tray.ts";
import { Closing, pubSound, stand } from "./pub.ts";
import { Drops, smallHit } from "./tavern.ts";

const BEER = "#ffb02a", FOAM = "#fff6df";
/** A foaming mug on a little hanging pub sign. Stays above a working tap. */
function tapSign(): THREE.SpriteMaterial {
  const map = drawn(128, (g) => {
    g.lineJoin = "round"; g.lineWidth = 7; g.strokeStyle = "#191732"; g.fillStyle = "#ffc33b";
    g.beginPath(); g.moveTo(45, 93); g.lineTo(64, 121); g.lineTo(83, 93);
    g.arc(64, 54, 48, 1.12, 2.02, true); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#63351a"; g.beginPath(); g.arc(64, 54, 39, 0, 7); g.fill();
    g.strokeStyle = "#fff4ce"; g.beginPath(); g.roundRect(68, 42, 23, 24, 8); g.stroke();
    g.fillStyle = "#ffab18"; g.beginPath(); g.roundRect(41, 38, 35, 38, 5); g.fill(); g.stroke();
    g.fillStyle = "#fff4ce"; g.fillRect(49, 48, 6, 18);
    for (const [x, y, r] of [[46, 37, 10], [59, 31, 12], [72, 36, 10]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  });
  return new THREE.SpriteMaterial({ map, depthWrite: false, toneMapped: false });
}

export class CheersStage extends Stage {
  override readonly fixed = true;
  override readonly outlines = false;
  override readonly mood: [Mood, StudioOptions] = ["indoor", {
    look: { key: "#ffe2bd", power: 3, from: [-0.5, 1, 0.38], sky: "#d8d1fa", ground: "#996661", fill: 1.09, edge: "#ffbc68", edgePower: 1.1 },
    grade: { bloom: 0.45, glowFrom: 1.31, vignette: 0.28 },
  }];
  private guide: ReturnType<typeof cheersGuide> = { hint: "", plate: "" };
  private sign = tapSign();
  private drops = new Drops();
  private closing = new Closing();
  private tables = new Map<number, DiningTable>();
  private ahead = 0;
  private notice = "";
  private until = 0;

  override build(): void {
    furnish(this.root, this.k.state().r);
    this.root.add(this.drops.mesh);
  }
  override dispose(): void { this.sign.map!.dispose(); this.sign.dispose(); }

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind === "tap") return draught(this.sign);
    if (t.kind === "table") {
      const table = new DiningTable(t, orderSize(t), TABLE);
      this.tables.set(t.n, table);
      return table;
    }
    if (t.kind === "patron") return patron(t);
    return null;
  }

  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const u = o.userData, target = this.guide.destination;
    o.rotation.y = 0;
    if (t.kind === "patron") {
      o.rotation.y = Math.PI / 2 - t.a;
      if (this.k.state().phase === "playing") u.step = (u.step ?? t.n) + dt * Math.abs(t.v) * 4.1;
      u.walk(u.step ?? 0);
    } else if (t.kind === "table") {
      const active = target?.color === TABLE && this.guide.table === t.n;
      (o as DiningTable).show(active, this.time, dt);
    } else if (t.kind === "tap") {
      const position = spout(t, this.k.content().cheers.main), active = target?.color === TAP && target.x === position.x;
      u.handle.rotation.x = t.n ? 0.68 : -0.15;
      u.sign.scale.setScalar(active ? 1.3 + Math.sin(this.time * 6) * 0.06 : 0.92);
      if (!active) this.k.marks.ring(position.x, position.y, position.r, TAP, { width: 0.065, alpha: 0.65 });
    }
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const tray: Tray = (a.own.tray ??= new Tray(a.hero.obj));
    const tap = nearTap(this.k.state(), p, this.k.content().cheers.main);
    pose.arms = "hold";
    tray.update(p, a.hero.obj.position, pose.size, a.aim, tap, this.time, dt);
    if (tap && a.speed < 0.4) pose.aim = Math.atan2(tray.all.position.z, tray.all.position.x);
    if (!tray.stream.visible) { tray.glug = tray.foam = 0; return; }
    if ((tray.foam -= dt) <= 0) {
      const { x, y, z } = tray.tip;
      this.drops.splash(x, y, z, 1, FOAM, { speed: 0.85, up: 1.8, size: 0.06 });
      tray.foam = 0.09;
    }
    if ((tray.glug -= dt) <= 0) {
      pubSound("pour", a.id === this.k.me ? 0.8 : this.k.near(p.x, p.y) * 0.12, 0.84 + p.meter * 0.32);
      tray.glug = 0.32;
    }
  }

  override away(a: Actor): void {
    const tray: Tray | undefined = a.own.tray;
    if (tray) tray.all.visible = tray.stream.visible = false;
  }

  override update(dt: number): void {
    super.update(dt);
    this.drops.update(dt);
    const { k } = this, s = k.state();
    this.guide = cheersGuide(s, k.me, k.content().cheers.main, k.practice());
    const goal = this.guide.destination, at = k.actor(k.me);
    // Let portrait players see a little farther towards a committed order.
    // Keep the frame still while the player is choosing at the tap.
    const following = at && goal?.color === TABLE && s.players.get(k.me)?.hold !== "top";
    const ahead = following ? THREE.MathUtils.clamp((goal.x - at.x) * 0.23, -1.6, 1.6) : 0;
    this.ahead += (ahead - this.ahead) * (1 - Math.exp(-5 * dt));
    if (!at || !goal) return;
    k.marks.ring(goal.x, goal.y, goal.r, goal.color, { width: 0.18 });
    if (distance(at, goal) <= goal.r) return;
    // On a cross-room delivery, show which side of a blocking table to take.
    const bend = detour(at, goal, s, sizeOf(k.content().world.main));
    if (bend) k.marks.line(at.x, at.y, bend.x, bend.y, goal.color, { width: 0.27 });
    const from = bend ?? at, d = distance(from, goal);
    if (d <= goal.r) return;
    const along = 1 - 0.75 * goal.r / d;
    k.marks.line(from.x, from.y, from.x + (goal.x - from.x) * along, from.y + (goal.y - from.y) * along, goal.color, { width: 0.27 });
  }

  override event(f: Fx): boolean {
    if (f.k === "hit") return smallHit(this.k, f);
    if (f.k !== "do") return false;
    const mine = f.id === this.k.me, volume = mine ? 1 : this.k.near(f.x, f.y) * 0.32;
    const tray: Tray | undefined = this.k.actor(f.id)?.own.tray;
    const at = tray?.tip ?? { x: f.x, y: 1.18, z: f.y };
    const fx = this.k.fx;
    switch (f.what) {
      case "pour":
        if (mine) this.until = 0;
        pubSound("pop", volume * 0.52, 1.12);
        break;
      case "full":
        fx.star(at.x, at.y, at.z, 0.58, "#fff6be", 0.18);
        sound("ding", volume * 0.74, 1 + f.n * 0.18);
        if (mine) { this.until = 0; buzz(18); }
        break;
      case "spill": {
        const { x, y: high, z } = at, count = Math.min(18, 3 + f.n * 0.38);
        this.drops.splash(x, high, z, count, BEER, { a: f.a, cone: 2.4, speed: 4.1, up: 3.2, size: 0.12 });
        this.drops.splash(x, high, z, count * 0.45, FOAM, { speed: 2.6, up: 3.8, size: 0.085 });
        pubSound("splash", volume, 1.12);
        if (mine) { this.notice = "Lost " + f.n / 100 + " mug"; this.until = this.time + 0.64; buzz(28); }
        break;
      }
      case "reroute":
        if (mine) {
          this.notice = f.n ? `${mugs(f.a)} left · Table ${f.n}` : "Refill at the bar";
          this.until = this.time + 1.15;
        }
        break;
      case "serve": {
        const table = this.tables.get(f.n);
        if (!table) break;
        table.serve(at.x, at.y - 0.5, at.z);
        const { x, z } = table.position;
        fx.ring(x, z, 1.48, TABLE, 0.34);
        fx.burst(x, 1.13, z, mine ? 14 : 6, TAP, { speed: 2, up: 4, size: 0.18, life: 0.65, gravity: 8, kind: "stars" });
        pubSound("clink", volume * 0.84, 1.13);
        if (mine) {
          const value = points(table.size, this.k.content().cheers.main);
          this.notice = "+" + value + (value === 1 ? " point" : " points"); this.until = this.time + 0.7;
          pubSound("cheer", 0.47, 1.12); buzz(35);
        }
        break;
      }
      default: return false;
    }
    return true;
  }

  override plate(p: Player): string {
    if (p !== this.k.state().players.get(this.k.me) || !this.guide.hint) return "";
    return this.time < this.until ? this.notice : this.guide.plate;
  }
  override threats(): { x: number; y: number; color: string }[] {
    return this.guide.destination ? [this.guide.destination] : [];
  }
  override buttons(): [string, string] { return ["Pour", "Steady"]; }
  override how(): [string, string] {
    const max = Math.floor(this.k.content().cheers.main.maxMugs);
    return [max === 1 ? "Hold to fill a mug" : `Hold to fill up to ${max} beers`, "Hold to walk and spill less"];
  }
  override ready(p: Player, b: 0 | 1): number {
    const C = this.k.content().cheers.main;
    if (b) return readyToServe(p, C) ? 1 : 0;
    return p.stun <= 0 && p.meter < Math.floor(C.maxMugs) && nearTap(this.k.state(), p, C) ? 1 : 0;
  }
  override status(): string { return this.guide.hint; }
  override score(p: Player): string { return p.score + (p.score === 1 ? " point" : " points"); }
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), { hx, hy } = yard(s.r);
    const tall = innerWidth < innerHeight;
    // Keep the tap and the front tables between the practice panel and the touch controls.
    // On a phone, follow the player across the room with very little forward travel.
    const follow = overview || !self ? null : tall ? { ...at, x: at.x + this.ahead, y: at.y * 0.24 } : at;
    const compact = tall ? 0 : THREE.MathUtils.clamp((760 - innerWidth) / 190, 0, 1);
    const shot = stand(follow, {
      wide: hx + 1.45, deep: (hy + 2) * (1 + 0.16 * compact), pitch: 0.87,
      z: tall ? hy * 0.16 : -0.42, up: 0.36, near: hy * 4.12 - 10,
    });
    return this.closing.shot(s, shot, overview);
  }
}
