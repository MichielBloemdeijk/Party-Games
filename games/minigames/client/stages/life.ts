import * as THREE from "three";
import { skinOf } from "../../../../core/client/character.ts";
import type { SkinDef } from "../../../../core/shared/common.ts";
import type { Player } from "../../schema.ts";
import type { Content } from "../../spec.ts";
import { drawn } from "../shapes.ts";
import type { Actor } from "../stage.ts";

// What makes characters more alive in the games that are about people: a face with a mouth for the big moments, and an outline of yourself when somebody stands in front of you.

/** The faces, in the order of the picture that they are cut from. */
export const FACES = ["shock", "laugh", "dizzy", "squeeze", "sad", "happy", "panic", "cool"] as const;
export type Mood = (typeof FACES)[number];
/** Where the glass of every shape of helmet is, and how wide. The same numbers as in core/client/models.ts. */
const GLASS: Record<SkinDef["shape"], [front: number, wide: number]> = { capsule: [0.24, 0.41], ball: [0.29, 0.492], cone: [0.22, 0.377], box: [0.2, 0.55] };

let sheet: THREE.Texture | null = null; const cut: THREE.BufferGeometry[] = []; let paper: THREE.MeshBasicMaterial | null = null;
/** All faces on one sheet: 4 wide and 2 high. */
function faces(): THREE.Texture {
  return (sheet ??= drawn(1024, (g, s) => {
    const w = s / 4; g.fillStyle = "#0b0e1a"; g.fillRect(0, 0, s, s); g.strokeStyle = g.fillStyle = "#eefbff"; g.lineCap = g.lineJoin = "round";
    const at = (i: number, draw: (x: number, y: number, u: number) => void) => { g.save(); g.lineWidth = w * 0.055; g.fillStyle = g.strokeStyle = "#eefbff"; draw(((i % 4) + 0.5) * w, (Math.floor(i / 4) + 0.5) * w, w); g.restore(); };
    const path = (...p: [number, number][]) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }, oval = (x: number, y: number, a: number, b: number, fill = true) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); if (fill) g.fill(); else g.stroke(); };
    const two = (draw: (x: number, k: number) => void) => (x: number, u: number) => { draw(x - 0.15 * u, -1); draw(x + 0.15 * u, 1); };
    at(0, (x, y, u) => { two((e) => { oval(e, y - 0.07 * u, 0.095 * u, 0.115 * u, false); oval(e, y - 0.07 * u, 0.028 * u, 0.034 * u); })(x, u); oval(x, y + 0.16 * u, 0.06 * u, 0.075 * u); });
    at(1, (x, y, u) => { two((e) => path([e - 0.09 * u, y - 0.03 * u], [e, y - 0.12 * u], [e + 0.09 * u, y - 0.03 * u]))(x, u); g.beginPath(); g.moveTo(x - 0.15 * u, y + 0.06 * u); g.lineTo(x + 0.15 * u, y + 0.06 * u); g.quadraticCurveTo(x + 0.13 * u, y + 0.25 * u, x, y + 0.25 * u); g.quadraticCurveTo(x - 0.13 * u, y + 0.25 * u, x - 0.15 * u, y + 0.06 * u); g.fill(); g.fillStyle = "#ff6f86"; oval(x, y + 0.215 * u, 0.07 * u, 0.035 * u); });
    at(2, (x, y, u) => { two((e) => { path([e - 0.07 * u, y - 0.13 * u], [e + 0.07 * u, y + 0.01 * u]); path([e + 0.07 * u, y - 0.13 * u], [e - 0.07 * u, y + 0.01 * u]); })(x, u); g.beginPath(); for (let i = 0; i <= 20; i++) g.lineTo(x + (i / 20 - 0.5) * 0.3 * u, y + 0.16 * u + Math.sin(i * 0.95) * 0.028 * u); g.stroke(); });
    at(3, (x, y, u) => { two((e, k) => path([e + k * 0.08 * u, y - 0.13 * u], [e - k * 0.06 * u, y - 0.055 * u], [e + k * 0.08 * u, y + 0.02 * u]))(x, u); g.beginPath(); g.roundRect(x - 0.12 * u, y + 0.1 * u, 0.24 * u, 0.1 * u, 0.03 * u); g.stroke(); path([x, y + 0.1 * u], [x, y + 0.2 * u]); });
    at(4, (x, y, u) => { two((e, k) => { path([e - k * 0.07 * u, y - 0.12 * u], [e + k * 0.07 * u, y - 0.065 * u]); oval(e, y - 0.015 * u, 0.045 * u, 0.055 * u); })(x, u); g.beginPath(); g.arc(x, y + 0.25 * u, 0.11 * u, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); g.fillStyle = "#6fd0ff"; oval(x + 0.2 * u, y + 0.1 * u, 0.028 * u, 0.045 * u); });
    at(5, (x, y, u) => { two((e) => { g.beginPath(); g.arc(e, y - 0.02 * u, 0.085 * u, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); })(x, u); g.beginPath(); g.arc(x, y + 0.03 * u, 0.15 * u, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); });
    at(6, (x, y, u) => { two((e, k) => { oval(e, y - 0.06 * u, 0.1 * u, 0.1 * u); g.fillStyle = "#0b0e1a"; oval(e + k * 0.02 * u, y - 0.06 * u, 0.028 * u, 0.028 * u); g.fillStyle = "#eefbff"; })(x, u); g.beginPath(); g.roundRect(x - 0.15 * u, y + 0.1 * u, 0.3 * u, 0.13 * u, 0.05 * u); g.fill(); g.strokeStyle = "#0b0e1a"; g.lineWidth = 0.02 * u; path([x - 0.15 * u, y + 0.165 * u], [x + 0.15 * u, y + 0.165 * u]); for (const k of [-0.07, 0, 0.07]) path([x + k * u, y + 0.1 * u], [x + k * u, y + 0.23 * u]); });
    at(7, (x, y, u) => { g.beginPath(); g.roundRect(x - 0.27 * u, y - 0.14 * u, 0.24 * u, 0.14 * u, 0.05 * u); g.roundRect(x + 0.03 * u, y - 0.14 * u, 0.24 * u, 0.14 * u, 0.05 * u); g.fillStyle = "#ffd34d"; g.fill(); g.strokeStyle = "#ffd34d"; path([x - 0.27 * u, y - 0.12 * u], [x + 0.27 * u, y - 0.12 * u]); g.strokeStyle = "#eefbff"; path([x - 0.08 * u, y + 0.15 * u], [x + 0.03 * u, y + 0.17 * u], [x + 0.13 * u, y + 0.1 * u]); });
  }));
}
/** The front of the glass, with one face on it. */
function plate(n: number): THREE.BufferGeometry {
  if (cut[n]) return cut[n];
  const g = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI, 0.12, Math.PI - 0.24), p = g.getAttribute("position"), uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++) uv.setXY(i, ((n % 4) + 0.5 + p.getX(i) * 0.47) / 4, 1 - (Math.floor(n / 4) + 0.5 - p.getY(i) * 0.4) / 4);
  return (cut[n] = g);
}
/** Gives somebody a face, or their own eyes back with null. Call it every frame, before or after the pose. */
export function wear(a: Actor, p: Player, content: Content, mood: Mood | null): void {
  let o = a.own.face as THREE.Mesh | undefined;
  if (!mood) { if (o) o.visible = false; return; }
  if (!o) {
    const head = a.hero.obj.getObjectByName("head"); if (!head) return;
    const [front, wide] = GLASS[skinOf(content, p).shape] ?? GLASS.capsule;
    paper ??= new THREE.MeshBasicMaterial({ map: faces(), toneMapped: false });
    o = a.own.face = new THREE.Mesh(plate(0), paper); o.position.set(0, 0.42, front); o.scale.set(wide * 1.04, 0.33, 0.352); o.frustumCulled = false; o.renderOrder = 2; head.add(o);
  }
  o.visible = true; o.geometry = plate(FACES.indexOf(mood));
}
/** The bone of somebody's head, to squash or to turn it after the animation: in `update` of a stage. */
export const headOf = (a: Actor): THREE.Object3D | undefined => (a.own.headBone ??= a.hero.obj.getObjectByName("head"));

/** Draws stripes in one colour wherever something stands in front of them. Call it once, for yourself. It returns what clears it away. */
export function outline(a: Actor, color: string): () => void {
  let suit: THREE.SkinnedMesh | null = null; a.hero.obj.traverse((o) => { if (o instanceof THREE.SkinnedMesh && o.visible) suit ??= o; });
  const from = suit as THREE.SkinnedMesh | null; if (!from) return () => {};
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.25), depthFunc: THREE.GreaterDepth, depthWrite: false }), o = new THREE.SkinnedMesh(from.geometry, m);
  // Stripes, so that you still see who is in front.
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", `if (mod(gl_FragCoord.x + gl_FragCoord.y, ${(7 * Math.min(2, devicePixelRatio)).toFixed(1)}) > ${(3.6 * Math.min(2, devicePixelRatio)).toFixed(1)}) discard;`); };
  o.bind(from.skeleton, from.bindMatrix); o.frustumCulled = false; o.renderOrder = 1; o.castShadow = false; a.hero.obj.traverse((q) => { if (q instanceof THREE.Mesh) q.renderOrder = 2; }); o.renderOrder = 1; from.parent!.add(o);
  return () => { o.removeFromParent(); m.dispose(); from.renderOrder = 0; };
}
