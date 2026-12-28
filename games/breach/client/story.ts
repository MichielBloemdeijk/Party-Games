import * as THREE from "three";
import { TEAM_COLORS } from "../../../core/client/character.ts";
import { plain } from "./bake.ts";
import { wear } from "./hats.ts";
import { bead, boulder, box, Character, gemShape, melt, mesh, type Look } from "./looks/shapes.ts";

/** Seconds that each part takes. */
export const PART = 3.4;
const WIDE = 4.4, HITS = [0.5, 1.05, 1.6];
/** The whole game in three small plays next to each other, with your own character: dig, forge, and break their core. */
export class Story {
  readonly obj = new THREE.Scene();
  readonly lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
  private men: Character[]; private rock = new THREE.Group(); private gems = new THREE.Group(); private core = new THREE.Group(); private heart: THREE.Object3D | null = null; private bits: THREE.Mesh[] = []; private last = 0; private hits = [0, 0, 0];

  constructor(look: Look, coat: string, own: string, hat: string, accent: string, rock: string, gem: string, foe: number) {
    this.men = [0, 1, 2].map(() => { const m = new Character(() => wear(look.character(coat, own), hat, accent), 1.6); m.grown(); this.obj.add(m.obj); return m; });
    const stone = new THREE.Color(rock).multiplyScalar(1.7), hex = (much: number) => `#${stone.clone().multiplyScalar(much).getHexString()}`;
    mesh(this.rock, boulder, hex(1), [0, 0.55, 0], [0.62, 0.62, 0.6]); mesh(this.rock, boulder, hex(0.8), [0.62, 0.35, -0.3], [0.5, 0.45, 0.5]); mesh(this.rock, boulder, hex(1.15), [0.55, 0.25, 0.5], [0.34, 0.3, 0.36]);
    for (const [x, y, z, s] of [[-0.2, 1.12, 0.35, 0.27], [0.16, 1.28, 0.1, 0.2], [0.18, 0.78, 0.66, 0.24], [-0.38, 0.72, 0.55, 0.18]]) mesh(this.gems, gemShape, gem, [x, y, z], [s, s * 1.3, s], { emissive: gem, emissiveIntensity: 0.9, roughness: 0.3 }, [0.3, x * 5, 0.4]);
    this.rock.position.x = this.gems.position.x = -WIDE + 0.95;
    const forge = new THREE.Group(); look.furnish("forge", forge, coat, 0); forge.position.set(0.95, 0, -0.1); forge.scale.setScalar(1.15);
    look.furnish("core", this.core, TEAM_COLORS[foe], 0); this.core.position.set(WIDE + 0.35, 0, -0.75); this.core.scale.setScalar(0.85); this.heart = this.core.children.find((o) => o.name === "moves") ?? null;
    for (let n = 0; n < 12; n++) this.bits.push(mesh(this.obj, bead, "#ffd27a", [0, -9, 0], [0.05, 0.05, 0.05], { emissive: "#ff9a3a", emissiveIntensity: 2 }));
    this.obj.add(this.rock, this.gems, forge, this.core); for (const g of [this.rock, forge, this.core]) melt(g, plain());
    // A corner of a cave behind each of them, with a warm light in it.
    const cave = new THREE.Group(); this.obj.add(cave); mesh(cave, box, hex(0.42), [0, -0.5, 0], [WIDE * 5, 1, 9], { roughness: 1 });
    for (let k = -1; k < 2; k++) {
      for (let n = 0; n < 9; n++) { const a = n / 8, up = Math.abs(a - 0.5) * 2; mesh(cave, boulder, hex(0.3 + (n * 7 % 4) * 0.05), [k * WIDE + (a - 0.5) * 4.6, 0.5 + up * 0.9, -2.1 + up * 0.9 - (n % 2) * 0.3], [0.62 + (n * 5 % 3) * 0.1, 1 + up * 0.9, 0.6], { roughness: 1 }, [0, n * 1.7, 0]); }
      const lamp = new THREE.PointLight(["#7ff5e0", "#ff9a4a", "#ffd9a0"][k + 1], [7, 14, 9][k + 1], 6, 1.6); lamp.position.set(k * WIDE + [0.4, 0.7, -0.3][k + 1], 1.5, [1.3, 1.2, 1.6][k + 1]); this.obj.add(lamp);
    }
    melt(cave, plain());
    const sun = new THREE.DirectionalLight("#fff0dc", 2), back = new THREE.DirectionalLight("#8fb0ff", 1.6); sun.position.set(-3, 6, 5); back.position.set(2, 3, -6); this.obj.add(new THREE.HemisphereLight("#b9c4ff", "#4a3628", 0.9), sun, sun.target, back, back.target);
    this.obj.background = stone.clone().multiplyScalar(0.12);
  }
  /** Looks at one of the three, in a picture of this shape. */
  at(part: number, shape: number): void { const x = Math.max(1.75, 1.32 * shape), y = x / shape, mid = (part - 1) * WIDE; this.lens.left = -x; this.lens.right = x; this.lens.top = y; this.lens.bottom = -y; this.lens.position.set(mid, 4, 11); this.lens.lookAt(mid, 1.12, 0); this.lens.updateProjectionMatrix(); }
  fit(w: number, h: number): void { const x = WIDE * 1.5, y = x * h / w; this.lens.left = -x; this.lens.right = x; this.lens.top = y * 1.06; this.lens.bottom = -y * 0.94; this.lens.updateProjectionMatrix(); }
  /** Which part is playing at this moment. */
  update(now: number): number {
    const part = Math.floor(now / PART) % 3, t = now % PART, dt = Math.min(0.1, Math.max(0, now - this.last)); this.last = now;
    const done = [0, 1, 2].map((k) => (k === part ? HITS.filter((h) => t > h).length : k < part ? 3 : 0));
    done.forEach((d, k) => { if (d > this.hits[k]) this.swung[k]++; this.hits[k] = d; });
    const since = done[part] ? t - HITS[done[part] - 1] : 9, won = t > HITS[2] + 0.45;
    this.men.forEach((m, k) => {
      const mine = k === part, best = k === 1 && (part > 1 || (mine && won)) || k === 2 ? 3 : 1;
      m.update({ pick: best, sword: 3, bow: 0, armour: k === 2 ? 3 : 0, swings: this.swung[k] % 256 }, (k - 1) * WIDE - 0.55, 0.12, 0.62, { fighting: k === 2, bag: k === 0 ? done[0] / 3 : 0.4, dashing: false, happy: mine && won && k > 0 }, dt);
    });
    const shake = part === 0 && since < 0.2 ? (0.2 - since) * 0.5 : 0; this.rock.position.x = -WIDE + 0.95 + Math.sin(now * 70) * shake * 0.4;
    // The gems go into the bag.
    const fly = part === 0 ? Math.max(0, Math.min(1, (t - HITS[2]) / 0.55)) : part > 0 ? 1 : 0; this.gems.visible = fly < 1; this.gems.position.set(-WIDE + 0.95 - fly * 1.7, Math.sin(fly * Math.PI) * 1.1 + fly * 0.3, 0); this.gems.scale.setScalar(1 - fly * 0.6); this.gems.rotation.y = fly * 5;
    const left = part === 2 ? 1 - done[2] / 3 : 1; if (this.heart) { this.heart.visible = left > 0.01; this.heart.scale.setScalar(0.45 + 0.55 * left + (part === 2 && since < 0.15 ? 0.12 : 0)); this.heart.rotation.y = now * 0.8; }
    this.bits.forEach((b, n) => {
      const a = n * 2.4, v = 1.2 + (n % 4) * 0.5, x = [-WIDE + 0.35, 0.55, WIDE + 0.5][part], up = [0.8, 1.05, 1.2][part];
      if (since > 0.55) { b.position.y = -9; return; }
      b.position.set(x + Math.cos(a) * v * since, up + (1.6 + n % 3) * since - 5 * since * since, 0.4 + Math.sin(a) * v * since); b.scale.setScalar(0.065 * (1 - since / 0.55));
    });
    return part;
  }
  private swung = [0, 0, 0];
  dispose(): void { for (const m of this.men) m.dispose(); this.obj.traverse((o) => { if (o instanceof THREE.Mesh && o.material !== plain()) (o.material as THREE.Material).dispose(); }); this.obj.removeFromParent(); }
}
