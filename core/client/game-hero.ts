import * as THREE from "three";
import { cpu, software } from "./device.ts";
import { el } from "./dom.ts";
import type { Someone } from "./game-bits.ts";
import { Confetti } from "./game-paper.ts";
import { ModernBody, loadModels } from "./models.ts";
import { still } from "./portraits.ts";

/** Where the winner stands on the screen, in pixels: between `left` and `right`, with the highest hat at `top` and the feet at `feet`. */
export interface Shot {
  left: number; right: number; top: number; feet: number;
  /** Show only this place and those after it, and look closely at it. Left out: everybody on the stand. */
  only?: number;
  /** When it has to be smaller to fit: keep the head at the top, instead of the feet where they are. */
  hang?: boolean;
  cup?: boolean;
}
interface Figure { body: ModernBody; root: THREE.Group; step: THREE.Mesh | null; key: string; born: number; size: number; high: number; /** Their head, and how high the hat is above the neck, for size 1. */ head: THREE.Object3D; hat: number; line: THREE.Material }

/** Seconds of one jump. */
const BEAT = 0.52;
/** How large the winner is and the others, how high the three steps are, and what they are made of. */
const BIG = 1.3, SMALL = 0.86, STEPS = [0, 1.15, 0.72, 0.44], METAL = [["#ffd21f", "#b87400"], ["#ffd21f", "#b87400"], ["#cfdcf5", "#4d6296"], ["#e8894a", "#8a3410"]];
/** From the feet to the highest hat, for somebody of size 1 who jumps. */
const TALL = 2.42;
/** How high the head is attached. */
const NECK = 1.25;

const drawn = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
/** A soft round spot, for shade and for the floor. */
const spot = (from: string, to: string, hard = 0) => drawn(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 64 * hard, 64, 64, 64); r.addColorStop(0, from); r.addColorStop(1, to); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });

/** A thick line around somebody: the same body once more, a bit larger and inside out. As wide everywhere, however far away. */
function inkLine(root: THREE.Object3D, size: THREE.Vector2): THREE.Material {
  const m = new THREE.MeshBasicMaterial({ color: "#0b1030", side: THREE.BackSide, toneMapped: false });
  m.onBeforeCompile = (s) => {
    s.uniforms.uLine = { value: size };
    s.vertexShader = `uniform vec2 uLine;\n${s.vertexShader}`.replace("#include <project_vertex>", `#include <project_vertex>
      #ifdef USE_SKINNING
        vec3 lineN = normalMatrix * objectNormal;
      #else
        vec3 lineN = normalMatrix * normal;
      #endif
      gl_Position.xy += normalize(lineN.xy + vec2(1e-5)) * uLine * gl_Position.w;`);
  };
  const all: THREE.Mesh[] = [];
  root.traverse((o) => { if (o instanceof THREE.Mesh && o.visible) all.push(o); });
  for (const o of all) {
    let line: THREE.Mesh;
    if (o instanceof THREE.SkinnedMesh) { const s = new THREE.SkinnedMesh(o.geometry, m); s.bind(o.skeleton, o.bindMatrix); s.bindMode = o.bindMode; line = s; } else line = new THREE.Mesh(o.geometry, m);
    line.frustumCulled = false;
    if (o === root) { o.add(line); continue; }
    line.position.copy(o.position); line.quaternion.copy(o.quaternion); line.scale.copy(o.scale); o.parent!.add(line);
  }
  return m;
}

/** The first three on their steps, with light of their own: the winner dances for as long as you look. */
export class Winner {
  readonly canvas = document.createElement("canvas");
  /** Where the head of the winner is on the screen, in pixels, without the jumping. */
  readonly head = { x: 0, y: 0 };
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 1, 80);
  private readonly fill = new THREE.HemisphereLight("#ffffff", "#ffffff", 1.7);
  private readonly key = new THREE.DirectionalLight("#fff0d2", 3.4);
  private readonly figures = new Map<string, Figure>();
  private readonly line = new THREE.Vector2();
  private readonly at = new THREE.Vector3();
  private readonly floor = new THREE.Group();
  private readonly shade: THREE.Mesh;
  private readonly blob: THREE.MeshBasicMaterial;
  private readonly metal: THREE.Material[][] = [];
  private readonly cup = new THREE.Group();
  private ready = false; private t = 0; private skip = 0; private w = 0; private h = 0;
  /** What the camera looks at now: pixels for a metre, the middle and the height in metres, and where those are on the screen. */
  private view = { scale: 0, x: 0, y: 0, sx: 0, sy: 0 };
  private cut = true; private only = 0; private turned = 0;

  constructor() {
    this.canvas.className = "gh-winner"; void loadModels().then(() => { this.ready = true; });
    const left = new THREE.DirectionalLight("#ffffff", 6), right = new THREE.DirectionalLight("#ffffff", 5);
    this.key.position.set(2.5, 4, 7); left.position.set(-5, 3.5, -4); right.position.set(5, 4.5, -5);
    this.blob = new THREE.MeshBasicMaterial({ map: spot("#050920c0", "#05092000", 0.1), transparent: true, depthWrite: false, toneMapped: false });
    const flat = (r: number, m: THREE.Material, y: number) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), m); o.position.y = y; return o; };
    const ground = flat(5.2, new THREE.MeshBasicMaterial({ map: spot("#0b103075", "#0b103000", 0.45), transparent: true, depthWrite: false, toneMapped: false }), 0);
    ground.scale.z = 0.62; ground.renderOrder = -2;
    this.shade = flat(1, this.blob, 0.004); this.shade.renderOrder = -1;
    this.floor.add(ground, this.shade);
    this.scene.add(this.fill, this.key, left, right, this.floor);
  }
  /** From the start: they jump up again. */
  begin(): void { this.t = 0; this.cut = true; this.only = 0; this.turned = 0; for (const id of [...this.figures.keys()]) this.drop(id); }

  /** How much higher the second row stands, for size 1. */
  private readonly back = 1.05;
  /** Everybody who shares a place, on one step: the middle of it, and how far apart they stand. `two` puts half of them on a step behind it. */
  private party(people: Someone[], place: number, gap: number, single: number, size: number, two: boolean) {
    const rows = two ? 2 : 1, columns = Math.ceil(people.length / rows);
    return { people, place, x: 0, gap, wide: columns > 1 ? columns * gap : single, size, rows };
  }
  /** `others` have second or third place. Whoever shares a place stands on the same step, or on two when nobody has the other place. */
  draw(first: Someone[], others: Someone[], color: string, shot: Shot, dt: number): void {
    this.t += dt;
    if (!this.ready || (cpu && this.skip++ % 4)) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !software, alpha: true });
      this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 1.12;
    }
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.cut = true; this.renderer.setPixelRatio(software ? 0.7 : Math.min(w > 1000 ? 1.5 : 2, devicePixelRatio)); this.renderer.setSize(w, h, false); }
    const thick = Math.max(2.5, 4.2 * Math.min(w, h) / 720); this.line.set(thick * 2 / w, thick * 2 / h);
    this.fill.groundColor.set(color).lerp(new THREE.Color("#ffffff"), 0.35);
    const step = cpu ? dt * 4 : dt, n = first.length, only = shot.only ?? 1, narrow = shot.right - shot.left < (shot.feet - shot.top) * 1.05, small = narrow ? 0.66 : SMALL,
      // Who stands where stays the same when the list comes in and the picture gets lower.
      upright = w < h,
      // Only two people may stand half outside the picture. Of a larger group nobody would be seen.
      tight = narrow && others.length < 3;
    if (only !== this.only) { if (this.only && only > 0) this.cut = true; this.only = only; }

    // ---- who is where
    const seen = new Set<string>(), stage = this.party(first, 1, 1.75, 1.6, BIG, n > (upright ? 2 : 4)), crowd = first.length + others.length > 6;
    let left = others.filter((p) => p.place === others[0]?.place), right = others.filter((p) => p.place !== others[0]?.place);
    if (!right.length) { const half = Math.ceil(left.length / 2); right = left.slice(half); left = left.slice(0, half); }
    const sides = [left, right].map((q, k) => {
      const s = this.party(q, q[0]?.place ?? 3, upright ? 0.98 : 1.2, 1.12, small, q.length > (upright || crowd ? 1 : 2)), apart = (tight ? 0.98 : 1.34) + (stage.wide - (stage.wide > 1.6 ? 1.75 : 1.6)) / 2 + (s.wide - 1.12) / 2;
      s.x = k ? apart : -apart; return s;
    });
    if (only <= 1) this.seat(stage, seen, step);
    sides.forEach((s, k) => { if (s.people.length && s.place >= only && s.place <= 3) this.seat(s, seen, step, k); });
    for (const id of this.figures.keys()) if (!seen.has(id)) this.drop(id);
    const edge = tight ? 0.36 : 0.56, from = sides[0].x - (sides[0].wide - 1.12) / 2 - edge, to = sides[1].x + (sides[1].wide - 1.12) / 2 + edge;
    this.shade.position.x = (from + to) / 2; this.shade.scale.set((to - from) / 2 + 0.725, 1, 1.35);

    // ---- the camera
    const at = only > 1 ? sides.filter((s) => s.people.length && s.place === only) : [], star = at[0] && this.figures.get(at[0].people[0].id), f = star, v = this.view, tier = (s: { rows: number; size: number }) => (s.rows > 1 ? this.back * s.size : 0);
    const base = f ? STEPS[at[0].place] : STEPS[1], tall = f ? TALL * 1.04 * f.size + tier(at[0]) : TALL * BIG + tier(stage), ends = at.flatMap((s) => [s.x - s.wide / 2, s.x + s.wide / 2]);
    const wide = f ? Math.max(1.7 * f.size, at.length > 1 || at[0].wide > 1.12 ? Math.max(...ends) - Math.min(...ends) : 0) : others.length ? to - from : stage.wide + 0.55, middle = f ? (Math.max(...ends) + Math.min(...ends)) / 2 : others.length ? (from + to) / 2 : 0;
    const best = shot.cup && !f && n > 0 ? this.figures.get(first[0].id) : undefined;
    // With a cup on a high hat the winner is a bit smaller, so that the cup stays in the picture.
    const want = Math.min((shot.feet - shot.top) / tall, (shot.right - shot.left) / wide, best ? (shot.feet - 6) / ((NECK + best.hat) * BIG + 1.35) : Infinity), k = this.cut ? 1 : 1 - Math.exp(-dt * 8); this.cut = false;
    // In the middle between the feet and the highest hat, so that it stays there from every side.
    v.scale += (want - v.scale) * k; v.x += (middle - v.x) * k; v.y += (base + tall / 2 - v.y) * k; v.sx += ((shot.left + shot.right) / 2 - v.sx) * k; v.sy += ((shot.hang ? shot.top + want * tall / 2 : shot.feet - want * tall / 2) - v.sy) * k;
    this.turned += step;
    const far = h / (2 * v.scale * Math.tan(this.camera.fov * Math.PI / 360)), side = 0.5 * Math.exp(-this.turned * 2.6) + Math.sin(this.turned * 0.5) * 0.07, up = 0.085;
    this.camera.aspect = w / h; this.camera.far = far + 30; this.camera.near = Math.max(0.5, far - 12);
    this.camera.setViewOffset(w, h, w / 2 - v.sx, h / 2 - v.sy, w, h);
    this.camera.position.set(v.x + Math.sin(side) * far, v.y + up * far, Math.cos(side) * far); this.camera.lookAt(v.x, v.y, 0); this.camera.updateMatrixWorld();
    this.at.set(f ? middle : 0, base + 1.5 * (f?.size ?? BIG), 0).project(this.camera); this.head.x = (this.at.x + 1) / 2 * w; this.head.y = (1 - this.at.y) / 2 * h;
    this.trophy(!!shot.cup && only <= 1 && n > 0 ? this.figures.get(first[0].id) : undefined);
    this.renderer.render(this.scene, this.camera);
  }

  /** Puts people who share a place on their step. */
  private seat(s: { people: Someone[]; place: number; x: number; gap: number; wide: number; size: number; rows: number }, seen: Set<string>, dt: number, side = 0): void {
    const columns = Math.ceil(s.people.length / s.rows);
    s.people.forEach((p, i) => {
      const back = i >= columns ? 1 : 0, row = back ? s.people.length - columns : columns, x = s.x + (i - back * columns - (row - 1) / 2) * s.gap, z = back * -1.35;
      seen.add(p.id);
      // Whoever stands first in a row brings the step along for all of them.
      const f = this.figure(p, s.place, i % columns ? 0 : s.wide, s.size, STEPS[s.place] + back * this.back * s.size);
      if (s.place === 1) this.dance(f, x, z, i, dt); else this.stand(f, x, z - 0.12, side, s.place, dt);
      if (f.step) f.step.position.x = s.x - x;
    });
  }
  /** Jumps for joy: stretched in the air and flat when it lands. */
  private dance(f: Figure, x: number, z: number, i: number, dt: number): void {
    const t = this.t - f.born + i * 0.13, k = (t % BEAT) / BEAT, cycle = t % 4.2, turn = cycle / 0.55;
    const pop = Math.min(1, t / 0.3), rise = Math.min(1, t / 0.22), s = f.size * (1 - (1 - pop) ** 3), o = f.body.obj;
    // A double take, a big leap, then smaller hops as the scores come in.
    const expression = t < 0.36 ? "surprise" : cycle < 1.54 ? "victory" : cycle > 3.67 ? "wink" : "joy";
    f.body.pose({ ...still, dt: dt * 1.25, aim: Math.PI / 2 + Math.sin(t * Math.PI / BEAT / 2) * 0.45 + (t > 2 && turn < 1 ? turn * turn * (3 - 2 * turn) * Math.PI * 2 : 0), cheer: true, expression });
    const energy = 0.46 + 0.54 * Math.max(0, Math.min(1, 3.1 - t)), up = 4 * k * (1 - k) * energy;
    const land = Math.max(0, 1 - Math.min(k, 1 - k) * 7) * energy;
    const tall = 1 + up * 0.07 - land * 0.17, wide = 1 / Math.sqrt(tall);
    f.root.position.set(x, 0, z); o.position.y = f.high * rise + up * 0.3 * f.size; o.scale.set(s * wide, s * tall, s * wide); o.rotation.z = Math.sin(t * Math.PI / BEAT) * 0.095 * energy;
    if (f.step) f.step.scale.y = f.high * rise;
  }
  /** A brief droop on the bottom step, then everybody cheers together. */
  private stand(f: Figure, x: number, z: number, i: number, place: number, dt: number): void {
    const t = this.t - f.born, pop = Math.min(1, t / 0.3), rise = 1 - (1 - Math.min(1, t / 0.3)) ** 3, s = f.size * (1 - (1 - pop) ** 3), o = f.body.obj, hop = Math.max(0, Math.sin(t * (i ? 5 : 6.5))) * (i ? 0.03 : 0.08);
    const miss = place === 3 && t < 1 && this.only === 1, sigh = miss ? Math.sin(t * Math.PI) : 0;
    const cheer = !miss && t < 2.8;
    f.body.pose({ ...still, dt: dt * (i ? 0.9 : 1.3), aim: Math.PI / 2 + (this.only > 1 ? 0 : i ? 0.35 : -0.35) + Math.sin(t * 1.7 + i) * 0.12,
      cheer, expression: miss ? "sad" : cheer ? (place === 2 && t < 0.7 ? "wink" : "joy") : "calm" });
    f.root.position.set(x, 0, z); o.position.y = f.high * rise + (cheer ? hop : 0); o.scale.set(s * (1 + sigh * 0.035), s * (1 - sigh * 0.07), s); o.rotation.z = Math.sin(t * 3 + i) * 0.025;
    if (f.step) f.step.scale.y = Math.max(0.01, f.high * rise);
  }
  /** Gold, turned out of one piece, above the head of the winner. */
  private trophy(f?: Figure): void {
    this.cup.visible = !!f;
    if (!f) return;
    if (!this.cup.children.length) {
      const m = this.steel(1)[0], line = [[0, 0], [0.24, 0], [0.25, 0.06], [0.1, 0.12], [0.06, 0.2], [0.09, 0.28], [0.25, 0.4], [0.33, 0.6], [0.35, 0.8], [0.31, 0.8], [0.28, 0.62], [0, 0.42]].map(([x, y]) => new THREE.Vector2(x, y));
      const bowl = new THREE.Mesh(new THREE.LatheGeometry(line, 40), m); this.cup.add(bowl);
      for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 10, 24, Math.PI * 1.25), m); ear.position.set(s * 0.34, 0.6, 0); ear.rotation.z = s > 0 ? -Math.PI * 0.62 : Math.PI * 0.38; this.cup.add(ear); }
      inkLine(this.cup, this.line); this.scene.add(this.cup);
    }
    const t = this.t - f.born, down = Math.max(0, 1 - t / 0.45), o = f.body.obj;
    f.root.updateMatrixWorld(true); f.head.getWorldPosition(this.cup.position); this.cup.position.y += (f.hat + 0.05) * o.scale.y + down * down * 3; this.cup.rotation.set(0, t * 1.6, o.rotation.z); this.cup.scale.setScalar(1.05);
  }

  private figure(p: Someone, place: number, wide: number, size: number, high: number): Figure {
    const key = `${p.color}${JSON.stringify(p.skin)}${place} ${wide} ${high}`, old = this.figures.get(p.id);
    if (old?.key === key) { old.size = size; return old; }
    if (old) this.drop(p.id);
    const root = new THREE.Group(), body = new ModernBody(p.color, p.skin), step = wide ? this.block(place, wide, high) : null, under = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.1).rotateX(-Math.PI / 2), this.blob);
    under.position.y = high + 0.012; root.add(under, body.obj); if (step) root.add(step);
    this.scene.add(root); root.updateMatrixWorld(true);
    const head = body.obj.getObjectByName("head")!, neck = head.getWorldPosition(this.at).y;
    const f: Figure = { body, key, root, step, born: this.t, size, high, head, hat: new THREE.Box3().setFromObject(head).max.y - neck, line: inkLine(body.obj, this.line) };
    this.figures.set(p.id, f);
    return f;
  }
  private steel(place: number): THREE.Material[] {
    return (this.metal[place] ??= [new THREE.MeshStandardMaterial({ color: METAL[place][0], roughness: 0.3, metalness: 0.25, emissive: METAL[place][1], emissiveIntensity: 0.35 }), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false, map: drawn(448, 256, (g) => {
      // Two laurel sprigs on the face of each step, stamped into the same decal as the number.
      for (const side of [-1, 1]) {
        g.save(); g.translate(224, 0); g.scale(side, 1);
        g.beginPath(); g.moveTo(88, 212); g.quadraticCurveTo(168, 180, 179, 78);
        g.lineWidth = 9; g.strokeStyle = "#0b1030"; g.stroke();
        for (let i = 0; i < 4; i++) {
          const x = 119 + i * (31 - i * 4), y = 191 - i * 34;
          for (const d of [-1, 1]) {
            g.beginPath(); g.ellipse(x + d * 17, y - 10 + d * 9, 12, 24, .69 + d * .67 - i * .12, 0, Math.PI * 2);
            g.lineWidth = 7; g.stroke(); g.fillStyle = d === 1 ? "#fff" : "#fff3c9"; g.fill();
          }
        }
        g.restore();
      }
      g.translate(96, 0);
      g.font = "900 230px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = 34; g.strokeStyle = "#0b1030"; g.fillStyle = "#ffffff"; g.transform(1, 0, -0.16, 1, 20, 0); g.strokeText(String(place), 128, 128); g.fillText(String(place), 128, 128);
    }) })]);
  }
  /** One step with its number. Made one metre high, so that it can grow. */
  private block(place: number, wide: number, high: number): THREE.Mesh {
    const [m, digit] = this.steel(place), deep = place === 1 ? 1.5 : 1.25, box = new THREE.Mesh(new THREE.BoxGeometry(wide, 1, deep).translate(0, 0.5, 0), m);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(wide + 0.1, 0.1 / high, deep + 0.1).translate(0, 1 - 0.05 / high, 0), m), size = place === 1 ? 0.72 : place === 2 ? 0.52 : 0.34, n = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.75, size), digit);
    n.position.set(0, 0.5 - 0.04 / high, deep / 2 + 0.06); n.scale.y = 1 / high;
    inkLine(box, this.line); box.add(rim); if (high === STEPS[place]) box.add(n); return box;
  }
  private drop(id: string): void {
    const f = this.figures.get(id)!;
    f.root.removeFromParent(); f.body.dispose(); f.line.dispose(); f.step?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.figures.delete(id);
  }
}

/** A darker and stronger tone of somebody's colour, turned a little, so that they stand out in front of it: the middle and the edges. */
export function behind(color: string): [string, string] {
  const o = { h: 0, s: 0, l: 0 }; new THREE.Color(color).getHSL(o, THREE.SRGBColorSpace);
  if (o.s < 0.16) { o.h = 0.64; o.s = 0.55; }
  // Dark orange and yellow are only brown, so warm colours go towards red and purple.
  const warm = o.h < 0.2 || o.h > 0.95, h = Math.round(((o.h + (warm ? 0.945 : 0.07)) % 1) * 360), s = Math.round(Math.max(0.66, Math.min(0.86, o.s * 1.15)) * 100);
  return [`hsl(${h} ${s}% 44%)`, `hsl(${h + (warm ? 326 : 12)} ${s}% 23%)`];
}

/** The picture of a win, over the whole screen: rays from behind the winner, the stand, and paper that keeps falling. Texts go on top of it. */
export class Triumph {
  readonly root = el("div", { className: "gh-triumph" });
  readonly paper = new Confetti();
  readonly winner = new Winner();
  private readonly rays = el("div", { className: "gh-rays" });
  private x = -1; private y = -1;
  constructor() { this.root.append(this.rays, this.winner.canvas, this.paper.canvas); }
  /** Before anybody won: a dark room. */
  dark(): void { this.paper.clear(); this.root.classList.remove("in", "lit"); this.root.classList.add("dark"); this.winner.begin(); this.x = -1; }
  /** `more` for the end of a whole party. */
  begin(color: string, more = false, fresh = true): void {
    const [a, b] = behind(color);
    this.root.classList.remove("dark", "lit"); this.root.style.setProperty("--glow", a); this.root.style.setProperty("--deep", b); this.x = -1;
    if (fresh) this.winner.begin();
    this.root.classList.remove("in"); void this.root.offsetWidth; this.root.classList.add("in");
    this.paper.throw([color, "#ffffff", "#ffd34d", color, "#ff5a8a", "#4cc9f0"], software ? 40 : more ? 220 : 150, software ? 5 : more ? 34 : 20);
  }
  draw(first: Someone[], others: Someone[], color: string, shot: Shot, dt: number): void {
    this.paper.draw(dt); this.winner.draw(first, others, color, shot, dt);
    const { x, y } = this.winner.head;
    if (Math.abs(x - this.x) + Math.abs(y - this.y) > 1.5) { this.x = x; this.y = y; this.root.style.setProperty("--hx", `${x.toFixed(0)}px`); this.root.style.setProperty("--hy", `${y.toFixed(0)}px`); }
  }
}
