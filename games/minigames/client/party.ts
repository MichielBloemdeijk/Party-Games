import * as THREE from "three";
import type { Effects } from "../../../core/client/effects.ts";
import { surface, puck } from "../../../core/client/surface.ts";
import { software } from "../../../core/client/device.ts";
import type { PartyState, Player } from "../schema.ts";
import type { HeroPose } from "./hero.ts";
import type { Actor } from "./stage.ts";

/** Seconds until people take their place, how long that takes, and how far the camera turns up above the floor. */
const WAIT = 0.35, HOP = 0.4, LOW = 0.36;
/** Where number 1, 2, 3 and so on stand around the middle, and how high: [x, z, up]. */
const SPOTS: [number, number, number][] = [[0, 0.5, 0.72], [-1.75, 0, 0.42], [1.75, 0, 0.26], [-0.95, -1.7, 0.7], [0.95, -1.7, 0.7], [-2.85, -1.6, 0.6], [2.85, -1.6, 0.6], [0, -3.1, 1], [-1.9, -3.1, 1], [1.9, -3.1, 1], [-3.7, -3, 0.9], [3.7, -3, 0.9]];

/** What everybody does after a minigame: the winner jumps in front, the others clap around them, and paper comes from both sides. */
export class Party {
  /** Where it is, or null while there is none. */
  at: { x: number; y: number } | null = null;
  private t = 0; private bang = 0; private from = new Map<string, { x: number; y: number; z: number; out: boolean; n: number }>();
  private blocks: THREE.InstancedMesh; private beams: THREE.Mesh[] = [];
  private o = new THREE.Object3D(); private c = new THREE.Color();
  private beam: THREE.ShaderMaterial;

  constructor(scene: THREE.Object3D) {
    this.blocks = new THREE.InstancedMesh(puck(0.72, 1, 0.05, 28), surface("paint", { color: "#ffffff" }), SPOTS.length); this.blocks.castShadow = this.blocks.receiveShadow = true; this.blocks.visible = false; this.blocks.frustumCulled = false;
    this.beam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 u; uniform float k; void main() { float x = abs(u.x - .5) * 2.; gl_FragColor = vec4(vec3(1., .72, .38) * pow(max(1. - x, 0.), 1.6) * pow(max(1. - u.y, 0.), 1.3) * smoothstep(0., .06, u.y) * k, 1.); }" });
    // A flat fan of light: narrow at the lamp, wide where it ends.
    const fan = new THREE.BufferGeometry(); fan.setAttribute("position", new THREE.Float32BufferAttribute([-0.12, 0, 0, 0.12, 0, 0, -1.7, 9, 0, 1.7, 9, 0], 3)); fan.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); fan.setIndex([0, 1, 2, 1, 3, 2]);
    if (!software) for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(fan, this.beam); m.visible = false; m.frustumCulled = false; m.renderOrder = 4; this.beams.push(m); scene.add(m); }
    scene.add(this.blocks);
  }

  stop(): void { this.at = null; this.blocks.visible = false; for (const b of this.beams) b.visible = false; this.from.clear(); }

  /** Starts it, close to the winner but away from things that stand in the way. */
  start(state: PartyState, actors: Map<string, Actor>, things: Iterable<{ x: number; y: number }>): void {
    this.stop(); this.t = 0; this.bang = WAIT + HOP;
    const order = [...state.players].filter(([id, p]) => p.inGame && actors.has(id)).sort((a, b) => (a[1].place || 99) - (b[1].place || 99)), first = order[0] && actors.get(order[0][0]);
    if (!first || order.length < 2) return;
    order.slice(0, SPOTS.length).forEach(([id], n) => { const a = actors.get(id)!; this.from.set(id, { x: a.x, y: a.y, z: a.z, out: !a.alive, n }); });
    const solid = [...things]; let best = -1e9, bx = 0, by = 0;
    for (let ring = 0; ring < 4; ring++) for (let i = 0; i < (ring ? 10 : 1); i++) {
      const r = ring * 0.16 * state.r, a = i * 0.628 + ring, x = Math.cos(a) * r, y = Math.sin(a) * r;
      let free = 3.4; for (const t of solid) free = Math.min(free, Math.hypot(t.x - x, (t.y - y + 0.9) * 0.9));
      const score = free * 3 - Math.hypot(first.x - x, first.y - y) * 0.25; if (score > best) { best = score; bx = x; by = y; }
    }
    this.at = { x: bx, y: by };
  }

  /** The place of somebody in the party. False when they are not in it. */
  pose(a: Actor, p: Player, pose: HeroPose, size: number): boolean {
    const f = this.from.get(a.id), at = this.at;
    if (!at || !f) return false;
    const [sx, sz, up] = SPOTS[f.n], o = a.hero.obj, x = at.x + sx * size, z = at.y + sz * size, k = Math.max(0, Math.min(1, (this.t - WAIT - f.n * 0.035) / HOP)), e = k * k * (3 - 2 * k), t = Math.max(0, this.t - WAIT - HOP - f.n * 0.035);
    pose.aim = Math.PI / 2 + (f.n ? Math.atan2(sx, 6) + Math.sin(t * 2 + f.n) * 0.12 : Math.sin(t * 2.4) * 0.35); pose.speed = 0; pose.flash = 0; pose.lean = 0; a.hero.lift(0);
    if (f.out) { o.visible = k > 0; o.position.set(x, up * e, z); pose.size *= Math.max(0.01, k < 1 ? e * 1.12 : 1); if (k > 0 && k < 1) pose.body = "fall"; }
    else { o.visible = true; o.position.set(f.x + (x - f.x) * e, f.z + (up - f.z) * e + Math.sin(k * Math.PI) * 2.2, f.y + (z - f.y) * e); if (k > 0 && k < 1) pose.body = "fall"; }
    if (k >= 1) {
      // The winner jumps, the next two clap with small hops, and the rest waves along.
      const beat = f.n === 0 ? 0.62 : 0.5 + f.n * 0.03, h = f.n === 0 ? 0.75 : f.n < 3 ? 0.14 : 0.24, q = ((t / beat) % 1), first = p.place === 1;
      o.position.y = up + 4 * q * (1 - q) * (first ? 0.75 : h); pose.body = first ? "cheer" : "stand"; if (!first) pose.arms = "up";
      if (first && Math.floor(t / beat / 4) % 2 === 1) pose.spin = q * Math.PI * 2;
    }
    a.x = o.position.x; a.y = o.position.z; a.z = o.position.y;
    return true;
  }

  update(dt: number, fx: Effects, color: string, colors: (id: string) => string): void {
    const at = this.at; if (!at) return;
    this.t += dt;
    const k = Math.max(0, Math.min(1, (this.t - WAIT * 0.6) / 0.3)), b = this.blocks; b.visible = k > 0; let n = 0;
    for (const [id, f] of this.from) { const [x, z, up] = SPOTS[f.n], h = Math.max(0.01, up * k * (1 + 0.25 * Math.sin(k * Math.PI))); this.o.position.set(at.x + x, h / 2, at.y + z); this.o.scale.set(1, h, 1); this.o.updateMatrix(); b.setMatrixAt(n, this.o.matrix); b.setColorAt(n++, this.c.set(f.n === 0 ? "#ffc53d" : f.n === 1 ? "#dfe5f2" : f.n === 2 ? "#dd9560" : colors(id)).multiplyScalar(f.n > 2 ? 0.75 : 1)); }
    b.count = n; b.instanceMatrix.needsUpdate = true; if (b.instanceColor) b.instanceColor.needsUpdate = true;
    const lit = Math.max(0, Math.min(1, (this.t - WAIT) / 0.4)); this.beam.uniforms.k.value = lit * 0.45;
    this.beams.forEach((m, i) => { const s = i % 2 ? 1 : -1; m.visible = lit > 0; m.position.set(at.x + s * (3.4 + (i >> 1) * 0.9), 0.1, at.y - 1.4 - (i >> 1) * 2); m.rotation.z = s * (0.42 + Math.sin(this.t * 1.7 + i * 2) * 0.3); });
    if ((this.bang -= dt) < 0) {
      const big = this.t < WAIT + HOP + 0.4; this.bang = big ? 0.5 : 0.85;
      for (const s of [-1, 1]) { const x = at.x + s * 3.6, z = at.y + 0.9; fx.confetti(x, 0.5, z, big ? 40 : 18, { a: s < 0 ? -0.35 : Math.PI + 0.35, cone: 0.9, speed: 5.5, up: 11, colors: [color, "#ffd34d", "#ffffff", color, "#ff6b8a", "#4cc9f0"] }); fx.glow(x, 0.7, z, 1.5, "#ffc46a", 0.12, 1.4); fx.smoke(x, 0.6, z, 2, "#fff4e0", { a: s < 0 ? 0 : Math.PI, cone: 1, speed: 2, up: 3, size: 0.4, life: 0.5, alpha: 0.6 }); }
    }
  }

  /** 0 while the camera is still at the game, 1 when it looks at the party. */
  get near(): number { const k = Math.max(0, Math.min(1, (this.t - WAIT * 0.5) / 0.55)); return this.at ? k * k * (3 - 2 * k) : 0; }
  /** Where the camera stands then. It moves a little all the time. */
  shot(aspect: number, half: number): { from: [number, number, number]; to: [number, number, number] } {
    const at = this.at!, d = Math.max(7.6, 5.4 / (2 * half * Math.min(aspect, 1.6))) * (1 + Math.max(0, 1.2 - this.t) * 0.12), s = Math.sin(this.t * 0.35) * 0.16, y = aspect < 1 ? 0.4 : 1.75;
    return { from: [at.x + Math.sin(s) * d * Math.cos(LOW), y + Math.sin(LOW) * d, at.y + Math.cos(s) * d * Math.cos(LOW)], to: [at.x, y, at.y] };
  }
}
