import * as THREE from "three";
import { play } from "../../../core/client/audio.ts";
import { software, solid } from "../../../core/client/device.ts";
import { WORLD, WORLD_AT, noiseUniform, patch } from "../../../core/client/shade.ts";
import type { Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Bow, drawing } from "./bow.ts";
import { BOW, CLOSE, buildHand, buildMarker, kindOf, buildPod, close, closeBy, shapesOf, type Marker } from "./marker.ts";

/** How big the marker is in your own hands. */
const SCALE = 0.3;
const smooth = (t: number): number => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const step = (a: number, b: number, t: number) => smooth((t - a) / (b - a));
const BALLS = 26, GOLD = 2.39996;
/** Only guns have a hopper with balls in it. */
const loaded = (w: { look: string } | undefined): boolean => !w || w.look === "gun";
/** A value that hangs on a spring: it follows, and overshoots a little. */
class Spring {
  at = 0; private v = 0; private stiff: number; private slow: number;
  constructor(stiff: number, slow: number) { this.stiff = stiff; this.slow = slow; }
  push(v: number): void { this.v += v; }
  step(to: number, dt: number): number { for (let i = 0; i < 2; i++) { const h = dt / 2; this.v += ((to - this.at) * this.stiff - this.v * this.slow) * h; this.at += this.v * h; } return this.at; }
}

/** The marker and the two gloves that you see through your own eyes. */
export class Hands {
  readonly obj = new THREE.Group();
  private gun = new THREE.Group();
  private marker: Marker | null = null;
  private body = new THREE.Mesh(new THREE.BufferGeometry(), CLOSE);
  private spin = new THREE.Mesh(new THREE.BufferGeometry(), CLOSE);
  private right = new THREE.Mesh(new THREE.BufferGeometry(), CLOSE);
  private left = new THREE.Mesh(new THREE.BufferGeometry(), CLOSE);
  private pod = new THREE.Mesh(new THREE.BufferGeometry(), CLOSE);
  private balls: THREE.InstancedMesh; private paint = close(solid({ color: "#fff", roughness: 0.15 }));
  private lid: THREE.Mesh; private glass = close(new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.26, roughness: 0.05, metalness: 0.1, depthWrite: false }));
  private puff = new THREE.Group(); private puffPaint = close(patch(solid({ color: "#fff", roughness: 1, transparent: true, opacity: 0.85, depthWrite: false }), { key: "puff", uniforms: { noise: noiseUniform }, head: `uniform sampler2D noise; ${WORLD}`, vertex: WORLD_AT, light: "totalEmissiveRadiance += diffuseColor.rgb * .28;", last: "float soft_ = abs(dot(normalize(vNormal), normalize(vViewPosition))) + (texture2D(noise, vAt.xy * 1.9 + vAt.z).r - .5) * .7; gl_FragColor.a *= smoothstep(.3, .95, soft_);" })); private puffAge = 9;
  private key = ""; private kind = "";
  /** The left hand has the bow, and the right hand the string. */
  private bow = new Bow(CLOSE); private loose = 9; private wait = 1; private busy = 9; private nock = new THREE.Vector3();
  private kick = new Spring(420, 26); private roll = new Spring(260, 18); private dip = new Spring(190, 17); private swayX = new Spring(130, 15); private swayY = new Spring(130, 15); private tilt = new Spring(90, 14);
  private raise = 0; private bob = 0; private walk = 0; private yaw = 0; private pitch = 0; private turn = 0; private fast = 0; private wasAir = 0; private fall = 0; private was = 0; private poured = 0;
  private o = new THREE.Object3D();
  /** How low your head goes for a moment after a jump, and how far it swings while running. */
  head = { dip: 0, x: 0, y: 0, roll: 0 };

  constructor() {
    this.balls = new THREE.InstancedMesh(shapesOf.ball, this.paint, BALLS); this.lid = new THREE.Mesh(shapesOf.half, this.glass); this.lid.renderOrder = 7;
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(shapesOf.ball, this.puffPaint), a = i * GOLD; b.renderOrder = 8; b.userData.way = new THREE.Vector3(Math.cos(a) * 0.3, Math.sin(a) * 0.3 + 0.12, 0.25 + i * 0.42); this.puff.add(b); }
    this.gun.add(this.body, this.spin, this.right, this.left, this.pod, this.balls, this.lid, this.puff, this.bow.obj); this.obj.add(this.gun);
    for (const o of [this.body, this.spin, this.right, this.left, this.pod, this.balls, this.lid, ...this.puff.children, ...this.bow.meshes] as THREE.Mesh[]) { o.frustumCulled = false; o.receiveShadow = !software; }
  }
  /** Makes the picture of the hands as wide as it should be on this screen. */
  /** Upright there is less room at the side, so the marker comes to the middle. */
  private slim = 1; private lift = 0;
  view(aspect: number, near: number, far: number): void { this.slim = Math.max(0.42, Math.min(1, aspect / 1.4)); this.lift = aspect < 0.8 ? 0.05 : 0; const f = Math.tan(((aspect < 1 ? 64 : 52) * Math.PI) / 360) * 0.02, c = closeBy.value; c.makePerspective(-f * aspect, f * aspect, f, -f, 0.02, Math.max(near, Math.min(20, far))); }

  private dress(self: Player, content: Content, color: string): void {
    const w = content.weapons[self.a.weapon], key = `${w?.look}${w?.name}${kindOf(w)}${w?.color}${color}${self.gold}`;
    if (key === this.key) return;
    if (this.key) { this.raise = 0; }
    this.key = key; this.kind = w && w.look !== "gun" ? w.look : kindOf(w); this.lid.visible = this.balls.visible = loaded(w);
    for (const o of [this.body, this.spin, this.right, this.left, this.pod]) o.geometry.dispose();
    const m = (this.marker = buildMarker(w, color, self.gold)), suit = `#${new THREE.Color(color).lerp(new THREE.Color("#1f2540"), 0.12).getHexString()}`;
    this.body.geometry = m.geometry; this.spin.visible = !!m.spin; if (m.spin) this.spin.geometry = m.spin; this.spin.position.set(0, 0.13, 0);
    const bow = this.kind === "bow"; this.bow.obj.visible = bow; this.body.visible = !bow; this.right.rotation.set(0.22, 0, 0); this.right.position.set(0, -0.08, -0.02);
    if (bow) { this.bow.dress(w!, color); this.loose = this.busy = 9; this.right.geometry = buildHand(-1, color, suit, [-0.5, -0.4, -0.9]); this.left.geometry = buildHand(1, color, suit, [0.95, -1.3, -1.7]); }
    else { this.right.geometry = buildHand(1, color, suit, [0.2, -0.36, -0.72]); this.left.geometry = buildHand(-1, color, suit, [0.78, -0.98, -1.2]); }
    this.pod.geometry = buildPod(color);
    this.paint.color.set(color); this.puffPaint.color.set(color).lerp(new THREE.Color("#fff"), 0.25);
    this.lid.position.copy(m.hopper); this.lid.scale.set(m.round, m.round * 0.85, m.round * 1.32);
    // The balls lie in the hopper from below to above.
    for (let i = 0; i < BALLS; i++) { const k = i / BALLS, r = Math.sqrt((i % 9) / 9) * 0.74, a = i * GOLD; this.o.position.set(m.hopper.x + Math.cos(a) * r * m.round, m.hopper.y + (k * 0.62 - 0.05) * m.round, m.hopper.z + Math.sin(a) * r * m.round * 1.25); this.o.scale.setScalar(m.round * 0.2); this.o.updateMatrix(); this.balls.setMatrixAt(i, this.o.matrix); }
    this.balls.instanceMatrix.needsUpdate = true; this.puff.position.copy(m.tip);
  }
  /** Swinging a brush, or throwing a can: from 0 to 1. */
  private swing = 1;
  shoot(heavy: number, wait = 1, own = true): void {
    // Something else than the bow leaves the right hand: the bow stays where it is, without an arrow for a moment.
    if (this.kind === "bow" && !own) { this.busy = 0; this.dip.push(-0.8); this.roll.push(-2); return; }
    if (this.kind === "bow") { this.loose = 0; this.wait = wait; this.kick.push(-1.1); this.roll.push(1.2); return; }
    if (this.kind === "brush" || this.kind === "roller" || this.kind === "can") { this.swing = 0; this.dip.push(-0.6); return; }
    this.kick.push(2.1 + heavy * 2.4); this.roll.push((Math.random() - 0.5) * (1.6 + heavy)); this.puffAge = 0; this.fast = 1;
    for (const b of this.puff.children) (b.userData.way as THREE.Vector3).applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.random() * 2); }
  toss(): void { this.dip.push(-1.6); this.roll.push(-3); }
  hurt(): void { this.dip.push(-0.8); this.roll.push((Math.random() - 0.5) * 5); }

  /** `aim` goes from 0, at the hip, to 1, along the sights. */
  update(self: Player, content: Content, color: string, look: { yaw: number; pitch: number }, aim: number, dt: number): void {
    this.dress(self, content, color);
    const m = this.marker!, w = content.weapons[self.a.weapon], S = content.view.main, grounded = self.air < 0.08, speed = Math.hypot(self.mx + self.vx, self.my + self.vy), run = Math.min(1, speed / 6.5), z = smooth(aim), near = 1 - z * 0.9;
    // Walking: a figure of eight. Less in the air, while aiming, and for people who do not like it.
    this.walk += (((grounded ? run : 0) - this.walk)) * Math.min(1, dt * 9); this.bob += dt * (4.6 + speed * 0.62) * (grounded ? 1 : 0.2);
    const sx = Math.sin(this.bob) * this.walk, sy = Math.abs(Math.cos(this.bob)) * this.walk;
    // Falling, and coming down with your full weight.
    if (!grounded) { this.wasAir = self.air; this.fall = Math.max(this.fall, -self.vz); } else if (this.wasAir) { const k = Math.min(1, this.fall / 12); if (this.fall > 2) { this.dip.push(-(0.7 + k * 2.4)); } this.wasAir = 0; this.fall = 0; }
    const dy = Math.atan2(Math.sin(look.yaw - this.yaw), Math.cos(look.yaw - this.yaw)), dp = look.pitch - this.pitch; this.yaw = look.yaw; this.pitch = look.pitch;
    const x = this.swayX.step(THREE.MathUtils.clamp((-dy / Math.max(dt, 0.004)) * 0.012, -0.07, 0.07), dt), y = this.swayY.step(THREE.MathUtils.clamp((-dp / Math.max(dt, 0.004)) * 0.012, -0.06, 0.06), dt), dip = this.dip.step(0, dt), kick = this.kick.step(0, dt), roll = this.roll.step(0, dt);
    // Sliding and dashing lean the marker over, and so does walking sideways.
    const side = (-Math.sin(look.yaw) * self.mx + Math.cos(look.yaw) * self.my) / 7, lean = this.tilt.step(self.slide > 0 ? 0.55 : self.dashT > 0 ? -0.3 : side * 0.12, dt);
    this.raise = Math.min(1, this.raise + dt * 3.4); const up = 1 - smooth(this.raise), breath = Math.sin(performance.now() / 900) * 0.0035;

    // ---- filling it up again: tilt it, take a tube, pour, and slap the lid shut.
    const long = Math.max(0.2, (w?.reload ?? 1) * content.world.main.cooldownScale * (self.boost ? content.streaks.main.dropReload : 1)), t = self.a.reload > 0 ? 1 - Math.min(1, self.a.reload / long) : 1, busy = t < 1 ? step(0, 0.14, t) * (1 - step(0.86, 1, t)) : 0, away = t < 1 ? step(0.02, 0.18, t) * (1 - step(0.84, 0.98, t)) : 0, over = step(0.2, 0.4, t) * (1 - step(0.7, 0.86, t)), pour = step(0.38, 0.48, t) * (1 - step(0.68, 0.76, t));
    if (t < 1 && this.was >= 1) { this.poured = 0; play("chip", 0.5); } if (t < 1 && t > 0.44 && !this.poured) { this.poured = 1; play("wall", 0.35); } if (t >= 1 && this.was < 1 && this.was > 0.8) { this.dip.push(-0.5); this.kick.push(0.8); play("chip", 0.7); } this.was = t;

    const G = this.gun, mix = (hip: number, sight: number) => hip + (sight - hip) * z, tall = this.kind === "launcher" || this.kind === "minigun" ? 0.02 : 0;
    const big = SCALE * (this.lift ? 0.56 : 0.6 + 0.4 * this.slim); G.scale.setScalar(big);
    G.position.set(mix(0.158 * this.slim, 0) + x * near + sx * 0.012 * near * S.bob + lean * 0.04 - busy * 0.03, mix(-0.135 - tall + this.lift, -m.sight * big) + y * near - sy * 0.014 * near * S.bob + breath * near + dip * 0.05 - up * 0.3 + busy * 0.035, mix(-0.36, -0.3) + kick * mix(0.052, 0.03) + up * 0.05);
    G.rotation.set(-kick * mix(0.13, 0.035) - y * 0.6 * near + dip * 0.12 + up * 0.9 - busy * 0.12, Math.PI + mix(0.075, 0) + x * 0.9 * near + busy * 0.28, roll * 0.05 + lean - busy * 0.42 + sx * 0.02 * near - Math.sin(z * Math.PI) * 0.12, "YXZ");

    if (this.kind === "bow") return this.archer(z, near, big, { x, y, dip, kick, roll, lean, up, sx, sy, breath, bob: S.bob }, dt);

    // A brush goes from right to left through the picture, and a new can comes up from below.
    if (this.swing < 1) {
      this.swing = Math.min(1, this.swing + dt * (this.kind === "can" ? 1.6 : 3.4)); const q = this.swing, go = step(0, 0.35, q) * (1 - step(0.45, 1, q));
      if (this.kind === "can") { const out = q < 0.25 ? q / 0.25 : 0, back = q < 0.25 ? 0 : 1 - step(0.4, 1, q); G.position.z -= out * 0.28; G.position.y += out * 0.09 - back * 0.4; G.rotation.x -= out * 0.8; }
      else { G.position.x -= go * 0.2; G.position.z -= go * 0.1; G.position.y += Math.sin(q * Math.PI) * 0.05; G.rotation.y += go * 1.15 - (1 - go) * Math.sin(Math.min(1, q * 6) * Math.PI) * 0.3; G.rotation.z += go * 0.7; }
    }

    const L = this.left, F = m.front, H = m.hopper; L.position.set(F.x, F.y, F.z); L.rotation.set(0.12, 0, 0);
    if (away) { L.position.lerp(this.o.position.set(H.x + 0.12 + (1 - over) * 0.25, over > 0 ? H.y + 0.24 * over - (1 - over) * 0.75 : -0.7, H.z + 0.05 - (1 - over) * 0.2), away); L.rotation.set(0.12 - over * 0.3, -over * 0.3, pour * 0.45 + over * 0.1); }
    this.pod.visible = away > 0 && over > 0.02; this.pod.position.copy(L.position).add(this.o.position.set(0, 0.12, 0).applyEuler(L.rotation)); this.pod.rotation.copy(L.rotation); this.pod.rotation.z += pour * 2;
    const size = w?.magazine || 1, full = w?.magazine ? (t < 1 ? step(0.46, 0.72, t) : Math.min(1, self.a.ammo / size)) : 1; this.balls.count = Math.max(full > 0 ? 1 : 0, Math.round(full * BALLS)); this.lid.rotation.set(0, 0, step(0.14, 0.24, t) * (1 - step(0.8, 0.88, t)) * (t < 1 ? 1.9 : 0));
    this.fast = self.a.cd > 0 && this.fast ? Math.max(0, this.fast - dt * 0.8) : Math.max(0, this.fast - dt * 1.4); this.turn += dt * this.fast * 26; this.spin.rotation.z = this.turn;

    this.puffAge += dt; const q = this.puffAge / 0.15; this.puff.visible = q < 1; if (q < 1) { const e = 1 - (1 - q) ** 2; for (const [i, b] of this.puff.children.entries()) { const d = b.userData.way as THREE.Vector3; b.position.set(d.x * e * 0.24, d.y * e * 0.24, d.z * e * 0.5); const k = (0.15 - i * 0.025) * (0.55 + e * 0.75) * (1 - q ** 3); b.scale.set(k, k * 0.9, k * 1.15); } }
    this.head.dip = dip * 0.11; this.head.x = sx * 0.016 * S.bob; this.head.y = (0.5 * this.walk - sy) * 0.028 * S.bob; this.head.roll = lean * -0.09 + sx * 0.0035 * S.bob;
  }
  /** The bow in front of you, a bit on its side so that you see past it, and the right hand that pulls. */
  private archer(z: number, near: number, big: number, m: Record<"x" | "y" | "dip" | "kick" | "roll" | "lean" | "up" | "sx" | "sy" | "breath" | "bob", number>, dt: number): void {
    this.loose += dt; this.busy += dt;
    const G = this.gun, mix = (hip: number, sight: number) => hip + (sight - hip) * z, d = drawing(this.loose, this.wait, mix(0.42, 1)), t = this.busy / 0.75, thrown = t < 1 ? step(0, 0.22, t) * (1 - step(0.55, 1, t)) : 0;
    G.position.set(mix(0.055 * this.slim, 0.03) + m.x * near + m.sx * 0.012 * near * m.bob + m.lean * 0.04, mix(-0.13, -0.085) + this.lift + m.y * near - m.sy * 0.014 * near * m.bob + m.breath * near + m.dip * 0.05 - m.up * 0.34, mix(-0.5, -0.48) + m.kick * 0.03 + m.up * 0.05);
    G.rotation.set(-m.kick * 0.05 - m.y * 0.6 * near + m.dip * 0.12 + m.up * 0.7 + mix(0.05, 0.02), Math.PI + mix(0.36, 0.2) + m.x * 0.9 * near, mix(0.3, 0.36) + m.roll * 0.05 + m.lean + m.sx * 0.02 * near, "YXZ");
    this.left.position.set(0, -0.05, BOW.grip); this.left.rotation.set(0.1, 0, 0);
    // The right hand: on the string, or down to the arrows and back.
    const pull = d.pull * (1 - thrown), hand = this.bow.nock(pull, this.nock), away = Math.max(d.away, thrown); hand.lerp(this.o.position.set(-0.5, -0.85, -0.3), away); if (t < 0.22) hand.z += Math.sin((t / 0.22) * Math.PI) * 0.7;
    this.bow.set(d.draw * (1 - thrown), d.arrow && !(t < 0.6) ? hand : null);
    this.right.position.set(hand.x, hand.y - 0.02, hand.z - 0.015); this.right.rotation.set(0.15 + away * 0.4, 0, away * 0.5);
    this.pod.visible = this.puff.visible = false;
    this.head.dip = m.dip * 0.11; this.head.x = m.sx * 0.016 * m.bob; this.head.y = (0.5 * this.walk - m.sy) * 0.028 * m.bob; this.head.roll = m.lean * -0.09 + m.sx * 0.0035 * m.bob;
  }
  get tip(): THREE.Vector3 { return this.marker!.tip; }
}
