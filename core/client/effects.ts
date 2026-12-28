import * as THREE from "three";
import { software } from "./device.ts";
import { clock, noiseUniform } from "./shade.ts";

const MAX = 900, SOFT = software ? 160 : 760, FLAKES = software ? 90 : 420, BALLS = 20;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; gravity: number; r: number; g: number; b: number; turn: number; floor: number }
/** What a soft particle looks like. They all go in one draw call. */
const SMOKE = 0, GLOW = 1, STAR = 2, SPARK = 3, RING = 4;
interface Puff { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; from: number; to: number; r: number; g: number; b: number; a: number; drag: number; gravity: number; seed: number; floor: number }
interface Flake { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; r: number; g: number; b: number; size: number; seed: number; floor: number }
type Way = { /** Aims the spray, together with `cone`. Leave it out for all directions. */ a?: number; cone?: number; speed?: number; up?: number; size?: number; life?: number; gravity?: number };

/**
 * Everything short: bits that fly, smoke, dust, sparks, confetti, flashes and rings, and how much the camera shakes.
 * All of it comes out of a few pools, so you can call these from anywhere. x and z are the floor, y is up.
 */
export class Effects {
  /** How much the camera shakes, 0..1. */
  trauma = 0;
  /** Multiplies how many particles there are. */
  amount = 1;
  /** Where things that fall come to rest. Very low when there is nothing below. */
  floor = -1e3;
  private bits: Bit[] = [];
  private mesh: THREE.InstancedMesh;
  private puffs: Puff[] = [];
  private soft: THREE.InstancedBufferGeometry; private softMesh: THREE.Mesh; private buf: THREE.InstancedInterleavedBuffer;
  private flakes: Flake[] = []; private flakeMesh: THREE.InstancedMesh;
  private balls: { x: number; y: number; z: number; r: number; t: number; time: number; c: THREE.Color }[] = []; private ballMesh: THREE.InstancedMesh; private ballAlpha: THREE.InstancedBufferAttribute;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  private c = new THREE.Color();
  private next = 0; private nextPuff = 0; private nextFlake = 0;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    // Bits are little stones with cut corners. The shader gives them a light and a dark side.
    const lit = (o: THREE.MeshBasicMaterialParameters = {}) => { const m = new THREE.MeshBasicMaterial(o); m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvN = normalize(mat3(instanceMatrix) * normal);");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vN;").replace("#include <opaque_fragment>", "outgoingLight *= .62 + .5 * clamp(dot(normalize(vN) * (gl_FrontFacing ? 1. : -1.), vec3(-.4, .8, .45)), -.4, 1.);\n#include <opaque_fragment>");
    }; return m; };
    this.mesh = new THREE.InstancedMesh(software ? new THREE.BoxGeometry(1, 1, 1) : new THREE.IcosahedronGeometry(0.68, 0), lit(), MAX);
    this.flakeMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.6), lit({ side: THREE.DoubleSide }), FLAKES);
    for (const m of [this.mesh, this.flakeMesh]) { m.frustumCulled = false; m.setColorAt(0, this.c.set("#fff")); m.count = 0; scene.add(m); }

    const g = this.soft = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    g.index = quad.index; g.setAttribute("position", quad.getAttribute("position")); g.instanceCount = 0;
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(SOFT * 16), 16); this.buf.setUsage(THREE.DynamicDrawUsage);
    (["at", "tint", "look", "axis"] as const).forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.softMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, defines: software ? { SOFT: 1 } : {}, uniforms: { noise: noiseUniform, time: clock },
      // One way to mix for smoke and for light: how much it hides of what is behind it is up to alpha.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 at, tint, look, axis; varying vec2 p; varying vec4 c, k;
        void main() { p = position.xy; c = tint; k = look; vec4 m; int kind = int(look.x + .5);
          if (kind == ${RING}) m = viewMatrix * vec4(at.x + p.x * at.w, at.y, at.z - p.y * at.w, 1.);
          else { m = viewMatrix * vec4(at.xyz, 1.);
            if (kind == ${SPARK}) { vec4 e = viewMatrix * vec4(at.xyz - axis.xyz, 1.); vec2 w = m.xy - e.xy; float l = length(w); vec2 d = l > .0001 ? w / l : vec2(1., 0.); m.xyz = mix(m.xyz, e.xyz, p.x * -.5 + .5); m.xy += (d * p.x + vec2(-d.y, d.x) * p.y) * at.w; }
            else { float s = sin(look.w), o = cos(look.w); m.xy += mat2(o, s, -s, o) * p * at.w; } }
          gl_Position = projectionMatrix * m;
          // Judged as if it is closer by, so that the floor never cuts it off in a straight line.
          if (kind != ${RING} && kind != ${SPARK}) { m.z = min(-.3, m.z + at.w * (kind == ${SMOKE} ? .7 : 1.1)); vec4 f = projectionMatrix * m; gl_Position.z = f.z / f.w * gl_Position.w; } }`,
      fragmentShader: `uniform sampler2D noise; uniform float time; varying vec2 p; varying vec4 c, k;
        void main() { int kind = int(k.x + .5); float r = length(p), a = 0.; vec3 l = c.rgb; float hide = 0.;
          if (kind == ${SMOKE}) {
            #ifdef SOFT
            a = smoothstep(1., .5, r);
            #else
            // A ball of wool: round light from above, and holes that grow until nothing is left.
            vec2 q = p * .16 + k.y; float n = texture2D(noise, q).r * .65 + texture2D(noise, q * 2.3 + .3).g * .35;
            float body = 1. - r * r + (n - .5) * 1.15; a = smoothstep(.08 + k.z * .45, .34 + k.z * .75, body); float h = sqrt(max(0., 1. - r * r)); l *= .7 + .42 * dot(vec3(p + (n - .5) * .8, h), vec3(-.35, .75, .55)) + .12 * n;
            #endif
            // Fire turns red and dark.
            l = mix(l, l * vec3(.62, .2, .12), smoothstep(.15, .8, k.z) * step(1.2, max(c.r, c.g)));
            a *= c.a; hide = a;
          } else if (kind == ${GLOW}) { a = pow(max(0., 1. - r), 2.2) * c.a; hide = 0.; }
          else if (kind == ${STAR}) { float t = atan(p.y, p.x), points = .34 + .66 * pow(abs(cos(t * 2.5)), 5.) * (.75 + .25 * cos(t * 5. + k.y * 9.)); float e = r / points; a = smoothstep(1., .8, e) * c.a; l = mix(l, vec3(1.) * max(l.r, max(l.g, l.b)), smoothstep(.75, .3, e)); hide = a; }
          else if (kind == ${SPARK}) { float e = abs(p.y); a = (smoothstep(1., .2, e)) * smoothstep(-1., .9, p.x) * smoothstep(1., .85, p.x) * c.a; l = mix(l, vec3(1.) * max(l.r, l.g), smoothstep(.45, 0., e) * .7); hide = 0.; }
          else { float w = mix(.34, .05, k.z), e = abs(r - (1. - w)) / w; a = smoothstep(1., 0., e) * step(r, 1.) * c.a; a *= r < 1. - w ? .55 + .45 * smoothstep(1., 0., e) : 1.; hide = a * .5; }
          gl_FragColor = vec4(l * a, hide);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.softMesh.frustumCulled = false; this.softMesh.renderOrder = 7; this.softMesh.visible = false; scene.add(this.softMesh);

    this.ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: "attribute float alpha; varying vec3 n, v, c; varying float a; void main() { vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(viewMatrix) * normal); v = normalize(-m.xyz); c = instanceColor; a = alpha; gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec3 n, v, c; varying float a; void main() { float e = 1. - abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(c * 1.35, a * (.1 + .9 * pow(e, 1.6)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }), BALLS);
    this.ballAlpha = new THREE.InstancedBufferAttribute(new Float32Array(BALLS), 1); this.ballMesh.geometry.setAttribute("alpha", this.ballAlpha);
    this.ballMesh.setColorAt(0, this.c); this.ballMesh.count = 0; this.ballMesh.frustumCulled = false; this.ballMesh.renderOrder = 6; scene.add(this.ballMesh);
  }

  /** Little stones. `a` aims the spray; leave it out for all directions. `glow` above 1 makes them give light, for fire. */
  burst(x: number, y: number, z: number, count: number, color: THREE.ColorRepresentation, o: Way & { glow?: number } = {}): void {
    const n = Math.round(count * this.amount);
    for (let i = 0; i < n; i++) {
      const a = o.a === undefined ? Math.random() * 6.283 : o.a + (Math.random() - 0.5) * (o.cone ?? 1);
      const s = (o.speed ?? 6) * (0.3 + Math.random() * 0.7), life = (o.life ?? 0.5) * (0.6 + Math.random() * 0.4), k = this.next++ % MAX, b = (this.bits[k] ??= {} as Bit), glow = o.glow ?? 1;
      this.c.set(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.15);
      b.x = x; b.y = y; b.z = z; b.vx = Math.cos(a) * s; b.vy = (o.up ?? 4) * Math.random(); b.vz = Math.sin(a) * s; b.life = b.max = life; b.size = (o.size ?? 0.16) * (0.5 + Math.random() * 0.8); b.gravity = o.gravity ?? 14;
      b.r = this.c.r * glow; b.g = this.c.g * glow; b.b = this.c.b * glow; b.turn = Math.random() * 9; b.floor = Math.min(this.floor, y);
    }
  }

  private puff(kind: number, x: number, y: number, z: number, life: number, from: number, to: number, color: THREE.ColorRepresentation, a: number, power = 1): Puff {
    const p = (this.puffs[this.nextPuff++ % SOFT] ??= {} as Puff), c = this.c.set(color);
    p.kind = kind; p.x = x; p.y = y; p.z = z; p.vx = p.vy = p.vz = 0; p.life = p.max = life; p.from = from; p.to = to; p.r = c.r * power; p.g = c.g * power; p.b = c.b * power; p.a = a; p.drag = 0; p.gravity = 0; p.seed = Math.random() * 6.283; p.floor = -1e3;
    return p;
  }
  private send(p: Puff, o: Way, speed: number, up: number): Puff {
    const a = o.a === undefined ? Math.random() * 6.283 : o.a + (Math.random() - 0.5) * (o.cone ?? 1), s = (o.speed ?? speed) * (0.35 + Math.random() * 0.65);
    p.vx = Math.cos(a) * s; p.vz = Math.sin(a) * s; p.vy = (o.up ?? up) * (0.4 + Math.random() * 0.6); p.gravity = o.gravity ?? 0;
    return p;
  }
  /** Soft clouds that grow and fall apart. `gravity` below 0 makes them rise. */
  smoke(x: number, y: number, z: number, count: number, color: THREE.ColorRepresentation = "#d9d6e2", o: Way & { alpha?: number; glow?: number } = {}): void {
    for (let i = 0; i < count * Math.min(1, this.amount); i++) {
      const s = (o.size ?? 0.6) * (0.65 + Math.random() * 0.7), life = (o.life ?? 0.9) * (0.7 + Math.random() * 0.5);
      this.send(this.puff(SMOKE, x + (Math.random() - 0.5) * s * 0.5, y, z + (Math.random() - 0.5) * s * 0.5, life, s * 0.45, s * 1.25, color, o.alpha ?? 0.85, o.glow ?? 1), o, 1.5, 0.9).drag = 2.6;
    }
  }
  /** A little dust from the floor, for feet that run, stop, land or dash. */
  dust(x: number, z: number, count = 2, o: Way & { color?: THREE.ColorRepresentation; y?: number; alpha?: number } = {}): void { this.smoke(x, (o.y ?? 0) + 0.12, z, count, o.color ?? "#e6dcc8", { speed: 1.4, up: 0.7, size: 0.38, life: 0.55, alpha: 0.6, ...o }); }
  /** Thin bright lines that fly and fall. */
  sparks(x: number, y: number, z: number, count: number, color: THREE.ColorRepresentation = "#ffc861", o: Way & { glow?: number } = {}): void {
    for (let i = 0; i < count * this.amount; i++) { const p = this.send(this.puff(SPARK, x, y, z, (o.life ?? 0.45) * (0.5 + Math.random() * 0.7), (o.size ?? 0.05) * (0.7 + Math.random() * 0.6), 0.008, color, 1, o.glow ?? 2.6), { gravity: 12, ...o }, 7, 5); p.drag = 0.8; p.floor = this.floor; }
  }
  /** Light that is there for a moment. */
  glow(x: number, y: number, z: number, size: number, color: THREE.ColorRepresentation = "#ffd08a", time = 0.25, power = 1.6): void { this.puff(GLOW, x, y, z, time, size, size * 0.7, color, 1, power); }
  /** The star of a cartoon hit. */
  star(x: number, y: number, z: number, size = 1, color: THREE.ColorRepresentation = "#ffe27a", time = 0.2): void { this.puff(STAR, x, y, z, time, size * 0.55, size * 1.15, color, 1, 1.4); }
  /** A ring that runs over the floor. */
  ring(x: number, z: number, r: number, color: THREE.ColorRepresentation = "#ffffff", time = 0.4, y = 0.06, power = 1.2): void { this.puff(RING, x, y, z, time, r * 0.15, r, color, 0.9, power); }
  /** Paper that flutters down. */
  confetti(x: number, y: number, z: number, count: number, o: Way & { colors?: readonly string[] } = {}): void {
    const colors = o.colors ?? ["#ffd23e", "#ff6b6b", "#80ed99", "#5fb8ff", "#c77dff", "#ffffff"];
    for (let i = 0; i < count * this.amount; i++) {
      const a = o.a === undefined ? Math.random() * 6.283 : o.a + (Math.random() - 0.5) * (o.cone ?? 1), s = (o.speed ?? 4) * Math.sqrt(Math.random()), f = (this.flakes[this.nextFlake++ % FLAKES] ??= {} as Flake), c = this.c.set(colors[Math.floor(Math.random() * colors.length)]);
      f.x = x; f.y = y; f.z = z; f.vx = Math.cos(a) * s; f.vz = Math.sin(a) * s; f.vy = (o.up ?? 8) * (0.5 + Math.random() * 0.5); f.life = (o.life ?? 3) * (0.7 + Math.random() * 0.5); f.r = c.r * 1.15; f.g = c.g * 1.15; f.b = c.b * 1.15; f.size = (o.size ?? 0.2) * (0.7 + Math.random() * 0.6); f.seed = Math.random() * 99; f.floor = Math.min(this.floor, y);
    }
  }
  /** Everything of a bang at once: light, fire, smoke, sparks, a ring on the floor and a shaking camera. `r` is how far it reaches. */
  boom(x: number, y: number, z: number, r = 2.6, color: THREE.ColorRepresentation = "#ffab3d"): void {
    this.glow(x, y + 0.3, z, r * 2.6, color, 0.35, 2.4); this.star(x, y + 0.3, z, r * 1.25, "#fff3c4", 0.16);
    this.ring(x, z, r * 1.35, "#fff0d0", 0.42, Math.max(0.06, y - 0.7), 1.6);
    this.smoke(x, y, z, 12, "#5b5164", { speed: r * 1.8, up: r * 1.5, size: r * 0.55, life: 1.25, gravity: -0.8 });
    this.smoke(x, y, z, 12, color, { speed: r * 1.7, up: r * 1.5, size: r * 0.46, life: 0.5, glow: 2.2 }); this.smoke(x, y, z, 7, "#fff1b8", { speed: r, up: r, size: r * 0.36, life: 0.3, glow: 2.6 });
    this.sparks(x, y, z, 26, "#ffc861", { speed: r * 4.6, up: r * 3.6, life: 0.7, size: 0.06 });
    this.shake(Math.min(0.6, r * 0.14));
  }

  /** A bubble that grows and disappears: how far something reaches. */
  flash(x: number, z: number, r: number, color: THREE.ColorRepresentation, time = 0.28, height = 0.3): void {
    const b = this.balls.length < BALLS ? (this.balls[this.balls.length] = { c: new THREE.Color() } as typeof this.balls[number]) : this.balls.reduce((a, o) => (o.t / o.time > a.t / a.time ? o : a));
    b.x = x; b.y = height; b.z = z; b.r = r; b.t = 0; b.time = time; b.c.set(color);
  }

  shake(amount: number): void { this.trauma = Math.min(1, this.trauma + amount); }

  dispose(): void {
    for (const m of [this.mesh, this.flakeMesh, this.ballMesh, this.softMesh]) { this.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); }
  }

  update(dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const { m, q, e, p, s } = this;
    // Only the living ones are drawn, because on some devices invisible ones cost just as much.
    let live = 0;
    for (const b of this.bits) {
      if (!b || b.life <= 0 || (b.life -= dt) <= 0) continue;
      b.vy -= b.gravity * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y < b.floor + 0.05 && b.vy < 0) { b.y = b.floor + 0.05; b.vy *= -0.4; b.vx *= 0.6; b.vz *= 0.6; }
      const k = Math.min(1, (b.life / b.max) * 1.8) * b.size, w = b.turn + b.life * 7;
      this.mesh.setMatrixAt(live, m.compose(p.set(b.x, b.y, b.z), q.setFromEuler(e.set(w, w * 0.7, 0)), s.set(k, k, k)));
      this.mesh.instanceColor!.setXYZ(live++, b.r, b.g, b.b);
    }
    this.show(this.mesh, live);

    const d = this.buf.array as Float32Array; let n = 0;
    for (const b of this.puffs) {
      if (b.life <= 0 || (b.life -= dt) <= 0) continue;
      const slow = Math.exp(-b.drag * dt), u = 1 - b.life / b.max, o = n++ * 16;
      b.vx *= slow; b.vz *= slow; b.vy = b.vy * slow - b.gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y < b.floor + 0.03 && b.vy < 0) { b.y = b.floor + 0.03; b.vy *= -0.45; }
      const grow = 1 - (1 - u) ** 3;
      d[o] = b.x; d[o + 1] = b.y; d[o + 2] = b.z; d[o + 3] = b.from + (b.to - b.from) * grow;
      d[o + 4] = b.r; d[o + 5] = b.g; d[o + 6] = b.b; d[o + 7] = b.a * (b.kind === SMOKE ? Math.min(1, u * 12 + 0.3) * (1 - u ** 3) : b.kind === STAR ? Math.min(1, (1 - u) * 3) : b.kind === SPARK ? Math.min(1, (1 - u) * 2) : (1 - u) ** 1.4);
      d[o + 8] = b.kind; d[o + 9] = b.seed; d[o + 10] = u; d[o + 11] = b.seed + u * 0.7;
      d[o + 12] = b.vx * 0.045; d[o + 13] = b.vy * 0.045; d[o + 14] = b.vz * 0.045;
    }
    this.soft.instanceCount = n; this.softMesh.visible = n > 0;
    if (n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * 16); this.buf.needsUpdate = true; }

    live = 0;
    for (const f of this.flakes) {
      if (f.life <= 0 || (f.life -= dt) <= 0) continue;
      const slow = Math.exp(-2.4 * dt), t = f.life * 6 + f.seed, down = f.y <= f.floor + 0.03;
      if (down) { f.y = f.floor + 0.03; f.vx = f.vz = f.vy = 0; } else { f.vx *= slow; f.vz *= slow; f.vy = Math.max(-1.7, f.vy * slow - 7 * dt); f.x += (f.vx + Math.sin(t * 0.7) * 0.7) * dt; f.z += (f.vz + Math.cos(t * 0.6) * 0.7) * dt; f.y += f.vy * dt; }
      const k = f.size * Math.min(1, f.life * 3);
      this.flakeMesh.setMatrixAt(live, m.compose(p.set(f.x, f.y, f.z), down ? q.setFromEuler(e.set(-1.57, 0, f.seed)) : q.setFromEuler(e.set(t * 1.3, f.seed, Math.sin(t) * 0.9)), s.set(k, k, k)));
      this.flakeMesh.instanceColor!.setXYZ(live++, f.r, f.g, f.b);
    }
    this.show(this.flakeMesh, live);

    live = 0;
    for (const b of this.balls) {
      b.t += dt; const u = b.t / b.time; if (u >= 1) continue;
      const k = b.r * (0.4 + 0.6 * Math.sqrt(u));
      this.ballMesh.setMatrixAt(live, m.makeScale(k, k, k).setPosition(b.x, b.y, b.z)); this.ballMesh.instanceColor!.setXYZ(live, b.c.r, b.c.g, b.c.b); this.ballAlpha.setX(live++, 0.95 * (1 - u) ** 1.3);
    }
    this.show(this.ballMesh, live); if (live) this.ballAlpha.needsUpdate = true;
  }
  private show(mesh: THREE.InstancedMesh, n: number): void { mesh.count = n; mesh.visible = n > 0; if (n) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true; }
}

/** A ribbon behind something fast. Call `add` every frame with where it is, and `cut` when it jumps to another place. */
export class Ribbon {
  readonly obj: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private width: number; private n: number; private line: Float32Array; private at: THREE.BufferAttribute; private side: THREE.BufferAttribute; private fresh = true; private last = 0;
  constructor(color: THREE.ColorRepresentation, width = 0.35, points = 22, power = 1.6) {
    this.width = width; this.n = points; this.line = new Float32Array(points * 3);
    const g = new THREE.BufferGeometry(), index: number[] = [], u = new Float32Array(points * 4);
    this.at = new THREE.BufferAttribute(new Float32Array(points * 6), 3); this.side = new THREE.BufferAttribute(new Float32Array(points * 6), 3);
    for (let i = 0; i < points; i++) { u.set([i / (points - 1), -1, i / (points - 1), 1], i * 4); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
    g.setAttribute("position", this.at); g.setAttribute("way", this.side); g.setAttribute("uv", new THREE.BufferAttribute(u, 2)); g.setIndex(index);
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) }, w: { value: width } },
      vertexShader: "attribute vec3 way; uniform float w; varying vec2 u; void main() { u = uv; vec4 m = viewMatrix * vec4(position, 1.); vec3 d = mat3(viewMatrix) * way; vec2 n = length(d.xy) > .0001 ? normalize(vec2(-d.y, d.x)) : vec2(0.); m.xy += n * uv.y * w * (1. - uv.x * .85); gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec2 u; uniform vec3 c; void main() { float a = pow(1. - u.x, 1.4) * smoothstep(1., .55, abs(u.y)); gl_FragColor = vec4(mix(c, vec3(1.) * max(c.r, c.g), smoothstep(.4, 0., abs(u.y)) * (1. - u.x) * .6) * a, a * .5);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 6;
  }
  cut(): void { this.fresh = true; }
  /** 1 is as wide as you made it, 0 is gone. */
  set strength(k: number) { this.obj.visible = k > 0.01; this.obj.material.uniforms.w.value = this.width * k; }
  add(x: number, y: number, z: number): void {
    const l = this.line, n = this.n;
    if (this.fresh) { for (let i = 0; i < n; i++) { l[i * 3] = x; l[i * 3 + 1] = y; l[i * 3 + 2] = z; } this.fresh = false; }
    // Sixty points a second, whatever the speed of the screen is.
    if (clock.value - this.last > 0.0155) { this.last = clock.value; l.copyWithin(3, 0, n * 3 - 3); }
    l[0] = x; l[1] = y; l[2] = z;
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, o = i * 3; for (let k = 0; k < 2; k++) { this.at.setXYZ(i * 2 + k, l[o], l[o + 1], l[o + 2]); this.side.setXYZ(i * 2 + k, l[a] - l[b], l[a + 1] - l[b + 1], l[a + 2] - l[b + 2]); } }
    this.at.needsUpdate = this.side.needsUpdate = true;
  }
  dispose(): void { this.obj.removeFromParent(); this.obj.geometry.dispose(); this.obj.material.dispose(); }
}
