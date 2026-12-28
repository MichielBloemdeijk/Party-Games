import * as THREE from "three";
import { software } from "./device.ts";
import { airLight, clock, noiseUniform } from "./shade.ts";

const MAX = 420, SOFT = software ? 160 : 900, FLAKES = software ? 90 : 420, BALLS = 20;
/** What flies away: "mix" is scraps of cloth, soft puffs and glowing dots, and the others are what they say. */
export type Bits = "mix" | "stars" | "wool" | "feathers" | "leaves" | "stones";
const SCRAP = 0, STAR3 = 1, STONE = 2, FEATHER = 3;
interface Bit { shape: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; long: number; gravity: number; drag: number; r: number; g: number; b: number; turn: number; spin: number; floor: number; down: number }
/** What a soft particle looks like. They all go in one draw call. */
const SMOKE = 0, GLOW = 1, STAR = 2, SPARK = 3, RING = 4, WOOL = 5;
interface Puff { kind: number; /** Seconds before it is there. */ wait: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; from: number; to: number; r: number; g: number; b: number; a: number; drag: number; gravity: number; seed: number; floor: number; /** How much a puff stretches along its way. Below 0 it lies flat on the floor. */ long: number }
interface Flake { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; r: number; g: number; b: number; size: number; seed: number; floor: number }
type Way = { /** Aims the spray, together with `cone`. Leave it out for all directions. */ a?: number; cone?: number; speed?: number; up?: number; size?: number; life?: number; gravity?: number };

const WHITE = new THREE.Color("#ffffff");
/** A piece of cloth, bent a little. */
function scrap(): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(1.3, 1.3, 2, 2), p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) ** 2 - p.getY(i) * 0.4 * p.getX(i)) * 0.7); g.computeVertexNormals(); return g; }
/** A long leaf with a sharp end, that bends along its middle. Its edge is thin, so it catches light on one side. */
function feather(): THREE.BufferGeometry {
  const at: number[] = [], col: number[] = [], index: number[] = [], n = 7;
  for (let i = 0; i <= n; i++) { const u = i / n, y = u * 2 - 1, w = 0.4 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.08)) ** 0.75 * (1 - 0.25 * u), bend = 0.42 * (1 - y * y); for (const k of [-1, 0, 1]) { at.push(k * w * (i === n ? 0 : 1), y, bend - Math.abs(k) * w * 0.45); const c = k ? 1 : 0.78; col.push(c, c, c); } if (i) for (const k of [0, 1]) { const a = (i - 1) * 3 + k, b = i * 3 + k; index.push(a, a + 1, b, b, a + 1, b + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** A fat little star with five points. */
function star(): THREE.BufferGeometry {
  const at: number[] = [], P = (i: number): [number, number, number] => { const a = (i * Math.PI) / 5, r = i % 2 ? 0.52 : 1; return [Math.sin(a) * r, Math.cos(a) * r, 0]; };
  for (let i = 0; i < 10; i++) at.push(...P(i + 1), ...P(i), 0, 0, 0.42, ...P(i), ...P(i + 1), 0, 0, -0.42);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals(); return g;
}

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
  private solids: THREE.InstancedMesh[];
  private puffs: Puff[] = [];
  private soft: THREE.InstancedBufferGeometry; private softMesh: THREE.Mesh; private buf: THREE.InstancedInterleavedBuffer;
  private flakes: Flake[] = []; private flakeMesh: THREE.InstancedMesh;
  private balls: { x: number; y: number; z: number; r: number; t: number; time: number; c: THREE.Color }[] = []; private ballMesh: THREE.InstancedMesh; private ballAlpha: THREE.InstancedBufferAttribute;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  private c = new THREE.Color(); private d = new THREE.Color();
  private count = [0, 0, 0, 0]; private next = 0; private nextPuff = 0; private nextFlake = 0;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    // The shader gives solid bits a light and a dark side, and scraps of cloth a lining and a hem.
    const lit = (o: THREE.MeshBasicMaterialParameters = {}) => { const m = new THREE.MeshBasicMaterial(o); m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvN = normalize(mat3(instanceMatrix) * normal);\n// Nothing flies into the eye of the camera.\ntransformed *= smoothstep(1., 3.2, -(modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).z);");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vN;").replace("#include <opaque_fragment>", "outgoingLight *= .62 + .5 * clamp(dot(normalize(vN) * (gl_FrontFacing ? 1. : -1.), vec3(-.4, .8, .45)), -.4, 1.);\n#include <opaque_fragment>");
    }; return m; };
    const cloth = lit({ side: THREE.DoubleSide }), plain = cloth.onBeforeCompile;
    cloth.onBeforeCompile = (s, r) => {
      plain.call(cloth, s, r);
      s.vertexShader = s.vertexShader.replace("varying vec3 vN;", "varying vec3 vN; varying vec2 vC;").replace("vN = normalize", "vC = uv; vN = normalize");
      s.fragmentShader = s.fragmentShader.replace("varying vec3 vN;", "varying vec3 vN; varying vec2 vC;").replace("outgoingLight *= .62", "outgoingLight = mix(outgoingLight, outgoingLight * vec3(.5, .46, .6) + .02, gl_FrontFacing ? step(.78, vC.y) : 1.); outgoingLight *= .62");
    };
    cloth.defines = { USE_UV: "" };
    this.solids = [new THREE.InstancedMesh(scrap(), cloth, MAX), new THREE.InstancedMesh(star(), lit(), software ? 60 : 240), new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.62, 0), lit(), software ? 60 : 240), new THREE.InstancedMesh(feather(), lit({ side: THREE.DoubleSide, vertexColors: true }), software ? 60 : 240)];
    this.flakeMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.6), lit({ side: THREE.DoubleSide }), FLAKES);
    for (const m of [...this.solids, this.flakeMesh]) { m.frustumCulled = false; m.setColorAt(0, this.c.set("#fff")); m.count = 0; scene.add(m); }

    const g = this.soft = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    g.index = quad.index; g.setAttribute("position", quad.getAttribute("position")); g.instanceCount = 0;
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(SOFT * 16), 16); this.buf.setUsage(THREE.DynamicDrawUsage);
    (["at", "tint", "look", "axis"] as const).forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.softMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, defines: software ? { SOFT: 1 } : {}, uniforms: { noise: noiseUniform, time: clock },
      // One way to mix for smoke and for light: how much it hides of what is behind it is up to alpha.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 at, tint, look, axis; varying vec2 p, w; varying vec4 c, k;
        void main() { p = w = position.xy; c = tint; k = look; vec4 m; int kind = int(look.x + .5);
          if (kind == ${RING}) m = viewMatrix * vec4(at.x + p.x * at.w, at.y, at.z - p.y * at.w, 1.);
          else { m = viewMatrix * vec4(at.xyz, 1.);
            if (kind == ${SPARK}) { vec4 e = viewMatrix * vec4(at.xyz - axis.xyz, 1.); vec2 w = m.xy - e.xy; float l = length(w); vec2 d = l > .0001 ? w / l : vec2(1., 0.); m.xyz = mix(m.xyz, e.xyz, p.x * -.5 + .5); m.xy += (d * p.x + vec2(-d.y, d.x) * p.y) * at.w; }
            else { float s = sin(look.w), o = cos(look.w); w = mat2(o, s, -s, o) * p; vec2 g = w;
              // Puffs are long along their way when they are fast, and dust stays low.
              if (axis.w < 0.) g.y *= 1. + axis.w; else if (axis.w > 0.) { vec2 d = (viewMatrix * vec4(axis.xyz, 0.)).xy; float l = length(d); if (l > .0001) { d /= l; l = min(1.3, l * axis.w); g += d * dot(g, d) * l; g -= (g - d * dot(g, d)) * l * .3; } }
              m.xy += g * at.w; } }
          gl_Position = projectionMatrix * m;
          // Judged as if it is closer by, so that the floor never cuts it off in a straight line.
          if (kind != ${RING} && kind != ${SPARK} && kind != ${STAR}) { m.z = min(-.3, m.z + at.w * (kind == ${SMOKE} || kind == ${WOOL} ? .7 : 1.1)); vec4 f = projectionMatrix * m; gl_Position.z = f.z / f.w * gl_Position.w; }
          // The star of a hit is in front of everything: it is only there for a moment. And clouds make way for the camera.
          if (kind == ${STAR}) gl_Position.z = -gl_Position.w * .98; if (kind == ${SMOKE} || kind == ${WOOL}) c.a *= smoothstep(.4, 2.6, -(viewMatrix * vec4(at.xyz, 1.)).z); }`,
      fragmentShader: `uniform sampler2D noise; uniform float time; varying vec2 p, w; varying vec4 c, k;
        void main() { int kind = int(k.x + .5); float r = length(p), a = 0.; vec3 l = c.rgb; float hide = 0.;
          if (kind == ${SMOKE}) {
            #ifdef SOFT
            a = smoothstep(1., .5, r);
            #else
            // A ball of wool: round light from above, and holes that grow until nothing is left.
            vec2 q = p * .16 + k.y; float n = texture2D(noise, q).r * .65 + texture2D(noise, q * 2.3 + .3).g * .35;
            float body = 1. - r * r + (n - .5) * 1.15; a = smoothstep(.08 + k.z * k.z * .7, .3 + k.z * .85, body); float h = sqrt(max(0., 1. - r * r)); l *= .7 + .42 * dot(vec3(w + (n - .5) * .8, h), vec3(-.35, .75, .55)) + .12 * n;
            #endif
            // Fire turns red and dark.
            l = mix(l, l * vec3(.62, .2, .12), smoothstep(.15, .8, k.z) * step(1.2, max(c.r, c.g)));
            a *= c.a; hide = a;
          } else if (kind == ${GLOW}) { a = pow(max(0., 1. - r), 2.2) * c.a; hide = 0.; }
          else if (kind == ${WOOL}) {
            // Five soft tufts that hang together, every one with a curl.
            float in_ = 0., lit = 0.; for (int i = 0; i < 5; i++) { float t = float(i) * 1.257 + k.y, s = i == 0 ? .5 : .36 + .1 * sin(k.y * 7. + t * 3.); vec2 o = i == 0 ? vec2(0.) : vec2(cos(t), sin(t)) * .5, q = (w - o) / s; float e = length(q); if (e < 1.) { float h = sqrt(1. - e * e), curl = sin(atan(q.y, q.x) + e * 7. + t) * smoothstep(.1, .4, e) * smoothstep(1., .7, e), v = .74 + .34 * dot(vec3(q, h), vec3(-.35, .75, .55)) - .1 * curl; lit = max(lit, v * smoothstep(1., .82, e)); } in_ = max(in_, smoothstep(1., .72, e)); }
            a = in_ * c.a; l *= max(.55, lit); hide = a;
          }
          else if (kind == ${STAR}) {
            // Nine to eleven thin points, none as long as the next one.
            float n = 9. + floor(fract(k.y * 3.7) * 3.), t = (atan(p.y, p.x) / 6.2832 + .5) * n + k.y, id = mod(floor(t), n), f = abs(fract(t) - .5) * 2., far = .5 + .5 * fract(sin(id * 12.99 + k.y) * 437.5), points = .26 + (far - .26) * pow(1. - f, 1.9); float e = r / points; a = smoothstep(1., .8, e) * c.a; l = mix(l, vec3(1.) * max(l.r, max(l.g, l.b)), smoothstep(.75, .3, e)); hide = a;
          }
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
      fragmentShader: "varying vec3 n, v, c; varying float a; void main() { float e = max(0., 1. - abs(dot(normalize(n), normalize(v)))); gl_FragColor = vec4(c * 1.35, a * (.1 + .9 * pow(e, 1.6)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }), BALLS);
    this.ballAlpha = new THREE.InstancedBufferAttribute(new Float32Array(BALLS), 1); this.ballMesh.geometry.setAttribute("alpha", this.ballAlpha);
    this.ballMesh.setColorAt(0, this.c); this.ballMesh.count = 0; this.ballMesh.frustumCulled = false; this.ballMesh.renderOrder = 6; scene.add(this.ballMesh);
  }

  private bit(shape: number, x: number, y: number, z: number, o: Way, size: number, glow: number): Bit {
    const a = o.a === undefined ? Math.random() * 6.283 : o.a + (Math.random() - 0.5) * (o.cone ?? 1), s = (o.speed ?? 6) * (0.3 + Math.random() * 0.7), k = this.next++ % MAX, b = (this.bits[k] ??= {} as Bit), c = this.c;
    b.shape = shape; b.x = x; b.y = y; b.z = z; b.vx = Math.cos(a) * s; b.vy = (o.up ?? 4) * (0.35 + Math.random() * 0.65); b.vz = Math.sin(a) * s; b.life = b.max = (o.life ?? 0.5) * (0.9 + Math.random() * 0.7);
    b.size = size; b.long = 0.6 + Math.random() * 0.9; b.gravity = o.gravity ?? 14; b.drag = shape === STONE ? 0.3 : 1.3; b.r = c.r * glow; b.g = c.g * glow; b.b = c.b * glow; b.turn = Math.random() * 9; b.spin = 5 + Math.random() * 9; b.floor = Math.min(this.floor, y); b.down = 0;
    return b;
  }
  /**
   * What flies away when something is hit: scraps of cloth, soft puffs and glowing dots, all in and around one colour, in many sizes.
   * `kind` picks something else, such as stars for people and wool for sheep. `glow` above 1 is fire, and `gravity` of 0 or less floats: neither has scraps.
   */
  burst(x: number, y: number, z: number, count: number, color: THREE.ColorRepresentation, o: Way & { glow?: number; kind?: Bits } = {}): void {
    const n = Math.round(count * this.amount), size = o.size ?? 0.16, glow = o.glow ?? 1, kind = o.kind ?? "mix", life = o.life ?? 0.5, float = (o.gravity ?? 14) <= 0 || glow > 1.05, fast = o.speed ?? 6, base = this.d.set(color);
    for (let i = 0; i < n; i++) {
      // Many small ones and a few big ones, 1 to 5.
      const some = Math.random(), big = 0.4 + 1.6 * some ** 2.4, c = this.c.copy(base).offsetHSL((Math.random() - 0.5) * 0.03, 0, (Math.random() - 0.5) * 0.16);
      if (kind === "stars") { this.bit(STAR3, x, y, z, o, Math.min(0.26, size * 0.62) * big, glow * 1.1); continue; }
      if (kind === "stones") { this.bit(STONE, x, y, z, o, size * 0.6 * big, glow); continue; }
      if (kind === "leaves") { const b = this.bit(SCRAP, x, y, z, o, Math.min(0.12, size * 0.5) * big, glow); b.long = 1.9; b.shape = FEATHER; b.gravity *= 0.35; b.drag = 2.4; continue; }
      if (kind === "feathers" || (kind === "wool" && i % 3 === 2)) { const b = this.bit(FEATHER, x, y, z, o, Math.min(0.15, size * 0.7) * (0.6 + big * 0.4), 1.05); b.long = 1.5; b.gravity *= 0.22; b.drag = 3; b.life = b.max = life * 2; b.spin *= 0.4; continue; }
      if (kind === "wool") { const p = this.send(this.puff(WOOL, x + (Math.random() - 0.5) * size, y, z + (Math.random() - 0.5) * size, life * (1 + Math.random()), size * 0.5 * big, size * 0.75 * big, c, 1), { ...o, gravity: (o.gravity ?? 14) * 0.3 }, 6, 4); p.drag = 2.6; p.long = 0; p.floor = this.floor; continue; }
      const what = i % 10;
      if (!float && what < 4) this.bit(SCRAP, x, y, z, o, Math.min(0.1, 0.03 + size * 0.24) * big, 1);
      else if (what < (float ? 5 : 7)) {
        const p = this.send(this.puff(SMOKE, x, y, z, life * (0.55 + Math.random() * 0.5), size * 0.45 * big, size * 1.15 * big, glow > 1.05 ? c : c.lerp(WHITE, 0.3).multiply(airLight.value), 0.8, glow), { ...o, gravity: Math.min(2, (o.gravity ?? 14) * 0.12) }, 6, 4);
        p.drag = 3.4; p.long = 0.9;
      } else {
        const p = this.send(this.puff(SPARK, x, y, z, life * (0.5 + Math.random() * 0.7), (0.025 + size * 0.09) * (0.5 + big * 0.5), 0.006, c, 1, Math.max(1.7, glow * 1.3)), { ...o, speed: fast * 1.15, gravity: o.gravity ?? 14 }, 6, 4); p.drag = 0.8; p.floor = this.floor;
      }
    }
  }

  private puff(kind: number, x: number, y: number, z: number, life: number, from: number, to: number, color: THREE.ColorRepresentation, a: number, power = 1): Puff {
    const p = (this.puffs[this.nextPuff++ % SOFT] ??= {} as Puff), c = this.c.set(color);
    p.kind = kind; p.wait = 0; p.x = x; p.y = y; p.z = z; p.vx = p.vy = p.vz = 0; p.life = p.max = life; p.from = from; p.to = to; p.r = c.r * power; p.g = c.g * power; p.b = c.b * power; p.a = a; p.drag = 0; p.gravity = 0; p.seed = Math.random() * 6.283; p.floor = -1e3; p.long = 0;
    return p;
  }
  private send(p: Puff, o: Way, speed: number, up: number): Puff {
    const a = o.a === undefined ? Math.random() * 6.283 : o.a + (Math.random() - 0.5) * (o.cone ?? 1), s = (o.speed ?? speed) * (0.35 + Math.random() * 0.65);
    p.vx = Math.cos(a) * s; p.vz = Math.sin(a) * s; p.vy = (o.up ?? up) * (0.4 + Math.random() * 0.6); p.gravity = o.gravity ?? 0;
    return p;
  }
  /** Soft clouds that grow and fall apart. `gravity` below 0 makes them rise, and `wait` is how many seconds it takes before they come. */
  smoke(x: number, y: number, z: number, count: number, color: THREE.ColorRepresentation = "#d9d6e2", o: Way & { alpha?: number; glow?: number; wait?: number } = {}): void {
    for (let i = 0; i < count * Math.min(1, this.amount); i++) {
      const s = (o.size ?? 0.6) * (0.65 + Math.random() * 0.7), life = (o.life ?? 0.9) * (0.7 + Math.random() * 0.5);
      const p = this.send(this.puff(SMOKE, x + (Math.random() - 0.5) * s * 0.5, y, z + (Math.random() - 0.5) * s * 0.5, life, s * 0.45, s * 1.25, (o.glow ?? 1) > 1 ? color : this.d.set(color).multiply(airLight.value), o.alpha ?? 0.85, o.glow ?? 1), o, 1.5, 0.9); p.drag = 2.6; p.wait = o.wait ?? 0;
    }
  }
  /** Dust from the floor, for feet that start, turn, stop, land or dash: a few low puffs that are gone at once. `a` is the way they go. */
  dust(x: number, z: number, count = 3, o: Way & { color?: THREE.ColorRepresentation; y?: number; alpha?: number } = {}): void {
    for (let i = 0; i < count * Math.min(1, this.amount); i++) {
      const s = (o.size ?? 0.3) * (0.35 + 1.05 * Math.random() ** 1.6), p = this.send(this.puff(SMOKE, x + (Math.random() - 0.5) * 0.3, (o.y ?? 0) + s * 0.4, z + (Math.random() - 0.5) * 0.3, (o.life ?? 0.32) * (0.75 + Math.random() * 0.5), s * 0.5, s * 1.3, this.d.set(o.color ?? "#e6dcc8").multiply(airLight.value), o.alpha ?? 0.75), o, 1.8, 0.35);
      p.drag = 5; p.long = -0.42;
    }
  }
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
  /**
   * Everything of a bang, one after the other, so that you see each part: a star for two frames, a white core, yellow and then orange
   * fire, dark smoke that stays, sparks, a ring on the floor and a shaking camera. `r` is how far it reaches.
   */
  boom(x: number, y: number, z: number, r = 2.6, color: THREE.ColorRepresentation = "#ffab3d"): void {
    // Smoke is behind the fire, because what comes first is drawn first.
    this.smoke(x, y, z, 10, "#5d5365", { speed: r * 1.5, up: r * 1.35, size: r * 0.42, life: 1.15, alpha: 0.82, gravity: -0.9, wait: 0.15 }); this.smoke(x, y, z, 5, "#8d8194", { speed: r * 2.4, up: r * 0.3, size: r * 0.3, life: 0.7, alpha: 0.6, wait: 0.1 });
    this.smoke(x, y, z, 10, "#ff6a1f", { speed: r * 2.5, up: r * 1.8, size: r * 0.36, life: 0.36, glow: 1.5, wait: 0.085 }); this.smoke(x, y, z, 9, "#ffc02e", { speed: r * 2, up: r * 1.5, size: r * 0.32, life: 0.24, glow: 2, wait: 0.05 }); this.smoke(x, y, z, 5, "#fff6d8", { speed: r * 0.8, up: r * 0.8, size: r * 0.34, life: 0.11, glow: 2.6, wait: 0.02 });
    this.glow(x, y + 0.3, z, r * 1.6, color, 0.22, 1); this.ring(x, z, r * 1.25, "#ffd9a0", 0.34, Math.max(0.06, y - 0.7), 1.1); this.star(x, y + 0.35, z, r * 1.25, "#fff3c4", 0.045);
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
    for (const m of [...this.solids, this.flakeMesh, this.ballMesh, this.softMesh]) { this.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); }
  }

  update(dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const { m, q, e, p, s } = this;
    // Only the living ones are drawn, because on some devices invisible ones cost just as much.
    let live = 0; const n3 = this.count; n3.fill(0);
    for (const b of this.bits) {
      if (!b || b.life <= 0 || (b.life -= dt) <= 0) continue;
      const mesh = this.solids[b.shape], air = Math.exp(-b.drag * dt); if (n3[b.shape] >= mesh.instanceMatrix.count) continue;
      if (b.down < 2) {
        b.vx *= air; b.vz *= air; b.vy = b.vy * air - b.gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.turn += b.spin * dt;
        // Bounces once, and then it lies still.
        if (b.y < b.floor + 0.03 && b.vy < 0) { b.y = b.floor + 0.03; if (b.down++ || b.vy > -1.5) b.down = 2; b.vy *= -0.35; b.vx *= 0.5; b.vz *= 0.5; b.spin *= 0.6; }
      }
      const k = Math.min(1, (b.life / b.max) * 3) * b.size, w = b.turn, flat = b.down === 2;
      mesh.setMatrixAt(n3[b.shape], m.compose(p.set(b.x, b.y, b.z), q.setFromEuler(flat && b.shape !== STONE ? e.set(-1.5, 0, w) : e.set(w, w * 0.7, w * 0.3)), b.shape === SCRAP || b.shape === FEATHER ? s.set(k, k * b.long, k) : s.setScalar(k)));
      mesh.instanceColor!.setXYZ(n3[b.shape]++, b.r, b.g, b.b);
    }
    for (let i = 0; i < n3.length; i++) this.show(this.solids[i], n3[i]);

    const d = this.buf.array as Float32Array; let n = 0;
    for (const b of this.puffs) {
      if (b.life > 0 && b.wait > 0) { b.wait -= dt; continue; }
      if (b.life <= 0 || (b.life -= dt) <= 0) continue;
      const slow = Math.exp(-b.drag * dt), u = 1 - b.life / b.max, o = n++ * 16;
      b.vx *= slow; b.vz *= slow; b.vy = b.vy * slow - b.gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y < b.floor + 0.03 && b.vy < 0) { b.y = b.floor + 0.03; b.vy *= -0.45; }
      const grow = 1 - (1 - u) ** 3;
      d[o] = b.x; d[o + 1] = b.y; d[o + 2] = b.z; d[o + 3] = b.from + (b.to - b.from) * grow;
      d[o + 4] = b.r; d[o + 5] = b.g; d[o + 6] = b.b; d[o + 7] = b.a * (b.kind === SMOKE ? Math.min(1, u * 12 + 0.3) * (1 - u ** 3) : b.kind === WOOL ? Math.min(1, (1 - u) * 5) : b.kind === STAR ? 1 : b.kind === SPARK ? Math.min(1, (1 - u) * 2) : (1 - u) ** 1.4);
      d[o + 8] = b.kind; d[o + 9] = b.seed; d[o + 10] = u; d[o + 11] = b.seed + u * 0.7;
      d[o + 12] = b.vx * 0.045; d[o + 13] = b.vy * 0.045; d[o + 14] = b.vz * 0.045; d[o + 15] = b.kind === SMOKE ? (b.long < 0 ? b.long : b.long * 1.6) : 0;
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

/** Every streak of a ribbon: how far to the side and up, how wide, and how long, in parts of the whole. */
const STREAKS = [[0, 0, 1, 1], [0.62, 0.5, 0.5, 0.62], [-0.55, 0.95, 0.42, 0.8]];
/**
 * Thin streaks behind something fast. They start soft, are round and widest just behind it, and end in a point.
 * Call `add` every frame with where it is, and `cut` when it jumps to another place. `width` is how wide all streaks are together.
 */
export class Ribbon {
  readonly obj: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private width: number; private n: number; private line: Float32Array; private at: THREE.BufferAttribute; private side: THREE.BufferAttribute; private fresh = true; private last = 0;
  constructor(color: THREE.ColorRepresentation, width = 0.35, points = 22, power = 1.6) {
    this.width = width; this.n = points; this.line = new Float32Array(points * 3);
    const g = new THREE.BufferGeometry(), index: number[] = [], all = points * STREAKS.length * 2, u = new Float32Array(all * 2), off = new Float32Array(all * 4);
    this.at = new THREE.BufferAttribute(new Float32Array(all * 3), 3); this.side = new THREE.BufferAttribute(new Float32Array(all * 3), 3); this.at.setUsage(THREE.DynamicDrawUsage); this.side.setUsage(THREE.DynamicDrawUsage);
    STREAKS.forEach((s, j) => { for (let i = 0; i < points; i++) for (const k of [0, 1]) { const o = (j * points + i) * 2 + k; u[o * 2] = i / (points - 1); u[o * 2 + 1] = k * 2 - 1; off.set(s, o * 4); if (i && k) index.push(o - 3, o - 2, o - 1, o - 2, o, o - 1); } });
    g.setAttribute("position", this.at); g.setAttribute("way", this.side); g.setAttribute("uv", new THREE.BufferAttribute(u, 2)); g.setAttribute("off", new THREE.BufferAttribute(off, 4)); g.setIndex(index);
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) }, w: { value: width }, k: { value: 1 } },
      // The width goes to nothing at both ends, so that it never ends in a straight line.
      vertexShader: "attribute vec3 way; attribute vec4 off; uniform float w; varying vec2 u; void main() { float x = min(1., uv.x / off.w), l = length(way.xz); u = vec2(x, uv.y); vec3 a = position; if (l > .0001) a.xz += vec2(-way.z, way.x) / l * off.x * w; a.y += off.y * w; vec4 m = viewMatrix * vec4(a, 1.); vec2 d = (mat3(viewMatrix) * way).xy; float e = length(d); m.xy += (e > .0001 ? vec2(-d.y, d.x) / e : vec2(0.)) * uv.y * w * .42 * off.z * smoothstep(0., .22, x) * (1. - x); gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec2 u; uniform vec3 c; uniform float k; void main() { float x = clamp(u.x, 0., 1.), y = min(1., abs(u.y)), a = smoothstep(.02, .17, x) * (1. - x) * smoothstep(1., .5, y) * k; gl_FragColor = vec4(mix(c, vec3(max(c.r, max(c.g, c.b))), smoothstep(.45, 0., y) * (1. - x) * .5) * a, a * .6);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 6;
  }
  cut(): void { this.fresh = true; }
  /** 1 is all of it, 0 is gone. */
  set strength(k: number) { this.obj.visible = k > 0.01; this.obj.material.uniforms.k.value = k; }
  add(x: number, y: number, z: number): void {
    const l = this.line, n = this.n, at = this.at.array as Float32Array, way = this.side.array as Float32Array;
    if (this.fresh) { for (let i = 0; i < n; i++) { l[i * 3] = x; l[i * 3 + 1] = y; l[i * 3 + 2] = z; } this.fresh = false; }
    // Sixty points a second, whatever the speed of the screen is.
    if (clock.value - this.last > 0.0155) { this.last = clock.value; l.copyWithin(3, 0, n * 3 - 3); }
    l[0] = x; l[1] = y; l[2] = z;
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3; for (let j = 0; j < STREAKS.length; j++) for (let k = 0; k < 2; k++) for (let c = 0, o = ((j * n + i) * 2 + k) * 3; c < 3; c++) { at[o + c] = l[i * 3 + c]; way[o + c] = l[a + c] - l[b + c]; } }
    this.at.needsUpdate = this.side.needsUpdate = true;
  }
  dispose(): void { this.obj.removeFromParent(); this.obj.geometry.dispose(); this.obj.material.dispose(); }
}
