import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { World as Kind } from "../../../core/client/planet.ts";
import { lamps, steel } from "./hulls.ts";
import { PLOT, landmark, type Landmark } from "./landmark.ts";
import type { World } from "./worlds.ts";

/** What stands on a planet when you come close: houses of whoever lives there, trees, crystals and rocks. One shape per planet, made when it is needed. */
const Y = new THREE.Vector3(0, 1, 0);
export interface Town { obj: THREE.Group; /** The mine, fort, shipyard or monument, on the side that you look at first. */ big: Landmark | null; free: () => void }
export function makeTown(w: World, kind: Kind, seed: number, owner: string, building: string, level: number, eye: THREE.Vector3): Town {
  let s = seed * 7919 + 101;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646, solid: THREE.BufferGeometry[] = [], light: THREE.BufferGeometry[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), c = new THREE.Color(), d = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const put = (g: THREE.BufferGeometry, color: string, at: THREE.Vector3, floor: number, face: number, glow = false) => {
    const n = g.index ? g.toNonIndexed() : g, a = new Float32Array(n.attributes.position.count * 3);
    c.set(color); if (glow) c.multiplyScalar(2);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    n.deleteAttribute("uv"); n.computeVertexNormals(); n.setAttribute("color", new THREE.BufferAttribute(a, 3));
    n.applyMatrix4(m.compose(at.clone().multiplyScalar(floor), q.setFromUnitVectors(Y, at).multiply(turn.setFromAxisAngle(Y, face)), one));
    (glow ? light : solid).push(n);
  };
  const spot = (low: number, high: number): THREE.Vector3 => { const y = low + (high - low) * rnd(), a = rnd() * 6.283, r = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); };
  const near = (p: THREE.Vector3, r: number) => d.set(p.x + (rnd() - 0.5) * r, p.y + (rnd() - 0.5) * r, p.z + (rnd() - 0.5) * r).normalize().clone();
  const box = (x: number, y: number, z: number, up = 0) => new THREE.BoxGeometry(x, y, z).translate(0, up + y / 2, 0);
  // The best place for the big building: flat enough, and close to where you look.
  let big: Landmark | null = null; const plot = new THREE.Vector3(0, -9, 0);
  if (building) {
    const right = new THREE.Vector3().crossVectors(Y, eye).normalize(), up = new THREE.Vector3().crossVectors(eye, right), at = new THREE.Vector3(), side = new THREE.Vector3(), gas = kind === "gas"; let best = Infinity, floor = 1.05;
    for (let i = 0; i < 110; i++) {
      const r = 0.12 + 0.75 * Math.sqrt(i / 110), a = i * 2.4; at.copy(eye).addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      let low = 9, high = 0; if (!gas) for (let k = 0; k < 7 && low > 0; k++) { side.copy(at); if (k) side.addScaledVector(right, Math.cos(k * 1.047) * PLOT).addScaledVector(up, Math.sin(k * 1.047) * PLOT).normalize(); const h = w.floor(side); if (h === null) { low = k ? Math.min(low, 0.97) : 0; continue; } low = Math.min(low, h); high = Math.max(high, h); }
      const bad = low === 0 ? 9 : gas ? r : (high - low) * 9 + r; if (bad < best) { best = bad; plot.copy(at); floor = gas ? 1.05 : low === 0 ? 1.01 : Math.max(high, 1); }
      if (gas) break;
    }
    big = landmark(building, Math.max(1, Math.min(3, level)), owner || "#c3cbdc"); big.obj.position.copy(plot).multiplyScalar(floor); big.obj.quaternion.setFromUnitVectors(Y, plot).multiply(turn.setFromAxisAngle(Y, seed * 1.3)); big.obj.scale.setScalar(PLOT);
  }
  const taken = (p: THREE.Vector3) => p.distanceTo(plot) < PLOT * 1.2;
  if (owner) {
    const pale = kind === "ice" ? "#ffffff" : "#f0f3fb";
    for (let k = 0, towns = 0; k < 90 && towns < 9; k++) {
      const mid = spot(-0.25, 0.9), gas = kind === "gas", high = gas ? 1.05 : w.floor(mid);
      if (high === null || taken(mid)) continue;
      towns++;
      if (gas) { put(new THREE.CylinderGeometry(0.075, 0.05, 0.018, 12), pale, mid, high, 0); put(new THREE.TorusGeometry(0.078, 0.007, 5, 20).rotateX(Math.PI / 2), owner, mid, high + 0.009, 0); }
      for (let i = 0; i < 13; i++) {
        const at = i ? near(mid, gas ? 0.085 : 0.19) : mid, floor = gas ? high + 0.008 : w.floor(at), face = Math.floor(rnd() * 4) * 0.4;
        if (floor === null || taken(at)) continue;
        const h = (i ? 0.016 + 0.03 * rnd() ** 2 : 0.075), r = i ? 0.009 + 0.007 * rnd() : 0.014, kindOf = i ? Math.floor(rnd() * 3) : 3;
        if (kindOf === 3) { put(new THREE.CylinderGeometry(r * 0.6, r, h, 8).translate(0, h / 2, 0), pale, at, floor - 0.004, face); put(new THREE.CylinderGeometry(r * 1.2, r * 1.2, 0.008, 10).translate(0, h * 0.72, 0), owner, at, floor, face); put(new THREE.SphereGeometry(r * 0.45, 6, 4).translate(0, h + 0.004, 0), "#ffe9b0", at, floor, face, true); }
        else if (kindOf === 2) { put(new THREE.SphereGeometry(r * 1.3, 10, 5, 0, 6.3, 0, 1.57), i % 2 ? owner : pale, at, floor - 0.002, face); put(box(r * 0.7, r * 0.4, r * 2.64, 0.001), "#ffdf9a", at, floor, face, true); }
        else { put(box(r * 1.5, h, r * 1.5, -0.004), pale, at, floor, face); put(box(r * 1.62, 0.005, r * 1.62, h - 0.004), owner, at, floor, face); put(box(r * 1.55, 0.0032, r * 1.2, h * 0.4), "#ffdf9a", at, floor, face, true); if (h > 0.028) put(box(r * 1.2, 0.0032, r * 1.55, h * 0.65), "#ffdf9a", at, floor, face, true); }
      }
    }
  }
  const wild = kind === "green" || kind === "ocean" ? 230 : kind === "gas" ? 0 : 60;
  for (let i = 0, wood = spot(-0.5, 0.95); i < wild; i++) {
    if (i % 9 === 0) wood = spot(-0.5, 0.95);
    const at = near(wood, 0.22), floor = w.floor(at), k = 0.6 + rnd() * 0.8;
    if (floor === null || taken(at)) continue;
    if (kind === "green" || kind === "ocean") { put(new THREE.ConeGeometry(0.0075 * k, 0.019 * k, 5).translate(0, 0.0095 * k, 0), ["#2c7a45", "#3a9450", "#236a4b"][i % 3], at, floor, 0); }
    else if (kind === "ice" || kind === "toxic") put(new THREE.ConeGeometry(0.009 * k, 0.05 * k, 5).translate(0, 0.014 * k, 0).rotateX((rnd() - 0.5) * 0.7), kind === "ice" ? "#b8ecff" : "#c98bff", at, floor, rnd() * 6, i % 4 === 0);
    else put(new THREE.DodecahedronGeometry(0.014 * k, 0).scale(1, kind === "rock" ? 0.8 : 1.7, 1), kind === "desert" ? "#b9693c" : kind === "lava" ? "#5b4448" : "#8b91a3", at, floor, rnd() * 6);
  }
  const obj = new THREE.Group();
  for (const [list, mat] of [[solid, steel], [light, lamps]] as const) if (list.length) obj.add(new THREE.Mesh(mergeGeometries(list)!, mat));
  for (const g of [...solid, ...light]) g.dispose();
  const own = [...obj.children]; if (big) obj.add(big.obj);
  return { obj, big, free: () => { for (const o of own) (o as THREE.Mesh).geometry.dispose(); big?.free(); } };
}
