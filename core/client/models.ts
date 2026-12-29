import * as THREE from "three";
import { loadModel } from "./download.ts";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fuse } from "./fuse.ts";
import { solid, type Solid } from "./device.ts";
import { Face } from "./face.ts";
import type { SkinDef } from "../shared/common.ts";
import { gunKind, type Act, type Body, type GunKind, type GunLook, type Pose } from "./look.ts";

const SUITS = ["rogue", "knight", "barbarian", "mage"] as const;
const SCALE = 0.7;

interface Suit { scene: THREE.Group; map: THREE.Texture }
const suits = new Map<string, Suit>();
const hats = new Map<string, { node: THREE.Mesh; map: THREE.Texture }>();
let clips: Record<string, THREE.AnimationClip> = {};
let loading: Promise<void> | null = null;

/**
 * Keeps the painted light and dark of the original texture but none of its colours, so suits can take any player colour.
 * It only has flat colours and slow gradients, so a quarter of the size looks the same.
 */
function toGrey(map: THREE.Texture): THREE.Texture {
  const img = map.image as ImageBitmap, c = document.createElement("canvas");
  c.width = img.width / 4; c.height = img.height / 4;
  const g = c.getContext("2d")!; g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const l = (d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11) / 255;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 255 * Math.min(1, 0.5 + l * 0.72);
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const UPPER = /^(spine|chest|upperarm|lowerarm|wrist|hand|head)/;
const part = (clip: THREE.AnimationClip, upper: boolean) => new THREE.AnimationClip(clip.name + (upper ? ":up" : ":low"), clip.duration, clip.tracks.filter((t) => UPPER.test(t.name) === upper));

/** Arms and legs always share one material, so draw them as one piece. */
function joinLimbs(scene: THREE.Object3D): void {
  const limbs: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh && /_(Arm|Leg)/.test(o.name)) limbs.push(o); });
  const geo = limbs.length > 1 && mergeGeometries(limbs.map((l) => l.geometry as THREE.BufferGeometry));
  if (!geo) return;
  limbs[0].geometry = geo;
  for (const l of limbs.slice(1)) l.removeFromParent();
}

/** Lift the brow over the lights. The chin guard, ears and top of the hat stay put. */
function clearVisor(hat: THREE.Mesh): void {
  const g = hat.geometry.clone(), p = g.getAttribute("position"), ease = THREE.MathUtils.smoothstep;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), front = ease(p.getZ(i), 0.26, 0.54), brow = ease(y, 0.22, 0.42) * (1 - ease(y, 0.56, 0.98));
    p.setY(i, y + 0.15 * front * brow);
  }
  g.computeVertexNormals(); hat.geometry = g;
}

/** Loads the characters once. Body parts and animations: KayKit Adventurers by Kay Lousberg (CC0). */
export function loadModels(): Promise<void> {
  return (loading ??= (async () => {
    await Promise.all(SUITS.map(async (name) => {
      const gltf = await loadModel(`/models/${name}.glb`);
      let map: THREE.Texture | null = null;
      gltf.scene.traverse((o) => { if (o instanceof THREE.Mesh) map ??= toGrey((o.material as THREE.MeshStandardMaterial).map!); });
      gltf.scene.traverse((o) => {
        const hat = o.name === "Mage_Hat" ? "wizard" : o.name === "Barbarian_Hat" ? "bear" : o.name === "Knight_Helmet" ? "helmet" : "";
        if (hat && o instanceof THREE.Mesh) {
          if (hat !== "wizard") clearVisor(o);
          hats.set(hat, { node: o, map: map! });
        }
      });
      for (const h of hats.values()) if (h.map === map) h.node.removeFromParent();
      joinLimbs(gltf.scene);
      suits.set(name, { scene: gltf.scene, map: map! });
      if (gltf.animations.length) {
        const by = (n: string) => gltf.animations.find((a) => a.name === n)!;
        clips = {
          idle: part(by("Idle"), false), run: part(by("Running_A"), false), left: part(by("Running_Strafe_Left"), false), right: part(by("Running_Strafe_Right"), false), back: part(by("Walking_Backwards"), false),
          aim: part(by("2H_Ranged_Aiming"), true), shoot: part(by("2H_Ranged_Shoot"), true), reload: part(by("2H_Ranged_Reload"), true), throw: part(by("Throw"), true), hit: part(by("Hit_A"), true),
          rest: part(by("Idle"), true), stride: part(by("Running_A"), true), dash: by("Dodge_Forward"), fall: by("Jump_Idle"), land: by("Jump_Land"), cheer: by("Cheer"),
        };
      }
    }));
  })().catch((e) => { loading = null; throw e; }));
}

// ---------------------------------------------------------------- parts we add ourselves

const box = new THREE.BoxGeometry(1, 1, 1), sphere = new THREE.SphereGeometry(1, 24, 18);
const cone = (r: number, h: number, sides = 16) => new THREE.ConeGeometry(r, h, sides);
const tube = (r1: number, r2: number, h: number, sides = 20) => new THREE.CylinderGeometry(r1, r2, h, sides);
const barrel = tube(1, 1, 1, 14).rotateX(Math.PI / 2);
const G = {
  brim: tube(0.45, 0.45, 0.05), stack: tube(0.29, 0.27, 0.42), dome: new THREE.SphereGeometry(0.44, 20, 10, 0, 6.3, 0, 1.45),
  band: tube(0.3, 0.26, 0.17, 10), spike: cone(0.075, 0.2, 6), horn: cone(0.1, 0.42, 10), stick: tube(0.025, 0.025, 0.4, 8),
  party: cone(0.25, 0.55), halo: new THREE.TorusGeometry(0.3, 0.05, 10, 32).rotateX(Math.PI / 2), ear: new THREE.CapsuleGeometry(0.075, 0.38, 6, 12),
};
const HELMETS: Record<SkinDef["shape"], { geo: THREE.BufferGeometry; s: [number, number, number]; top: number; front: number }> = {
  capsule: { geo: sphere, s: [0.5, 0.5, 0.5], top: 0.92, front: 0.24 },
  ball: { geo: sphere, s: [0.6, 0.5, 0.56], top: 0.92, front: 0.29 },
  cone: { geo: sphere, s: [0.46, 0.6, 0.47], top: 1.02, front: 0.22 },
  box: { geo: new THREE.CapsuleGeometry(0.5, 0.5, 2, 4).rotateY(Math.PI / 4), s: [1.02, 0.62, 1.02], top: 0.9, front: 0.2 },
};
// The square shell is a rotated four-sided capsule. Its scale is not its radius.
const halfWidth = (shape: SkinDef["shape"]) => shape === "box" ? 0.415 : HELMETS[shape].s[0];

type Mat = Solid;
type Add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, s?: [number, number, number]) => THREE.Mesh;

/** Guns point along +z, with the grip at the origin. */
export function buildGun(kind: GunKind, add: Add, dark: Mat, glow: Mat): void {
  add(box, dark, 0, -0.04, 0, [0.11, 0.24, 0.13]);
  switch (kind) {
    case "blaster":
      add(box, dark, 0, 0.12, 0.2, [0.17, 0.2, 0.6]); add(barrel, dark, 0, 0.13, 0.6, [0.06, 0.06, 0.34]); add(box, glow, 0, 0.23, 0.2, [0.07, 0.04, 0.44]); add(barrel, glow, 0, 0.13, 0.78, [0.075, 0.075, 0.06]);
      break;
    case "minigun":
      add(barrel, dark, 0, 0.12, 0.14, [0.19, 0.19, 0.46]);
      for (let i = 0; i < 6; i++) add(barrel, dark, Math.cos(i * 1.047) * 0.11, 0.12 + Math.sin(i * 1.047) * 0.11, 0.62, [0.04, 0.04, 0.6]);
      add(barrel, glow, 0, 0.12, 0.42, [0.205, 0.205, 0.07]); add(barrel, glow, 0, 0.12, 0.86, [0.165, 0.165, 0.05]);
      break;
    case "sniper":
      add(box, dark, 0, 0.11, 0.12, [0.14, 0.17, 0.7]); add(barrel, dark, 0, 0.13, 0.86, [0.045, 0.045, 0.9]); add(barrel, dark, 0, 0.29, 0.16, [0.065, 0.065, 0.34]); add(barrel, glow, 0, 0.29, 0.34, [0.06, 0.06, 0.03]);
      add(box, glow, 0, 0.11, 0.2, [0.155, 0.045, 0.44]); add(barrel, glow, 0, 0.13, 1.3, [0.07, 0.07, 0.09]);
      break;
    case "shotgun":
      add(box, dark, 0, 0.11, 0.08, [0.2, 0.2, 0.46]);
      for (const s of [-1, 1]) add(barrel, dark, s * 0.075, 0.14, 0.52, [0.075, 0.075, 0.56]);
      add(box, glow, 0, 0.02, 0.5, [0.17, 0.1, 0.24]); add(box, glow, 0, 0.14, 0.79, [0.32, 0.05, 0.05]);
      break;
    case "launcher":
      add(barrel, dark, 0, 0.17, 0.24, [0.17, 0.17, 0.95]); add(barrel, glow, 0, 0.17, 0.7, [0.215, 0.215, 0.12]); add(barrel, glow, 0, 0.17, -0.22, [0.2, 0.2, 0.08]); add(box, dark, 0, 0.38, 0.2, [0.05, 0.1, 0.2]);
      break;
  }
}

type Clip = "rest" | "idle" | "run" | "left" | "right" | "back" | "stride" | "aim" | "shoot" | "reload" | "throw" | "hit" | "dash" | "fall" | "land" | "cheer";
const MOVES: Clip[] = ["idle", "run", "left", "right", "back"], ARMS: Clip[] = ["rest", "stride", "aim", "shoot", "reload", "throw", "hit"], FULL: Clip[] = ["dash", "fall", "land", "cheer"];

/** KayKit body and animations, with our own coloured suit, helmet, face, hat and gun. */
export class ModernBody implements Body {
  readonly obj = new THREE.Group();
  readonly face: Face;
  private pivot = new THREE.Group();
  private rig: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private actions = {} as Record<Clip, THREE.AnimationAction>;
  private weights = {} as Record<Clip, number>;
  private mats: Mat[] = [];
  private tinted: Mat[] = [];
  private hand: THREE.Object3D;
  private head: THREE.Object3D;
  private restHead: THREE.Quaternion;
  private nod = 0; private tilt = 0;
  private gun: THREE.Group | null = null;
  private gunKey = "";
  private freeGun = () => {};
  private freeHead = () => {};
  private dark: Mat;
  private glow: Mat;
  private once: { clip: Clip; left: number } | null = null;
  private land = 0;
  private wasDashing = false;
  private pop = 0;

  constructor(color: string, def: SkinDef) {
    const suit = suits.get(def.suit) ?? suits.get("rogue")!;
    this.rig = clone(suit.scene);
    this.obj.add(this.pivot);
    this.pivot.add(this.rig);
    const mat = (c: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}): Mat => {
      const m = solid({ color: c, roughness: 0.5, ...o });
      this.mats.push(m);
      return m;
    };
    const shiny = def.metal ? { roughness: 0.25, metalness: 0.75 } : { roughness: 0.42, metalness: 0.05 };
    const main = mat(color, { map: suit.map, ...shiny }), shell = mat(color, shiny);
    const limbs = mat(new THREE.Color(color).lerp(new THREE.Color("#1d2338"), 0.72), { map: suit.map, roughness: 0.6 }), accent = mat(def.accent, { side: THREE.DoubleSide });
    this.tinted = [main, shell, limbs];
    this.dark = mat("#262d42", { roughness: 0.35, metalness: 0.5 });
    this.glow = mat("#ffffff", { emissiveIntensity: 0.9 });
    const glass = mat("#0b0e1a", { roughness: 0.08, metalness: 0.4 }), light = mat("#ffffff", { emissive: "#dff6ff", emissiveIntensity: 1.6 });

    // SkeletonUtils clones a skeleton per mesh. Share the bone texture within this
    // character so the torso and limbs only upload their pose once per frame.
    let skeleton: THREE.Skeleton | undefined;
    this.rig.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (o instanceof THREE.SkinnedMesh) {
        const first = skeleton;
        if (!first) skeleton = o.skeleton;
        else if (first.boneInverses === o.skeleton.boneInverses && first.bones.every((b, i) => b === o.skeleton.bones[i])) o.skeleton = first;
      }
      o.castShadow = true;
      o.frustumCulled = false;
      o.material = /Cape/.test(o.name) ? accent : /Body/.test(o.name) ? main : limbs;
      if (/Cape/.test(o.name)) o.visible = def.cape;
    });
    const bone = (n: string) => this.rig.getObjectByName(n)!;
    this.hand = bone("handslotr");
    const helmet = new THREE.Group(), H = HELMETS[def.shape];
    this.face = new Face(def.face, halfWidth(def.shape) * 0.82, H.front);
    // Keep the eyes first in the glow mesh. An antenna can share the rest of it.
    this.adder(helmet)(this.face.geometry, light, 0, 0, 0);
    this.buildHead(helmet, def, shell, glass, light, accent, mat);
    this.freeHead = fuse(helmet, (m) => m !== glass && m !== light);
    for (const o of helmet.children) if (o instanceof THREE.Mesh && o.material === light) this.face.bind(o.geometry);
    this.head = bone("head"); this.restHead = this.head.quaternion.clone();
    this.head.add(helmet);

    this.mixer = new THREE.AnimationMixer(this.rig);
    for (const k of [...MOVES, ...ARMS, ...FULL]) {
      const a = this.mixer.clipAction(clips[k]);
      a.play();
      a.setEffectiveWeight(0);
      this.actions[k] = a;
      this.weights[k] = 0;
    }
    this.actions.idle.time = Math.random();
  }

  private adder(to: THREE.Object3D): Add {
    return (geo, m, x, y, z, s = [1, 1, 1]) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.scale.set(...s);
      mesh.castShadow = true;
      to.add(mesh);
      return mesh;
    };
  }

  private buildHead(head: THREE.Object3D, def: SkinDef, shell: Mat, glass: Mat, light: Mat, accent: Mat, mat: (c: string, o?: THREE.MeshStandardMaterialParameters) => Mat): void {
    const H = HELMETS[def.shape], wide = halfWidth(def.shape), add = this.adder(head), y = 0.44;
    add(H.geo, shell, 0, y, 0, H.s);
    add(sphere, glass, 0, y - 0.02, H.front, [wide * 0.82, 0.31, 0.32]);
    for (const s of [-1, 1]) add(barrel, this.dark, s * wide * 0.96, y, 0, [0.13, 0.13, 0.09]).rotation.y = Math.PI / 2;

    const model = hats.get(def.hat);
    if (model) {
      const hat = model.node.clone();
      // Hoods and helmets cover the whole head, so they keep the player's colour.
      const covers = def.hat !== "wizard";
      hat.material = covers ? mat(`#${shell.color.clone().lerp(accent.color, 0.25).getHexString()}`, { map: model.map, side: THREE.DoubleSide }) : accent;
      if (!covers) accent.map = model.map;
      hat.castShadow = true;
      if (def.hat === "wizard") { hat.position.y += 0.4; hat.scale.multiplyScalar(0.62); }
      if (def.hat === "helmet") hat.scale.multiplyScalar(1.04);
      head.add(hat);
      return;
    }
    // Simple hats are modelled facing +x.
    const g = new THREE.Group(), top = 0;
    g.rotation.y = -Math.PI / 2;
    g.scale.setScalar(1.25);
    g.position.y = H.top;
    head.add(g);
    const put = this.adder(g);
    switch (def.hat) {
      case "cap": put(G.dome, accent, 0, -0.33, 0); put(box, accent, 0.46, -0.2, 0, [0.34, 0.05, 0.46]).rotation.z = -0.12; break;
      case "tophat": put(G.brim, accent, 0, top - 0.04, 0); put(G.stack, accent, 0, top + 0.18, 0); break;
      case "crown":
        if (accent instanceof THREE.MeshStandardMaterial) { accent.metalness = 0.6; accent.roughness = 0.25; }
        put(G.band, accent, 0, top + 0.02, 0);
        for (let i = 0; i < 5; i++) put(G.spike, accent, Math.cos(i * 1.2566) * 0.24, top + 0.18, Math.sin(i * 1.2566) * 0.24);
        break;
      case "horns": for (const s of [-1, 1]) put(G.horn, accent, 0, top - 0.02, s * 0.36, [1.4, 1.2, 1.4]).rotation.x = s * 0.6; break;
      case "antenna": put(G.stick, accent, 0, top + 0.14, 0); put(sphere, light, 0, top + 0.38, 0, [0.09, 0.09, 0.09]); break;
      case "mohawk": for (let i = 0; i < 6; i++) put(box, accent, 0.3 - i * 0.13, top + 0.04 - (i - 2.2) ** 2 * 0.018, 0, [0.12, 0.36, 0.09]); break;
      case "party": put(G.party, accent, 0, top + 0.2, 0); put(sphere, mat("#ffffff"), 0, top + 0.49, 0, [0.08, 0.08, 0.08]); break;
      case "halo": put(G.halo, accent, 0, top + 0.26, 0); accent.emissive.set(def.accent); accent.emissiveIntensity = 0.8; break;
      case "bunny": for (const s of [-1, 1]) put(G.ear, accent, -0.05, top + 0.18, s * 0.17).rotation.x = s * 0.2; break;
    }
  }

  private setGun(w?: GunLook): void {
    const kind = gunKind(w), color = w?.color ?? "#dddddd", key = kind + color;
    if (key === this.gunKey) return;
    this.gunKey = key;
    if (this.gun) { this.hand.remove(this.gun); this.freeGun(); }
    this.gun = new THREE.Group();
    this.gun.scale.setScalar(1.15);
    this.glow.color.set(color);
    this.glow.emissive.set(color);
    buildGun(kind, this.adder(this.gun), this.dark, this.glow);
    this.freeGun = fuse(this.gun, (m) => m === this.dark);
    this.hand.add(this.gun);
  }

  act(a: Act): void {
    const start = (clip: Clip, time: number, from: number, speed: number) => {
      this.once = { clip, left: time };
      this.actions[clip].time = from;
      this.actions[clip].timeScale = speed;
    };
    if (a === "spawn") { this.pop = 0; this.land = 0.35; this.actions.land.time = 0; this.actions.land.timeScale = 1.6; }
    if (a === "shot" && this.once?.clip !== "throw") start("shoot", 0.22, 0.08, 1.6);
    if (a === "throw") start("throw", 0.42, 0.45, 1.9);
    if (a === "hit") start("hit", 0.24, 0, 2);
  }

  pose(p: Pose): void {
    this.setGun(p.weapon);
    if (this.gun) this.gun.visible = !p.bare;
    const dt = p.dt, speed = Math.hypot(p.vx, p.vy), A = this.actions, want = {} as Record<Clip, number>;
    if (this.once && (this.once.left -= dt) <= 0) this.once = null;
    this.land = Math.max(0, this.land - dt);
    this.pop = Math.min(1, this.pop + dt * 6);

    const full: Clip | null = p.fall > 0 ? "fall" : p.dashing ? "dash" : p.cheer ? "cheer" : this.land > 0 ? "land" : null;
    if (p.dashing && !this.wasDashing) { A.dash.time = 0.06; A.dash.timeScale = 1.5; }
    this.wasDashing = p.dashing;
    if (full) want[full] = 1;
    else {
      // Legs follow the movement while the upper body keeps aiming.
      const go = Math.min(1, speed / 2.5), rel = Math.atan2(p.vy, p.vx) - p.aim, f = Math.cos(rel), s = Math.sin(rel), sum = Math.abs(f) + Math.abs(s) || 1;
      want.idle = 1 - go;
      want.run = (go * Math.max(0, f)) / sum;
      want.back = (go * Math.max(0, -f)) / sum;
      want.right = (go * Math.max(0, s)) / sum;
      want.left = (go * Math.max(0, -s)) / sum;
      if (p.bare && !this.once && !p.reloading) {
        // Empty hands swing in time with the feet. Aiming and throwing still own both arms.
        want.stride = p.air ? 0 : want.run; want.rest = 1 - want.stride;
      } else want[this.once?.clip ?? (p.reloading ? "reload" : "aim")] = 1;
      if (p.air) { want.fall = 0.8; for (const k of MOVES) want[k] = 0; }
      const pace = Math.max(0.6, Math.min(2.2, speed / 4.4));
      A.stride.timeScale = A.run.timeScale = A.left.timeScale = A.right.timeScale = pace;
      A.back.timeScale = pace * 1.5;
    }
    for (const k in A) {
      const c = k as Clip;
      this.weights[c] += ((want[c] ?? 0) - this.weights[c]) * Math.min(1, dt * (c === "dash" || c === "shoot" ? 40 : 16));
      A[c].setEffectiveWeight(this.weights[c] < 0.004 ? 0 : this.weights[c]);
    }
    // The mixer can skip a joint that is still. Take off the last nod first.
    this.head.quaternion.copy(this.restHead);
    this.mixer.update(dt); this.restHead.copy(this.head.quaternion);
    const feeling = p.expression ?? (p.fall > 0 ? "sad" : p.cheer ? "joy" :
      this.once?.clip === "hit" || p.flash > 0.35 || p.air ? "surprise" :
      p.dashing || this.once ? "focus" : "calm");
    this.face.update(dt, feeling);
    const nod = feeling === "sad" ? 0.23 : feeling === "surprise" ? -0.15 :
      feeling === "victory" ? -0.1 : feeling === "focus" ? 0.055 : 0;
    const tilt = feeling === "wink" ? 0.135 : feeling === "sad" ? -0.08 : 0;
    const k = 1 - Math.exp(-dt * (feeling === "surprise" ? 21 : 10));
    this.nod += (nod - this.nod) * k; this.tilt += (tilt - this.tilt) * k;
    this.head.rotateX(this.nod).rotateZ(this.tilt);

    const face = p.dashing ? p.dashDir : p.aim, squash = p.flash * 0.18;
    this.rig.rotation.y = Math.PI / 2 - face;
    const s = SCALE * p.size * (0.4 + 0.6 * this.pop * (2 - this.pop));
    this.rig.scale.set(s * (1 + squash), s * (1 - squash), s * (1 + squash));
    // Tumble while falling, lean into running.
    const lean = Math.min(0.16, speed * 0.014), dir = Math.atan2(p.vy, p.vx);
    if (p.fall > 0) this.pivot.quaternion.setFromAxisAngle(new THREE.Vector3(0.6, 0, 0.8), p.fall * 7);
    else this.pivot.quaternion.setFromAxisAngle(new THREE.Vector3(Math.sin(dir), 0, -Math.cos(dir)), speed > 0.5 ? lean : 0);
    this.pivot.position.y = p.fall > 0 ? -14 * p.fall * p.fall : 0;
    if (this.gun) this.gun.position.z = -p.kick * 0.22;
    for (const m of this.tinted) m.emissive.setScalar(p.flash * 0.9);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.rig);
    this.rig.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose(); });
    this.freeHead();
    this.freeGun();
    for (const m of this.mats) m.dispose();
  }
}
