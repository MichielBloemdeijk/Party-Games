import * as THREE from "three";
import type { LoadDef } from "../spec.ts";
import * as C from "./critters.ts";
import { CHROME, Fleet, GLOSS, GLOW, Model, PLAIN, RUBBER, STEEL, type Stuff } from "./shapes.ts";

interface Soft { x: number; v: number; to(goal: number, dt: number): number }
/** What a trailer and its load remember from picture to picture: springs, something that turns, and what was left of it. */
export interface Mem { lean: Soft; bounce: Soft; a: Soft; b: Soft; c: Soft; spin: number; up: number; left: number; seen: number; /** Steams. */ hot: boolean; v: number; pull: number; seed: number; /** Where it was last drawn. */ at: THREE.Matrix4;
  /** Who has it, how it hangs behind them, and how it still has to come over after somebody took it. */ who: string; x: number; y: number; dir: number; pitch: Soft; over: { x: number; y: number; a: number; t: number; long: number; back: boolean } | null }
/** What a load looks like at this moment. */
export interface LoadPose {
  /** Where its trailer is. */ at: THREE.Matrix4;
  /** How far it leans, how much of it is left, how awake it is (0 to 1), and seconds of panic. */
  sway: number; left: number; mood: number; awake: number;
  t: number; dt: number; /** Somebody drives with it. */ held: boolean; mem: Mem; /** Metres to the camera. */ far: number;
}
interface Kit { parts: Fleet[]; put(p: LoadPose): void }
const M = new THREE.Matrix4(), N = new THREE.Matrix4(), O = new THREE.Matrix4(), H = new THREE.Matrix4(), V = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), Y = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
/** How much a load hides the cab from behind, 0 to 1. The camera looks past it. */
export const tallOf = (looks: string, left: number, awake: number): number => (looks === "wheel" ? 1 : looks === "jelly" ? 0.35 + left * 0.45 : looks === "giraffe" || looks === "gold" ? (awake > 0 ? 0.7 : 0) : looks === "rockets" ? 0.3 : 0);
/** The floor of a trailer, and the middle of the load on it. */
export const FLOOR = 1.31, MID = -4.6;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ALWAYS = { low: -9, high: -8 };
/** From the trailer: a place, and then turned around y, z and x. */
const at = (p: LoadPose, x: number, y: number, z: number, ry = 0, rz = 0, rx = 0, size = 1) => { M.copy(p.at).multiply(O.makeTranslation(x, y, z)); if (ry) M.multiply(O.makeRotationY(ry)); if (rz) M.multiply(O.makeRotationZ(rz)); if (rx) M.multiply(O.makeRotationX(rx)); if (size !== 1) M.multiply(O.makeScale(size, size, size)); return M; };
const on = (base: THREE.Matrix4, x: number, y: number, z: number, ry = 0, rz = 0, rx = 0, size = 1) => { M.copy(base).multiply(O.makeTranslation(x, y, z)); if (ry) M.multiply(O.makeRotationY(ry)); if (rz) M.multiply(O.makeRotationZ(rz)); if (rx) M.multiply(O.makeRotationX(rx)); if (size !== 1) M.multiply(O.makeScale(size, size, size)); return M; };
/** Turns something flat to the camera. */
const TURN = new THREE.Euler();
const faceEye = (m: THREE.Matrix4, size: number) => { V.setFromMatrixPosition(m); const x = Fleet.eye.x - V.x, z = Fleet.eye.z - V.z; return m.compose(V, Q.setFromEuler(TURN.set(-Math.atan2(Fleet.eye.y - V.y, Math.hypot(x, z)), Math.atan2(x, z), 0, "YXZ")), ONE).multiply(O.makeScale(size, size, size)); };

/** A row of links along a curve from `V`, over `A` and `B`, to `D`. All in the space of the trailer. Leaves the place and the direction of its end in `H`. */
function neck(f: Fleet, p: LoadPose, n: number, thick: number, thin: number, color: string): void {
  const spot = (t: number, out: THREE.Vector3) => { const u = 1 - t; return out.set(0, 0, 0).addScaledVector(V, u * u * u).addScaledVector(A, 3 * u * u * t).addScaledVector(B, 3 * u * t * t).addScaledVector(D, t * t * t); };
  const from = new THREE.Vector3(), to = new THREE.Vector3(); spot(0, from);
  for (let i = 1; i <= n; i++) {
    spot(i / n, to); Y.copy(to).sub(from); const long = Y.length(); Y.normalize();
    // Its front stays below or behind, so that the mane is on top
    X.set(-1, 0.2, 0).addScaledVector(Y, -Y.dot(X)).normalize(); Z.crossVectors(X, Y); const w = thick + ((thin - thick) * i) / n;
    M.makeBasis(X, Y, Z).setPosition(from); M.multiply(O.makeScale(w, long / 0.5, w)); f.put(N.copy(p.at).multiply(M), color); from.copy(to);
  }
}

/** A giraffe in bed, with its head on a pillow at the back, where everybody can see that it sleeps. Loud people are the problem. */
function giraffe(max: number): Kit {
  const c = C.TAN, body = new Fleet((m) => C.lying(m, c), max, { low: 0, high: 1.3 }), legs = new Fleet((m) => C.leg(m, c), max * 4, ALWAYS), link = new Fleet((m) => C.link(m, c), max * 8, ALWAYS), head = new Fleet((m) => C.giraffeHead(m, c), max, ALWAYS), mask = new Fleet(C.mask, max, { ...ALWAYS, shadow: false }), cap = new Fleet(C.nightcap, max, ALWAYS), pom = new Fleet(C.pompom, max, { ...ALWAYS, shadow: false });
  const bed = new Fleet((m) => { m.of([0.9, 0, 0, 0]).loft("#fff3e2", [{ x: -4.45, y: 0.3, w: 0.72, h: 0.12, n: 3 }, { x: -4.2, y: 0.34, w: 1.02, h: 0.3, n: 3.4 }, { x: -3.2, y: 0.34, w: 1.02, h: 0.3, n: 3.4 }, { x: -2.95, y: 0.3, w: 0.72, h: 0.12, n: 3 }], 18).loft("#7fa6e8", [{ x: -2.6, y: 0.12, w: 1.18, h: 0.14, n: 6 }, { x: 3.3, y: 0.12, w: 1.18, h: 0.14, n: 6 }], 14); m.both(1.0, (z) => m.box("#5d86d0", 0.35, 0.2, z * 1.12, 5.9, 0.06, 0.08, 0)); }, max);
  const zed = new Fleet((m) => m.of([0.5, 0, 1.3, 0]).box("#dff0ff", 0, 0.38, 0, 0.72, 0.18, 0.12, 0).box("#dff0ff", 0, -0.38, 0, 0.72, 0.18, 0.12, 0).box("#dff0ff", 0, 0, 0, 0.18, 0.9, 0.12, 0, [0, 0, -0.72]), max * 3, { ...ALWAYS, shadow: false }), bubble = new Fleet((m) => m.of([0.05, 0.1, 0.12, 0]).ball("#bfe6ff", 0, 0, 0, 1, [1, 1, 1], 14), max, { ...ALWAYS, shadow: false, look: { transparent: true, opacity: 0.5 } }), sweat = new Fleet((m) => m.of([0.1, 0, 0.5, 0]).ball("#8fd6ff", 0, 0, 0, 0.13, [1, 1.5, 1], 7), max * 4, { ...ALWAYS, shadow: false });
  return { parts: [body, legs, link, head, mask, cap, pom, bed, zed, bubble, sweat], put(p) {
    const m = p.mem, panic = p.awake > 0 ? 1 : 0, stir = clamp((p.mood - 0.25) / 0.7), up = m.a.to(panic ? 1 : stir * 0.2, p.dt), loose = m.b.to(p.sway + m.bounce.x * 4, p.dt), breath = Math.sin(p.t * 1.9 + m.seed), calm = clamp(1 - up * 1.6), wild = Math.sin(p.t * 9 + m.seed) * panic;
    bed.put(at(p, -3.95, FLOOR - 0.02, 0));
    // It got up, so only its bed is left.
    if (p.left <= 0) return;
    body.put(at(p, -3.3 + wild * 0.05, FLOOR + 0.16 + Math.abs(wild) * 0.22, p.sway * 0.12, Math.PI, 0, -p.sway * 0.1).multiply(O.makeScale(1, 1 + breath * 0.045 * calm, 1 + breath * 0.02 * calm)));
    for (let i = 0; i < 4; i++) { const front = i < 2, side = i % 2 ? 1 : -1, kick = panic * Math.sin(p.t * 19 + i * 1.7); legs.put(at(p, front ? -4.5 : -2.7, FLOOR + 0.42 + Math.max(0, kick) * 0.5, side * (0.86 + p.sway * 0.05), front ? Math.PI - side * 0.3 : side * 0.35 + Math.PI, kick * 0.75, 0)); }
    // From the shoulder to the pillow, or straight up when it wakes
    V.set(-4.35, FLOOR + 1.35, p.sway * 0.14); const hx = -7.85 + up * 2.5 + wild * 0.5 * up, hy = FLOOR + 0.86 + up * 3.7 + Math.sin(p.t * 13) * 0.2 * panic, hz = 0.12 + loose * (0.35 + up * 0.9) + Math.sin(p.t * 6.3) * 1.15 * panic;
    D.set(hx, hy, hz); A.set(-5.2 + up * 0.6, FLOOR + 2.2 + up * 0.9, p.sway * 0.2 - hz * 0.2 * up); B.set(hx + 1.25 - up * 1.4, hy + 0.85 - up * 1.8, hz * (1 - up * 0.45));
    neck(link, p, 7, 1.06, 0.78, "#ffffff");
    const shake = panic * Math.sin(p.t * 24) * 0.25; H.copy(at(p, hx + 0.1 - up * 0.1, hy - 0.12, hz, Math.PI + Math.sin(p.t * 4.7) * 1.1 * panic + shake, 0.1 * (1 - up) + panic * Math.sin(p.t * 8) * 0.25, (0.32 + loose * 0.12) * (1 - up) + loose * 0.3 * up, 1.12));
    head.put(H);
    const open = clamp(up * 2.1 + stir * 0.35); mask.put(on(H, -open * 0.12, 0.52 + open * 0.44, 0, 0, open * 0.55)); cap.put(on(H, -0.28 - panic * 0.06, 0.86 + panic * (0.3 + Math.abs(wild) * 0.4), 0, 0, 0.42 + open * 0.2));
    pom.put(on(H, -0.98 - panic * 0.1, 1.42 + panic * 0.4, 0.34, 0, -0.42 + breath * 0.08 + panic * Math.sin(p.t * 15) * 1.1, loose * 0.7 + wild));
    if (p.far > 130) return;
    if (up < 0.45 && stir < 0.75) {
      if (p.far < 70) { const s = Math.max(0, breath) * 0.42 * (1 - stir); if (s > 0.03) bubble.put(on(H, 1.12 + s * 0.8, 0.22 + s * 0.4, 0.14, 0, 0, 0, s)); }
      V.setFromMatrixPosition(H); const base = V.clone(), e = p.at.elements; for (let i = 0; i < 3; i++) {
        // They drift off to the side, so that you can still see the road. Right in front of the lens there are none.
        const k = (p.t * 0.3 + i / 3 + m.seed) % 1, off = 0.7 + k * 2.6 + Math.sin(k * 9 + i) * 0.25; V.set(base.x + e[8] * off, base.y + 0.9 + k * 2.4, base.z + e[10] * off); const near = V.distanceTo(Fleet.eye), s = (0.3 + k * 0.55) * clamp((1 - k) * 5) * clamp(k * 6) * (0.75 + Math.min(1.8, p.far / 45)) * clamp((near - 6) / 5); if (s > 0.02) zed.put(faceEye(M.makeTranslation(V.x, V.y, V.z), s)); }
    } else if (panic) for (let i = 0; i < 4; i++) { const k = (p.t * 2.2 + i / 4) % 1; sweat.put(on(H, -0.1 - k * 0.5, 1 + Math.sin(k * 3.1) * 0.6, (i % 2 ? 1 : -1) * (0.5 + k * 1.1), 0, 0, 0, 1.3 * (1 - k * 0.6))); }
  } };
}
/** Everybody wants to be seen with it. It dances. */
function golden(max: number): Kit {
  const c = C.GILT, body = new Fleet((m) => C.standing(m, c), max), link = new Fleet((m) => C.link(m, c), max * 7, ALWAYS), head = new Fleet((m) => C.giraffeHead(m, c), max, ALWAYS), glasses = new Fleet(C.shades, max, { ...ALWAYS, shadow: false }), crown = new Fleet(C.crown, max, ALWAYS);
  const stage = new Fleet((m) => { m.of([0.8, 0, 0, 0]).tube("#c2243f", 0, 0.16, 0, 1.34, 0.32, "y", 22, 1.24); m.of([0.2, 0.8, 0.1, 0]).hoop("#ffd23e", 0, 0.31, 0, 1.26, 0.06, [Math.PI / 2, 0, 0], 24); m.of(GLOW); for (let i = 0; i < 10; i++) m.ball("#fff0b0", Math.cos(i * 0.628) * 1.33, 0.16, Math.sin(i * 0.628) * 1.33, 0.09, [1, 1, 1], 6); }, max), beam = new Fleet((m) => m.of([1, 0, 1, 0]).tube("#ffcf5a", 0, 26, 0, 0.9, 52, "y", 10, 2.4), max, { ...ALWAYS, shadow: false, look: { transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide } }), glint = new Fleet((m) => m.of([0.5, 0, 2.6, 0]).box("#fff4c0", 0, 0, 0, 0.07, 0.8, 0.03, 0).box("#fff4c0", 0, 0, 0, 0.8, 0.07, 0.03, 0), max * 4, { ...ALWAYS, shadow: false });
  return { parts: [body, link, head, glasses, crown, stage, beam, glint], put(p) {
    const m = p.mem, beat = p.t * Math.PI * 2, bop = Math.abs(Math.sin(beat * 0.95)), swing = Math.sin(beat * 0.475), loose = m.b.to(m.v ? m.pull * -0.02 : 0, p.dt), y = FLOOR + 0.3;
    stage.put(at(p, MID, FLOOR, 0)); beam.put(at(p, MID, FLOOR, 0));
    body.put(at(p, MID, y, 0, Math.PI + swing * 0.12, 0, swing * 0.06).multiply(O.makeScale(1, 1 - bop * 0.05, 1)));
    const hx = MID - 1.5 - bop * 0.35 + loose, hy = y + 5.5 - bop * 0.3, hz = swing * 0.75; V.set(MID - 0.95, y + 2.85 - bop * 0.12, swing * 0.1); D.set(hx, hy, hz); A.set(MID - 1.5, y + 3.7, -swing * 0.3); B.set(hx + 0.35, hy - 1, hz * 0.4); neck(link, p, 6, 1.05, 0.8, "#ffffff");
    H.copy(at(p, hx, hy - 0.1, hz, Math.PI - swing * 0.45, bop * 0.18, swing * 0.2, 1.12)); head.put(H); glasses.put(on(H, 0.1, 0.54, 0)); crown.put(on(H, 0, 1.0, 0, 0, 0.1));
    if (p.far < 110) for (let i = 0; i < 4; i++) { const k = (p.t * 0.9 + i * 0.27) % 1, a = i * 2.4 + Math.floor(p.t * 0.9 + i * 0.27) * 1.9; at(p, MID + Math.cos(a) * 1.5, y + 1 + ((i * 1.7 + a) % 4.6), Math.sin(a) * 1.3); glint.put(faceEye(M, Math.sin(k * Math.PI) * 1.2)); }
  } };
}
/** The same giraffe, but on its feet and with its nightcap still on. `up` is how far it has got up, and `duck` how low it holds its head, because doors are not made for giraffes. */
function walker(max: number): { parts: Fleet[]; put(p: LoadPose, up: number, duck: number): void } {
  const c = C.TAN, body = new Fleet((m) => C.standing(m, c), max), link = new Fleet((m) => C.link(m, c), max * 7, ALWAYS), head = new Fleet((m) => C.giraffeHead(m, c), max, ALWAYS), cap = new Fleet(C.nightcap, max, ALWAYS), pom = new Fleet(C.pompom, max, { ...ALWAYS, shadow: false });
  return { parts: [body, link, head, cap, pom], put(p, up, duck) {
    const y = FLOOR - 1.5 * (1 - up), sway = Math.sin(p.t * 13), pop = 1 + Math.sin(up * Math.PI) * 0.25;
    body.put(at(p, MID, y, 0, Math.PI, 0, sway * 0.07).multiply(O.makeScale(1, pop, 1)));
    const hx = MID - 1.5 - duck * 2.1, hy = y + (5.4 - duck * 2.9) * (0.4 + 0.6 * up), hz = sway * 0.4 * (1 - duck); V.set(MID - 0.95, y + 2.85, sway * 0.1); D.set(hx, hy, hz); A.set(MID - 1.5 - duck * 0.4, y + 3.7 - duck * 0.5, 0); B.set(hx + 0.35 + duck * 0.5, hy - 1 + duck * 1.2, hz * 0.4); neck(link, p, 6, 1.05, 0.8, "#ffffff");
    H.copy(at(p, hx, hy - 0.1, hz, Math.PI + sway * 0.3 * (1 - duck), 0.05, sway * 0.1, 1.12)); head.put(H); cap.put(on(H, -0.28, 0.86, 0, 0, 0.42)); pom.put(on(H, -0.98, 1.42, 0.34, 0, -0.42 + sway * 0.5, 0));
  } };
}
/** Five floors that shear over each other, and a face that knows it. What falls off starts at the top. */
function jelly(color: string, max: number): Kit {
  const plate = new Fleet((m) => m.of(GLOSS).tube("#f6f2ff", 0, 0.06, 0, 1.3, 0.12, "y", 24, 1.44), max, { shadow: false }), look = { transparent: true, opacity: 0.84 } as const;
  const floor = new Fleet((m) => { m.of([0.06, 0, 0.16, 1]); const P: [number, number][] = [[1.24, 0], [1.29, 0.1], [1.27, 0.34], [1.16, 0.54], [1.0, 0.63], [0, 0.65]]; m.add(new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), m.far ? 10 : 22), "#ffffff"); for (let i = 0; i < 8; i++) m.ball("#ffffff", Math.cos((i * Math.PI) / 4) * 1.16, 0.25, Math.sin((i * Math.PI) / 4) * 1.16, 0.24, [1, 1.2, 1], 6); }, max * 5, { ...ALWAYS, look });
  const cherry = new Fleet((m) => { m.of([0.9, 0, 0, 0]).ball("#ffffff", 0, 0, 0, 0.52, [1, 0.42, 1], 12).ball("#ffffff", 0.1, 0.16, 0.05, 0.3, [1, 0.7, 1], 9); m.of([0.08, 0, 0, 0]).ball("#e8262f", 0, 0.4, 0, 0.3, [1, 0.95, 1], 13); m.of(PLAIN).pipe("#4a7a35", [[0, 0.62, 0], [0.06, 0.9, 0.05], [0.2, 1.08, 0.1]], 0.035, 5, 5); }, max, ALWAYS);
  const face = (scared: boolean) => new Fleet((m) => { m.both(0.38, (z) => { m.of([0.12, 0, 0.35, 0]).ball("#ffffff", 0, 0.1, z, scared ? 0.32 : 0.26, [0.6, 1, 1], 11).ball("#17141f", 0.13, scared ? 0.12 : 0.1, z * 0.92, scared ? 0.12 : 0.15, [0.7, 1, 1], 8); m.of(PLAIN).box("#8a1f45", 0.12, scared ? 0.52 : 0.42, z * 1.05, 0.06, 0.07, 0.34, 0, [scared ? Math.sign(z) * 0.5 : 0, 0, 0]); }); m.of([0.5, 0, 0, 0]); if (scared) m.ball("#6d1238", 0.12, -0.32, 0, 0.2, [0.4, 1.2, 1], 10).ball("#ff7a90", 0.17, -0.42, 0, 0.12, [0.4, 0.8, 1], 7); else m.pipe("#6d1238", [[0.12, -0.17, 0.2], [0.16, -0.27, 0.08], [0.16, -0.27, -0.08], [0.12, -0.17, -0.2]], 0.04, 5, 8); }, max, { ...ALWAYS, shadow: false }), calm = face(false), panic = face(true), tint = new THREE.Color(), base = new THREE.Color(color);
  return { parts: [plate, floor, cherry, calm, panic], put(p) {
    const m = p.mem, n = Math.max(1, Math.round(p.left * 5)), lean = p.sway + m.b.to(m.bounce.x * 3 - m.pull * 0.0, p.dt), nod = m.a.to(-m.pull * 0.035, p.dt), puff = Math.sin(p.t * 3 + m.seed) * 0.02 + m.c.to(m.bounce.x * 0.6, p.dt), h = 0.58 * (1 + puff);
    plate.put(at(p, MID, FLOOR, 0)); let z = 0, x = 0, y = FLOOR + 0.12;
    const worried = Math.abs(lean) > 0.55 || p.left < 0.25;
    for (let i = 0; i < n; i++) {
      const s = 1 - i * 0.115, tz = lean * 0.11 * i, tx = -nod * 0.1 * i, w = 1 - puff * 0.5 + Math.sin(p.t * 11 + i * 1.3) * 0.012 * (1 + Math.abs(lean) * 3);
      M.copy(p.at).multiply(O.makeTranslation(MID + x, y, z)).multiply(O.makeRotationX(tz)).multiply(O.makeRotationZ(tx)); H.copy(M); floor.put(M.multiply(O.makeScale(s * w, 1 + puff, s * w)), tint.copy(base).offsetHSL(i * 0.028, 0, i * 0.035));
      if (i === Math.min(2, n - 1)) (worried ? panic : calm).put(on(H, -1.2 * s, 0.3, 0, Math.PI, 0, 0, 1.05 * (1.12 - i * 0.05)));
      z += lean * 0.17 * (i + 1) * 0.9; x += nod * 0.13 * (i + 1); y += h;
    }
    cherry.put(on(H, 0, 0.66 + Math.max(0, puff) * 2, 0));
  } };
}
const NOTE: (m: Model) => void = (m) => m.of([0.4, 0, 0.8, 1]).ball("#ffffff", -0.12, -0.3, 0, 0.17, [1.2, 0.85, 0.5], 8).box("#ffffff", 0.05, 0.02, 0, 0.06, 0.66, 0.06, 0).box("#ffffff", 0.17, 0.28, 0, 0.28, 0.12, 0.06, 0, [0, 0, -0.5]);
/** On small wheels, so it rolls to and fro. The pianist goes along, and plays as fast as you drive. */
function piano(color: string, max: number): Kit {
  const LACQ: Stuff = [0.1, 0.12, 0, 0], shape = (m: Model, k = 1) => { const s = new THREE.Shape(), w = 1.22 * k; s.moveTo(-1.5 * k, -w); s.lineTo(0.8 * k, -w); s.bezierCurveTo(1.6 * k, -w, 1.8 * k, -0.4 * k, 1.1 * k, 0); s.bezierCurveTo(0.5 * k, 0.3 * k, 0.35 * k, 0.5 * k, 0.15 * k, 0.9 * k); s.bezierCurveTo(0, w, -0.4 * k, w, -1.5 * k, w); s.closePath(); return (deep: number) => new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false, curveSegments: m.far ? 3 : 7 }).rotateX(Math.PI / 2); };
  const box = new Fleet((m) => {
    m.of(LACQ).add(shape(m)(0.5), color, [0, 1.62, 0]); m.of(GLOSS).add(shape(m, 0.93)(0.03), "#c99544", [0, 1.65, 0]); m.of(CHROME); m.near((m) => { for (let i = 0; i < 9; i++) m.box("#e8d9b0", 0.1 - i * 0.04, 1.67, -0.95 + i * 0.2, 2 - i * 0.17, 0.02, 0.025, 0); });
    m.of(LACQ).box(color, -1.62, 1.26, 0, 0.5, 0.12, 2.44, 0); m.of(GLOSS).box("#fffaf0", -1.66, 1.35, 0, 0.42, 0.07, 2.2, 0); for (let i = 0; i < 15; i++) if (i % 7 !== 2 && i % 7 !== 6) m.box("#15121c", -1.6, 1.4, -1.02 + i * 0.146, 0.26, 0.07, 0.08, 0);
    for (const [x, z] of [[-1.25, 0.95], [-1.25, -0.95], [0.95, -0.75]] as const) { m.of(LACQ).tube(color, x, 0.68, z, 0.11, 0.9, "y", 8, 0.17); m.of(CHROME).tube("#e2b04a", x, 0.13, z, 0.13, 0.09, "z", 9); }
    m.of(LACQ).box(color, -1.16, 1.98, 0, 0.05, 0.5, 1.5, 0, [0, 0, 0.25]); m.of(PLAIN).box("#fff8e4", -1.2, 2, 0.24, 0.03, 0.42, 0.44, 0, [0, 0, 0.25]).box("#fff8e4", -1.2, 2, -0.24, 0.03, 0.42, 0.44, 0, [0, 0, 0.25]);
  }, max);
  const lid = new Fleet((m) => m.of(LACQ).add(shape(m)(0.05).translate(0, 0, 1.22), color, [0, 0, 0]), max, { ...ALWAYS }), body = new Fleet(C.sheep, max), head = new Fleet(C.sheepHead, max, ALWAYS), arm = new Fleet(C.hoof, max * 2, { ...ALWAYS, shadow: false }), seat = new Fleet(C.stool, max, { shadow: false }), notes = new Fleet(NOTE, max * 5, { ...ALWAYS, shadow: false }), TONES = ["#ffd23e", "#ff6fa3", "#6fd6ff", "#9cff8a"];
  return { parts: [box, lid, body, head, arm, seat, notes], put(p) {
    const m = p.mem, slide = clamp(m.a.to(-m.pull * 0.085, p.dt), -1.0, 1.5), v = Math.abs(m.v), fast = clamp(v / 26), beat = (m.spin += p.dt * (3 + fast * 15)), braking = m.pull < -4 && v > 6, turn = m.c.to(braking ? 1 : 0, p.dt), x = -3.6 + slide, side = m.b.to(p.sway * 0.4 + m.lean.x * 2, p.dt), broken = 1 - p.left, y = FLOOR + Math.abs(Math.sin(beat)) * 0.05 * fast;
    H.copy(at(p, x, y, side * 0.3, side * 0.12, broken * -0.07, side * 0.05)); box.put(H);
    lid.put(on(H, 0, 1.72, -1.22, 0, 0, -0.62 - Math.abs(Math.sin(beat * 0.5)) * 0.32 * fast + broken * 0.5));
    // The stool rolls after it
    const sx = x - 2.75 - slide * 0.12, hop = Math.abs(Math.sin(beat)) * (0.05 + fast * 0.13); seat.put(at(p, sx, FLOOR, side * 0.25)); H.copy(at(p, sx, FLOOR + 0.8 + hop, side * 0.25, 0, fast * -0.12, Math.sin(beat * 0.5) * 0.12)); body.put(H);
    for (const s of [1, -1]) arm.put(on(H, 0.34, 0.66, s * 0.4, 0, turn > 0.5 ? 1.1 + Math.sin(p.t * 20 + s) * 0.4 : -0.2 + Math.sin(beat + (s > 0 ? 0 : Math.PI)) * 0.55, 0, 1.15));
    head.put(on(H, 0.3, 1.02 + turn * 0.14, 0, -turn * 2.7, turn ? Math.sin(p.t * 21) * 0.09 * turn : Math.sin(beat) * 0.16, Math.sin(beat * 0.5) * 0.2, 1.08));
    if (p.held && p.far < 80 && v > 1) for (let i = 0; i < 5; i++) { const k = (p.t * (0.35 + fast * 0.4) + i / 5) % 1; at(p, x - 0.2 - k * (1 + fast * 5), FLOOR + 2.1 + k * 2.6, Math.sin(k * 8 + i * 2) * 0.8); notes.put(faceEye(M, (0.7 + k * 0.5) * clamp((1 - k) * 4) * clamp(k * 8)), TONES[i % 4]); }
  } };
}
/** A pan as large as a car. Somebody uses it as a bath. */
function soup(color: string, max: number): Kit {
  const pan = new Fleet((m) => {
    m.of([0.2, 0.55, 0, 0]).add(new THREE.LatheGeometry([[0, 0.03], [1.16, 0.03], [1.26, 0.12], [1.29, 1.82], [1.4, 1.88], [1.4, 1.95], [1.25, 1.95], [1.2, 1.8], [1.18, 0.9]].map(([r, y]) => new THREE.Vector2(r, y)), m.far ? 12 : 26), "#dbe1ec"); m.of([0.3, 0.05, 0, 0]).tube(color, 0, 0.95, 0, 1.305, 0.6, "y", 26, 1.31);
    m.of(PLAIN); for (let i = 0; i < 12; i++) m.ball("#fff4dc", Math.cos(i * 0.5236) * 1.3, 0.95, Math.sin(i * 0.5236) * 1.3, 0.11, [0.5, 1, 1], 6);
    m.both(1.5, (z) => m.of([0.5, 0, 0, 0]).pipe("#2c2937", [[-0.4, 1.4, z * 0.86], [-0.34, 1.45, z * 1.06], [0.34, 1.45, z * 1.06], [0.4, 1.4, z * 0.86]], 0.1, 7, 9)); m.of(STEEL).tube("#4a4756", 0, 0.02, 0, 1.36, 0.1, "y", 20);
  }, max);
  const liquid = new Fleet((m) => { m.of([0.14, 0, 0.12, 0]).tube(color, 0, -0.05, 0, 1.2, 0.1, "y", 24); for (let i = 0; i < 9; i++) { const a = i * 2.4 + 1, r = 0.32 * Math.sqrt(i + 1.4); m.ball(["#ff7a2e", "#7fbf45", "#ffe07a"][i % 3], Math.cos(a) * r, 0.03, Math.sin(a) * r, 0.15, [1, 0.6, 1], 7); } }, max, { ...ALWAYS, shadow: false }), bird = new Fleet(C.chicken, max, ALWAYS), ring = new Fleet(C.floaty, max, { ...ALWAYS, shadow: false }), ladle = new Fleet((m) => m.of(CHROME).tube("#e6ebf5", 0, 0.95, 0, 0.055, 1.9, "y", 6).hoop("#e6ebf5", 0.1, 1.9, 0, 0.1, 0.045, [0, 0, 0], 10, Math.PI), max, { ...ALWAYS, shadow: false }), drop = new Fleet((m) => m.of([0.14, 0, 0.12, 0]).ball(color, 0, 0, 0, 0.2, [1, 1, 1], 7), max * 6, { ...ALWAYS, shadow: false });
  return { parts: [pan, liquid, bird, ring, ladle, drop], put(p) {
    const m = p.mem, tilt = m.a.to(p.sway * 0.5, p.dt), wave = Math.sin(p.t * 4 + m.seed) * 0.03 * (1 + Math.abs(tilt) * 4), side = m.b.to(m.lean.x * 3, p.dt), y = FLOOR + 0.35 + p.left * 1.42;
    pan.put(at(p, MID, FLOOR, 0)); H.copy(at(p, MID, y, 0, 0, tilt * 0.6, side * 0.4 + wave)); liquid.put(H);
    const bx = clamp(tilt * 0.9, -0.55, 0.55), bz = clamp(side * 0.8 + Math.sin(p.t * 0.7) * 0.2, -0.5, 0.5), bob = Math.sin(p.t * 3.1) * 0.04, fright = clamp(Math.abs(p.sway) - 0.6) * 2; on(H, bx, 0.1 + bob, bz); N.copy(M); ring.put(N); bird.put(on(N, 0, -0.02 + fright * Math.abs(Math.sin(p.t * 16)) * 0.22, 0, Math.PI + Math.sin(p.t * 0.6 + m.seed) * 0.8, bob * 2 + Math.sin(p.t * 24) * 0.2 * fright));
    ladle.put(at(p, MID + 0.75, y - 0.3, -0.75, p.t * 0.2, -0.5 - tilt * 0.5, -0.35)); void side;
    // Over the edge
    if (Math.abs(p.sway) > 0.75 && p.far < 90) for (let i = 0; i < 6; i++) { const k = (p.t * 1.7 + i / 6) % 1, d = Math.sign(p.sway); drop.put(at(p, MID + d * (-1.2 - k * 1.7), FLOOR + 1.9 + Math.sin(k * 2.6) * 1.1 - k * 1.2, (i / 5 - 0.5) * 1.9, 0, 0, 0, 1.3 * (1 - k * 0.7))); }
  } };
}
/** It wants to roll, so it stands on rollers. On top somebody runs along to stay there. It loses air. */
function wheel(color: string, max: number): Kit {
  const tyre = new Fleet((m) => {
    m.of(RUBBER).add(new THREE.TorusGeometry(1.72, 0.6, m.far ? 6 : 10, m.far ? 14 : 28), color); const n = m.far ? 12 : 24; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; for (const s of [1, -1]) m.box(color, Math.cos(a + s * 0.06) * 2.3, Math.sin(a + s * 0.06) * 2.3, s * 0.26, 0.2, 0.34, 0.5, 0.05, [0, 0, a]); }
    m.of([0.3, 0.3, 0, 0]).tube("#ffb72e", 0, 0, 0, 1.24, 0.5, "z", 22).tube("#ffdf8a", 0, 0, 0, 1.0, 0.54, "z", 20); m.of(CHROME).tube("#e6ebf5", 0, 0, 0, 0.36, 0.74, "z", 12); m.of(STEEL); for (let i = 0; i < 6; i++) m.tube("#7a5a1c", Math.cos(i * 1.047) * 0.68, Math.sin(i * 1.047) * 0.68, 0, 0.19, 0.57, "z", 9);
  }, max, ALWAYS);
  const frame = new Fleet((m) => { m.of(STEEL).both(0.86, (z) => m.box("#4f6fb5", 0, 0.26, z, 3.4, 0.34, 0.24, 0.05)).box("#4f6fb5", 1.6, 0.2, 0, 0.3, 0.24, 1.9, 0.04).box("#4f6fb5", -1.6, 0.2, 0, 0.3, 0.24, 1.9, 0.04); m.of(CHROME); for (const x of [0.95, -0.95]) m.tube("#d7dce8", x, 0.42, 0, 0.2, 1.7, "z", 10); }, max);
  const who = new Fleet(C.hamster, max, ALWAYS), feet = new Fleet(C.paw, max * 4, { ...ALWAYS, shadow: false }), patchy = new Fleet((m) => m.of([0.6, 0, 0, 0]).both(0.6, (z) => m.box("#ffd9b0", 1.72, 0, z, 0.2, 0.74, 0.05, 0, [0, 0, 0.7]).box("#ffd9b0", 1.72, 0, z, 0.2, 0.74, 0.05, 0, [0, 0, -0.7])), max * 3, { ...ALWAYS, shadow: false });
  return { parts: [tyre, frame, who, feet, patchy], put(p) {
    const m = p.mem, v = m.v; m.spin += (v * p.dt) / 2.4; const air = 0.62 + 0.38 * clamp((p.left - 0.25) / 0.75), lean = m.a.to(p.sway * 0.27, p.dt), jog = p.t * (3 + Math.min(16, Math.abs(v) * 0.75)), run = clamp(Math.abs(v) / 6), high = 0.42 + 4.6 * air, wobble = clamp(Math.abs(p.sway) - 0.45, 0, 1), y = FLOOR;
    const skew = 0.2 + Math.sin(p.t * 0.9 + m.seed) * 0.05 * run; frame.put(at(p, MID, y, 0, skew)); H.copy(at(p, MID, y + 0.36, 0, skew, 0, lean));
    N.copy(H).multiply(O.makeScale(1 + (1 - air) * 0.32, air, 1 + (1 - air) * 0.7)).multiply(O.makeTranslation(0, 2.32, 0)).multiply(O.makeRotationZ(-m.spin)); tyre.put(N);
    const hurt = p.left < 0.45 ? 3 : p.left < 0.65 ? 2 : p.left < 0.85 ? 1 : 0; for (let i = 0; i < hurt; i++) patchy.put(M.copy(N).multiply(O.makeRotationZ(i * 2.1 + 0.5)));
    // Runs backwards when you go ahead, like on a ball. It looks at where it comes from.
    H.copy(on(H, Math.sin(p.t * 1.3) * 0.12, high - 0.16 + Math.abs(Math.sin(jog)) * 0.13 * run, 0, Math.PI, run * 0.1, lean * 0.6 + wobble * Math.sin(p.t * 13) * 0.3, 1.25)); who.put(H);
    for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, foot = i < 2, k = Math.sin(jog + (s > 0 ? 0 : Math.PI) + (foot ? 0 : Math.PI)); feet.put(foot ? on(H, k * 0.24 * run, 0.16 + Math.max(0, Math.cos(jog + (s > 0 ? 0 : Math.PI))) * 0.14 * run, s * 0.2) : wobble > 0.1 ? on(H, 0.05, 0.82, s * 0.42, 0, 0, -s * (2.1 + Math.sin(p.t * 26 + i) * 0.7)) : on(H, 0.2, 0.66, s * 0.36, 0, k * 0.8 * run + 0.3, 0)); }
  } };
}
/** A crate with a party in it, and the only one who read the label. */
function rockets(color: string, max: number): Kit {
  const TIN = [color, "#ffd34d", "#4ea3ff", "#ffffff", "#7bd957"], crate = new Fleet((m) => {
    m.of(PLAIN).box("#b9804a", 0, 0.5, 0, 3, 1, 2.2, 0.06); for (const x of [-1.42, 0, 1.42]) m.box("#8a5a32", x, 0.52, 0, 0.2, 1.08, 2.32, 0); m.of([0.6, 0, 0, 0]).both(1.13, (z) => m.box("#ffd21f", 0.7, 0.54, z, 0.9, 0.62, 0.04, 0).box("#ffd21f", -0.7, 0.54, z, 0.9, 0.62, 0.04, 0));
    m.box("#ffd21f", -1.54, 0.54, 0, 0.04, 0.72, 1.3, 0); m.of(GLOSS).box("#e02b20", -1.57, 0.6, 0, 0.03, 0.36, 0.13, 0).box("#e02b20", -1.57, 0.31, 0, 0.03, 0.12, 0.13, 0).both(1.16, (z) => { for (const x of [0.7, -0.7]) m.box("#e02b20", x, 0.6, z, 0.12, 0.3, 0.03, 0).box("#e02b20", x, 0.34, z, 0.12, 0.11, 0.03, 0); });
  }, max), stick = new Fleet((m) => m.of([0.28, 0, 0, 1]).tube("#ffffff", 0, 0.62, 0, 0.23, 1.25, "y", 10).tube("#ffffff", 0, 1.5, 0, 0.32, 0.56, "y", 10, 0.01).of(PLAIN).tube("#fff4dc", 0, 0.62, 0, 0.236, 0.2, "y", 10).of([0.28, 0, 0, 7]).tube("#ffffff", 0, 0.98, 0, 0.238, 0.14, "y", 10).tube("#ffffff", 0, 0.24, 0, 0.238, 0.14, "y", 10).of([0.2, 0, 0.3, 0]).both(0.12, (z) => m.ball("#ffffff", -0.2, 0.62, z, 0.1, [0.6, 1, 1], 7).ball("#17141f", -0.27, 0.62, z, 0.05, [0.6, 1, 1], 6)), max * 9, ALWAYS);
  const spark = new Fleet((m) => m.of([0.5, 0, 5, 0]).ball("#ffd27a", 0, 0, 0, 0.13, [1, 1, 1], 6), max * 3, { ...ALWAYS, shadow: false }), who = new Fleet(C.penguin, max), wing = new Fleet(C.flipper, max * 2, { ...ALWAYS, shadow: false }), bucket = new Fleet((m) => m.of([0.3, 0.4, 0, 0]).tube("#e8322b", 0, -0.2, 0, 0.2, 0.36, "y", 11, 0.27).of([0.1, 0, 0.2, 0]).tube("#7fd0ff", 0, -0.04, 0, 0.22, 0.05, "y", 11), max, { ...ALWAYS, shadow: false });
  return { parts: [crate, stick, spark, who, wing, bucket], put(p) {
    const m = p.mem, n = Math.max(2, Math.round(p.left * 9)), jolt = m.a.to(m.bounce.x * 3 + m.lean.x * 2, p.dt), lit = p.left < 0.98 || !!p.held;
    crate.put(at(p, -3.7, FLOOR, 0));
    for (let i = 0; i < n; i++) { const k = (i * 4) % 9, x = -4.7 + (k % 3) * 1.0, z = -0.66 + Math.floor(k / 3) * 0.66, j = Math.sin(p.t * 21 + i * 2) * 0.03 * (p.held ? 1 : 0); stick.put(at(p, x, FLOOR + 0.72 + ((k * 7) % 5) * 0.07 + Math.abs(j), z, i * 0.7 + (i % 2 ? 0 : 0.4), j + jolt * 0.12, jolt * 0.2), TIN[k % 5], undefined, TIN[(k + 2) % 5]); if (i < 3 && lit && Math.sin(p.t * 37 + i * 2.3) > -0.3) spark.put(on(M, 0, 1.9 + Math.random() * 0.12, 0, 0, 0, 0, 0.6 + Math.random())); }
    // Runs to and fro on what is left of the floor
    const run = p.held ? Math.sin(p.t * 2.3 + m.seed) : 0, hop = Math.abs(Math.sin(p.t * (p.held ? 11 : 2.4))) * (p.held ? 0.16 : 0.04), H2 = H.copy(at(p, -7.3 + run * 0.35, FLOOR + hop, run * 0.62, Math.cos(p.t * 2.3 + m.seed) * 1.2 * (p.held ? 1 : 0.3) + (Math.sin(p.t * 0.7) > 0 ? 0 : Math.PI), 0, Math.sin(p.t * 11) * 0.12)); who.put(H2);
    wing.put(on(H2, -0.02, 0.92, 0.42, 0, 0, -0.6 - Math.sin(p.t * 22) * 0.7)); wing.put(on(H2, 0.1, 0.92, -0.42, 0, 0.9, 0.5)); bucket.put(on(H2, 0.42, 0.78, -0.46, 0, Math.sin(p.t * 9) * 0.3));
  } };
}
/** Whatever is in it, it looks back. */
function crate(color: string, max: number): Kit {
  const a = new Fleet((m) => { m.of(PLAIN).box(color, 0, 1.0, 0, 3.4, 2, 2.2, 0.08); for (const x of [-1.6, 0, 1.6]) m.box("#8a5a30", x, 1, 0, 0.24, 2.1, 2.34, 0); m.of([1, 0, 0, 0]).box("#120f1a", -1.72, 1.35, 0, 0.05, 0.42, 1.5, 0); }, max), b = new Fleet((m) => { m.of([0.2, 0, 1.4, 0]).both(0.26, (z) => m.ball("#fff7a8", 0, 0, z, 0.17, [0.4, 1, 1], 9)).of(PLAIN).both(0.26, (z) => m.ball("#120f1a", -0.07, 0, z, 0.075, [0.4, 1, 1], 6)); }, max, { ...ALWAYS, shadow: false });
  return { parts: [a, b], put(p) { a.put(at(p, MID, FLOOR, p.sway * 0.1, 0, 0, p.sway * 0.06)); if (Math.sin(p.t * 1.1 + p.mem.seed) > -0.92) b.put(at(p, MID - 1.76, FLOOR + 1.35, Math.sin(p.t * 0.9 + p.mem.seed) * 0.3)); } };
}

/** All loads there are. */
export class Loads {
  readonly obj = new THREE.Group();
  /** Something fell off: which kind it looks like, how many pieces, where the trailer is, and what it remembers. */
  onLoss: (looks: string, color: string, n: number, at: THREE.Matrix4, m: Mem) => void = () => {};
  private walkers: ReturnType<typeof walker> | null = null;
  private kits = new Map<string, Kit>(); private made = ""; private defs: Record<string, LoadDef> = {};
  /** Builds a shape for every kind of load in the settings. */
  set(defs: Record<string, LoadDef>, max = 30): void {
    const key = Object.entries(defs).map(([k, d]) => k + d.looks + d.loadColor).join(); this.defs = defs;
    if (key === this.made) return;
    this.made = key;
    for (const k of this.kits.values()) for (const p of k.parts) p.dispose();
    this.kits.clear();
    for (const [id, d] of Object.entries(defs)) {
      const c = d.loadColor, kit = d.looks === "giraffe" ? giraffe(max) : d.looks === "gold" ? golden(4) : d.looks === "jelly" ? jelly(c, max) : d.looks === "piano" ? piano(c, max) : d.looks === "soup" ? soup(c, max) : d.looks === "wheel" ? wheel(c, max) : d.looks === "rockets" ? rockets(c, max) : crate(c, max);
      this.kits.set(id, kit);
      for (const p of kit.parts) this.obj.add(...p.meshes);
    }
  }
  tint(kind: string): string { return this.defs[kind]?.loadColor ?? "#ffffff"; }
  looks(kind: string): string { return this.defs[kind]?.looks ?? ""; }
  put(kind: string, p: LoadPose): void {
    const kit = this.kits.get(kind), d = this.defs[kind]; if (!kit || !d) return;
    const m = p.mem; m.at.copy(p.at); m.hot = d.looks === "soup";
    // Told in pieces, so that something big falls once and not as crumbs in every picture.
    if (p.left > m.left + 0.02) m.left = p.left; const piece = d.looks === "jelly" ? 0.2 : 0.09, n = Math.floor((m.left - p.left) / piece + 1e-3); if (n > 0) { m.left -= n * piece; this.onLoss(d.looks, d.loadColor, Math.min(4, n), p.at, m); }
    kit.put(p);
  }
  /** A giraffe that gets out of its bed and goes in on its own feet. */
  walk(p: LoadPose, up: number, duck: number): void { if (!this.walkers) { this.walkers = walker(6); for (const f of this.walkers.parts) this.obj.add(...f.meshes); } this.walkers.put(p, up, duck); }
  end(): void { for (const k of this.kits.values()) for (const p of k.parts) p.end(); if (this.walkers) for (const p of this.walkers.parts) p.end(); }
}
