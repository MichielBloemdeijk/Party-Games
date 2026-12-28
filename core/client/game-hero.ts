import * as THREE from "three";
import { software } from "./device.ts";
import type { Someone } from "./game-bits.ts";
import { ModernBody, loadModels } from "./models.ts";
import { still } from "./portraits.ts";

interface Figure { body: ModernBody; key: string; root: THREE.Group; stand: THREE.Object3D | null; x: number; size: number }
/** Seconds of one jump. */
const BEAT = 0.52;
const gold = () => new THREE.MeshStandardMaterial({ color: "#ffc02e", roughness: 0.3, metalness: 0.25, emissive: "#a85f00", emissiveIntensity: 0.35 });

/** The winner in large, on a stand of gold, with light of its own: it dances for as long as you look. Whoever came second claps, and the last one hangs their head. */
export class Winner {
  readonly canvas = document.createElement("canvas");
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(26, 1, 1, 60);
  private readonly fill = new THREE.HemisphereLight("#ffffff", "#ffffff", 2.1);
  private readonly figures = new Map<string, Figure>();
  private readonly shown = new Set<string>();
  private gold: THREE.MeshStandardMaterial | null = null;
  private ready = false; private t = 0; private skip = 0; private w = 0; private h = 0; private aside = 0;

  constructor() {
    this.canvas.className = "gh-winner"; void loadModels().then(() => { this.ready = true; });
    const key = new THREE.DirectionalLight("#fff0d2", 3.6), left = new THREE.DirectionalLight("#ffffff", 5.5), right = new THREE.DirectionalLight("#ffffff", 4.5);
    key.position.set(2.5, 4, 7); left.position.set(-5, 3.5, -4); right.position.set(5, 4.5, -5);
    this.scene.add(this.fill, key, left, right);
  }
  /** From the start: they jump up again. */
  begin(): void { this.t = 0; this.aside = 0; for (const id of [...this.figures.keys()]) this.drop(id); }
  /** `aside` makes room for the order: only the winner stays. */
  draw(first: Someone[], second: Someone | undefined, last: Someone | undefined, color: string, aside: boolean, dt: number): void {
    this.t += dt;
    if (!this.ready || (software && this.skip++ % 4)) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !software, alpha: true });
      this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 1.12;
    }
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setPixelRatio(software ? 0.7 : Math.min(2, devicePixelRatio)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; }
    this.aside += ((aside ? 1 : 0) - this.aside) * Math.min(1, dt * 9);
    this.fill.groundColor.set(color).lerp(new THREE.Color("#ffffff"), 0.35);
    const n = first.length, gap = 1.7, step = software ? dt * 4 : dt, shown = this.shown; shown.clear();
    first.forEach((p, i) => {
      const f = this.figure(p, true), t = this.t + i * 0.13, k = (t % BEAT) / BEAT, up = Math.sin(k * Math.PI), land = Math.max(0, 1 - Math.min(k, 1 - k) * 9), pop = Math.min(1, t / 0.3), turn = (t % 4.2) / 0.55;
      shown.add(p.id);
      f.x = (i - (n - 1) / 2) * gap;
      f.body.pose({ ...still, dt: step * 1.25, aim: Math.PI / 2 + Math.sin(t * Math.PI / BEAT / 2) * 0.45 + (t > 2 && turn < 1 ? turn * turn * (3 - 2 * turn) * Math.PI * 2 : 0), cheer: true });
      // Stretched in the air and flat when it lands.
      const tall = 1 + up * 0.07 - land * 0.17, wide = 1 - up * 0.04 + land * 0.12, s = 1.02 * (1 - (1 - pop) ** 3);
      f.root.position.set(f.x, 0, 0); f.body.obj.position.y = up * 0.34; f.body.obj.scale.set(s * wide, s * tall, s * wide); f.body.obj.rotation.z = Math.sin(t * Math.PI / BEAT) * 0.06;
      f.stand!.scale.y = 0.2 + 0.8 * Math.min(1, t / 0.2);
    });
    const side = n / 2 * gap + 0.55;
    if (second && this.aside < 0.98) { const f = this.figure(second, false), t = this.t; shown.add(second.id); f.body.pose({ ...still, dt: step * 1.6, aim: Math.PI / 2 - 0.5, cheer: true }); f.root.position.set(-side, -0.86 - this.aside * 4, -0.7); f.body.obj.position.y = Math.max(0, Math.sin(t * 7)) * 0.07; f.body.obj.scale.setScalar(0.74); }
    if (last && this.aside < 0.98) { const f = this.figure(last, false), t = this.t; shown.add(last.id); f.body.pose({ ...still, dt: step * 0.5, aim: Math.PI / 2 + 0.55 + Math.sin(t * 2.4) * 0.12 }); f.root.position.set(side, -0.9 - this.aside * 4, -0.7); f.body.obj.scale.set(0.76, 0.68, 0.76); f.body.obj.rotation.x = 0.34; }
    for (const id of this.figures.keys()) if (!shown.has(id)) this.drop(id);
    // Close enough for the tallest hat, and far enough for everybody next to it.
    const tall = 4.05, half = Math.tan((this.camera.fov / 2) * (Math.PI / 180)), across = (n * gap + 0.5 + (1 - this.aside) * (second || last ? 1.7 : 0)), d = Math.max(tall / 2 / half, across / 2 / half / this.camera.aspect);
    this.camera.position.set(0, 1.5, d); this.camera.lookAt(0, 1.12, 0); this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }
  private figure(p: Someone, wins: boolean): Figure {
    const key = p.color + JSON.stringify(p.skin) + wins, old = this.figures.get(p.id);
    if (old?.key === key) return old;
    if (old) this.drop(p.id);
    const root = new THREE.Group(), body = new ModernBody(p.color, p.skin), stand = wins ? this.stand() : null;
    root.add(body.obj); if (stand) root.add(stand);
    this.scene.add(root);
    const f: Figure = { body, key, root, stand, x: 0, size: 1 };
    this.figures.set(p.id, f);
    return f;
  }
  /** The foot of a trophy: turned out of one piece. */
  private stand(): THREE.Object3D {
    const line = [[0, 0], [0.74, 0], [0.8, -0.04], [0.8, -0.16], [0.72, -0.22], [0.6, -0.3], [0.56, -0.62], [0.66, -0.7], [0.98, -0.78], [1.02, -0.84], [1.02, -1], [0, -1]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.Group(), m = new THREE.Mesh(new THREE.LatheGeometry(line, software ? 20 : 48), (this.gold ??= gold()));
    g.add(m); return g;
  }
  private drop(id: string): void {
    const f = this.figures.get(id)!;
    f.root.removeFromParent(); f.body.dispose(); f.stand?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.figures.delete(id);
  }
}
