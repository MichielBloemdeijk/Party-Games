import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { FLYING, LIT, TAPED } from "../../rules/rocket.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, roundFloor, shade, still } from "../shapes.ts";
import { model } from "../models.ts";
import { Stage, type Actor } from "../stage.ts";

/** A flat roof at night, above the lights of a town. */
export class RocketStage extends Stage {
  private roof!: THREE.Group;
  private beep = 0;

  build(): void {
    const m = this.k.mode(), root = this.root;
    this.roof = roundFloor(m.floorColor, m.edgeColor, (g, s) => {
      g.strokeStyle = shade(m.floorColor, -0.05); g.lineWidth = 5;
      const w = s / 11;
      for (let y = 0; y < 12; y++) for (let x = -1; x < 12; x++) g.strokeRect(x * w + (y % 2) * w / 2, y * w, w, w);
    }, 3);
    put(this.roof, G.rim, mat(shade(m.edgeColor, 0.12)), 0, 0.1, 0, [1.01, 7, 1.01]);
    root.add(this.roof);
    const town = new THREE.Group(), n = this.k.mobile ? 40 : 80;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = 15 + (i % 13) * 2.4, h = 3 + ((i * 7) % 6), w = 2 + ((i * 5) % 3);
      put(town, G.box, mat(i % 2 ? "#2b2a52" : "#353164"), Math.cos(a) * r, h / 2 - 17, Math.sin(a) * r, [w, h, w], false);
      for (let k = 0; k < 3; k++) if ((i + k) % 2) put(town, G.box, mat(k % 2 ? "#ffd98a" : "#ffb765", { glow: 0.8 }), Math.cos(a) * r + (k - 1) * 0.6, h - 16.96, Math.sin(a) * r + ((i + k) % 3) * 0.5 - 0.5, [0.32, 0.08, 0.32], false);
    }
    root.add(still(town));
  }

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind !== "chimney") return null;
    const g = new THREE.Group();
    if (model(g, t.n % 2 ? "chimney2" : "chimney1", [], 0, 0, 0, 1.04, (t.n % 4) * Math.PI / 2)) return g;
    put(g, G.box, mat("#b8604d"), 0, 0.7, 0, [1.25, 1.4, 1.25]);
    put(g, G.box, mat("#e8dcc8"), 0, 1.45, 0, [1.5, 0.2, 1.5]);
    for (const s of t.n % 2 ? [-0.3, 0.3] : [0]) put(g, G.tube, mat("#8c4638"), s, 1.75, 0, [0.22, 0.45, 0.22]);
    return still(g);
  }

  private rocket(): THREE.Group {
    const g = new THREE.Group(), r = new THREE.Group();
    g.userData.rocket = r; g.add(r);
    if (model(r, "taped", [], 0, 0, 0, 1.08)) { r.position.set(-0.42, 1.02, 0); model(g, "tape", [], 0, 0.88, 0); return g; }
    put(r, G.tube, mat("#e8413c"), 0, 0, 0, [0.2, 0.95, 0.2]);
    put(r, G.tube, mat("#fff3dc"), 0, 0.12, 0, [0.208, 0.16, 0.208]);
    put(r, G.tube, mat("#fff3dc"), 0, -0.2, 0, [0.208, 0.16, 0.208]);
    put(r, G.cone, mat("#ffd23e"), 0, 0.68, 0, [0.29, 0.42, 0.29]);
    put(r, G.tube, mat("#c99b62"), 0.05, -0.5, 0.16, [0.035, 1.5, 0.035]);
    r.position.set(-0.42, 1.02, 0);
    put(g, G.ring, mat("#d8dde6"), 0, 0.92, 0, [0.4, 0.5, 0.36]);
    return g;
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own;
    if (p.tag && !own.rocket) {
      own.rocket = this.rocket();
      own.mark = new THREE.Mesh(G.flat, paint("#ff4b3e", 0.9));
      a.hero.gear.add(own.rocket); this.root.add(own.mark);
    }
    if (!own.rocket) return;
    own.rocket.visible = p.tag > 0; own.mark.visible = p.tag > 0;
    if (!p.tag) return;
    const t = [...this.k.state().things.values()].find((o) => o.kind === "rocket" && o.owner === a.id), left = t ? t.v / Math.max(0.1, t.a) : 0, F = this.k.fx, r = own.rocket.userData.rocket as THREE.Group;
    const hurry = p.tag === TAPED ? 1 - left : 1, blink = Math.sin(this.time * (6 + hurry * 26)) > 0;
    own.mark.position.set(a.x, 0.05, a.y);
    own.mark.scale.setScalar(1.05 + hurry * 0.25 + (blink ? 0.1 : 0));
    own.mark.material.opacity = blink ? 0.95 : 0.45;
    r.rotation.z = p.tag === TAPED ? 0.12 : -1.2;
    r.position.set(p.tag === TAPED ? -0.42 : -0.3, p.tag === TAPED ? 1.02 : 1.3, 0);
    const bx = a.x - Math.cos(a.aim) * 0.55, by = a.y - Math.sin(a.aim) * 0.55;
    if (p.tag === FLYING) {
      pose.body = "fall"; pose.lean = 1.25;
      a.hero.obj.position.y = 0.55;
      F.burst(bx, 0.9, by, 3, "#ffb03b", { a: a.aim + Math.PI, cone: 0.7, speed: 9, up: 1, size: 0.34, life: 0.3, gravity: 2 });
      F.burst(bx, 0.9, by, 1, "#8d879c", { a: a.aim + Math.PI, cone: 0.9, speed: 4, up: 2, size: 0.5, life: 0.7, gravity: -2 });
    } else if (p.tag === LIT) {
      pose.lean = 0.5; pose.arms = "up"; pose.spin = Math.sin(this.time * 60) * 0.12;
      F.burst(bx, 0.5, by, 2, "#ffd23e", { a: a.aim + Math.PI, cone: 1.2, speed: 6, up: 3, size: 0.22, life: 0.3 });
    } else {
      pose.arms = "up";
      if (Math.random() < dt * (12 + hurry * 40)) F.burst(bx, 0.45, by, 1, blink ? "#fff2b0" : "#ffb03b", { speed: 3, up: 3, size: 0.13, life: 0.35 });
    }
    if (a.id === this.k.me && p.tag === TAPED && this.k.state().phase === "playing" && (this.beep -= dt) < 0) { this.beep = 0.12 + left * 0.75; play("chip", 0.5 + hurry * 0.4); }
  }

  override away(a: Actor): void { if (a.own.mark) a.own.mark.visible = false; }
  override update(dt: number): void {
    super.update(dt);
    const r = this.k.state().r;
    this.roof.scale.set(r, 1, r);
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const near = f.id === this.k.me ? 1 : this.k.near(f.x, f.y) * 0.6;
    if (f.what === "tape") { play("throw", near); this.k.fx.burst(f.x, 1, f.y, 8, "#d8dde6", { speed: 4, size: 0.14 }); if (f.id === this.k.me) { this.k.fx.shake(0.2); navigator.vibrate?.(60); } }
    if (f.what === "light") play("wall", near);
    if (f.what === "fly") { play("dash", 1, 2); play("shot", near * 0.5); }
    return true;
  }
  override buttons(p: Player): [string, string] { return !p.alive || p.tag >= LIT ? ["", ""] : ["Dash", p.tag === TAPED ? "Launch" : ""]; }
  override how(): [string, string] { return ["Dash", "Launch your rocket"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 : super.ready(p, b); }
  override status(p?: Player): string {
    if (!p?.alive) return "";
    return p.tag === TAPED ? "Touch somebody, or launch yourself at them!" : p.tag ? "Steer into somebody!" : "";
  }
}
