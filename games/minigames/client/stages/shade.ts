import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software } from "../../../../core/client/device.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { clock, edgeLight } from "../../../../core/client/shade.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { COMES, FLIES, HEAD, HIGH, IN, JUMP, LUMPS, SHAKES, WARN, mad, shadowLength, shadowOf } from "../../rules/shade.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot, type Stagehand } from "../stage.ts";
import { PEOPLE, Prints, ROUND, TALL, beach, canopy, cloth, outside, roof, sea, sunburn, sunny, type Skin } from "./beach.ts";
import { Afloat, Crabs, Sun, gulls, rope, seaside } from "./seaside.ts";
import { Drops, SunWay, Swell, lens, moveLens, shoe } from "./swell.ts";

/** Colours of the parasols: two each. */
const CLOTHS = [["#f4384a", "#fff1dc"], ["#12b5a6", "#fff1dc"], ["#ffb01f", "#fff4e0"], ["#2f7ff0", "#fff1dc"], ["#f0509e", "#ffe0c4"], ["#7a55e8", "#ffd15c"], ["#5cc13f", "#fff1dc"], ["#ff7422", "#ffd98a"]];
const TOP = TALL * HIGH;
/** How far away the sun is drawn, compared to where it seems to be. */
const CLOSE = 0.45;
const NONE = new THREE.Vector4(), NOON = new THREE.Color("#ffe3b0"), FIRE = new THREE.Color("#ff9a48");
type Shoes = { o: THREE.Group; t: number; y: number; vy: number };
/** `was` = where it stood before the wind took it, and `up` = how far it is on its way. */
type Canopy = { top: THREE.Group; base: THREE.Group; dye: THREE.Color; veil: { value: number }; was: { x: number; y: number }; up: number };

/** A beach at noon. Everything on the sand is about light: the shadows that you see are exactly those that count. */
export class ShadeStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["day", { look: { key: "#ffe3b0", power: 4.7, from: [-0.6, 0.55, -0.5], sky: "#b9dcff", ground: "#f0bf82", fill: 1.25, shine: 0.55, edge: "#ffe6a8", edgePower: 1.3, haze: "#bfe9f5", hazeFrom: 34, hazeTo: 120 } }];
  private sun!: Sun; private afloat!: Afloat; private birds!: THREE.InstancedMesh; private crabs!: Crabs; private prints!: Prints; private swell!: Swell; private drops!: Drops; private path!: SunWay; private treat: THREE.Object3D | null = null; private kind = 0; private blaze = 0; private wet = 0;
  private gauge!: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private heat!: THREE.InstancedBufferAttribute;
  private key: THREE.DirectionalLight | null = null; private light = new THREE.Vector3(0, 1, 0); private view: THREE.Camera | null = null; private strong = 1;
  private turn = -1; private mad = 0; private hiss = 0; private left = 0; private nextAim = 0; private count = 0; private lively = 0;
  private shoes: Shoes[] = []; private flying: { o: THREE.Object3D; vx: number; vz: number; vy: number; t: number }[] = [];
  private flat: { people: THREE.Mesh[][]; tops: THREE.Mesh[] } | null = null;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private w = new THREE.Vector3(); private e = new THREE.Euler(); private c = new THREE.Color();

  build(): void {
    const R = this.k.state().r, root = this.root, light = this.k.mobile;
    sunny.coast.value.set(Math.cos(0.16), Math.sin(0.16), R + 1.5, R); sunny.count.value = sunny.many.value = 0; sunny.next.value.w = 0; sunny.wash.value.set(-99, -99, 0, 0); sunny.blaze.value = 0;
    const around = seaside(R, light); outside(around); root.add(beach(R, light), sea(light), around, rope(R));
    this.afloat = new Afloat(R); outside(this.afloat.obj); this.birds = gulls(light ? 5 : 8); this.crabs = new Crabs(R, light ? 3 : 4); this.prints = new Prints(); this.sun = new Sun(); this.swell = new Swell(R, light); this.drops = new Drops(light ? 40 : 80); this.path = new SunWay();
    root.add(this.crabs.obj, this.afloat.obj, this.birds, this.prints.obj, this.sun.obj, this.swell.obj, this.drops.obj, this.path.obj);
    // Somebody walked here before.
    for (let i = 0; i < 5; i++) { let a = i * 1.7, x = Math.cos(a * 2.3) * R * 0.8, z = Math.sin(a * 1.9) * R * 0.8; for (let k = 0; k < 16; k++) { a += Math.sin(k * 0.6 + i) * 0.22; x += Math.cos(a) * 0.62; z += Math.sin(a) * 0.62; const s = k % 2 ? 0.16 : -0.16; if (Math.hypot(x, z) < R + 3 && z > -R - 0.5) this.prints.add(x - Math.sin(a) * s, z + Math.cos(a) * s, a, true); } }
    // How hot everybody is, as a ring around their feet.
    const quad = new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2); this.heat = new THREE.InstancedBufferAttribute(new Float32Array(PEOPLE * 3), 3); this.heat.setUsage(THREE.DynamicDrawUsage); quad.setAttribute("heat", this.heat);
    this.gauge = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { time: clock }, vertexShader: "attribute vec3 heat; varying vec3 h; varying vec2 p; void main() { h = heat; p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 h; varying vec2 p; uniform float time; void main() { float d = length(p), e = fwidth(d) * 1.2, a = fract(atan(p.x, p.y) / 6.2832 + .5), on = smoothstep(.012, -.012, a - h.x), ring = smoothstep(.62 - e, .62 + e, d) * smoothstep(.86 + e, .86 - e, d), rim = smoothstep(.57 - e, .57 + e, d) * smoothstep(.91 + e, .91 - e, d);
        vec3 c = mix(mix(vec3(1., .72, .05), vec3(1., .12, .02), smoothstep(.3, .8, h.x)), vec3(.1, .62, 1.), h.y); float blink = 1. - step(.75, h.x) * (1. - h.y) * (.5 + .5 * sin(time * 16.)) * .6; vec3 k = mix(vec3(.16, .07, .1), c * 1.35 * blink, on * ring); float al = rim * mix(.42, 1., on * ring);
        al = max(al, h.y * smoothstep(.6, .0, d) * .22); k = mix(k, vec3(.35, .8, 1.), step(d, .56) * h.y); gl_FragColor = vec4(k, al * h.z);\n#include <colorspace_fragment>\n}` }), PEOPLE);
    this.gauge.frustumCulled = false; this.gauge.renderOrder = 3; this.gauge.userData.free = () => { quad.dispose(); this.gauge.material.dispose(); this.gauge.dispose(); }; root.add(this.gauge);
    if (software) this.simple();
    // The light of this scene turns with the sun of the game. It is set when everybody knows where the camera is, just before the shadows are drawn.
    const scene = root.parent as THREE.Scene | null; this.key = scene?.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight) ?? null; this.strong = this.mood[1].look!.power!;
    if (scene && this.key) scene.onBeforeRender = (_r, _s, camera) => { this.view = camera; this.shine(); };
    this.place(this.k.state().clock);
  }
  override dispose(): void { const scene = this.root.parent as THREE.Scene | null; if (scene) scene.onBeforeRender = () => {}; this.sun.dispose(); this.key?.color.set(NOON);
    for (const m of this.skins) { const k = m.userData.sunburn as Skin; k.cool.value = k.burn.value = k.glow.value = 0; } sunny.count.value = 0; sunny.blaze.value = 0; }
  private skins = new Set<THREE.Material>();
  private x = new THREE.Vector3(); private y = new THREE.Vector3();
  private shine(): void {
    const k = this.key!, a = k.target.position, far = k.shadow.camera.right * 2.4, step = (k.shadow.camera.right * 2) / k.shadow.mapSize.x, x = this.x.set(0, 1, 0).cross(this.light).normalize(), y = this.y.crossVectors(this.light, x);
    // Whole points of the shadow, so that its edges stand still when only the view moves.
    const u = a.dot(x), v = a.dot(y); a.addScaledVector(x, Math.round(u / step) * step - u).addScaledVector(y, Math.round(v / step) * step - v);
    k.position.copy(a).addScaledVector(this.light, far); k.target.updateMatrixWorld(); k.updateMatrixWorld(); k.intensity = this.strong;
  }
  /** Turns the light. */
  private place(turn: number): void {
    const S = this.k.content().shade.main, s = this.k.state(), long = shadowLength(s, S); this.turn = turn;
    this.light.set(-Math.cos(turn) * long, TALL, -Math.sin(turn) * long).normalize(); sunny.sun.value.copy(this.light); sunny.fall.value.set(Math.cos(turn), Math.sin(turn), long, S.wide);
    sunny.glare.value.copy(NOON).lerp(FIRE, this.blaze * 0.6).multiplyScalar(1.25); this.key?.color.copy(NOON).lerp(FIRE, this.blaze * 0.75); edgeLight.from.value.set(this.light.x * 0.8, 0.6, this.light.z - 0.4).normalize();
  }
  /** Shadows for computers without a graphics card. */
  private simple(): void {
    const dark = paint("#8a5a52", 0.75), flat = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, dark); m.renderOrder = 1; m.visible = false; this.root.add(m); return m; };
    this.flat = { people: Array.from({ length: PEOPLE }, () => [flat(G.plane), flat(G.spot)]), tops: Array.from({ length: ROUND * 3 }, () => flat(G.spot)) };
  }

  /** The whole arena, with room for the sea and the sun behind it. When that gets too small, it follows you. */
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null {
    if (overview) return null;
    const R = this.k.state().r, aspect = innerWidth / Math.max(1, innerHeight), half = Math.tan(Math.PI / 9), up = aspect < 1, tilt = up ? 0.95 : 1.12, a = Math.atan(tilt), sin = Math.sin(a), cos = Math.cos(a);
    // The front of the arena sits low in the picture. What is left is for the sea.
    const low = up ? 0.55 : 0.9, wide = (R + 0.5) / (half * aspect), high = (d: number, z: number) => (z * cos) / ((d - z * sin) * half);
    let h = Math.max(wide * 0.98 - 1, R * 1.9); for (let i = 0; i < 40 && high(h, -R) - high(h, R) < -(low + (up ? 0.4 : 0.52)); i++) h *= 1.02;
    const most = up ? Math.min(h, 34) : h, over = 1 - most / h; let z = 0; for (let i = 0; i < 12; i++) z += (high(most, R - z) - low) * most * half * 0.8;
    const room = Math.max(0, R + 0.8 - half * aspect * most), x = self ? Math.max(-room, Math.min(room, at.x)) + at.x * 0.04 : 0;
    if (over > 0.02 && self) z += (at.y - z) * Math.min(1, over * 1.6) - most * 0.05;
    return { x, y: z + (over > 0.02 ? 0 : at.y * 0.03), height: most / 1.05, tilt };
  }

  // ---------------------------------------------------------------- things

  override thing(t: Thing): THREE.Object3D {
    if (t.kind === "cloud") return this.cloud(t);
    if (t.kind === "ice") return this.ice();
    if (t.kind === "lens") return lens(t.r);
    if (t.kind === "wave") return new THREE.Group();
    const pair = CLOTHS[this.count++ % CLOTHS.length], g = new THREE.Group(), top = new THREE.Group(), o = new THREE.Group(), geo = canopy(pair[0], pair[1]), skin = roof(), sheet = new THREE.Mesh(geo, skin.material);
    sheet.renderOrder = 4;
    sheet.castShadow = false; sheet.scale.set(t.r, 1.5, t.r); top.add(sheet); put(top, G.ball, mat(pair[0]), 0, 0.68, 0, 0.09, false);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, rib = put(top, G.tube, mat("#fff6ea"), Math.cos(a) * t.r * 0.5, 0.24, Math.sin(a) * t.r * 0.5, [0.018, t.r * 1.05, 0.018], false); rib.rotation.set(0, -a, -Math.PI / 2 - 0.36, "YXZ"); }
    put(g, G.tube, mat("#fff6ea"), 0, TOP / 2 + 0.2, 0, [0.055, TOP + 0.5, 0.055]); put(g, G.half, mat("#e9b874", { rough: 1 }), 0, -0.02, 0, [0.42, 0.16, 0.42], false);
    top.position.y = TOP; o.add(g, top); o.userData = { top, base: g, dye: new THREE.Color(pair[0]), veil: skin.veil, was: { x: t.x, y: t.y }, up: 1, free: () => { geo.dispose(); skin.material.dispose(); } } satisfies Canopy & { free: () => void }; this.tops.set(t, o.userData as Canopy); return o;
  }
  private cloud(t: Thing): THREE.Object3D {
    const o = new THREE.Group(), white = mat("#ffffff", { rough: 1, glow: 0.32 }), puffs = new THREE.Group();
    // Just as wide as its shadow: one big ball with a smaller one on each side.
    for (const [x, r] of LUMPS) { put(puffs, G.ball, white, x * t.r, r === 1 ? 0.15 : -0.1, 0, [r * t.r, r * t.r * 0.62, r * t.r * 0.82]); }
    for (const [x, y, z, r] of [[-0.45, 0.42, 0.1, 0.55], [0.5, 0.36, 0.05, 0.5], [-1.2, 0.1, 0.35, 0.35], [1.2, 0.12, 0.3, 0.36]]) put(puffs, G.ball, white, x * t.r, y * t.r * 0.7, z * t.r, r * t.r * 0.8, false);
    const ink = mat("#3b3560"), z = t.r * 0.83; for (const s of [-1, 1]) { put(puffs, G.ball, ink, s * 0.2 * t.r, 0.12 * t.r, z, [0.075 * t.r, t.n ? 0.022 * t.r : 0.1 * t.r, 0.04], false); put(puffs, G.ball, mat("#ffb3c8"), s * 0.38 * t.r, 0.0, z * 0.95, [0.085 * t.r, 0.05 * t.r, 0.04], false); }
    put(puffs, G.ball, ink, 0, 0.0, z * 1.01, [0.05 * t.r, 0.035 * t.r, 0.04], false); o.add(puffs); o.userData = { puffs }; return o;
  }
  /** An ice cream on its own little parasol, and a ring where it will land. */
  private ice(): THREE.Object3D {
    const o = new THREE.Group(), body = new THREE.Group(), fly = new THREE.Group(); put(body, G.cone, mat("#e2a04e"), 0, 0.42, 0, [0.2, 0.7, 0.2]).rotation.x = Math.PI; put(body, G.ball, mat("#ff86ae", { rough: 0.35 }), 0, 0.88, 0, 0.27); put(body, G.ball, mat("#fff4e4", { rough: 0.35 }), 0.03, 1.2, 0, 0.21); put(body, G.ball, mat("#f0283c", { rough: 0.25 }), 0.03, 1.44, 0, 0.08);
    const stick = put(body, G.box, mat("#7d4a2a"), 0.2, 1.25, 0.05, [0.06, 0.5, 0.06]); stick.rotation.z = -0.5;
    const geo = canopy("#ffffff", "#46d0f0"), top = new THREE.Mesh(geo, cloth()); top.scale.setScalar(0.72); top.position.y = 2.15; top.castShadow = true; fly.add(top); put(fly, G.tube, mat("#fff6ea"), 0, 1.85, 0, [0.02, 0.9, 0.02], false);
    const ring = new THREE.Mesh(G.flat, paint("#ff2f7a", 0.95)), spot = new THREE.Mesh(G.spot, paint("#ffffff", 0.3)); ring.renderOrder = spot.renderOrder = 2; this.root.add(ring, spot); body.scale.setScalar(1.25); o.add(body, fly);
    o.userData = { body, fly, ring, spot, free: () => { geo.dispose(); for (const m of [ring, spot]) { m.removeFromParent(); (m.material as THREE.Material).dispose(); } } }; return o;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const S = this.k.content().shade.main, T = this.time;
    if (t.kind === "cloud") {
      // It hangs exactly between the sun and its shadow, and higher when the sun is, so that it never hides who stands below it.
      const k = Math.min(1, t.v * 3), up = (t.n ? 3.6 : 3) * Math.max(1, S.long / sunny.fall.value.z), c = up / TALL * sunny.fall.value.z; (o.userData.puffs as THREE.Group).position.set(-sunny.fall.value.x * c, up + Math.sin(T * 1.7 + t.x) * 0.12, -sunny.fall.value.y * c); o.scale.setScalar(Math.max(0.01, k)); o.rotation.y = 0; return;
    }
    if (t.kind === "ice") {
      const { body, fly, ring, spot } = o.userData as { body: THREE.Group; fly: THREE.Group; ring: THREE.Mesh; spot: THREE.Mesh }, k = t.n ? 1 : 1 - t.v / S.iceFall, melt = t.n ? Math.max(0, 1 - t.v / S.iceMelt) : 0, big = t.n ? 0.8 + Math.sin(T * 6) * 0.06 : 2.3 - 1.5 * k;
      body.rotation.y += dt * 2; body.rotation.z = t.n ? 0 : Math.sin(T * 4) * 0.25; body.scale.set(1.25 * (1 + melt * 0.35), 1.25 * (1 - melt * 0.55), 1.25 * (1 + melt * 0.35)); body.position.y = t.n ? Math.abs(Math.sin(T * 3.2)) * 0.18 * (1 - melt) : 0; fly.visible = !t.n; fly.rotation.z = body.rotation.z * 0.6;
      ring.position.set(t.x, 0.05, t.y); spot.position.set(t.x, 0.045, t.y); ring.scale.setScalar(big); spot.scale.setScalar(t.n ? 0.75 : 0.75 * k + 0.05); (spot.material as THREE.MeshBasicMaterial).color.set(t.n && melt > 0.6 && Math.sin(T * 14) > 0 ? "#ff5a8a" : "#ffffff"); return;
    }
    if (t.kind === "lens") return moveLens(o, T);
    if (t.kind === "wave") return;
    const c = o.userData as Canopy, { top } = c, shake = t.n === SHAKES ? 1 : 0;
    if (t.n === FLIES) {
      // Up, over everybody, and down with the point first.
      c.up = Math.max(0, Math.min(1, 1 - t.v / S.fly)); const u = c.up, k = u * u * (3 - 2 * u), h = Math.sin(Math.PI * u) * 4.2; o.position.set(c.was.x + (t.x - c.was.x) * k, h, c.was.y + (t.y - c.was.y) * k); o.rotation.set(Math.sin(u * 6.28) * 0.5, u * 9, Math.sin(Math.PI * u) * 0.7); top.scale.set(1 + Math.sin(T * 40) * 0.03, 1 + Math.sin(T * 34) * 0.12, 1); (o.children[0].children[1] as THREE.Object3D).visible = false;
    } else { if (c.up < 1) { c.up = 1; } c.was.x = t.x; c.was.y = t.y; o.rotation.set(0, 0, 0); top.scale.setScalar(1); (o.children[0].children[1] as THREE.Object3D).visible = true; }
    top.rotation.y += dt * 0.12; top.rotation.x = shake * Math.sin(T * 31) * 0.16 + Math.sin(T * 1.1 + t.x) * 0.02; top.rotation.z = shake * Math.sin(T * 27 + 1) * 0.16; top.position.y = TOP + shake * (0.08 + Math.abs(Math.sin(T * 15)) * 0.2);
    // The whole cloth gets thin when somebody is behind it.
    let behind = 0; const eye = this.view?.position; if (eye) for (let i = 0; i < sunny.many.value; i++) { const f = sunny.folk.value[i], dx = f.x - eye.x, dy = 0.95 - eye.y, dz = f.y - eye.z, k = (o.position.y + TOP + 0.2 - eye.y) / dy; if (k < 1 && Math.hypot(eye.x + dx * k - o.position.x, eye.z + dz * k - o.position.z) < t.r + 0.35) { behind = 1; break; } }
    c.veil.value += (behind - c.veil.value) * Math.min(1, dt * 9);
  }

  // ---------------------------------------------------------------- people

  override player(a: Actor, p: Player, pose: HeroPose): void {
    const own = a.own, F = this.k.fx, T = this.time, live = this.k.state().phase === "playing", hot = p.shield > 0 ? 0 : p.meter;
    // Feet in the sand.
    if (a.speed > 0.6 && (own.walk = (own.walk ?? 0) + a.speed * pose.dt) > 0.62) { own.walk = 0; own.foot = -(own.foot ?? 1); this.prints.add(a.x - Math.sin(a.aim) * own.foot * 0.17, a.y + Math.cos(a.aim) * own.foot * 0.17, a.aim); }
    if (!live) return;
    // Hot feet: jumping, with both arms in the air.
    if (hot > 0.72 && !p.tag && p.stun <= 0) { pose.arms = "up"; a.hero.obj.position.y = Math.abs(Math.sin(T * 11 + a.x)) * 0.34; pose.spin = Math.sin(T * 17) * 0.25; }
    if (hot > 0.55) pose.lean = Math.sin(T * 9) * 0.12;
    own.puff = (own.puff ?? 0) + pose.dt * (hot > 0.8 ? 16 : hot > 0.5 ? 8 : hot > 0.3 && !p.tag ? 3.5 : 0);
    if (software) own.puff = 0;
    while (own.puff > 1) {
      own.puff--; const s = Math.random() < 0.5 ? -1 : 1;
      // Smoke comes from behind the head, so that it never hides a face or a number.
      if (hot > 0.8) { F.smoke(a.x + s * 0.32, 1.45, a.y - 0.45, 1, "#4a3a3e", { speed: 0.5, up: 2.2, size: 0.42, life: 0.8, alpha: 0.34 }); if (!p.tag && s > 0) F.glow(a.x + (Math.random() - 0.5) * 0.6, 1.1 + Math.random() * 0.6, a.y - 0.3, 0.4, "#ff8a2a", 0.3); }
      else if (hot > 0.5) F.smoke(a.x + s * 0.36, 1.5, a.y - 0.4, 1, "#ffffff", { speed: 0.4, up: 1.8, size: 0.32, life: 0.7, alpha: 0.32 });
      if (hot < 0.9) this.drops.add(a.x + s * 0.34, 1.6, a.y + 0.1, s);
    }
    // What a relief.
    if (p.tag && !own.cool && (own.was ?? 0) > 0.45) { if (!software) F.smoke(a.x, 1.5, a.y - 0.5, 3, "#e8fbff", { speed: 1.2, up: 2.2, size: 0.32, life: 0.6, alpha: 0.35 }); if (a.id === this.k.me) sound("sizzle", 0.8, 1.7); }
    own.cool = !!p.tag; own.was = hot;
  }
  /** Everybody gets as red as a lobster, and dark and cool in the shade of somebody else. */
  private redden(a: Actor, p: Player, dt: number): void {
    let skin = a.own.skin as Skin[] | undefined;
    if (!skin) { const s = new Set<THREE.Material>(); a.hero.obj.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; o.receiveShadow = true; if (o instanceof THREE.SkinnedMesh) s.add(o.material as THREE.Material); }); skin = a.own.skin = [...s].map((m) => { this.skins.add(m); return sunburn(m); }); }
    const over = this.k.state().phase === "results", hot = p.shield > 0 ? 0 : p.meter, red = over ? (p.place === 1 ? 0 : 0.22) : Math.max(0, Math.min(1, (hot - 0.3) / 0.4)), pulse = hot > 0.8 && !over ? (0.55 + 0.45 * Math.sin(this.time * (10 + hot * 10))) * Math.min(1, (hot - 0.8) * 6) : 0, k = Math.min(1, dt * 12);
    // Under a parasol every point has its own shade already.
    let own = p.tag === 1 && !over; if (own) for (let i = 0; i < sunny.count.value && own; i++) { const t = sunny.tops.value[i]; if (Math.hypot(t.x - a.x, t.y - a.y) < t.z) own = false; }
    for (const m of skin!) { m.cool.value += ((own ? 1 : 0) - m.cool.value) * k; m.burn.value += (red - m.burn.value) * k; m.glow.value = pulse; }
  }
  /** Where the sun is when shadows fall that way: over the sea, and always completely in the picture, below the clock. */
  private sunAt(turn: number, to: THREE.Vector3): void {
    const R = this.k.state().r, up = innerWidth < innerHeight, wide = up ? Math.min(R + 2, 5.2) : R + 3.6, deep = up ? R + 3.5 : R * 0.42, late = Math.min(1, this.k.state().timer / this.k.content().shade.main.time), view = this.view as THREE.PerspectiveCamera | null;
    to.set(-Math.cos(turn) * wide, 2.5, -Math.sin(turn) * deep - (up ? 1.2 : R * 0.55) + late * 0.5); if (!view) return;
    const far = this.w.copy(to).applyMatrix4(view.matrixWorldInverse).z, half = Math.tan((view.fov * Math.PI) / 360), big = (this.sunSize * 1.55) / (-far * half); to.project(view);
    // The clock and the message take the top of the picture. Only in a jump it goes behind them, or it would hide people.
    const mid = up ? 1 : (1 - Math.min(1, Math.max(0, (Math.abs(to.x) - 0.3) / 0.25))) * (1 - this.flight), bar = up ? 168 : 12 + mid * Math.min(150, innerHeight * 0.17), most = 1 - (bar * 2) / innerHeight - big, x = 1 - big / view.aspect - 24 / innerWidth; to.x = Math.max(-x, Math.min(x, to.x)); to.y = Math.min(Math.max(to.y, most - (up ? 0.03 : 0.1)), most); to.unproject(view);
    // Closer by and smaller, so that no parasol is ever in front of it.
    to.lerp(view.position, 1 - CLOSE);
  }
  private sunSize = 1.3; private flight = 0; private after = 0;

  // ---------------------------------------------------------------- every frame

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), S = this.k.content().shade.main, R = s.r, on = s.phase !== "lobby", live = s.phase === "playing", F = this.k.fx, T = this.time, me = s.players.get(this.k.me);
    this.place(this.turn < 0 || Math.abs(s.clock - this.turn) > 1.2 ? s.clock : this.turn + (s.clock - this.turn) * (1 - Math.exp(-24 * dt)));
    this.afloat.update(clock.value);
    // Shadows on the sand.
    const fall = sunny.fall.value, long = fall.z, size = this.k.content().world.main.size; let n = 0, k = 0;
    for (const [id, p] of s.players) {
      const a = this.k.actor(id); if (!a || !p.alive || !p.inGame || n >= PEOPLE) continue;
      this.redden(a, p, dt); sunny.folk.value[n].set(a.x, a.y, size, 1);
      this.heat.setXYZ(n, p.shield > 0 ? 0 : p.meter, p.tag, live ? 1 : 0); this.m.makeScale(size, 1, size).setPosition(a.x, 0.035, a.y); this.gauge.setMatrixAt(n, this.m); n++;
    }
    sunny.many.value = n; this.crabs.update(dt, T, sunny.folk.value, n, s.phase === "results"); this.gauge.count = n; this.gauge.instanceMatrix.needsUpdate = this.heat.needsUpdate = true;
    for (const t of s.things.values()) {
      if ((t.kind !== "cloud" && t.kind !== "parasol") || k >= ROUND) continue; const top = sunny.tops.value[k], q = sunny.poles.value[k];
      if (t.kind === "cloud") { top.set(t.x, t.y, t.r * Math.min(1, t.v * 3), -99); q.copy(NONE); k++; continue; }
      const o = this.tops.get(t), at = shadowOf(t, this.turn, long), shakes = t.n === SHAKES; top.set(at.x, at.y, t.r * (shakes ? 0.97 + Math.sin(T * 30) * 0.035 : 1), o?.top.rotation.y ?? 0); q.set(t.x, t.y, shakes ? 0.5 + 0.5 * Math.sin(T * 14) : 0, t.n === FLIES && t.v > 0 ? 2 : shakes ? 0 : 1); if (o) sunny.dyes.value[k].copy(o.dye); k++;
    }
    sunny.count.value = k;
    const next = sunny.next.value, want = live && s.beat === WARN ? 1 : 0; next.w += (want - next.w) * Math.min(1, dt * (want ? 9 : 5)); next.x = Math.cos(this.nextAim); next.y = Math.sin(this.nextAim); next.z = long * HIGH;
    if (this.flat) {
      this.drawFlat(n, k, long, S.wide);
      // The sand cannot draw where the shadows will be, so rings do.
      if (next.w > 0.05) for (let i = 0; i < k; i++) { const q = sunny.poles.value[i], top = sunny.tops.value[i]; if (q.w > 0.5 && q.w < 1.5 && top.w > -50) this.k.marks.ring(q.x + next.x * next.z, q.y + next.y * next.z, top.z, "#1f4f9e", { width: 0.12, alpha: next.w * 0.9 }); }
    }
    this.water(dt, live);
    // The sun itself: over the sea, closer and closer.
    const late = Math.min(1, s.timer / S.time), noon = live && mad(s, S) ? 1 : 0, wild = on ? Math.min(1, late * 0.45 + noon * 0.4 + (s.beat === WARN ? 0.35 : 0) + (s.beat === JUMP ? 0.5 : 0)) : 0, over = s.phase === "results", up = innerWidth < innerHeight; this.mad += ((over ? 0 : wild) - this.mad) * Math.min(1, dt * 6);
    // In the last seconds the whole beach is on fire.
    this.blaze += (noon * (0.55 + 0.45 * Math.min(1, Math.max(0, (s.timer - S.time + S.noon) / S.noon))) - this.blaze) * Math.min(1, dt * 1.6); sunny.blaze.value = this.blaze;
    const sun = this.sun, warn = s.beat === WARN && live; sun.mad = this.mad; sun.puff = warn ? 1 : 0; this.kind += ((over ? 1 : 0) - this.kind) * Math.min(1, dt * 3); sun.kind = this.kind;
    this.flight += ((live && s.beat === JUMP ? 1 : 0) - this.flight) * Math.min(1, dt * 12);
    this.sunSize = (1.3 + late * 0.55 + noon * 0.25) * (up ? 0.72 : 1); this.sunAt(this.turn, sun.obj.position); sun.obj.position.y += Math.sin(T * 1.3) * 0.12 * CLOSE; sun.obj.scale.setScalar(CLOSE * this.sunSize * (warn ? 1 + 0.09 * Math.sin(T * 26) : 1)); sun.update(dt, this.view);
    this.path.draw(next.w, T, (up ? 0.75 : 1) * CLOSE, this.view, (k, to) => { const h = Math.sin(k * Math.PI); this.sunAt(this.turn + (this.nextAim - this.turn) * k, to); to.y += h * (up ? 0.4 : 0.9) * CLOSE; });
    this.drops.update(dt); this.party(over, s);
    if (live && s.beat === JUMP && !software) { const o = sun.obj.position; F.burst(o.x, o.y, o.z, 2, Math.random() < 0.5 ? "#ffb52e" : "#ff6a1e", { speed: 0.7, up: 0.4, size: 0.27, life: 0.55, gravity: 0, glow: 1.6 }); }
    // Gulls, on wide circles.
    for (let i = 0; i < this.birds.count; i++) { const w = T * (0.11 + i * 0.013) * (i % 2 ? 1 : -1) + i * 2.4, r = R + 1 + (i % 4) * 3.2, x = Math.cos(w) * r * 1.5, z = -R - 9 + Math.sin(w) * r * 0.42 - (i % 3) * 2, h = 5.4 + (i % 3) * 1.1 + Math.sin(T * 0.6 + i) * 0.5, f = Math.atan2(Math.cos(w) * 0.9, -Math.sin(w) * 1.5) + (i % 2 ? 0 : Math.PI); this.q.setFromEuler(this.e.set(i % 2 ? 0.35 : -0.35, -f, 0, "YXZ")); this.birds.setMatrixAt(i, this.m.compose(this.v.set(x, h, z), this.q, this.w.setScalar(1.05))); }
    this.birds.instanceMatrix.needsUpdate = true;
    // Parasols that the wind has taken.
    this.flying = this.flying.filter((f) => { f.t += dt; f.vy += dt * 1.5; f.o.position.x += f.vx * dt; f.o.position.z += f.vz * dt; f.o.position.y += f.vy * dt; f.o.rotation.x += dt * 4.3; f.o.rotation.z += dt * 3.1; if (f.t < 2.6) return true; (f.o.userData.free as () => void)?.(); f.o.removeFromParent(); return false; });
    this.shoes = this.shoes.filter((x) => { x.t -= dt; if (x.vy || x.y > 0) { x.vy -= 16 * dt; x.y += x.vy * dt; if (x.y < 0) { x.y = 0; F.dust(x.o.position.x, x.o.position.z, 3, { color: "#f6d79c", speed: 1.6 }); if (x.vy < -4) sound("plop", 0.3, 0.8); x.vy = x.vy < -2 ? x.vy * -0.42 : 0; } x.o.position.y = x.y; x.o.rotation.x = x.y * 0.5; x.o.rotation.z = x.y * 0.35; } if (x.t > 0 && on) { if (Math.random() < dt * 5) F.smoke(x.o.position.x, x.y + 0.4, x.o.position.z - 0.1, 1, "#6a5a5a", { speed: 0.2, up: 1.6, size: 0.3, life: 0.9, alpha: 0.35 }); return true; } x.o.removeFromParent(); return false; });
    if (live && me?.alive && !me.tag && me.meter > 0.5 && (this.hiss -= dt) < 0) { this.hiss = 0.4; sound("sizzle", (me.meter - 0.4) * 1.5, 0.8 + me.meter * 0.5); if (me.meter > 0.8) navigator.vibrate?.(40); }
    // A parasol ticks before it goes.
    let soon = 9; for (const t of s.things.values()) if (t.kind === "parasol" && t.n === SHAKES) soon = Math.min(soon, Math.ceil(t.v)); if (soon !== this.left) { this.left = soon; if (soon < 4 && live) sound("tick", 0.6, 1.3 - soon * 0.12); }
  }
  /** The big wave, and what it leaves behind. */
  private water(dt: number, live: boolean): void {
    const S = this.k.content().shade.main, w = this.swell, wash = sunny.wash.value; let t: Thing | undefined; for (const o of this.k.state().things.values()) if (o.kind === "wave") t = o;
    if (t && live) {
      const comes = t.n === COMES, u = comes ? 1 - t.v / S.waveWarn : t.n === IN ? t.v / S.waveIn : 0, home = -this.k.state().r - 1.2; w.show += (1 - w.show) * Math.min(1, dt * 6); if (w.z < -90 || comes) w.z = home - 2.6 * (1 - u); else w.z += (t.y - w.z) * Math.min(1, dt * 20);
      w.high += ((comes ? 0.25 + u * 1.15 : 0.12 + 1.15 * u) - w.high) * Math.min(1, dt * 8); sunny.reach.value = t.r; wash.w += ((comes ? 1 : 0) - wash.w) * Math.min(1, dt * 8);
      if (t.n === IN) { wash.y = Math.max(wash.y, w.z); wash.z = 1; this.prints.wipe(w.z); if (!software && Math.random() < dt * 60) this.k.fx.smoke((Math.random() - 0.5) * this.k.state().r * 2.4, 0.5 + w.high * 0.5, w.z, 1, "#f4ffff", { speed: 1.2, up: 1.5, size: 0.4, life: 0.5, alpha: 0.5 }); }
    } else { w.show = Math.max(0, w.show - dt * 2); wash.w *= Math.exp(-6 * dt); if (w.show <= 0) { w.z = -99; w.high = 0; } wash.z = Math.max(0, wash.z - dt / 9); if (wash.z <= 0) wash.y = -99; }
    wash.x = w.z; w.update(this.k.state().r);
  }
  /** Afterwards the sun is in a good mood: the winner gets a cloud and an ice cream. */
  private party(over: boolean, s: ReturnType<Stagehand["state"]>): void {
    if (!over) { this.treat?.removeFromParent(); this.treat = null; this.after = 0; return; }
    let a: Actor | undefined; for (const [id, p] of s.players) if (p.place === 1) a = this.k.actor(id); if (!a) return; this.after += this.k.state().phase === "results" ? 1 / 60 : 0;
    if (!this.treat) { const g = new THREE.Group(), c = this.cloud({ x: 0, y: 0, r: 0.85, n: 0, v: 9 } as Thing), i = this.ice(); (i.userData.fly as THREE.Object3D).visible = false; for (const k of ["ring", "spot"]) (i.userData[k] as THREE.Object3D).visible = false; g.add(c, i); this.root.add(g); this.treat = g; }
    const o = a.hero.obj.position, [c, i] = this.treat.children, T = this.time; this.treat.position.set(o.x, o.y, o.z); const in_ = Math.max(0.001, Math.min(1, (this.after - 1.2) * 2.5)); this.treat.scale.setScalar(in_); c.position.set(0, 2.75 + (1 - in_) * 3 + Math.sin(T * 1.8) * 0.1, -0.5); c.scale.setScalar(0.8); i.position.set(1.05, 0.7 + Math.sin(T * 3) * 0.1, 0.35); i.scale.setScalar(0.9); i.rotation.z = -0.15;
  }
  private tops = new WeakMap<Thing, Canopy>();
  private drawFlat(n: number, k: number, long: number, wide: number): void {
    const f = this.flat!, c = Math.cos(this.turn), s = Math.sin(this.turn);
    f.people.forEach(([bar, end], i) => { bar.visible = end.visible = i < n; if (i >= n) return; const p = sunny.folk.value[i], l = (long - wide * HEAD) * p.z; bar.position.set(p.x + (c * l) / 2, 0.03, p.y + (s * l) / 2); bar.rotation.y = -this.turn; bar.scale.set(l, 1, wide * 2 * p.z); end.position.set(p.x + c * l, 0.032, p.y + s * l); end.scale.setScalar(wide * HEAD * p.z); });
    f.tops.forEach((m, i) => { const t = sunny.tops.value[Math.floor(i / 3)], l = LUMPS[i % 3], cloud = t.w < -50; m.visible = Math.floor(i / 3) < k && (cloud || i % 3 === 0); if (m.visible) { m.position.set(t.x + (cloud ? l[0] * t.z : 0), 0.034, t.y); m.scale.setScalar(t.z * (cloud ? l[1] : 1)); } });
  }

  override event(f: Fx): boolean {
    const F = this.k.fx;
    if (f.k === "out") {
      // Two shoes that still smoke.
      for (const z of [-0.2, 0.2]) { const g = new THREE.Group(), one = shoe(this.k.color(f.id)); one.scale.setScalar(1.35); g.add(one); g.position.set(f.x - Math.sin(f.a) * z, 0.6, f.y + Math.cos(f.a) * z); g.rotation.y = -f.a + z * 1.6; g.userData.free = one.userData.free; this.root.add(g); this.shoes.push({ o: g, t: 7, y: 0.6, vy: 4 + z * 6 }); }
      const mine = f.id === this.k.me; sound("sizzle", mine ? 1.2 : 0.7, 0.6); play("smash", mine ? 0.9 : 0.4); sound("whistle", mine ? 0.7 : 0.3, 1.5);
      F.burst(f.x, 1, f.y, 14, "#ff8a2a", { speed: 4, up: 6, size: 0.22, life: 0.5, glow: 1.6 }); for (let i = 0; i < 7; i++) F.smoke(f.x + Math.sin(i * 2) * 0.12, 1 + i * 0.7, f.y - 0.2, 1, i < 3 ? "#ff9a5a" : "#5a4a4c", { speed: 0.4, up: 2.5 + i * 0.4, size: 0.62 - i * 0.05, life: 0.7 + i * 0.12, alpha: 0.5 }); F.glow(f.x, 1, f.y, 3, "#ff9a3a", 0.25); return false; }
    if (f.k !== "do") return false;
    const near = f.id === this.k.me ? 1 : this.k.near(f.x, f.y) * 0.5, mine = f.id === this.k.me;
    if (f.what === "push" || f.what === "miss") { this.k.actor(f.id)?.hero.act("throw"); play(f.what === "push" ? "hit" : "dash", near); F.dust(f.x, f.y, 3, { color: "#f6d79c", a: f.a + Math.PI, cone: 1, speed: 3 }); if (f.what === "push") F.star(f.x + Math.cos(f.a) * 0.8, 1, f.y + Math.sin(f.a) * 0.8, 1); }
    if (f.what === "scorch") { sound("sizzle", near * 1.1, 1.3); F.ring(f.x, f.y, 1.3, "#ff4a12", 0.4); F.smoke(f.x, 0.3, f.y, 5, "#ffffff", { speed: 2, up: 1.6, size: 0.35, life: 0.6, alpha: 0.5 }); if (mine) { F.shake(0.2); navigator.vibrate?.(60); } }
    if (f.what === "lens") { play("boo", near * 0.7); sound("ding", near * 0.6, 0.7); }
    if (f.what === "swell") { sound("whoom", 0.8, 0.5); sound("whistle", 0.35, 0.8); }
    if (f.what === "wave") { sound("whoom", 1.2, 0.8); play("fall", 0.8, 0.5); F.shake(0.3); }
    if (f.what === "splash") { sound("plop", mine ? 1 : 0.4, 0.8); F.burst(f.x, 0.8, f.y, 9, "#bff4ff", { speed: 5, up: 6, size: 0.2, life: 0.6 }); F.smoke(f.x, 0.8, f.y, 3, "#f0ffff", { speed: 2, up: 2.5, size: 0.5, life: 0.6, alpha: 0.6 }); if (mine) navigator.vibrate?.(60); }
    if (f.what === "lift") { play("throw", 0.7, 0.7); sound("whoom", 0.5, 1.8); F.dust(f.x, f.y, 9, { color: "#f6d79c", speed: 4 }); }
    if (f.what === "plant") { play("hit", 0.6, 0.6); F.dust(f.x, f.y, 12, { color: "#f6d79c", speed: 4 }); F.ring(f.x, f.y, 1.2, "#fff1dc", 0.35); }
    if (f.what === "revenge") { sound("ding", mine ? 1 : 0.6, 1.4); F.ring(f.x, f.y, 2.2, "#fff1a8", 0.6); F.burst(f.x, 1, f.y, 14, "#ffe37a", { speed: 4, up: 6, size: 0.22, life: 0.7, glow: 1.5 }); }
    if (f.what === "warn") { this.nextAim = f.a; sound("whistle", 0.35, 1.9); sound("tick", 0.8, 0.8); }
    if (f.what === "jump") { sound("whoom", 1, 1.5); play("throw", 0.6, 0.6); F.shake(0.12); }
    if (f.what === "ice") sound("ding", 0.55, 1.25);
    if (f.what === "land") { sound("plop", 0.6, 1.2); F.dust(f.x, f.y, 6, { color: "#f6d79c", speed: 3 }); F.ring(f.x, f.y, 1.6, "#ff5a9a", 0.4); }
    if (f.what === "lick") { sound("plop", near, 1.6); sound("ding", mine ? 0.7 : near * 0.4, 1.7); for (const c of ["#ff86ae", "#fff4e4", "#8fe3ff"]) F.burst(f.x, 1.2, f.y, 9, c, { speed: 4, up: 5, size: 0.24, life: 0.7 }); F.smoke(f.x, 1, f.y, 8, "#dff8ff", { speed: 2, up: 1.5, size: 0.7, life: 0.8, alpha: 0.6 }); F.ring(f.x, f.y, 1.8, "#8fe3ff", 0.45); }
    if (f.what === "close") {
      play("fall", 0.7, 1.4); play("throw", 0.5, 0.7); F.dust(f.x, f.y, 10, { color: "#f6d79c", speed: 5 });
      const pair = CLOTHS[(this.lively++ + 3) % CLOTHS.length]; let c: Canopy | undefined, o: THREE.Object3D | undefined; for (const q of this.root.children) if (q.userData.top && Math.hypot(q.position.x - f.x, q.position.z - f.y) < 0.05) { o = q; c = q.userData as Canopy; }
      const g = canopy(c ? c.dye : pair[0], "#fff1dc"), fly = new THREE.Group(), sheet = new THREE.Mesh(g, cloth()); sheet.scale.set(1.45, 1.5, 1.45); sheet.castShadow = true; fly.add(sheet); put(fly, G.tube, mat("#fff6ea"), 0, -0.9, 0, [0.05, 2.2, 0.05]); fly.position.set(f.x, TOP, f.y); fly.userData.free = () => g.dispose(); if (o) o.visible = false;
      this.root.add(fly); this.flying.push({ o: fly, vx: 3.5 + Math.random() * 3, vz: -9, vy: 3.5, t: 0 });
    }
    return true;
  }
  /** How hot somebody is. Only you, and whoever is in trouble. */
  override plate(p: Player): string { return p.alive && (p.meter > 0.6 || p === this.k.state().players.get(this.k.me)) ? `${Math.round(37 + p.meter * 13)}°` : ""; }
  override haunt(): [string, string] { return ["Burn", "Hold a burning glass over somebody. If they burn, you are back"]; }
  override buttons(): [string, string] { return ["Push", ""]; }
  override how(): [string, string] { return ["Push somebody out of the shade", ""]; }
  override ready(p: Player): number { return 1 - p.dashCd / this.k.content().shade.main.pause; }
  override status(p?: Player): string {
    const s = this.k.state(), S = this.k.content().shade.main;
    if (!p?.alive || s.phase !== "playing") return "";
    let wave: Thing | undefined, wind = false, ice = false; for (const t of s.things.values()) { if (t.kind === "wave") wave = t; else if (t.kind === "ice") ice = true; else if (t.kind === "parasol" && t.n) wind = true; }
    if (s.beat === WARN || s.beat === JUMP) return "The sun jumps! Run!";
    if (wave && wave.n === COMES) return "A big wave! It cools you down";
    if (S.time - s.timer < S.zenith) return "No shade left! Hold on!";
    if (mad(s, S)) return "The sun goes mad!";
    return !p.tag && p.meter > 0.65 ? "You are burning!" : s.timer < 5 ? "Your own shadow doesn't count" : wind ? "The wind takes the parasols" : ice ? "Ice cream cools you down" : "";
  }
}
