import * as THREE from "three";
import type { SkinDef } from "../shared/common.ts";

/** The lights inside a helmet. A character can keep its own eyes even when it laughs. */
export type Expression = "calm" | "joy" | "surprise" | "victory" | "sad" | "wink" | "focus" | "blink";
type Look = SkinDef["face"];
const N = 20;
const frames = new Map<string, Float32Array>();

/** Each eye and each lip is a strip, from left to right. Matching points let us go straight
 * from any expression to another, even in the middle of a blink. All four suits share them. */
function frame(look: Look, feeling: Expression): Float32Array {
  const key = look + feeling, old = frames.get(key); if (old) return old;
  const xy: number[] = [], bar = look === "visor", one = look === "cyclops" || bar, fierce = look === "angry";
  for (const side of one ? [0] : [-1, 1]) for (let i = 0; i <= N; i++) {
    const u = -Math.cos(i * Math.PI / N), edge = Math.abs(u), round = Math.sin(i * Math.PI / N), flat = Math.min(1, round * 2.4);
    let w = bar ? 0.21 : one ? 0.12 : fierce ? 0.097 : 0.059;
    let h = bar ? 0.038 * flat : (one ? 0.12 : fierce ? 0.064 : 0.104) * round;
    let y = 0.44 + (fierce ? side * u * 0.047 : 0);
    if (feeling === "joy" || (feeling === "wink" && side <= 0)) {
      w = bar ? 0.21 : one ? 0.143 : 0.093;
      y = 0.425 + (feeling === "wink" ? 0.062 * (1 - edge) - 0.016 * u : 0.083 * (1 - u * u));
      h = 0.027 * flat;
    } else if (feeling === "surprise") {
      w = bar ? 0.195 : one ? 0.14 : 0.095;
      y = 0.467; h = bar ? 0.076 * flat : 0.117 * round;
    } else if (feeling === "victory") {
      // Four-pointed glints. The visor keeps a bright stripe either side.
      w = bar ? 0.235 : one ? 0.146 : 0.116;
      y = 0.46; h = 0.132 * Math.max(1 - 2.75 * edge, 0.46 * (1 - edge), bar ? 0.19 * flat : 0);
    } else if (feeling === "sad") {
      w = bar ? 0.20 : one ? 0.14 : 0.088;
      y = 0.435 + (one ? 0.036 - 0.076 * u * u : -side * u * 0.055);
      h = 0.031 * flat;
    } else if (feeling === "focus" || feeling === "blink") {
      w = one ? w : 0.09;
      y = 0.435 + (feeling === "blink" ? 0 : one ? 0.065 * edge - 0.032 : side * u * 0.048);
      h = (feeling === "blink" ? 0.014 : 0.029) * flat;
    }
    const x = side * 0.148 + u * w;
    xy.push(x, y - h, x, y, x, y + h);
  }
  // Two lips make an O. They meet in a crescent for a laugh and vanish at rest.
  for (const side of [-1, 1]) for (let i = 0; i <= N; i++) {
    const u = -Math.cos(i * Math.PI / N), round = Math.sin(i * Math.PI / N), flat = Math.min(1, round * 2.5);
    let x = 0, y = 0.44, h = 0;
    if (feeling === "surprise") {
      const outer = 0.064 * round, inner = 0.031 * Math.sqrt(Math.max(0, 1 - (u * 2) ** 2));
      x = u * 0.059; y = 0.264 + side * (outer + inner) / 2; h = (outer - inner) / 2;
    } else if (feeling === "joy" || feeling === "wink" || feeling === "victory") {
      x = u * (feeling === "wink" ? 0.09 : 0.115);
      y = 0.264 + 0.049 * u * u + (feeling === "wink" ? 0.022 * u : 0);
      h = (feeling === "wink" ? 0.02 * flat : 0.044 * round) / 2; y += side * h;
    } else if (feeling === "sad") {
      x = u * 0.081; y = 0.29 - 0.039 * u * u; h = 0.01 * flat; y += side * h;
    }
    xy.push(x, y - h, x, y, x, y + h);
  }
  const points = new Float32Array(xy); frames.set(key, points); return points;
}

/** A small patch on the glass. Only the points that move have to go to the graphics card. */
export class Face {
  private static readonly faces = new WeakMap<THREE.BufferGeometry, Face>();
  static of(geometry: THREE.BufferGeometry): Face | undefined { return Face.faces.get(geometry); }
  geometry = new THREE.BufferGeometry();
  private readonly now: Float32Array;
  private readonly from: Float32Array;
  private to: Float32Array;
  private age = 1;
  private blink = 1.6 + Math.random() * 2.5;
  private start = 0;
  private matrix = new THREE.Matrix4();
  private readonly point = new THREE.Vector3();

  constructor(private readonly look: Look, private readonly radius: number, private readonly front: number) {
    this.to = frame(look, "calm"); this.now = this.to.slice(); this.from = this.to.slice();
    const count = this.now.length / 2, index: number[] = [];
    // The middle row follows the curve too, so no triangle cuts through the glass.
    for (let i = 0; i < count; i += 3) if (i / 3 % (N + 1) !== N) {
      for (let j = i; j < i + 2; j++) index.push(j, j + 3, j + 1, j + 1, j + 3, j + 4);
    }
    this.geometry.setIndex(index);
    this.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    for (let i = 0; i < count; i++) this.geometry.attributes.normal.setZ(i, 1);
    this.draw();
  }

  /** After joining meshes, write to the same part in the new mesh, in its space. */
  bind(geometry: THREE.BufferGeometry, start = 0, matrix?: THREE.Matrix4): void {
    Face.faces.delete(this.geometry); Face.faces.set(geometry, this);
    this.geometry = geometry; this.start = start; if (matrix) this.matrix.copy(matrix);
  }

  update(dt: number, feeling: Expression): void {
    if (dt <= 0) return;
    this.blink -= dt;
    if (this.blink < -0.115) this.blink = 2.2 + Math.random() * 3;
    if (this.blink < 0 && feeling === "calm") feeling = "blink";
    const target = frame(this.look, feeling);
    if (this.to !== target) { this.from.set(this.now); this.age = 0; this.to = target; }
    if (this.age >= 1) return;
    this.age = Math.min(1, this.age + dt / (feeling === "blink" ? 0.055 : feeling === "sad" ? 0.21 : 0.115));
    const k = this.age * this.age * (3 - 2 * this.age);
    for (let i = 0; i < this.now.length; i++) this.now[i] = this.from[i] * (1 - k) + this.to[i] * k;
    this.draw();
  }

  private draw(): void {
    const p = this.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < this.now.length; i += 2) {
      const x = this.now[i], y = this.now[i + 1];
      const z = this.front + 0.32 * Math.sqrt(Math.max(0, 1 - (x / this.radius) ** 2 - ((y - 0.42) / 0.31) ** 2));
      const v = this.point.set(x, y, z + 0.012).applyMatrix4(this.matrix);
      p.setXYZ(this.start + i / 2, v.x, v.y, v.z);
    }
    p.clearUpdateRanges(); p.addUpdateRange(this.start * 3, this.now.length / 2 * 3); p.needsUpdate = true;
  }
}
