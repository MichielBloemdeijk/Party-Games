import * as THREE from "three";

// The shape of a car, made of a few blocks. It drives towards +x, and y is up. Rough: agent B makes the real ones.

/** Where the wheels are, how large, and how wide. */
export const WHEELS = [[1.35, 0.86, 0.4, 0.36], [1.35, -0.86, 0.4, 0.36], [-1.25, 0.88, 0.46, 0.5], [-1.25, -0.88, 0.46, 0.5]] as const;
const DARK = "#1b1f33", LIGHT = "#eef1fb";

class Blocks {
  at: number[] = []; rgb: number[] = []; private c = new THREE.Color();
  /** A block from x0 to x1, that may be narrower and lower at the front. */
  bar(x0: number, x1: number, y0: number, y1: number, w0: number, w1: number, color: string, y0b = y0, y1b = y1, z = 0): void {
    const p = [[x0, y0, -w0 / 2], [x0, y0, w0 / 2], [x0, y1, w0 / 2], [x0, y1, -w0 / 2], [x1, y0b, -w1 / 2], [x1, y0b, w1 / 2], [x1, y1b, w1 / 2], [x1, y1b, -w1 / 2]].map(([a, b, d]) => [a, b, d + z]);
    this.c.set(color);
    for (const f of [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]]) for (const i of [0, 1, 2, 0, 2, 3]) { this.at.push(...p[f[i]]); this.rgb.push(this.c.r, this.c.g, this.c.b); }
  }
  geometry(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.rgb, 3)); g.computeVertexNormals(); return g; }
}

export function carShape(color: string, cls: string): THREE.BufferGeometry {
  const b = new Blocks(), wide = cls === "badger" ? 1.15 : cls === "wasp" ? 0.88 : 1, second = `#${new THREE.Color(color).lerp(new THREE.Color("#10142c"), 0.45).getHexString()}`;
  b.bar(-1.6, 1.2, 0.14, 0.24, 1.5 * wide, 1.1, DARK);
  b.bar(0.5, 2.1, 0.24, 0.62, 0.74, 0.34, color, 0.24, 0.42);
  b.bar(-0.7, 0.5, 0.24, 0.66, 0.9, 0.74, color);
  b.bar(-1.75, -0.35, 0.24, 0.95, 0.5, 0.7, color, 0.24, 0.78);
  b.bar(-1.3, 0.35, 0.24, 0.56, 0.42, 0.5, second, 0.24, 0.5, 0.62 * wide); b.bar(-1.3, 0.35, 0.24, 0.56, 0.42, 0.5, second, 0.24, 0.5, -0.62 * wide);
  b.bar(1.9, 2.25, 0.16, 0.24, 1.9, 1.7, LIGHT); for (const z of [-0.95, 0.95]) b.bar(1.8, 2.28, 0.14, 0.44, 0.06, 0.06, color, 0.14, 0.34, z);
  for (const z of [-0.82, 0.82]) b.bar(-2.1, -1.65, 0.45, 1.16, 0.06, 0.06, color, 0.45, 1.05, z);
  b.bar(-2.05, -1.7, 0.98, 1.05, 1.6, 1.6, DARK);
  b.bar(-1.7, 1.7, 0.36, 0.42, 0.1, 0.1, DARK, 0.36, 0.42);
  for (const [x, z] of WHEELS) b.bar(x - 0.06, x + 0.06, 0.34, 0.42, Math.abs(z) , Math.abs(z), DARK, 0.34, 0.42, z / 2);
  return b.geometry();
}
/** The flap of the rear wing. It opens in a wing zone. */
export const flapShape = (color: string): THREE.BufferGeometry => { const b = new Blocks(); b.bar(-0.36, 0, 0, 0.05, 1.6, 1.6, color, 0, 0.05); return b.geometry(); };
export function wheelShape(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, 1, 16).rotateX(Math.PI / 2).toNonIndexed(), n = g.attributes.position.count, rgb = new Float32Array(n * 3), normal = g.attributes.normal, c = new THREE.Color(), at = g.attributes.position;
  for (let i = 0; i < n; i++) { const side = Math.abs(normal.getZ(i)) > 0.5, r = Math.hypot(at.getX(i), at.getY(i)); c.set(side ? (r < 0.5 ? "#dfe5fa" : Math.floor((Math.atan2(at.getY(i), at.getX(i)) + 9) * 1.27) % 2 ? "#9aa6cc" : "#3a4266") : "#14172a"); c.toArray(rgb, i * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(rgb, 3)); return g;
}
