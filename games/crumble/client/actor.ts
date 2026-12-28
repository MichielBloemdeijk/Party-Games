import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { Body, GunKind, Pose } from "../../../core/client/look.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { rim } from "../../../core/client/shade.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { glove, gun } from "./guns.ts";
import { capHat, eyes, scared, topOf, visor } from "./head.ts";
import { Mold, S, type Add } from "./mold.ts";

const SPOT = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const spotLook = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, vertexShader: "varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 p; void main() { float r = dot(p, p); if (r > 1.) discard; gl_FragColor = vec4(.03, .02, .08, .5 * (1. - r) * (1. - r)); }" });

/** What the body does on top of its normal movement. All of it goes from 0 to 1. */
export interface Mood {
  /** Fists up in the air, just before they come down. */ raise: number;
  /** Kicks and waves, with a face that screams. */ panic: number;
  /** Bare fists instead of the gun. */ fists: number;
  /** How far the crown is on their head. It takes the place of the hat. */ crown: number;
}
export interface Fighter extends Body { readonly mood: Mood; readonly kind: GunKind }

/** How somebody with this gun is built and stands: how wide, how tall, how far they lean, and how much they hop. */
const STANCE: Record<GunKind, { wide: number; tall: number; lean: number; hop: number }> = {
  blaster: { wide: 1, tall: 1, lean: 0, hop: 0 }, minigun: { wide: 1.17, tall: 0.97, lean: -0.1, hop: 0 }, sniper: { wide: 0.9, tall: 0.95, lean: 0.26, hop: 0 }, shotgun: { wide: 1.02, tall: 0.95, lean: 0.12, hop: 0.09 }, launcher: { wide: 1.12, tall: 1.03, lean: -0.06, hop: 0 },
};

type On = (bone: string, build: (add: Add) => void) => void;
/** What somebody carries besides their gun, so that you see from any side what is coming at you. */
function gear(on: On, kind: GunKind): void {
  const steel = "#4a5170", { puck, box, ball, ring, cone, pill } = S, side: [number, number, number] = [Math.PI / 2, 0, Math.PI / 2], back: [number, number, number] = [Math.PI / 2, 0, 0];
  if (kind === "minigun") {
    // A drum of bullets on the back, and armour on the shoulders.
    const brass = "#ffb52e", red = "#d8453a";
    on("chest", (add) => { add(puck(0.36, 0.5, 0.05, 20), steel, 0, 0.16, -0.44, { turn: side }); add(puck(0.38, 0.12, 0.03, 20), red, 0, 0.16, -0.44, { turn: side, gloss: 0.6 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; add(puck(0.065, 0.62, 0.02, 8), brass, 0, 0.16 + Math.sin(a) * 0.28, -0.44 + Math.cos(a) * 0.28, { turn: [0, 0, Math.PI / 2], gloss: 0.8 }); } for (const v of [-1, 1]) { add(ball, red, v * 0.42, 0.3, -0.02, { s: [0.25, 0.2, 0.27], gloss: 0.6 }); add(ring, steel, v * 0.43, 0.22, -0.02, { s: [0.22, 0.24, 0.14], turn: [Math.PI / 2, 0, 0] }); add(ball, brass, v * 0.56, 0.4, -0.02, { s: 0.07, gloss: 0.8 }); } });
  } else if (kind === "sniper") {
    // A long scarf, and a scope over one eye.
    const cloth = "#25c9c0", deep = "#168d92";
    on("chest", (add) => { add(ring, cloth, 0, 0.34, 0.02, { s: [0.3, 0.3, 0.42], turn: back, gloss: 0 }); add(box(0.24, 0.7, 0.07, 0.03), cloth, 0.12, 0.05, -0.42, { turn: [0.5, 0, 0.16], gloss: 0 }); add(box(0.25, 0.08, 0.075, 0.02), deep, 0.17, -0.19, -0.55, { turn: [0.5, 0, 0.16], gloss: 0 }); add(box(0.2, 0.5, 0.07, 0.03), deep, -0.1, 0.1, -0.42, { turn: [0.62, 0, -0.22], gloss: 0 }); });
    on("head", (add) => { add(puck(0.12, 0.2, 0.03, 18), steel, 0.24, 0.5, 0.5, { turn: back }); add(puck(0.13, 0.05, 0.015, 18), "#7c86b4", 0.24, 0.5, 0.6, { turn: back }); add(puck(0.085, 0.05, 0.01, 16), "#aafff2", 0.24, 0.5, 0.61, { turn: back, glow: 1.2 }); add(box(0.05, 0.05, 0.5, 0.015), steel, 0.4, 0.52, 0.22, { turn: [0, 0.35, 0] }); });
  } else if (kind === "shotgun") {
    // One huge glove, and a headband that flies behind.
    const red = "#f0384a";
    on("handl", (add) => glove(add, red, -1, 1.08));
    on("head", (add) => { add(ring, red, 0, 0.62, 0, { s: [0.385, 0.385, 0.32], turn: back, gloss: 0 }); add(ball, red, 0, 0.6, -0.5, { s: 0.09, gloss: 0 }); add(box(0.16, 0.6, 0.06, 0.03), red, 0.12, 0.5, -0.66, { turn: [0.75, 0, 0.3], gloss: 0 }); add(box(0.14, 0.46, 0.06, 0.03), "#b81f3a", -0.1, 0.52, -0.64, { turn: [0.95, 0, -0.35], gloss: 0 }); });
  } else if (kind === "launcher") {
    // Spare rockets on the back.
    const pink = "#ff5fc4", white = "#fdf3ff";
    on("chest", (add) => { add(box(0.62, 0.36, 0.2, 0.05), steel, 0, 0.1, -0.34); for (const v of [-1, 1]) { const x = v * 0.24, t = -v * 0.24; add(puck(0.13, 0.66, 0.03, 16), white, x * 1.25, 0.3, -0.5, { turn: [0, 0, t], gloss: 0.6 }); add(cone, pink, x * 1.25 + v * 0.115, 0.76, -0.5, { s: [0.15, 0.3, 0.15], turn: [0, 0, t], gloss: 0.6 }); add(puck(0.15, 0.09, 0.02, 16), pink, x * 1.25 - v * 0.03, 0.16, -0.5, { turn: [0, 0, t] }); for (const w of [-1, 1]) add(box(0.05, 0.2, 0.16, 0.02), pink, x * 1.25 - v * 0.09 + w * 0.13, -0.02, -0.5, { turn: [0, 0, t] }); } });
  } else {
    // A round shield with a star.
    const blue = "#3f7bff", gold = "#ffd34a";
    on("chest", (add) => { add(puck(0.44, 0.1, 0.04, 28), gold, 0, 0.12, -0.38, { turn: back, gloss: 0.8 }); add(puck(0.36, 0.13, 0.03, 28), blue, 0, 0.12, -0.39, { turn: back, gloss: 0.6 }); for (let i = 0; i < 5; i++) add(pill, gold, Math.sin(i * 1.2566) * 0.12, 0.12 + Math.cos(i * 1.2566) * 0.12, -0.455, { s: [0.075, 0.13, 0.05], turn: [0, 0, -i * 1.2566], gloss: 0.8 }); add(ball, gold, 0, 0.12, -0.46, { s: [0.08, 0.08, 0.04], gloss: 0.8 }); });
  }
}
function crown(add: Add): void {
  add(S.puck(0.37, 0.16, 0.03, 24, 0.34), "#ffc92e", 0, 0.02, 0, { gloss: 0.9, glow: 0.25 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; add(S.cone, "#ffc92e", Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3, { s: [0.12, 0.28, 0.12], gloss: 0.9, glow: 0.25 }); add(S.ball, "#fff2c0", Math.cos(a) * 0.3, 0.35, Math.sin(a) * 0.3, { s: 0.045, glow: 0.8 }); add(S.ball, i % 2 ? "#ff2f5e" : "#35b6ff", Math.cos(a + 0.52) * 0.36, 0.02, Math.sin(a + 0.52) * 0.36, { s: 0.055, gloss: 1, glow: 0.5 }); }
}

const UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
/** Turns a bone so that it points along x, y, z of the body: x is to its left, y up and z forward. */
function aim(bone: THREE.Object3D | undefined, root: THREE.Object3D, x: number, y: number, z: number, k: number): void {
  if (!bone || k <= 0) return;
  bone.parent!.getWorldQuaternion(Q).invert(); root.getWorldQuaternion(Q2); V.set(x, y, z).normalize().applyQuaternion(Q2).applyQuaternion(Q); bone.quaternion.slerp(Q.setFromUnitVectors(UP, V), k); bone.updateMatrixWorld(true);
}

/** A character with the things that go with their gun, light along its edge, and a soft shadow where its feet are. */
export function fighter(color: string, skin: SkinDef, kind: GunKind = "blaster", shots = "#ffd23e"): Fighter {
  const body = new ModernBody(color, skin), spot = new THREE.Mesh(SPOT, spotLook), rig = body.obj.children[0].children[0], pivot = body.obj.children[0], bone = (n: string) => body.obj.getObjectByName(n), head = bone("head")!, mold = new Mold(), mood: Mood = { raise: 0, panic: 0, fists: 0, crown: 0 }, stance = STANCE[kind];
  spot.position.y = 0.03; spot.scale.setScalar(0.72); spot.renderOrder = 1;
  // The helmet comes from the core. Its glass and eyes are ours, and all that has no picture on it joins the rest.
  const cap = head.children.find((o) => o.children.some((m) => m instanceof THREE.Mesh)), hats: THREE.Mesh[] = [], plain: THREE.Mesh[] = [];
  for (const o of [...(cap?.children ?? [])]) if (o instanceof THREE.Mesh) { const m = o.material as THREE.MeshStandardMaterial, hex = `#${m.color.getHexString()}`; if (m.map) hats.push(o); else if (hex !== "#0b0e1a" && !(m.emissive.r > 0.6 && m.side !== THREE.DoubleSide)) plain.push(o); o.removeFromParent(); }
  const isHat = (o: THREE.Mesh) => (o.material as THREE.Material).side === THREE.DoubleSide, look = (o: THREE.Mesh) => { const m = o.material as THREE.MeshStandardMaterial; return { gloss: skin.metal || m.metalness > 0.4 ? 0.85 : 0.5, glow: m.emissive.r > 0.3 ? 0.8 : 0 }; }, tint = (o: THREE.Mesh) => (o.material as THREE.MeshStandardMaterial).color, top = topOf(skin);
  mold.on(head, (add) => { for (const o of plain) if (!isHat(o)) add(o.geometry, tint(o), 0, 0, 0, look(o)); visor(add, skin, new THREE.Color(color).lerp(new THREE.Color("#161a30"), 0.62)); });
  const calm = mold.on(head, (add) => eyes(add, skin)), fear = mold.on(head, (add) => scared(add, skin)), hat = mold.on(head, (add) => { if (skin.hat === "cap") return capHat(add, skin, top - 0.02); for (const o of plain) if (isHat(o)) add(o.geometry, tint(o), 0, -top, 0, look(o)); if (!plain.some(isHat)) add(S.ball, color, 0, -0.3, 0, { s: 0.01 }); }, [0, top - 0.02, 0]), ring = mold.on(head, crown, [0, top - 0.04, 0]);
  gear((name, build) => mold.on(bone(name), build), kind);
  const slot = bone("handslotr")!, weapon = mold.on(slot, (add) => gun(add, kind, shots)), right = mold.on(bone("handr"), (add) => glove(add, "#ffb01e", 1, 1.25)), left = mold.on(bone("handl"), (add) => glove(add, "#ffb01e", -1, 1.25));
  const coat = mold.cast(); body.obj.add(coat, spot); 
  for (const o of hats) { cap!.add(o); if (skin.hat === "wizard") { o.scale.multiplyScalar(0.84); o.position.multiplyScalar(0.84).add(new THREE.Vector3(0, 0.1, 0)); } }
  body.obj.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o === spot) return; o.renderOrder = 2; o.frustumCulled = true;
    if (o !== coat) for (const m of [o.material].flat()) if (m instanceof THREE.MeshStandardMaterial) rim(m, o instanceof THREE.SkinnedMesh ? 1.7 : 1.3);
    if (o instanceof THREE.SkinnedMesh) { if (o !== coat) { o.computeBoundingSphere(); o.boundingSphere!.radius *= 1.7; } return; }
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
  });
  const arms = [["upperarml", "lowerarml", 1], ["upperarmr", "lowerarmr", -1]].map(([a, b, s]) => ({ up: bone(a as string), low: bone(b as string), s: s as number })), legs = [["upperlegl", "lowerlegl", 1], ["upperlegr", "lowerlegr", -1]].map(([a, b, s]) => ({ up: bone(a as string), low: bone(b as string), s: s as number })), chest = bone("chest");
  let time = Math.random() * 9;
  const small = (a: THREE.Object3D, v: number) => { a.scale.setScalar(Math.max(1e-4, v)); };
  return {
    obj: body.obj, mood, kind,
    act: (a) => body.act(a),
    pose(p: Pose) {
      const { raise, panic, fists } = mood, k = Math.max(raise, panic); time += p.dt; spot.visible = p.fall === 0 && panic < 0.5; body.pose(p);
      // The gun of the core stays away: this one has its own.
      for (const o of slot.children) if (o !== weapon) o.visible = false;
      small(weapon, p.bare || panic > 0.5 ? 0 : 1.15 * (1 - fists)); weapon.position.z = -p.kick * 0.24; weapon.rotation.x = -p.kick * 0.16; small(right, fists); small(left, kind === "shotgun" ? fists * 1.2 : fists);
      small(calm, panic > 0.5 ? 0 : 1); small(fear, panic > 0.5 ? 1 + 0.08 * Math.sin(time * 31) : 0); small(hat, (skin.hat === "cap" ? 1 : 0.84) * (1 - Math.min(1, mood.crown * 6))); for (const o of hats) o.visible = mood.crown <= 0;
      small(ring, mood.crown <= 0 ? 0 : 1 + 0.3 * (1 - mood.crown)); ring.position.y = top - 0.04 + (1 - mood.crown) ** 2 * 1.6;
      const still = Math.max(0, 1 - Math.hypot(p.vx, p.vy) / 3), hop = stance.hop * Math.abs(Math.sin(time * 6.5)) * (p.fall > 0 ? 0 : 1) * (1 - k), breath = Math.sin(time * 2.6) * 0.012 * still;
      pivot.scale.set(stance.wide * (1 - breath), stance.tall * (1 + breath) - hop * 0.4 + 0.05 * raise, stance.wide * (1 - breath)); pivot.position.y += hop * p.size;
      if (!software && stance.lean && k < 0.5 && chest) chest.quaternion.multiply(Q.setFromAxisAngle(X, stance.lean * (p.dashing || p.cheer ? 0.3 : 1)));
      if (k > 0.01) {
        rig.updateWorldMatrix(true, true);
        for (const a of arms) { const t = time * 19 + a.s, up = raise > panic; aim(a.up, rig, a.s * (up ? 0.5 : 1), up ? 1.3 : 0.55 + Math.sin(t) * 0.9, up ? -0.15 : Math.cos(t) * 0.8, k); aim(a.low, rig, a.s * (up ? -0.25 : 0.6), up ? 1 : 0.7 + Math.sin(t + 0.9), up ? 0.2 : Math.cos(t + 0.9), k); }
        if (panic > 0.01) for (const l of legs) { const t = time * 17 + (l.s > 0 ? 0 : Math.PI); aim(l.up, rig, l.s * 0.45, -1, 0.45 + Math.sin(t) * 0.8, panic); aim(l.low, rig, l.s * 0.2, -1, -0.5 + Math.sin(t - 1) * 0.7, panic); }
      }
      coat.material.emissive.setScalar(p.flash * 0.9);
    },
    dispose() { coat.geometry.dispose(); coat.material.dispose(); coat.skeleton.dispose(); body.dispose(); },
  };
}
