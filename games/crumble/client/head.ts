import * as THREE from "three";
import type { SkinDef } from "../../../core/shared/common.ts";
import { S, wire, type Add, type V3 } from "./mold.ts";

// The face of a fighter, in the space of the head bone. The helmets themselves come from core/client/models.ts, and these are their sizes.
const HELMETS: Record<SkinDef["shape"], { s: V3; top: number; front: number }> = {
  capsule: { s: [0.5, 0.5, 0.5], top: 0.92, front: 0.24 }, ball: { s: [0.6, 0.5, 0.56], top: 0.92, front: 0.29 }, cone: { s: [0.46, 0.6, 0.47], top: 1.02, front: 0.22 }, box: { s: [1.02, 0.62, 1.02], top: 0.9, front: 0.2 },
};
const Y = 0.44, GLASS = new THREE.SphereGeometry(1, 56, 36);
/** Where a crown sits on this helmet. */
export const topOf = (skin: SkinDef): number => HELMETS[skin.shape].top;

/** A shape that lies on the glass like a sticker, so that it never sticks out, from whatever side you look. */
function onGlass(a: V3, front: number, x: number, y: number, rx: number, ry: number, turn = 0, square = 2, lift = 1.012): THREE.BufferGeometry {
  const at: number[] = [], up: number[] = [], index: number[] = [], N = 28, L = 5, c = Math.cos(turn), s = Math.sin(turn);
  for (let l = 0; l <= L; l++) for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2, k = l / L, co = Math.cos(t), si = Math.sin(t), px = Math.sign(co) * Math.abs(co) ** (2 / square) * rx * k, py = Math.sign(si) * Math.abs(si) ** (2 / square) * ry * k, X = x + px * c - py * s, Q = y + px * s + py * c;
    const z = a[2] * Math.sqrt(Math.max(0, 1 - (X / a[0]) ** 2 - (Q / a[1]) ** 2)), n = new THREE.Vector3(X / a[0] ** 2, Q / a[1] ** 2, z / a[2] ** 2).normalize();
    at.push(X * lift, Y - 0.02 + Q * lift, front + z * lift); up.push(n.x, n.y, n.z);
    if (l < L) { const j = (i + 1) % N, o = l * N; index.push(o + i, o + N + i, o + j, o + j, o + N + i, o + N + j); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setIndex(index); return g;
}

/** Smooth glass with a frame around it where it comes out of the helmet. */
export function visor(add: Add, skin: SkinDef, frame: THREE.ColorRepresentation): void {
  const H = HELMETS[skin.shape], a: V3 = [H.s[0] * 0.82, 0.31, 0.32]; add(GLASS, "#0c1022", 0, Y - 0.02, H.front, { s: a, gloss: 1 });
  const inside = (x: number, y: number, z: number) => skin.shape === "box" ? Math.max(Math.abs(x), Math.abs(z)) < 0.36 && Math.abs(y) < 0.4 : (x / H.s[0]) ** 2 + (y / H.s[1]) ** 2 + (z / H.s[2]) ** 2 < 1, line: V3[] = [];
  for (let i = 0; i < 40; i++) { const t = (i / 40) * Math.PI * 2; let f = 0.2; while (f < 2.4 && !inside(a[0] * Math.cos(t) * Math.sin(f), a[1] * Math.sin(t) * Math.sin(f) - 0.02, H.front + a[2] * Math.cos(f))) f += 0.01; line.push([a[0] * Math.cos(t) * Math.sin(f) * 1.01, Y - 0.02 + a[1] * Math.sin(t) * Math.sin(f) * 1.01, H.front + a[2] * Math.cos(f)]); }
  add(wire(line, 0.034, true, 80), frame, 0, 0, 0, { gloss: 0.6 });
  for (const s of [-1, 1]) add(S.puck(0.085, 0.04, 0.014, 18), frame, s * (H.s[0] * (skin.shape === "box" ? 0.37 : 0.96) + 0.05), Y, 0, { turn: [0, 0, Math.PI / 2], gloss: 0.6 });
}
/** A cap that fits around the helmet, with a band and a round peak. The one from the core cuts through it when it is made smaller. */
export function capHat(add: Add, skin: SkinDef, top: number): void {
  const H = HELMETS[skin.shape], c = new THREE.Color(skin.accent), dark = c.clone().lerp(new THREE.Color("#1a1030"), 0.3), at = Y - top + 0.02, wide = skin.shape === "box" ? 0.62 : 1.05, a = 1.12, line: V3[] = [];
  add(new THREE.SphereGeometry(1, 36, 14, 0, Math.PI * 2, 0, a), c, 0, at, 0, { s: [H.s[0] * wide, H.s[1] * 1.06, H.s[2] * wide], gloss: 0.1 });
  for (let i = 0; i < 28; i++) { const t = (i / 28) * 6.2832; line.push([Math.cos(t) * Math.sin(a) * H.s[0] * wide, at + Math.cos(a) * H.s[1] * 1.06, Math.sin(t) * Math.sin(a) * H.s[2] * wide]); }
  add(wire(line, 0.035, true, 56), dark, 0, 0, 0, { gloss: 0.1 }); add(S.puck(0.3, 0.05, 0.02, 30), dark, 0, at + Math.cos(a) * H.s[1] + 0.02, H.s[2] * wide * 0.92, { s: [H.s[0] * 2, 1, 0.95], turn: [0.16, 0, 0], gloss: 0.1 }); add(S.ball, dark, 0, at + H.s[1] * 1.07, 0, { s: [0.06, 0.03, 0.06] });
}
export function eyes(add: Add, skin: SkinDef): void {
  const H = HELMETS[skin.shape], a: V3 = [H.s[0] * 0.82, 0.31, 0.32], put = (g: THREE.BufferGeometry) => add(g, "#e9fbff", 0, 0, 0, { glow: 1.1 });
  if (skin.face === "visor") put(onGlass(a, H.front, 0, 0.02, 0.21, 0.05, 0, 5));
  else if (skin.face === "cyclops") { put(onGlass(a, H.front, 0, 0.02, 0.13, 0.13)); add(onGlass(a, H.front, 0, 0.02, 0.055, 0.06, 0, 2, 1.03), "#0c1022", 0, 0, 0, { gloss: 0.8 }); }
  else for (const s of [-1, 1]) if (skin.face === "angry") put(onGlass(a, H.front, s * 0.15, 0.02, 0.115, 0.066, s * 0.42, 2.6)); else put(onGlass(a, H.front, s * 0.14, 0.02, 0.068, 0.115));
}
/** Eyes like plates and a mouth that screams, for whoever is on their way down. */
export function scared(add: Add, skin: SkinDef): void {
  const z = HELMETS[skin.shape].front + 0.2;
  for (const s of [-1, 1]) { add(S.ball, "#ffffff", s * 0.185, Y + 0.13, z, { s: [0.185, 0.21, 0.13], glow: 0.35, gloss: 0.7 }); add(S.ball, "#141022", s * 0.175, Y + 0.13, z + 0.115, { s: [0.05, 0.06, 0.03], gloss: 0.8 }); add(S.pill, "#141022", s * 0.2, Y + 0.41, z + 0.02, { s: [0.06, 0.1, 0.06], turn: [0, 0, s * -1.15] }); }
  add(S.ball, "#2a0c1c", 0, Y - 0.17, z + 0.02, { s: [0.13, 0.15, 0.14] }); add(S.ball, "#ff5a78", 0, Y - 0.235, z + 0.075, { s: [0.075, 0.055, 0.1] });
}
