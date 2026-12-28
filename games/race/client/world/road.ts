import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { lineOf } from "../../line.ts";
import type { Drive } from "../../spec.ts";
import { KERB, heightAt, locate, nearest, type Ground, type Path, type Track } from "../../track.ts";

// The road itself as a few large meshes: tarmac, kerbs, what is next to it, and the walls.

export interface RoadLook { road: string; rubber: string; kerb: [string, string]; ground: Record<Exclude<Ground, "road" | "kerb" | "drop">, string>; wall: [string, string]; tall: number; side: string }
const GROUNDS = ["road", "kerb", "tarmac", "grass", "sand", "snow", "drop"] as const;
const other = { s: 0, lat: 0 };

/** Is there road of another path at this place? Then there is no wall. */
function crossed(t: Track, number: number, x: number, y: number, z: number): boolean {
  for (const [i, q] of t.paths.entries()) {
    if (i === number) continue;
    let best = 0, least = Infinity;
    for (let k = 0; k < q.n; k += 2) { const d = (q.x[k] - x) ** 2 + (q.y[k] - y) ** 2; if (d < least) { least = d; best = k; } }
    if (least > 400 || Math.abs(q.z[best] - z) > 4) continue;
    locate(q, x, y, best * q.step, other);
    const k = nearest(q, other.s), wide = q.half[k] + (i ? 0.4 : other.lat > 0 ? q.right[k] : q.left[k]);
    if (Math.abs(other.lat) < wide && (q.closed || (other.s > 0.5 && other.s < q.length - 0.5))) return true;
  }
  return false;
}

export function roadOf(t: Track, look: RoadLook, R: Drive): THREE.Group {
  const root = new THREE.Group(), at: number[] = [], rgb: number[] = [], index: number[] = [], wallAt: number[] = [], wallRgb: number[] = [], wallIndex: number[] = [], c = new THREE.Color(), line = lineOf(t, R);
  const put = (p: Path, i: number, lat: number, color: string, down = 0): number => { at.push(p.x[i] - Math.sin(p.a[i]) * lat, heightAt(p, i * p.step, lat) - down, p.y[i] + Math.cos(p.a[i]) * lat); c.set(color); rgb.push(c.r, c.g, c.b); return at.length / 3 - 1; };
  t.paths.forEach((p, number) => {
    const sink = number ? 0.04 : 0, count = p.closed ? p.n : p.n - 1;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % p.n;
      if (p.hole[i] || p.hole[j]) continue;
      const strip = (a: number, b: number, a2: number, b2: number, color: string, color2 = color) => { const q = [put(p, i, a, color, sink), put(p, i, b, color2, sink), put(p, j, a2, color, sink), put(p, j, b2, color2, sink)]; index.push(q[0], q[1], q[2], q[1], q[3], q[2]); };
      const h = p.half[i], h2 = p.half[j], dark = number ? 0 : line.lat[i], dark2 = number ? 0 : line.lat[j], own = p.ground === "road" ? look.road : look.ground[p.ground as "sand"] ?? look.road, soft = 2.6, edge = (v: number, half: number) => Math.max(-half, Math.min(half, v));
      if (number) strip(-h, h, -h2, h2, own);
      else {
        strip(-h, edge(dark - soft, h), -h2, edge(dark2 - soft, h2), own);
        strip(edge(dark - soft, h), edge(dark, h), edge(dark2 - soft, h2), edge(dark2, h2), own, look.rubber);
        strip(edge(dark, h), edge(dark + soft, h), edge(dark2, h2), edge(dark2 + soft, h2), look.rubber, own);
        strip(edge(dark + soft, h), h, edge(dark2 + soft, h2), h2, own);
      }
      // Dashes in the middle: they show how fast you go.
      if (i % 9 < 3 && !number) { const q = [put(p, i, -0.13, "#dfe5ff", -0.025), put(p, i, 0.13, "#dfe5ff", -0.025), put(p, j, -0.13, "#dfe5ff", -0.025), put(p, j, 0.13, "#dfe5ff", -0.025)]; index.push(q[0], q[1], q[2], q[1], q[3], q[2]); }
      const red = look.kerb[(i >> 1) & 1], bent = Math.abs(p.bend[i]) > 0.004;
      for (const side of [-1, 1] as const) {
        const wide = side > 0 ? p.right : p.left, g = GROUNDS[side > 0 ? p.rightGround[i] : p.leftGround[i]], open = (side > 0 ? p.rightOpen : p.leftOpen)[i], ground = look.ground[g as "sand"] ?? own, k = Math.min(KERB, wide[i]), k2 = Math.min(KERB, wide[j]);
        const pair = (a: number, b: number, a2: number, b2: number, color: string) => (side > 0 ? strip(a, b, a2, b2, color) : strip(-b, -a, -b2, -a2, color));
        pair(h, h + k, h2, h2 + k2, bent ? red : "#e9ecf4");
        if (wide[i] > k + 0.05 || wide[j] > k2 + 0.05) pair(h + k, h + wide[i], h2 + k2, h2 + wide[j], ground);
        // The side of the road, for where it is high up, and the wall on top of it.
        const e = side * (h + wide[i]), e2 = side * (h2 + wide[j]), x = p.x[i] - Math.sin(p.a[i]) * e, y = p.y[i] + Math.cos(p.a[i]) * e, gap = open || crossed(t, number, x, y, p.z[i]);
        const z = heightAt(p, i * p.step, e), z2 = heightAt(p, j * p.step, e2), x2 = p.x[j] - Math.sin(p.a[j]) * e2, y2 = p.y[j] + Math.cos(p.a[j]) * e2;
        const face = (from: number, to: number, from2: number, to2: number, color: string) => { const m = wallAt.length / 3; wallAt.push(x, from, y, x, to, y, x2, from2, y2, x2, to2, y2); c.set(color); for (let k3 = 0; k3 < 4; k3++) wallRgb.push(c.r, c.g, c.b); wallIndex.push(m, m + 1, m + 2, m + 2, m + 1, m + 3); };
                face(z - 1.4, z, z2 - 1.4, z2, look.side);
        if (!gap) { const tall = look.tall; face(z, z + tall * 0.75, z2, z2 + tall * 0.75, look.wall[(i >> 2) & 1]); face(z + tall * 0.75, z + tall, z2 + tall * 0.75, z2 + tall, "#f4f6ff"); }
      }
    }
  });
  const make = (a: number[], b: number[], i: number[], double: boolean) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(a, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(b, 3)); g.setIndex(i); g.computeVertexNormals(); const m = new THREE.Mesh(g, solid({ vertexColors: true, roughness: 0.82, side: double ? THREE.DoubleSide : THREE.FrontSide })); m.receiveShadow = true; m.castShadow = double; return m; };
  root.add(make(at, rgb, index, false), make(wallAt, wallRgb, wallIndex, true));
  return root;
}
