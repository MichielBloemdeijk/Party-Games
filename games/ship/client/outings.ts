import * as THREE from "three";
import type { Fill } from "./places.ts";
import { dirOf } from "../globe.ts";
import { LOST } from "../outings.ts";
import { ARCH, BOOM, BOOTH, CAB, CARGO, CARTONS, DESK, DESK_BELL, FIRE, HATCH, HOOVER, HORN, LEVER, LOGS, PLINTHS, RACKS, SHEEP_STATUE, START, TOLL_SIGN, WAX, WHEEL } from "../outposts.ts";
import { isPart, type PartId } from "../parts.ts";
import { FIRST_PLACE, PLACES } from "../places.ts";
import { land, type Mover } from "../move.ts";
import type { ShipState } from "../schema.ts";
import { ball, box, clear, cone, cyl, flame, free, fuse, glow, group, mat, mesh, ring, rock, sign } from "./kit.ts";
import { leaves, skirt } from "./nature.ts";
import { part, toy } from "./models.ts";
import { thingView } from "./pieces.ts";
import { note, tune } from "./sounds.ts";
import { COLORS } from "../../../core/client/character.ts";

// What the six places of ../outposts.ts look like and sound like.

type V = THREE.Vector3;
export const v3 = (d: readonly [number, number, number]): V => new THREE.Vector3(d[0], d[2], d[1]);
/** Turns something on a planet to a place, without tilting it. */
export function turnTo(o: THREE.Object3D, w: THREE.Group, to: V): void {
  const a = to.clone().sub(w.position).applyQuaternion(w.quaternion.clone().invert());
  o.rotation.y = Math.atan2(a.x, a.z);
}
/** Where people come out of their ship. */
const front = (i: number): V => { const p = {} as Mover; land(p, PLACES[i], 0); return new THREE.Vector3(p.x, p.z, p.y); };
const model = (id: string, c: string, k: number): THREE.Group => { const g = part(id, c); g.scale.setScalar(k); return g; };
const live = <T extends THREE.Object3D>(o: T): T => { fuse(o); return o; };
const wood = (c = "#a8733f") => mat(c, { roughness: 0.9 });
/** A board with text that changes. */
class Board {
  readonly obj = new THREE.Group();
  private key = "";
  private w: number; private h: number; private ink: string; private paper: string;
  constructor(w: number, h: number, ink = "#1b1f2e", paper = "#fff4d6") { this.w = w; this.h = h; this.ink = ink; this.paper = paper; }
  set(...lines: string[]): void {
    const key = lines.join("|");
    if (key === this.key) return;
    this.key = key;
    for (const c of [...this.obj.children]) free(c);
    if (lines.length) this.obj.add(sign(this.w, this.h, lines, this.ink, this.paper));
  }
}
/** A small thing that lies around for somebody to find. It blinks now and then. */
const lure = (o: THREE.Object3D): { obj: THREE.Group; tick(t: number): void } => {
  const s = mesh(new THREE.OctahedronGeometry(0.09), glow("#fff3b0", 1.4)), g = group(o, s);
  return { obj: g, tick: (t) => { const k = Math.max(0, Math.sin(t * 2.2)); s.position.set(0, 0.55 + k * 0.12, 0); s.scale.setScalar(0.3 + k); s.rotation.y = t * 3; } };
};
const sock = () => live(group(mesh(cyl(0.09, 0.09, 0.3, 12), "#ff5470", [0, 0.12, -0.05], [1.3, 0, 0]), mesh(ball(0.1, 12), "#ffffff", [0, 0.1, 0.12]), mesh(cyl(0.1, 0.1, 0.05, 12), "#ffffff", [0, 0.16, -0.2], [1.3, 0, 0])));
const lever = () => { const arm = live(group(mesh(cyl(0.035, 0.035, 0.7, 8), "#c9d1dd", [0, 0.35, 0]), mesh(ball(0.1, 14), "#f0444f", [0, 0.72, 0]))); arm.position.y = 0.5; return { arm, base: group(mesh(box(0.5, 0.55, 0.4), "#3a4260", [0, 0.27, 0])) }; };

const FILL: Fill[] = [
  // Lost property
  ({ put }) => {
    const desk = group(mesh(box(2, 0.95, 0.6), wood(), [0, 0.47, 0]), mesh(box(2.2, 0.1, 0.8), wood("#c58b52"), [0, 1, 0]), mesh(box(0.35, 0.3, 0.25), "#e2433f", [0.7, 1.2, 0]), mesh(box(0.14, 0.02, 0.2), "#ffffff", [0.7, 1.22, 0.2]));
    // The clerk has a cap on.
    const clerk = group(model("sheep", "#fff", 1.25), mesh(cyl(0.2, 0.22, 0.12, 16), "#2f4a8a", [0, 0.86, 0.42]), mesh(box(0.3, 0.03, 0.2), "#1b2a55", [0, 0.82, 0.62])), w = v3(DESK);
    live(clerk);
    clerk.position.set(0, 0.35, -0.85);
    const all = group(live(desk), clerk, new THREE.Group()), number = new Board(0.9, 0.42, "#ff5a4d", "#141726");
    number.set("NOW: 3"); number.obj.position.set(-0.45, 1.32, 0.05); all.add(number.obj);
    turnTo(all, put(all, w, 0, true), front(LOST - 1));
    const bell = live(group(mesh(cyl(0.09, 0.12, 0.7, 10), wood("#7a4a2a"), [0, 0.35, 0]), mesh(ball(0.2, 18), mat("#ffc62e", { metalness: 0.7, roughness: 0.25 }), [0, 0.72, 0], [0, 0, 0], [1, 0.65, 1]), mesh(ball(0.05, 8), "#2b3145", [0, 0.88, 0])));
    put(bell, v3(DESK_BELL), 0, true);
    const hatch = group(mesh(box(1.5, 2.2, 0.35), "#5f7488", [0, 1.1, 0]), mesh(box(1, 0.75, 0.1), "#141726", [0, 1.35, 0.15]), mesh(box(1.2, 0.08, 0.4), wood("#c58b52"), [0, 0.94, 0.25])), top = sign(1.3, 0.3, ["LOST ROOMS"], "#fff", "#c5303b");
    top.position.set(0, 1.95, 0.19); hatch.add(top);
    turnTo(hatch, put(hatch, v3(HATCH)), v3(DESK).multiplyScalar(11));
    const racks = RACKS.map((d) => {
      const g = group(...[0.12, 0.95, 1.78].map((y) => mesh(box(2.2, 0.08, 0.8), wood("#c58b52"), [0, y, 0])), ...[-1.05, 1.05].flatMap((x) => [-0.35, 0.35].map((z) => mesh(box(0.08, 2.5, 0.08), "#8f9bb3", [x, 1.25, z])))), w = put(g, v3(d));
      turnTo(g, w, v3(DESK).multiplyScalar(6));
      const slot = new THREE.Group();
      slot.rotation.y = g.rotation.y;
      w.add(slot);
      return slot;
    });
    const find = lure(sock());
    put(find.obj, v3(PLACES[LOST - 1].uses.find((u) => u.does === "find")!.at), 1, true);
    let key = "", ding = 0;
    return {
      tick: (dt, t, you, s) => {
        ding = Math.max(0, ding - dt * 2);
        bell.rotation.z = Math.sin(ding * 40) * ding * 0.2;
        clerk.rotation.z = Math.sin(t * 0.8) * 0.03; clerk.position.y = 0.35 + (ding ? Math.abs(Math.sin(ding * 9)) * 0.2 : 0);
        find.tick(t);
        if (!you && !key) return;
        const list = [...s.out.lost].filter((q) => isPart(q.part)).slice(0, 9), now = list.map((q) => q.part + q.name).join();
        if (now === key) return;
        key = now;
        // Three on every rack, each with a label.
        racks.forEach((r, i) => {
          for (const c of [...r.children]) free(c);
          list.slice(i * 3, i * 3 + 3).forEach((q, j) => {
            const o = live(model(q.part as PartId, "#ff8a5b", 0.62)), b = new THREE.Box3().setFromObject(o), size = b.getSize(new THREE.Vector3()), k = Math.min(1, 0.68 / Math.max(0.1, size.y), 1.7 / Math.max(0.1, size.x)), tag = sign(1.5, 0.17, [q.name], "#1b1f2e", "#fff4d6");
            const hold = group(o); hold.scale.setScalar(k); hold.position.set(0, 0.16 + j * 0.83 - b.min.y * k, 0);
            tag.position.set(0, 0.12 + j * 0.83, 0.42);
            r.add(hold, tag);
          });
        });
      },
      react: (n) => { if (n === 0) { note(880, 0.05, "square"); note(660, 0.12, "square"); } else if (n === 1) { ding = 1; note(1568, 0.7, "triangle"); note(2093, 0.5, "sine"); } else if (n === 2) note(90, 0.14, "square", 60); else if (n === 6) tune([523, 659, 784, 1047]); else note(330, 0.12, "triangle", 260); },
    };
  },
  // The museum
  ({ put }) => {
    const marble = () => mat("#eceae4", { roughness: 0.35 }), plinth = (r: number, h: number) => group(mesh(cyl(r, r * 1.1, 0.16, 26), marble(), [0, 0.08, 0]), mesh(cyl(r * 0.8, r * 0.85, h, 26), marble(), [0, h / 2, 0]), mesh(cyl(r, r * 0.85, 0.12, 26), marble(), [0, h, 0]));
    const sheep = model("sheep", "#fff", 2.3), old = group(plinth(0.9, 0.9), sheep), plate = sign(1.1, 0.3, ["THE FIRST SHEEP"], "#4a3b12", "#e8c65a");
    sheep.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.color) (o as THREE.Mesh).material = mat("#d9b45a", { metalness: 0.75, roughness: 0.3 }); });
    sheep.position.y = 0.95; plate.position.set(0, 0.5, 0.78); old.add(plate);
    put(old, v3(SHEEP_STATUE), 0.4);
    const people = PLINTHS.map((d, i) => {
      put(plinth(0.62, 0.8), v3(d));
      const all = new THREE.Group(), w = put(all, v3(d), 0, true), name = new Board(1, 0.3, "#4a3b12", "#e8c65a");
      turnTo(all, w, v3(SHEEP_STATUE).multiplyScalar(13));
      name.obj.position.set(0, 0.5, 0.56);
      all.add(name.obj);
      return { all, name, key: "", body: null as THREE.Group | null, hat: null as THREE.Object3D | null, hop: 0 };
    });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; put(group(mesh(cyl(0.05, 0.05, 0.9, 8), mat("#ffd166", { metalness: 0.6 }), [0, 0.45, 0]), mesh(ball(0.08, 10), mat("#ffd166", { metalness: 0.6 }), [0, 0.92, 0]), mesh(cyl(0.16, 0.18, 0.05, 14), "#2b3145", [0, 0.02, 0])), v3(dirOf(1.571 - 0.17, a))); }
    const find = lure(live(group(mesh(ball(0.14, 14), "#eceae4", [0, 0.12, 0], [0, 0, 0], [0.8, 1.1, 1]), mesh(ball(0.07, 10), "#eceae4", [0.08, 0.06, 0.02]), mesh(ball(0.07, 10), "#eceae4", [-0.08, 0.06, 0.02]))));
    put(find.obj, v3(PLACES[LOST].uses.find((u) => u.does === "find")!.at), 1, true);
    return {
      tick: (dt, t, you, s) => {
        find.tick(t);
        people.forEach((q, i) => {
          const o = s.out.statues[i], key = o ? `${o.name}|${o.color}|${o.hat}` : "-";
          q.hop = Math.max(0, q.hop - dt * 2);
          if (q.hat) q.hat.position.y = 2.42 + Math.abs(Math.sin(q.hop * 8)) * q.hop * 0.3;
          if (key === q.key || (!you && !q.key && !o)) return;
          q.key = key;
          q.name.set(o ? o.name : "Reserved");
          if (q.body) { free(q.body); q.body = null; q.hat = null; }
          if (!o) return;
          // A hero of marble, with a belt in their own colour, and one arm that points at the future.
          const c = COLORS[o.color % COLORS.length], b = group(mesh(cyl(0.24, 0.3, 0.75, 18), marble(), [0, 1.24, 0]), mesh(cyl(0.285, 0.295, 0.12, 18), c, [0, 1.12, 0]), mesh(ball(0.29, 20), marble(), [0, 1.88, 0]), mesh(ball(0.23, 18), mat("#8f8b80", { roughness: 0.2 }), [0, 1.9, 0.1], [0, 0, 0], [1, 0.72, 1]), mesh(cyl(0.07, 0.07, 0.62, 10), marble(), [i % 2 ? 0.42 : -0.42, 1.72, 0.14], [0.6, 0, i % 2 ? -0.9 : 0.9]), mesh(cyl(0.07, 0.07, 0.5, 10), marble(), [i % 2 ? -0.3 : 0.3, 1.3, 0.05], [0.2, 0, i % 2 ? -0.35 : 0.35]), mesh(ring(0.3, 0.03, 26), c, [0, 1.88, 0], [Math.PI / 2, 0, 0]));
          live(b);
          if (o.hat) { q.hat = thingView(o.hat); q.hat.scale.setScalar(1.7); q.hat.position.y = 2.42; b.add(q.hat); q.hop = 1; }
          q.body = b;
          q.all.add(b);
        });
      },
      react: (n) => { if (n === 0) note(260, 0.35, "sawtooth", 210); else if (n === 25) tune([523, 659, 784, 1047]); else if (n % 2) note(392, 0.5, "triangle"); else note(300, 0.2, "triangle", 700); },
    };
  },
  // The moving van
  ({ put, obj }) => {
    const cab = toy("cab") ?? group(mesh(box(2, 1.5, 1.5, 0.2), "#ff7a45", [0, 1.05, 0]), mesh(box(1.7, 0.62, 0.1), "#1c2540", [0, 1.35, 0.74]), mesh(box(2.1, 0.3, 0.3), "#dfe5ee", [0, 0.42, 0.75]), ...[-0.7, 0.7].map((x) => mesh(ball(0.15, 12), glow("#fff3b0", 1.3), [x, 0.72, 0.76]))), load = group(mesh(box(2.3, 2.7, 3.6, 0.12), "#f7f9ff", [0, 1.7, 0]), mesh(box(2.36, 0.3, 3.66, 0.05), "#ff7a45", [0, 0.75, 0]));
    const side = v3(CARGO[0]).add(v3(CARGO[1])).normalize();
    for (const s of [-1, 1]) { const t = sign(3, 1.1, ["WE MOVE", "MOST OF IT"], "#ff7a45", "#f7f9ff"); t.position.set(s * 1.17, 1.9, 0); t.rotation.y = (s * Math.PI) / 2; load.add(t); }
    put(cab, v3(CAB), 0); put(load, side, 0);
    // Four big wheels around the middle, because a planet needs a lot of wheel.
    const wheels = [0.6, 2.54, 3.74, 5.68].map((a) => { const g = live(group(mesh(cyl(2.1, 2.1, 1.1, 26), "#2b3145", [0, 0, 0], [0, 0, Math.PI / 2]), mesh(cyl(1.1, 1.1, 1.16, 20), "#dfe5ee", [0, 0, 0], [0, 0, Math.PI / 2]), ...[0, 1, 2, 3, 4].map((i) => mesh(ball(0.16, 8), "#8f9bb3", [0.6, Math.cos(i * 1.257) * 0.7, Math.sin(i * 1.257) * 0.7])))), p = v3(dirOf(-0.35, a)).multiplyScalar(8.3); g.position.copy(p); obj.add(g); return g; });
    const wheel = live(group(mesh(ring(0.42, 0.06, 26), "#2b3145", [0, 0, 0]), mesh(box(0.8, 0.07, 0.07), "#8f9bb3"), mesh(box(0.07, 0.8, 0.07), "#8f9bb3"), mesh(ball(0.1, 12), "#ff7a45"))), hold = group(live(group(mesh(cyl(0.07, 0.1, 1.05, 10), "#8f9bb3", [0, 0.5, -0.06]))), wheel);
    wheel.position.set(0, 1.1, 0); wheel.rotation.x = -0.6;
    turnTo(hold, put(hold, v3(WHEEL), 0, true), v3(dirOf(0.6, 0.75)).multiplyScalar(9));
    const horn = live(group(mesh(cyl(0.05, 0.08, 1, 10), "#8f9bb3", [0, 0.5, 0]), mesh(ball(0.17, 14), "#e2433f", [0, 1.05, -0.2]), mesh(cone(0.26, 0.6, 18), mat("#ffc62e", { metalness: 0.7, roughness: 0.25 }), [0, 1.05, 0.25], [-Math.PI / 2, 0, 0])));
    turnTo(horn, put(horn, v3(HORN), 0, true), v3(dirOf(0.6, -0.75)).multiplyScalar(9));
    const lids = CARTONS.map((d, i) => {
      const paper = "#c99a62", b = group(mesh(box(0.95, 0.75, 0.95, 0.02), paper, [0, 0.38, 0]), mesh(box(0.2, 0.765, 0.97, 0.01), "#e8c79a", [0, 0.38, 0])), text = sign(0.75, 0.3, [["THIS SIDE DOWN"], ["FRAGILE, MAYBE"], ["POP!"]][i], "#7a4a2a", paper), lid = live(group(mesh(box(0.98, 0.05, 0.98, 0.01), "#b5854f", [0, 0, 0.49])));
      text.position.set(0, 0.42, 0.49); b.add(text);
      const all = group(live(b), lid); lid.position.set(0, 0.78, -0.49);
      turnTo(all, put(all, v3(d), 0, true), v3(CAB).multiplyScalar(20));
      return { lid, k: 0 };
    });
    let turn = 0, spin = 0, honk = 0;
    return {
      tick: (dt, t, _you, s) => {
        const way = s.out.vanBack ? -1 : 1;
        spin += dt * way * 2;
        for (const w of wheels) w.rotation.x = spin;
        turn += ((way > 0 ? 0 : Math.PI * 3) - turn) * Math.min(1, dt * 4);
        wheel.rotation.z = turn;
        honk = Math.max(0, honk - dt * 2); horn.scale.setScalar(1 + Math.sin(honk * 20) * honk * 0.15);
        for (const l of lids) { l.k = Math.max(0, l.k - dt); l.lid.rotation.x = -Math.min(1, l.k) * 1.9; }
        load.rotation.z = Math.sin(t * 3.1) * 0.008;
      },
      react: (n, v) => {
        if (n === 0) { note(300, 0.5, "sawtooth", 140); if (v % 2) for (let i = 0; i < 4; i++) setTimeout(() => note(1000, 0.18, "square"), 300 + i * 420); }
        else if (n === 1) { honk = 1; note(233, 0.8, "sawtooth"); note(294, 0.8, "sawtooth"); }
        else { lids[n - 2].k = 2.6; note(220, 0.12, "square", 320); if (n === 3) tune([523, 659, 784, 1047]); if (n === 4) for (let i = 0; i < 14; i++) setTimeout(() => note(500 + Math.random() * 700, 0.04, "square"), i * 90 + Math.random() * 60); }
      },
    };
  },
  // The toll gate
  ({ put, obj }) => {
    const model = toy("tollbooth"), booth = model ?? group(mesh(box(1.5, 0.95, 1.5), "#e2433f", [0, 0.47, 0]), mesh(box(1.4, 0.95, 1.4), mat("#bfe8f5", { roughness: 0.1 }), [0, 1.42, 0]), mesh(box(1.8, 0.2, 1.8), "#ffffff", [0, 2, 0])), top = sign(1.7, 0.5, ["TOLL"], "#fff", "#c5303b");
    if (!model) for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) booth.add(mesh(box(0.1, 1, 0.1), "#ffffff", [x, 1.45, z]));
    top.position.set(0, 2.4, 0.5); booth.add(top);
    put(booth, v3(BOOTH));
    put(group(mesh(box(0.7, 1.5, 0.7), "#ffd166", [0, 0.75, 0])), v3(BOOM));
    // The boom hangs level, at the height where ships fly.
    const at = v3(BOOM).multiplyScalar(8.4), boom = new THREE.Group(), long = 19;
    for (let i = 0; i < 12; i++) boom.add(mesh(box(long / 12, 0.42, 0.42, 0.02), i % 2 ? "#ffffff" : "#e2433f", [((i + 0.5) * long) / 12, 0, 0]));
    boom.add(mesh(box(1.6, 0.8, 0.8), "#3a4260", [-1, 0, 0]), mesh(ball(0.35, 14), glow("#ff5a4d", 1.5), [long, 0.5, 0]));
    live(boom); boom.position.copy(at); obj.add(boom);
    const post = live(group(mesh(cyl(0.3, 0.45, 5, 16), "#ffd166", [0, -2, 0]), mesh(box(0.9, 0.35, 0.9), "#3a4260", [0, 0.2, 0]))), ad = sign(5, 1.7, ["TOLL: ONE SHEEP", "PLEASE HAVE IT READY"], "#fff", "#c5303b"), back = ad.clone();
    post.position.set(at.x + long + 0.4, at.y - 0.6, at.z);
    back.rotation.y = Math.PI;
    const board = group(ad, back); board.position.set(at.x + long + 0.4, at.y + 2.4, at.z);
    obj.add(post, board);
    const l = lever(), stand = group(live(l.base), l.arm);
    turnTo(stand, put(stand, v3(LEVER), 0, true), v3(BOOTH).multiplyScalar(9));
    const list = new Board(1.5, 1), pole = group(mesh(cyl(0.05, 0.05, 1.2, 8), "#dfe5ee", [0, 0.6, -0.05]), list.obj);
    list.obj.position.y = 1.45;
    const pw = put(pole, v3(TOLL_SIGN), 0, true), find = lure(live(group(mesh(cyl(0.2, 0.2, 0.05, 22), mat("#ffd166", { metalness: 0.6 }), [0, 0.12, 0], [0.4, 0, 0]))));
    put(find.obj, v3(PLACES[LOST + 2].uses.find((u) => u.does === "find")!.at), 0, true);
    let up = 0;
    return {
      tick: (dt, t, you, s) => {
        const O = s.out;
        up += ((O.up ? 1 : 0) - up) * Math.min(1, dt * 2.2);
        boom.rotation.z = up * 1.35 + (O.up ? 0 : Math.sin(t * 1.3) * 0.006);
        l.arm.rotation.z += ((O.shut ? 0.7 : -0.7) - l.arm.rotation.z) * Math.min(1, dt * 8);
        list.set(`Paid: ${O.paid}`, `Flew around: ${O.around}`, O.shut ? `Shut by ${O.keeper}` : "Open day and night");
        if (you) turnTo(pole, pw, you);
        find.tick(t);
      },
      react: (n) => { if (n === 0) tune([988, 1319], 0.08, "square"); else if (n === 1) { note(120, 0.5, "sawtooth", 240); setTimeout(() => note(80, 0.2, "square", 50), 420); } else if (n === 3) tune([523, 659, 784, 1047]); else note(420, 0.1, "triangle"); },
    };
  },
  // The car wash
  ({ put }) => {
    const mops = [-1, 1].map((s) => {
      const m = group(mesh(cyl(0.12, 0.12, 3.2, 10), "#8f9bb3", [0, 1.6, 0]));
      for (let i = 0; i < 40; i++) m.add(mesh(box(0.1, 0.34, 0.75, 0.01), ["#ff5fa2", "#4cc9f0", "#ffd166"][i % 3], [Math.sin(i * 2.4) * 0.42, 0.35 + (i / 40) * 2.7, Math.cos(i * 2.4) * 0.42], [0, i * 2.4, 0]));
      live(m);
      put(m, v3(dirOf(1.571 - 0.31, (s * Math.PI) / 2)), 0, true);
      return m;
    });
    const beam = group(mesh(box(7.2, 0.5, 0.7), "#2f7fb8", [0, 4.1, 0]), ...[-3.3, 3.3].map((x) => mesh(box(0.35, 4.6, 0.5), "#2f7fb8", [x, 1.9, 0]))), text = sign(4.6, 0.95, ["CAR WASH"], "#fff", "#2f7fb8");
    text.position.set(0, 4.8, 0); const other = text.clone(); other.rotation.y = Math.PI; beam.add(text, other);
    put(beam, v3(ARCH));
    const l = lever(), start = group(live(l.base), l.arm);
    turnTo(start, put(start, v3(START), 0, true), v3(dirOf(0.8, 0.2)).multiplyScalar(9));
    put(group(mesh(box(0.7, 1, 0.6), "#ffd166", [0, 0.5, 0]), mesh(cyl(0.18, 0.18, 0.1, 18), glow("#ff5a4d", 1.2), [0, 1.03, 0]), mesh(cone(0.14, 0.3, 10), "#ff9f43", [0, 1.25, 0])), v3(WAX));
    const hoover = live(toy("hoover") ?? group(mesh(ball(0.42, 18), "#e2433f", [0, 0.45, 0], [0, 0, 0], [1, 1.1, 1]), mesh(cyl(0.44, 0.48, 0.16, 20), "#2b3145", [0, 0.1, 0]), mesh(ring(0.4, 0.07, 22), "#2b3145", [0.35, 0.75, 0.1], [0, 0.6, 0]), ...[-1, 1].map((s) => mesh(ball(0.08, 10), "#ffffff", [s * 0.14, 0.65, 0.36])), ...[-1, 1].map((s) => mesh(ball(0.04, 8), "#141726", [s * 0.14, 0.66, 0.43]))));
    put(hoover, v3(HOOVER), 2.4, true);
    const foam = Array.from({ length: 16 }, (_, i) => { const m = mesh(ball(0.3, 12), mat("#f4fbff", { roughness: 0.4 })); put(m, v3(dirOf(1.2 + Math.sin(i * 3.1) * 0.25, i * 0.4)), 0, true); return m; });
    const find = lure(live(group(mesh(ball(0.13, 14), "#ffd23f", [0, 0.12, 0], [0, 0, 0], [1, 0.8, 1.3]), mesh(ball(0.09, 12), "#ffd23f", [0, 0.26, 0.1]), mesh(box(0.08, 0.03, 0.08), "#ff8a2a", [0, 0.25, 0.2]))));
    put(find.obj, v3(PLACES[LOST + 3].uses.find((u) => u.does === "find")!.at), 2, true);
    let run = 0, gulp = 0;
    return {
      tick: (dt, t, _you, s) => {
        run = Math.max([...s.ships.values()].some((q) => q.at === LOST + 4 && q.foam > 25) ? 1 : 0, run - dt * 0.5);
        for (const m of mops) m.rotation.y += dt * (0.4 + run * 9);
        l.arm.rotation.z = -0.6 + run * 1.2;
        gulp = Math.max(0, gulp - dt); hoover.scale.set(1 + Math.sin(gulp * 25) * gulp * 0.16, 1 - Math.sin(gulp * 25) * gulp * 0.1, 1);
        foam.forEach((m, i) => { const k = (t * 0.25 + i * 0.37) % 1; m.scale.setScalar(run * (0.4 + Math.sin(i * 5) * 0.2 + k)); m.position.y = k * 2.4; m.visible = run > 0.02; });
        find.tick(t);
      },
      react: (n) => { if (n === 0) { run = 1; for (let i = 0; i < 10; i++) setTimeout(() => note(260 + (i % 2) * 80, 0.16, "triangle", 420), i * 170); } else if (n === 1) note(900, 0.8, "triangle", 160); else if (n === 2) { gulp = 1; note(120, 0.5, "sawtooth", 420); setTimeout(() => note(200, 0.2, "square", 60), 480); } else tune([523, 659, 784, 1047]); },
    };
  },
  // The campfire
  ({ put, obj }) => {
    const pit = group(...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => mesh(rock(0.24, 0), mat("#8f8b80", { flatShading: true }), [Math.sin(i * 0.7) * 0.72, 0.08, Math.cos(i * 0.7) * 0.72])), ...[0, 1, 2, 3].map((i) => mesh(cyl(0.1, 0.12, 1.1, 10), wood("#6b4527"), [Math.sin(i * 1.57) * 0.2, 0.3, Math.cos(i * 1.57) * 0.2], [Math.cos(i * 1.57) * 0.75, 0, -Math.sin(i * 1.57) * 0.75])));
    put(pit, v3(FIRE));
    const fire = new THREE.Group(), tongues = Array.from({ length: 5 }, (_, i) => { const f = flame(["#ff5a1f", "#ffb52e", "#fff1b8"]); f.rotation.x = Math.PI / 2; f.position.set(Math.sin(i * 1.3) * (i ? 0.26 : 0), 0.12, Math.cos(i * 1.3) * (i ? 0.26 : 0)); const h = group(f); fire.add(h); return h; });
    put(fire, v3(FIRE), 0, true);
    const shine = mesh(new THREE.CircleGeometry(3.6, 32), clear("#ffb347", 0.2, { blending: THREE.AdditiveBlending }), [0, 0.12, 0], [-Math.PI / 2, 0, 0]);
    put(shine, v3(FIRE), 0, true);
    for (const d of LOGS) { const g = group(mesh(cyl(0.3, 0.3, 1.7, 14), wood("#7a5230"), [0, 0.24, 0], [0, 0, Math.PI / 2]), ...[-0.86, 0.86].map((x) => mesh(cyl(0.27, 0.27, 0.02, 14), "#d8b083", [x, 0.24, 0], [0, 0, Math.PI / 2]))); turnTo(g, put(g, v3(d)), v3(FIRE).multiplyScalar(8)); }
    for (let i = 0; i < 12; i++) { const k = 0.8 + (i % 4) * 0.28; put(group(mesh(cyl(0.1 * k, 0.17 * k, 0.8 * k, 9), "#7a5236", [0, 0.3 * k, 0]), ...[[1, 1.2, 0.55], [0.8, 1.1, 1.15], [0.6, 1, 1.75], [0.38, 0.85, 2.3]].map(([r, h, y], j) => leaves(skirt(r * k * 0.95, h * k, new THREE.Color("#2f8f5b").multiplyScalar(0.75 + j * 0.12), 22 - j * 3, i + j), [0, y * k, 0], i + j))), v3(dirOf(0.72 - (i % 3) * 0.2, i * 0.524))); }
    const tent = toy("tent") ?? group(mesh(cone(1.5, 1.9, 4), "#ff9f43", [0, 0.9, 0], [0, 0.785, 0]), mesh(cone(0.45, 1, 3), "#3a2b1c", [0, 0.45, 0.62], [-0.3, 0, 0]));
    put(tent, v3(dirOf(0.62, 1.1)), 1);
    const sparks = Array.from({ length: 14 }, () => { const m = mesh(new THREE.OctahedronGeometry(0.05), glow("#ffb347", 1.6)); fire.add(m); return m; });
    let flare = 0, big = 1;
    return {
      tick: (dt, t, _you, s) => {
        // The more people sit around it, the bigger it gets.
        const people = [...s.players.values()].filter((p) => p.alive && p.on === LOST + 5).length;
        flare = Math.max(0, flare - dt * 0.7);
        big += (0.75 + Math.min(8, people) * 0.17 + flare * 1.6 - big) * Math.min(1, dt * 6);
        tongues.forEach((h, i) => h.scale.set(big * (1.5 - i * 0.1), big * (0.85 + Math.sin(t * (9 + i) + i * 2) * 0.16 - (i ? 0.25 : 0)), big * (1.5 - i * 0.1)));
        (shine.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(t * 11) * 0.03 + flare * 0.2;
        shine.scale.setScalar(0.7 + big * 0.35);
        sparks.forEach((m, i) => { const k = (t * (0.35 + (i % 4) * 0.08) + i * 0.31) % 1; m.position.set(Math.sin(i * 2.3 + t) * (0.2 + k * 0.6), k * 3.2 * big, Math.cos(i * 1.7 + t * 0.8) * (0.2 + k * 0.6)); m.scale.setScalar(1 - k); });
      },
      react: (n, v) => {
        if (n === 0) { flare = 1; note(90, 0.7, "sawtooth", 260); }
        else if (n === 1) note(700, 0.25, "triangle", 420);
        else if (n === 4) tune([[392, 392, 440, 392, 523, 494], [440, 440, 494, 440, 587], [392, 392, 784, 659, 523, 494, 440], [698, 659, 523, 587, 523]][v % 4], 0.16);
        else if (n === 5) tune([523, 659, 784, 1047]);
        else { note(196, 0.7, "triangle", 185); setTimeout(() => note(147, 0.9, "triangle", 139), 500); }
      },
    };
  },
];
/** The van is where the state says, as smooth as the ships that stand at it. */
export function driveVan(state: ShipState, dt: number): void {
  const p = PLACES[LOST + 1], { vanX, vanY } = state.out, k = Math.hypot(p.x - vanX, p.y - vanY) > 12 ? 1 : 1 - Math.exp(-dt * 16);
  p.x += (vanX - p.x) * k; p.y += (vanY - p.y) * k;
}
/** Soap on the outside of a ship that is being washed. */
export class Suds {
  private all = new Map<string, { m: THREE.InstancedMesh; at: [number, number, number, number][] }>();
  private o = new THREE.Object3D();
  update(state: ShipState, t: number, where: (id: string) => THREE.Object3D | undefined, scene: THREE.Scene): void {
    for (const [id, s] of state.ships) {
      const to = s.foam && where(id);
      let q = this.all.get(id);
      if (!to) { if (q) { q.m.removeFromParent(); q.m.geometry.dispose(); q.m.dispose(); this.all.delete(id); } continue; }
      if (!q) {
        const at: [number, number, number, number][] = [], taken = new Set([...s.rooms.values()].map((r) => `${r.x},${r.y}`));
        for (const r of s.rooms.values()) {
          for (let i = 0; i < 12; i++) at.push([r.x * 3 + ((i % 4) - 1.5) * 0.8, 2.95, r.y * 3 + (Math.floor(i / 4) - 1) * 1.05, 0.5]);
          for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) if (!taken.has(`${r.x + dx},${r.y + dy}`)) for (let i = 0; i < 8; i++) { const k = ((i % 4) - 1.5) * 0.78; at.push([r.x * 3 + dx * 1.72 + dy * k, i < 4 ? 0.5 : 2.2, r.y * 3 + dy * 1.72 + dx * k, 0.36]); }
        }
        const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), mat("#f4fbff", { roughness: 0.4 }), at.length);
        m.frustumCulled = false;
        this.all.set(id, (q = { m, at }));
        scene.add(m);
      }
      q.m.position.copy(to.position); q.m.quaternion.copy(to.quaternion);
      const big = Math.min(1, s.foam / 12);
      q.at.forEach(([x, y, z, r], i) => { const k = big * r * (0.75 + Math.sin(t * 2 + i * 1.7) * 0.25) * (0.7 + ((i * 7) % 5) * 0.12); this.o.position.set(x + Math.sin(i * 3.3) * 0.2, y - (1 - big) * 0.5 + Math.sin(t * 1.3 + i) * 0.05, z + Math.cos(i * 2.1) * 0.2); this.o.scale.setScalar(Math.max(0.001, k)); this.o.updateMatrix(); q.m.setMatrixAt(i, this.o.matrix); });
      q.m.instanceMatrix.needsUpdate = true;
    }
    for (const [id, q] of this.all) if (!state.ships.has(id)) { q.m.removeFromParent(); this.all.delete(id); }
  }
}
/** How place `i` of ../places.ts looks, for those that are not in client/places.ts. */
export const outing = (i: number): Fill | undefined => FILL[i - FIRST_PLACE + 1];
