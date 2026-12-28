import * as THREE from "three";
import { G, mat, put } from "../shapes.ts";
import { bake } from "./snowtown.ts";

const lathe = (pts: [number, number][], sides = 22) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), sides);
const once = (m: THREE.Mesh) => { m.userData.once = true; return m; };
const pipe = (to: THREE.Object3D, m: THREE.Material, r: number, pts: [number, number, number][]) => once(put(to, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 14, r, 9), m));
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** Somebody's grandmother, who heard something. She looks along +z, stands on zero and is 2.9 metres tall, or that is how it feels. */
export class Granny {
  readonly obj = new THREE.Group();
  private head = new THREE.Group(); private eyes = new THREE.Group(); private lids: THREE.Mesh[] = []; private pin = new THREE.Group(); private left = new THREE.Group(); private torch = new THREE.Group(); private mouth: THREE.Mesh; private brows: THREE.Object3D[] = [];
  private glass = new THREE.MeshBasicMaterial({ color: "#fff2d0", transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }); private beam: THREE.Mesh; private ray: THREE.ShaderMaterial;
  private cross = 0; private yaw = 0; private blink = 2;
  constructor() {
    const robe = mat("#8f5fb0", { rough: 0.9 }), fluff = mat("#f6e4ff", { rough: 1 }), skin = mat("#f3c3a0", { rough: 0.7 }), pink = mat("#ec9a8c", { rough: 0.8 }), hair = mat("#eef0f6", { rough: 0.95 }), gold = mat("#f2c65a", { rough: 0.3, metal: 0.4 }), dark = mat("#2a1c30", { rough: 0.3 }), oak = mat("#b87a45"), curl = mat("#ff86b4", { rough: 0.5 });
    // A dressing gown with a fluffy edge, a belt with a bow, and slippers.
    const body = new THREE.Group();
    const gown = once(put(body, lathe([[0, 0.04], [0.68, 0.04], [0.72, 0.12], [0.63, 0.5], [0.52, 0.95], [0.46, 1.12], [0.5, 1.35], [0.44, 1.56], [0.24, 1.72], [0, 1.76]]), robe)); gown.scale.z = 0.84;
    for (const [y, r, t] of [[0.12, 0.68, 0.085], [1.68, 0.27, 0.11]]) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; put(body, G.ball, fluff, Math.cos(a) * r, y, Math.sin(a) * r * 0.86, t); }
    for (let i = 0; i < 9; i++) put(body, G.ball, fluff, Math.sin(i) * 0.012, 0.22 + i * 0.165, 0.555 - Math.min(i, 5) * 0.036 + Math.max(0, i - 5) * -0.012, 0.055);
    const belt = put(body, G.ring, mat("#e8b04a"), 0, 1.08, 0, [0.475, 0.6, 0.41]); belt.rotation.x = 0; for (const s of [-1, 1]) { put(body, G.ball, mat("#e8b04a"), s * 0.12, 1.08, 0.45, [0.12, 0.07, 0.05]).rotation.z = s * 0.4; put(body, G.box, mat("#e8b04a"), s * 0.06, 0.86, 0.47, [0.05, 0.36, 0.03]).rotation.z = s * 0.14; put(body, G.ball, curl, s * 0.24, 0.08, 0.55, [0.17, 0.11, 0.27]); put(body, G.ball, fluff, s * 0.24, 0.17, 0.7, 0.07); }
    this.obj.add(bake(body));

    // Her head: round cheeks, a big nose, white curls with rollers in them, and a bun.
    const h = new THREE.Group(); put(h, G.ball, skin, 0, 0.3, 0, [0.42, 0.4, 0.39]); put(h, G.ball, skin, 0, 0.08, 0.06, [0.3, 0.2, 0.28]); for (const s of [-1, 1]) { put(h, G.ball, pink, s * 0.24, 0.17, 0.27, [0.11, 0.09, 0.08]); put(h, G.ball, skin, s * 0.41, 0.27, 0, [0.07, 0.1, 0.06]); put(h, G.ball, gold, s * 0.43, 0.15, 0.02, 0.04); }
    put(h, G.ball, pink, 0, 0.2, 0.41, [0.09, 0.08, 0.09]);
    put(h, G.ball, hair, 0, 0.44, -0.12, [0.47, 0.42, 0.42]); for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI; put(h, G.ball, hair, Math.cos(a) * 0.38, 0.44 + Math.sin(a) * 0.23, 0.17 - Math.sin(a) * 0.02, 0.145); } for (const s of [-1, 1]) for (const [y, z] of [[0.3, -0.12], [0.12, -0.16]]) put(h, G.ball, hair, s * 0.4, y, z, 0.15);
    for (const [x, y, z, t] of [[-0.3, 0.68, 0.16, 0.5], [0, 0.8, 0.12, 0], [0.3, 0.68, 0.16, -0.5]]) { const c = put(h, G.tube, curl, x, y, z, [0.1, 0.3, 0.1]); c.rotation.z = Math.PI / 2 + t; for (const k of [-1, 1]) put(h, G.ball, hair, x + k * 0.15 * Math.cos(t), y + k * 0.15 * -Math.sin(-t), z, 0.055); }
    put(h, G.ball, hair, 0, 0.94, -0.16, [0.23, 0.2, 0.23]); put(h, G.ring, curl, 0, 0.83, -0.16, [0.15, 0.4, 0.15]);
    for (const s of [-1, 1]) { const r = once(put(h, new THREE.TorusGeometry(0.135, 0.02, 7, 26), gold, s * 0.16, 0.31, 0.415)); r.rotation.y = s * 0.16; pipe(h, gold, 0.014, [[s * 0.29, 0.33, 0.37], [s * 0.4, 0.34, 0.2], [s * 0.42, 0.33, 0.02]]); } pipe(h, gold, 0.016, [[-0.035, 0.33, 0.435], [0, 0.35, 0.445], [0.035, 0.33, 0.435]]);
    this.head.add(bake(h)); this.head.position.set(0, 1.76, 0.02);
    for (const s of [-1, 1]) {
      put(this.eyes, G.ball, mat("#ffffff", { rough: 0.2 }), s * 0.16, 0.31, 0.33, [0.088, 0.1, 0.06], false); put(this.eyes, G.ball, dark, s * 0.155, 0.305, 0.375, [0.042, 0.052, 0.03], false);
      const lid = put(this.head, G.half, skin, s * 0.16, 0.31, 0.335, [0.1, 0.11, 0.075], false); lid.rotation.x = -0.5; this.lids.push(lid);
      const lens = put(this.head, new THREE.CircleGeometry(0.125, 20), this.glass, s * 0.16, 0.31, 0.432, 1, false); lens.rotation.y = s * 0.16; lens.renderOrder = 4; lens.userData.free = () => lens.geometry.dispose(); lens.castShadow = lens.receiveShadow = false;
      const b = put(this.head, G.ball, hair, s * 0.17, 0.5, 0.36, [0.12, 0.032, 0.045], false); this.brows.push(b);
    }
    this.head.add(bake(this.eyes)); this.mouth = put(this.head, G.ball, mat("#7a2c34"), 0, 0.06, 0.32, [0.09, 0.02, 0.04], false);

    // One arm with a rolling pin, and one with a torch.
    const arm = (to: THREE.Group, s: number) => { pipe(to, robe, 0.13, [[0, 0, 0], [s * 0.16, -0.26, 0.02], [s * 0.06, -0.42, 0.3]]); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; put(to, G.ball, fluff, s * 0.055 + Math.cos(a) * 0.12, -0.42 + Math.sin(a) * 0.12, 0.33, 0.055); } put(to, G.ball, skin, s * 0.03, -0.42, 0.44, [0.11, 0.1, 0.12]); };
    const a = new THREE.Group(); arm(a, 1); const roll = new THREE.Group(); put(roll, G.tube, oak, 0, 0.36, 0, [0.095, 0.62, 0.095]); for (const y of [0, 0.72]) { put(roll, G.tube, mat("#e0a869"), 0, y, 0, [0.042, 0.16, 0.042]); put(roll, G.ball, mat("#e0a869"), 0, y ? 0.82 : -0.08, 0, 0.055); } roll.position.set(0.03, -0.44, 0.46); roll.rotation.x = 0.25; a.add(roll); this.pin.add(bake(a)); this.pin.position.set(0.44, 1.5, 0);
    const b = new THREE.Group(); arm(b, -1); this.left.add(bake(b)); this.left.position.set(-0.44, 1.5, 0);
    const t = new THREE.Group(); put(t, G.tube, mat("#3a4470", { rough: 0.4 }), 0, 0, 0.02, [0.055, 0.36, 0.055]).rotation.x = Math.PI / 2; put(t, G.tube, mat("#e8b04a", { rough: 0.3 }), 0, 0, 0.24, [0.1, 0.12, 0.1]).rotation.x = Math.PI / 2; put(t, G.tube, mat("#fff3c4", { glow: 3 }), 0, 0, 0.3, [0.082, 0.02, 0.082], false).rotation.x = Math.PI / 2; this.torch.add(bake(t)); this.torch.position.set(-0.03, -0.4, 0.5); this.left.add(this.torch);
    // The light that it throws through the dusty air.
    this.ray = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { power: { value: 0 } }, vertexShader: "varying vec2 v; varying float f; void main() { v = uv; vec4 p = modelViewMatrix * vec4(position, 1.); f = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }", fragmentShader: "varying vec2 v; varying float f; uniform float power; void main() { gl_FragColor = vec4(vec3(1., .86, .55) * power * pow(v.y, 1.3) * f * f * 1.1, 1.); }" });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 1.15, 4, 26, 1, true).translate(0, -2, 0).rotateX(-Math.PI / 2), this.ray); this.beam.renderOrder = 6; this.beam.frustumCulled = false; this.torch.add(this.beam); this.beam.position.z = 0.3; this.beam.userData.free = () => { this.beam.geometry.dispose(); this.ray.dispose(); this.glass.dispose(); };
    this.obj.add(this.head, this.pin, this.left);
  }
  /** She caught somebody: up goes the rolling pin. */
  angry(): void { this.cross = 1; }
  /**
   * `lookX`, `lookY` and `lookZ` are what she looks at, seen from herself. `torch` is 0..1, and `lean` how far she leans forward. With `flash` the light falls into her glasses.
   */
  update(time: number, dt: number, lookX: number, lookY: number, lookZ: number, torch: number, lean: number, flash: number): void {
    this.cross = Math.max(0, this.cross - dt * 0.75); const c = clamp(this.cross * 3), k = Math.min(1, dt * (c > 0 ? 20 : 9));
    const yaw = Math.atan2(lookX, lookZ), pitch = Math.atan2(1.9 - lookY, Math.hypot(lookX, lookZ)); this.yaw += (clamp(yaw, -1.2, 1.2) - this.yaw) * k;
    this.obj.rotation.x = lean * 0.3; this.head.rotation.set(clamp(pitch, -0.3, 0.7) - lean * 0.12 + Math.sin(time * 40) * 0.015 * c, this.yaw * 0.85, Math.sin(time * 1.9) * 0.05 * (1 - c), "YXZ");
    if ((this.blink -= dt) < -0.12) this.blink = 1.2 + Math.random() * 2.4; const shut = c > 0 ? -0.35 : this.blink < 0 ? 1.5 : 0.25; for (const l of this.lids) l.rotation.x += (-0.9 + shut - l.rotation.x) * Math.min(1, dt * 34);
    this.brows.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * (-0.12 + c * 0.6); b.position.y = 0.5 - c * 0.05; }); this.mouth.scale.set(0.08 + c * 0.05, 0.02 + c * 0.09, 0.04);
    this.eyes.position.x = clamp(yaw - this.yaw, -0.4, 0.4) * 0.05;
    this.glass.opacity = 0.08 + 0.75 * flash;
    this.pin.rotation.set(-0.15 - c * (1.9 + Math.sin(time * 26) * 0.16), 0, c * 0.25);
    this.left.rotation.set(-0.2 * (1 - torch) + torch * -0.45, torch * this.yaw * 0.5, -0.1); this.torch.visible = torch > 0.02; this.torch.rotation.set(torch * 1.15, 0, 0); this.ray.uniforms.power.value = torch;
  }
  /** Where the light of the torch comes from, in the world. */
  lamp(out: THREE.Vector3): THREE.Vector3 { return this.beam.getWorldPosition(out); }
}
