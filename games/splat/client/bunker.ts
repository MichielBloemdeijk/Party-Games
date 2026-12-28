import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { colorOf } from "../../../core/client/character.ts";
import { play } from "../../../core/client/audio.ts";
import type { Bunker, PaintState } from "../schema.ts";
import { bunkerSolid, type BunkerSolid } from "../move.ts";
import { fuse } from "../../../core/client/fuse.ts";
import { bevel, puck } from "./bits.ts";
import { goo } from "./goo.ts";
import { playTune } from "./sounds.ts";

// A blow-up bunker as on a real paintball field: one skin with welded seams that pull it in, a print, a valve, and straps to the ground.
const AROUND = software ? 24 : 56, UP = software ? 12 : 34, W = 1024, H = 256, INK = "#1b2140";
const DROP = "M12 1c4 6 7.500 9.500 7.500 14a7.500 7.500 0 0 1-15 0C4.500 10.500 8 7 12 1z";
interface Shown { obj: THREE.Group; skin: THREE.Mesh; map: THREE.CanvasTexture; g: CanvasRenderingContext2D; mats: THREE.Material[]; age: number; shape: BunkerSolid; hp: number; hit: number; side: number; gone: number; color: string; around: number; tall: number; len: number }

/** How far the skin stands out at a height, 0..1: three chambers with a seam between them, wide at the ground and round on top. */
function bulge(h: number): number {
  const seam = (at: number) => Math.exp(-(((h - at) / 0.028) ** 2)) * 0.2 + Math.exp(-(((h - at) / 0.1) ** 2)) * 0.1;
  const top = h > 0.8 ? Math.sqrt(Math.max(0, 1 - ((h - 0.8) / 0.2) ** 2)) : 1, foot = h < 0.05 ? 0.86 + 0.14 * Math.sqrt(h / 0.05) : 1;
  return (1.04 - seam(0.34) - seam(0.67) + 0.1 * Math.exp(-((h / 0.14) ** 2))) * (0.3 + 0.7 * top) * foot;
}
function skinShape(tall: number, len: number): { geometry: THREE.BufferGeometry; around: number } {
  const thick = 0.26, r = thick, flat = Math.max(0.01, len / 2 - r), round = Math.PI * r, all = 2 * (flat * 2 + round), p: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= UP; j++) for (let i = 0; i <= AROUND; i++) {
    const h = j / UP, b = bulge(h); let s = (i / AROUND) * all, x: number, z: number, nx: number, nz: number;
    // Along one side, around the end, along the other side, and around again.
    if (s < flat * 2) { x = r; z = -flat + s; nx = 1; nz = 0; } else if ((s -= flat * 2) < round) { const a = s / r; nx = Math.cos(a); nz = Math.sin(a); x = nx * r; z = flat + nz * r; } else if ((s -= round) < flat * 2) { x = -r; z = flat - s; nx = -1; nz = 0; } else { const a = (s - flat * 2) / r; nx = -Math.cos(a); nz = -Math.sin(a); x = nx * r; z = -flat + nz * r; }
    // The skin is pulled in between the threads along it, and small creases run from every seam.
    const near = Math.min(Math.abs(h - 0.34), Math.abs(h - 0.67)), crease = Math.max(0, 1 - near / 0.12) * 0.012 * Math.sin((i / AROUND) * Math.PI * 2 * 15), d = (b - 1) * r + crease;
    p.push(x + nx * d, h * tall, z + nz * d * 0.8); uv.push(i / AROUND, h);
    if (i < AROUND && j < UP) { const k = j * (AROUND + 1) + i; index.push(k, k + AROUND + 1, k + 1, k + 1, k + AROUND + 1, k + AROUND + 2); }
  }
  // The lid.
  const k = p.length / 3, last = UP * (AROUND + 1); p.push(0, tall * 1.004, 0); uv.push(0.5, 0.995); for (let i = 0; i < AROUND; i++) index.push(last + i, k, last + i + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  // The first and the last row of points are the same place, so they get the same light.
  const n = g.getAttribute("normal"); for (let j = 0; j <= UP; j++) { const a = j * (AROUND + 1), b = a + AROUND, v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return { geometry: g, around: all };
}
/** What is printed on it (mirrored, because the skin runs from right to left when you stand in front of it): bands, stitches along the seams, a drop with a number on both sides, and dirt at the foot. */
function print(g: CanvasRenderingContext2D, color: string, nr: number, len: number, around: number): void {
  const C = new THREE.Color(color), css = (l: number, s = 0) => `#${C.clone().offsetHSL(0, s, l).getHexString()}`, y = (h: number) => H * (1 - h), m = W / around;
  g.fillStyle = css(-0.02); g.fillRect(0, 0, W, H); g.fillStyle = "#f4f1ea"; g.fillRect(0, y(0.67), W, y(0.34) - y(0.67)); g.fillStyle = css(-0.13); g.fillRect(0, y(0.34), W, y(0) - y(0.34)); g.fillStyle = css(0.05); g.fillRect(0, 0, W, y(0.8));
  for (const h of [0.34, 0.67]) { g.fillStyle = INK; g.fillRect(0, y(h) - 5, W, 10); g.fillStyle = "#ffffffb0"; for (let x = 0; x < W; x += 12) { g.fillRect(x, y(h) - 8, 7, 2); g.fillRect(x, y(h) + 6, 7, 2); } }
  const side = (len - 0.52) / around, mids = [side / 2, side / 2 + 0.5];
  for (const u of mids) {
    // Diagonal stripes left and right of the logo, only on the white band.
    g.save(); g.beginPath(); g.rect((u - side * 0.5) * W, y(0.67) + 12, side * W, y(0.34) - y(0.67) - 24); g.clip(); g.fillStyle = css(0); for (const d of [-1, 1]) for (let q = 0; q < 4; q++) { const x = u * W + d * (0.34 + q * 0.11) * m; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 0.05 * m, 0); g.lineTo(x + 0.05 * m - 40, H); g.lineTo(x - 40, H); g.fill(); } g.restore();
    const k = 0.4 / 24, sx = k * m, sy = (k * H) / 1.3; g.save(); g.translate(u * W, y(0.52)); g.scale(sx * 1.25, sy * 1.25); g.scale(-1, 1); g.translate(-12, -12); const p = new Path2D(DROP); g.lineJoin = "round"; g.lineWidth = 3.4; g.strokeStyle = INK; g.stroke(p); g.fillStyle = css(0); g.fill(p); g.fillStyle = "#fff"; g.font = "900 9px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 2.2; g.strokeText(String(nr), 12, 15); g.fillText(String(nr), 12, 15); g.restore();
  }
  const dirt = g.createLinearGradient(0, y(0.16), 0, H); dirt.addColorStop(0, "#5a463200"); dirt.addColorStop(1, "#5a4632a0"); g.fillStyle = dirt; g.fillRect(0, y(0.16), W, H);
}

/** Every bunker on the field, with the paint on it. */
export class Bunkers {
  private all = new Map<string, Shown>(); private leaving: Shown[] = []; private n = 0;
  private dark = solid({ color: INK, roughness: 0.6 }); private strap = solid({ color: "#f1e9d6", roughness: 0.9 }); private steel = solid({ color: "#c9d0de", roughness: 0.35, metalness: 0.5 });
  private scene: THREE.Object3D;
  /** Air that comes out: where, and which way. */
  puff: (x: number, y: number, z: number) => void = () => {};
  /** `quiet` is for the one that nobody sees. */
  private quiet: boolean;
  constructor(scene: THREE.Object3D, quiet = false) { this.scene = scene; this.quiet = quiet; }

  private make(b: Bunker, id: string, color: string): Shown {
    const { geometry, around } = skinShape(b.tall, b.len), c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d")!; print(g, color, (this.n++ % 9) + 1, b.len, around);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = 4;
    const mat = solid({ map, roughness: 0.34 }), skin = new THREE.Mesh(geometry, mat), obj = new THREE.Group(), e = b.len / 2; skin.castShadow = skin.receiveShadow = true; const loose = new THREE.Group();
    const add = (shape: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(shape, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); loose.add(o); };
    if (!software) {
      // The valve, low on one end, and a strap with a peg on both sides.
      add(puck(0.05, 0.05, 0.012, 14), this.dark, 0.1, b.tall * 0.17, e + 0.015, Math.PI / 2); add(puck(0.028, 0.06, 0.008, 10), this.steel, 0.1, b.tall * 0.17, e + 0.04, Math.PI / 2);
      for (const s of [-1, 1]) for (const z of [-0.3, 0.3]) { const x = s * 0.29, far = s * 0.52, h = b.tall * 0.335, dx = far - x, l = Math.hypot(dx, h); add(bevel(0.012, l, 0.045, 0.004), this.strap, (x + far) / 2, h / 2, z * b.len, 0, 0, Math.atan2(-dx, h)); add(puck(0.022, 0.12, 0.006, 8), this.steel, far, 0.04, z * b.len, 0, 0, s * 0.3); }
    }
    fuse(loose, () => false); obj.add(skin, loose); obj.position.set(b.x, b.z, b.y); obj.rotation.y = -b.a; this.scene.add(obj);
    return { obj, skin, map, g, mats: [mat], age: 0, shape: bunkerSolid(b, id), hp: b.hp, hit: 9, side: 1, gone: 0, color, around, tall: b.tall, len: b.len };
  }
  private free(v: Shown): void { this.scene.remove(v.obj); v.obj.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); v.map.dispose(); for (const m of v.mats) m.dispose(); }

  update(state: PaintState, dt: number, gone: (id: string) => void): void {
    for (const [id, v] of this.all) if (!state.barriers.has(id)) { this.all.delete(id); gone(id); this.leaving.push(v); playTune("hiss", 0.8); }
    for (const [id, b] of state.barriers as Iterable<[string, Bunker]>) {
      const color = colorOf(state.players.get(b.owner)); let v = this.all.get(id);
      if (!v) { this.all.set(id, (v = this.make(b, id, color))); if (!this.quiet) play("dash", 0.5); }
      v.age += dt; v.hit += dt;
      if (b.hp < v.hp) { v.hp = b.hp; v.hit = 0; v.side = -v.side; }
      // Air goes in with an overshoot, and it wobbles when something hits it.
      const t = v.age / 0.35, grow = t < 1 ? 1 - (1 - t) ** 3 * Math.cos(t * 7) + Math.sin(t * Math.PI) * 0.12 : 1 + Math.exp(-(v.age - 0.35) * 9) * Math.sin((v.age - 0.35) * 34) * 0.06, wob = Math.exp(-v.hit * 7) * Math.sin(v.hit * 42), tired = 1 - 0.13 * (1 - b.hp / b.maxHp), old = b.life < 1 ? 0.55 + 0.45 * Math.max(0, b.life) : 1, y = Math.max(0.04, grow * tired * old);
      v.obj.scale.set((1 + (1 - Math.min(1, y)) * 0.5) * (1 - wob * 0.1), y * (1 + wob * 0.05), 1 + (1 - Math.min(1, y)) * 0.06); v.skin.rotation.z = wob * 0.09 * v.side;
    }
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      // It goes soft: down in a second, flapping, with air that hisses out of the valve.
      const v = this.leaving[i]; v.gone += dt; const u = Math.min(1, v.gone / 0.95), y = Math.max(0.03, (1 - u) ** 1.4), flap = Math.sin(v.gone * 46) * (1 - u) * 0.07;
      v.obj.scale.set(1 + u * 0.55 + flap, y, 1 + u * 0.1); v.skin.rotation.z = flap * 1.6 + u * 0.1 * v.side; if (Math.random() < dt * 40) { const c = Math.cos(-v.obj.rotation.y), n = Math.sin(-v.obj.rotation.y), e = v.len / 2 + 0.1; this.puff(v.obj.position.x - n * e, v.obj.position.z + c * e, v.obj.position.y + 0.2 * y); }
      if (v.gone > 1.15) { this.free(v); this.leaving.splice(i, 1); }
    }
  }
  /** Paint on one of them: worked out where it is on the print. */
  paint(id: string, at: THREE.Vector3, size: number, color: string): void {
    const v = this.all.get(id); if (!v) return;
    const p = v.obj.worldToLocal(at.clone()), r = 0.26, flat = Math.max(0.01, v.len / 2 - r), round = Math.PI * r; let s: number;
    if (Math.abs(p.z) <= flat) s = p.x > 0 ? p.z + flat : flat * 2 + round + (flat - p.z); else { const a = Math.atan2(Math.abs(p.z) - flat, p.z > 0 ? p.x : -p.x); s = (p.z > 0 ? flat * 2 : flat * 4 + round) + a * r; }
    const w = (size / v.around) * W, h = (size / v.tall) * H, x = (s / v.around) * W, y = H * (1 - Math.min(0.97, Math.max(0.05, p.y / v.tall))), pic = goo(color, Math.floor(Math.random() * 4)), a = Math.random() * 6.3;
    for (const off of [-W, 0, W]) { if (x + off < -w || x + off > W + w) continue; v.g.save(); v.g.translate(x + off, y); v.g.scale(w / 256, h / 256); v.g.rotate(a); v.g.drawImage(pic, -128, -128); v.g.restore(); }
    v.map.needsUpdate = true;
  }
}
