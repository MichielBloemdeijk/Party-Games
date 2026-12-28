import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { noiseUniform, patch } from "../../../core/client/shade.ts";
import { policeCar, roofLights } from "./cars.ts";
import { lit } from "./glow.ts";
import type { Mirror } from "./mirror.ts";
import { G, drop, mat, put, soft, some, still, turned } from "./shapes.ts";

const H = Math.PI / 2, WIDE = 7.4, LONG = 84, STEP = 14, RUN = 17;
/** Between two cars, over the bridge and along it. */
const ROW = { x: 1.7, z: -2.75 };

/**
 * The bridge out of town. The cars that got away drive over it next to each other, with everybody who is in them, and
 * the police has the rest. The cars stand still, and the bridge moves.
 */
export class Finale {
  readonly obj = new THREE.Group();
  /** The middle of it all, far away from the building. */
  readonly at: { x: number; y: number };
  private parts: THREE.Group[] = [];
  private police: THREE.Group; private red: THREE.Mesh; private blue: THREE.Mesh;
  private road: THREE.MeshStandardMaterial; private run = { value: 0 };
  private free: (() => void)[] = [];
  /** How long it has been on. */
  t = 0; private many = 1; private caught = 0;

  constructor(x: number, y: number, mirror: Mirror) {
    this.at = { x, y }; this.obj.position.set(x, 0, y); this.obj.visible = false;
    this.road = this.asphalt(mirror);
    const steel = mat("#b8463c", { rough: 0.45, metal: 0.2 }), dark = mat("#232c44", { rough: 0.6 }), stone = mat("#8a8fa6", { rough: 0.85 });
    // Pieces of the bridge, one behind the other. The last one becomes the first one.
    for (let i = 0; i < LONG / STEP; i++) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) {
        const z = s * WIDE;
        put(g, soft(STEP, 0.34, 0.7, 0.06), stone, 0, 0.17, z); put(g, G.box, steel, 0, 1.12, z, [STEP, 0.1, 0.12]); put(g, G.box, steel, 0, 0.72, z, [STEP, 0.05, 0.06]);
        for (let k = 0; k < 7; k++) put(g, G.box, steel, -STEP / 2 + 1 + k * 2, 0.7, z, [0.1, 0.9, 0.1]);
        put(g, G.box, dark, 0, -0.75, z, [STEP, 1.3, 0.5]);
        // Cables from the big one above down to the rail.
        // Nothing stands between you and the cars.
        if (s > 0) continue;
        for (let k = 0; k < 3; k++) { const u = (i * STEP + k * STEP / 3) / LONG * 2, up = 2.6 + 8 * (2 * ((u % 1) - 0.5)) ** 2; put(g, G.tube, steel, -STEP / 2 + 2.3 + k * STEP / 3, 1.1 + up / 2, z, [0.035, up, 0.035]); }
        if (i % 3 === 1) { put(g, soft(1.1, 13, 1.1, 0.1), steel, 0, 6.2, z); put(g, soft(1.4, 0.5, 1.4, 0.1), stone, 0, 0.4, z); }
        const lamp = turned([[0.13, 0], [0.13, 0.1], [0.06, 0.3], [0.05, 3.5], [0, 3.5]], 10); { put(g, lamp, dark, 3.4, 0.3, z - s * 0.1); put(g, G.tube, dark, 3.4, 3.8, z - s * 0.5, [0.04, 0.9, 0.04], [H, 0, 0]); put(g, soft(0.5, 0.1, 0.24, 0.04), mat("#ffd79a", { glow: 4 }), 3.4, 3.74, z - s * 0.95); }
      }
      if (i % 3 === 1) for (const y of [9.6, 12.4]) put(g, soft(0.9, 0.8, WIDE * 2, 0.1), steel, 0, y, 0);
      still(g, { shadow: !software }); g.traverse((o) => o.layers.enable(1)); this.parts.push(g); this.obj.add(g);
    }
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(LONG + 40, WIDE * 2).rotateX(-H), this.road); deck.receiveShadow = true; this.obj.add(deck);
    this.free.push(() => deck.geometry.dispose());
    this.town(); this.water();
    // The police, with a cage on wheels.
    this.police = new THREE.Group(); const car = policeCar(), cage = new THREE.Group(), iron = mat("#aeb9cc", { metal: 0.7, rough: 0.3 }); [this.red, this.blue] = roofLights(); car.add(this.red, this.blue); this.police.add(car);
    put(cage, soft(3.5, 0.24, 1.9, 0.06), mat("#1f3f8f", { rough: 0.3 }), -4.3, 0.62, 0); put(cage, soft(3.5, 0.14, 1.9, 0.05), mat("#1f3f8f", { rough: 0.3 }), -4.3, 2.75, 0); put(cage, G.box, mat("#ffd23c", { rough: 0.4 }), -4.3, 0.62, 0.96, [3.3, 0.08, 0.02]); put(cage, G.tube, iron, -2.3, 0.5, 0, [0.06, 0.9, 0.06], [0, 0, H]);
    for (let i = 0; i < 8; i++) for (const z of [-0.88, 0.88]) put(cage, G.tube, iron, -5.95 + i * 0.47, 1.7, z, [0.035, 2.1, 0.035]); for (let i = 1; i < 4; i++) for (const x of [-5.95, -2.65]) put(cage, G.tube, iron, x, 1.7, -0.88 + i * 0.44, [0.035, 2.1, 0.035]);
    for (const x of [-5.3, -3.3]) for (const z of [-0.95, 0.95]) put(cage, G.tube, mat("#17151c", { rough: 0.9 }), x, 0.36, z, [0.36, 0.22, 0.36], [H, 0, 0]);
    this.police.add(still(cage)); this.obj.add(this.police);
  }
  /** Wet asphalt that runs away below the cars. */
  private asphalt(mirror: Mirror): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color: software ? "#2c3450" : "#ffffff", roughness: 0.6 });
    if (!software) patch(m, {
      key: "bridge", uniforms: { noise: noiseUniform, run: this.run, mirror: mirror.texture, mirrorAt: mirror.at, mirrorOn: mirror.on, mid: { value: this.at.y } },
      head: "varying vec3 vAt; varying vec4 vMir; uniform mat4 mirrorAt; uniform sampler2D noise, mirror; uniform float run, mirrorOn, mid; float wet_;",
      vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vMir = mirrorAt * vec4(vAt, 1.);",
      color: `vec2 p = vec2(vAt.x + run, vAt.z - mid); vec4 n = texture2D(noise, p * vec2(.03, .05)), k = texture2D(noise, p * vec2(.12, .4)); float e = length(fwidth(p)) + .004;
        vec3 c = vec3(.07, .08, .115) * (.75 + .5 * n.r) * (.85 + .3 * k.b); float lane = abs(fract(p.y / ${(-ROW.z).toFixed(2)} + .0) - .5) * ${(-ROW.z).toFixed(2)}, side = abs(abs(p.y) - ${(WIDE - 0.75).toFixed(2)});
        c = mix(c, vec3(.7, .7, .68), smoothstep(.07 + e, .05, lane) * step(.5, fract(p.x / 5.)) * step(abs(p.y), 6.) * .8); c = mix(c, vec3(.75, .55, .18), smoothstep(.09 + e, .06, side) * .9);
        wet_ = smoothstep(.45, .62, n.r * .6 + k.r * .4); c *= 1. - .4 * wet_; diffuseColor.rgb = c;`,
      rough: "roughnessFactor = mix(.5, .1, wet_);",
    });
    lit(m);
    if (!software) patch(m, { key: "bridge-mirror", end: "vec2 uv = vMir.xy / vMir.w; float jit = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); vec3 r = vec3(0.); for (int i = 0; i < 6; i++) { float o = float(i) - 2.5 + jit - .5; r += min(texture2D(mirror, uv + vec2(0., o * .02)).rgb, vec3(3.)); } outgoingLight += r / 6. * mirrorOn * mix(.3, .7, wet_);" });
    this.free.push(() => m.dispose()); return m;
  }
  /** The town that they leave, on the other side of the water. */
  private town(): void {
    const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = 2048; c.height = 512; const sky = g.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, "#0b1030"); sky.addColorStop(0.55, "#2b2a63"); sky.addColorStop(0.86, "#a24a7a"); sky.addColorStop(1, "#ff9a62"); g.fillStyle = sky; g.fillRect(0, 0, 2048, 512);
    for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + some(i) * 0.6})`; g.fillRect(some(i + 1) * 2048, some(i + 2) * 260, 2 + some(i + 4) * 2, 2); }
    g.fillStyle = "#fff3cf"; g.shadowColor = "#ffe6a8"; g.shadowBlur = 60; g.beginPath(); g.arc(1290, 130, 48, 0, 7); g.fill(); g.shadowBlur = 0;
    for (const [k, tone] of [[0, "#3a2c62"], [1, "#1a1a42"]] as const) for (let x = -20, i = 0; x < 2048; i++) { const w = 46 + some(i + k * 50) * 86, h = 70 + some(i * 3 + k * 9) * (k ? 170 : 250); g.fillStyle = tone; g.fillRect(x, 512 - h, w - 4, h); if (some(i * 7 + k) < 0.3) g.fillRect(x + w / 2 - 4, 512 - h - 34, 6, 34); for (let v = 512 - h + 12; v < 500; v += 17) for (let u = x + 9; u < x + w - 16; u += 15) if (some(u * 3.1 + v * 7.7) < (k ? 0.42 : 0.3)) { g.fillStyle = some(u + v) < 0.75 ? "#ffcf7a" : "#8fd0ff"; g.fillRect(u, v, 7, 9); } x += w; }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map, fog: false, depthWrite: false }), back = new THREE.Mesh(new THREE.CylinderGeometry(62, 62, 44, 40, 1, true, Math.PI * 0.62, Math.PI * 1.15), m); m.side = THREE.BackSide; back.position.set(0, 14.5, 0); back.renderOrder = -5; back.layers.enable(1); this.obj.add(back);
    this.free.push(() => { map.dispose(); m.dispose(); back.geometry.dispose(); });
  }
  private water(): void {
    const m = new THREE.MeshBasicMaterial({ color: "#1a2358", fog: false }); if (!software) patch(m, { key: "water", uniforms: { noise: noiseUniform, run: this.run }, head: "varying vec3 vAt; uniform sampler2D noise; uniform float run;", vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz;", color: "vec4 a = texture2D(noise, vec2(vAt.x + run * .3, vAt.z) * vec2(.02, .06)), b = texture2D(noise, vec2(vAt.x + run * .4, vAt.z) * vec2(.05, .17)); float s = smoothstep(.55, .75, a.r * .5 + b.g * .5); diffuseColor.rgb = mix(vec3(.02, .03, .1), vec3(.1, .1, .28), s * .8) + vec3(.5, .28, .2) * smoothstep(.62, .82, b.g) * .22;" });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(170, 170).rotateX(-H), m); w.position.y = -7; this.obj.add(w); this.free.push(() => { w.geometry.dispose(); m.dispose(); });
  }

  /** Everything starts again. `cars` that got away, and how many people the police has. */
  start(cars: number, caught: number): void { this.t = 0; this.many = Math.max(1, cars); this.caught = caught; this.police.visible = caught > 0; }
  /** Where the car on this place drives: the richest in front. */
  car(n: number): { x: number; y: number; a: number } {
    const k = 1 - Math.exp(-(0.18 + Math.max(0, this.t - n * 0.1)) * 2.6), u = n - (this.many - 1) / 2;
    return { x: this.at.x + u * ROW.x - (1 - k) * 17 + Math.sin(this.t * 0.8 + n * 1.9) * 0.35, y: this.at.y + u * ROW.z + Math.sin(this.t * 0.6 + n * 2.3) * 0.12, a: Math.sin(this.t * 0.6 + n * 2.3 + 1.2) * 0.02 };
  }
  /** Where the police drives, and where somebody stands in the cage. */
  private chaser(): { x: number; y: number } { const k = 1 - Math.exp(-Math.max(0, this.t - 0.7) * 1.7); return { x: this.at.x - (this.many + 1) / 2 * ROW.x - 3.4 - (1 - k) * 24, y: this.at.y + ((this.many - 1) / 2 + 0.05) * -ROW.z - 0.1 }; }
  cage(n: number): { x: number; y: number } { const c = this.chaser(), w = Math.max(1, this.caught); return { x: c.x - 4.3 + (w > 1 ? (n / (w - 1) - 0.5) * 2.5 : 0), y: c.y + (n % 2 ? -0.25 : 0.25) }; }
  step(dt: number, on: boolean, cops: THREE.Vector4[], now: number): void {
    this.obj.visible = on; if (!on) return;
    this.t += dt; this.run.value = (this.run.value + dt * RUN) % 1000;
    this.parts.forEach((g, i) => { const x = i * STEP - (this.run.value % LONG); g.position.x = ((x + LONG / 2) % LONG + LONG) % LONG - LONG / 2; });
    const c = this.chaser(); this.police.position.set(c.x - this.at.x, Math.abs(Math.sin(now * 14)) * 0.03, c.y - this.at.y);
    const wave = Math.sin(now * 8), blue = wave > 0, flash = Math.abs(wave) > 0.22; this.red.visible = !blue && flash; this.blue.visible = blue && flash;
    cops.forEach((v, i) => v.set(c.x, c.y, i || !this.caught ? 0 : 0.3 + Math.abs(wave) * 0.6, 0.5 + wave * 0.5));
  }
  dispose(): void { this.free.forEach((f) => f()); drop(this.obj); }
}
