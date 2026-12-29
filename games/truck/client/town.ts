import * as THREE from "three";
import { YARD, type Box, type Country, type Depot, type Road } from "../country.ts";
import { ADS_MANY, type Kit, type Wall } from "./kit.ts";

// Houses, yards and bridges. All of it goes into one Kit, so it costs two triangles for a wall with windows.

const pick = <T>(list: readonly T[], k: number): T => list[Math.floor(k * list.length) % list.length];
const PAINT = ["#ffe2b0", "#ffb98a", "#f58f7c", "#b5d6e4", "#fff3dc", "#f4d679", "#c4dba4", "#eab4c6", "#e8c9f0"], ROOF = ["#d05a42", "#a8506a", "#5a78a6", "#c97440", "#6f8f62", "#b8483c"], TRIM = "#fff6e6";

/** One house. Its front looks at the street, that is along x. */
function house(k: Kit, b: Box, snow: boolean): void {
  const r = (n: number) => { const v = Math.sin(b.seed * 0.013 + n * 12.9898) * 43758.5453; return v - Math.floor(v); };
  k.go(b.x, b.h, b.y, b.a);
  const floors = Math.max(1, Math.round((b.tall - 3.2) / 2.8) + 1), high = b.tall / floors, X = b.hx, Z = b.hy, wall = pick<Wall>(snow ? ["planks", "planks", "timber"] : ["plaster", "plaster", "timber", "brick", "plaster"], r(1)), color = wall === "brick" ? "#e89a80" : wall === "planks" ? pick(["#c98a5a", "#a8654a", "#e0b080"], r(2)) : pick(PAINT, r(2)), roof = pick(ROOF, r(3)), shop = r(4) < 0.36 && floors > 1, across = Math.max(1, Math.round((Z * 2) / 5)), deep = Math.max(1, Math.round((X * 2) / 5));
  k.box("#8f8088", 0, -1.2, 0, X * 2 + 0.3, 3, Z * 2 + 0.3, { open: true });
  const at = (f: number) => [0.3 + f * high * 0.965, 0.3 + (f + 1) * high * 0.965] as const, some = (n: number) => pick(["lit", "half", "lit", "dark", "cat", "lit", "half", "dark"] as const, r(n));
  for (let f = 0; f < floors; f++) {
    const [y0, y1] = at(f), foot = f ? 0 : 0.22;
    for (let i = 0; i < across; i++) { const z0 = Z - (i * 2 * Z) / across, z1 = Z - ((i + 1) * 2 * Z) / across, p = f ? some(f * 7 + i) : i === Math.floor(across / 2) ? "door" : shop ? "shop" : some(i + 3); k.quad([[X, y0, z0], [X, y0, z1], [X, y1, z1], [X, y1, z0]], color, `${wall}-${p}`, foot); k.quad([[-X, y0, -z0], [-X, y0, -z1], [-X, y1, -z1], [-X, y1, -z0]], color, `${wall}-${some(f * 5 + i + 20)}`, foot); }
    for (let i = 0; i < deep; i++) { const x0 = -X + (i * 2 * X) / deep, x1 = -X + ((i + 1) * 2 * X) / deep, a = some(f * 3 + i + 40), c = r(f + i + 60) < 0.5 ? "blank" : some(f * 3 + i + 50); k.quad([[x0, y0, Z], [x1, y0, Z], [x1, y1, Z], [x0, y1, Z]], color, `${wall}-${a}`, foot); k.quad([[-x0, y0, -Z], [-x1, y0, -Z], [-x1, y1, -Z], [-x0, y1, -Z]], color, `${wall}-${c}`, foot); }
  }
  const top = at(floors - 1)[1], front = r(5) < 0.55, out = 0.6, up = (front ? Z : X) * (snow ? 1.05 : 0.8 + r(6) * 0.35), cap = snow ? "#f7f8ff" : roof, cell = snow ? "plain" : "tiles", y = top - 0.05;
  if (front) {
    // The gable looks at the street.
    const A = X + out, B = Z + out * 0.8, low = y - (up * out * 0.8) / Z;
    k.quad([[A, low, B], [A, low, -B], [A, low, -B], [A, low, B]], cap); k.quad([[-A, low, B], [A, low, B], [A, y + up, 0], [-A, y + up, 0]], cap, cell, 0, undefined, [X / 2, Z / 2]); k.quad([[A, low, -B], [-A, low, -B], [-A, y + up, 0], [A, y + up, 0]], cap, cell, 0, undefined, [X / 2, Z / 2]);
    k.quad([[A, low, B], [-A, low, B], [-A, y + up - 0.25, 0], [A, y + up - 0.25, 0]], "#7a5058"); k.quad([[-A, low, -B], [A, low, -B], [A, y + up - 0.25, 0], [-A, y + up - 0.25, 0]], "#7a5058");
    for (const s of [1, -1]) { k.tri([s * X, y, s * Z], [s * X, y, -s * Z], [s * X, y + up - 0.1, 0], color); k.quad([[s * (X + 0.04), y + up * 0.22, s * 0.6], [s * (X + 0.04), y + up * 0.22, -s * 0.6], [s * (X + 0.04), y + up * 0.22 + 1.2, -s * 0.6], [s * (X + 0.04), y + up * 0.22 + 1.2, s * 0.6]], r(7) < 0.7 ? "#ffffff" : "#4a5a80", r(7) < 0.7 ? "warm" : "plain"); }
  } else {
    const A = X + out, B = Z + out * 0.8, low = y - (up * out) / X;
    k.quad([[A, low, B], [A, low, -B], [0, y + up, -B], [0, y + up, B]], cap, cell, 0, undefined, [Z / 2, X / 2]); k.quad([[-A, low, -B], [-A, low, B], [0, y + up, B], [0, y + up, -B]], cap, cell, 0, undefined, [Z / 2, X / 2]);
    k.quad([[A, low, -B], [A, low, B], [0, y + up - 0.25, B], [0, y + up - 0.25, -B]], "#7a5058"); k.quad([[-A, low, B], [-A, low, -B], [0, y + up - 0.25, -B], [0, y + up - 0.25, B]], "#7a5058");
    for (const s of [1, -1]) k.tri([-s * X, y, s * Z], [s * X, y, s * Z], [0, y + up - 0.1, s * Z], color);
    // A window in the roof.
    if (r(8) < 0.7) { const h = y + up * 0.3; k.box(color, X * 0.55, h + 0.75, 0, X * 0.6, 1.5, 1.7, { open: true }); k.quad([[X * 0.86, h + 0.25, 0.6], [X * 0.86, h + 0.25, -0.6], [X * 0.86, h + 1.35, -0.6], [X * 0.86, h + 1.35, 0.6]], "#ffffff", "warm"); k.box(cap, X * 0.52, h + 1.6, 0, X * 0.8, 0.2, 2.1); }
  }
  k.box("#b06a58", front ? -X * 0.3 : X * -0.45, y + up * 0.72, front ? Z * 0.45 : Z * 0.5, 0.8, 2.4, 0.8, { cell: "stone", open: true }); k.box("#4e3a44", front ? -X * 0.3 : X * -0.45, y + up * 0.72 + 1.3, front ? Z * 0.45 : Z * 0.5, 0.95, 0.24, 0.95);
  if (shop) { const h = at(0)[1] - 0.25; k.quad([[X + 1.7, h - 0.75, Z * 0.94], [X + 1.7, h - 0.75, -Z * 0.94], [X + 0.05, h, -Z * 0.94], [X + 0.05, h, Z * 0.94]], pick(["#ffffff", "#9fd0ff", "#ffe08a"], r(9)), "awning"); k.quad([[X + 1.7, h - 0.78, -Z * 0.94], [X + 1.7, h - 0.78, Z * 0.94], [X + 0.05, h - 0.03, Z * 0.94], [X + 0.05, h - 0.03, -Z * 0.94]], "#a08a90"); }
  else if (r(10) < 0.4 && floors > 1) { const h = at(1)[0]; k.box(TRIM, X + 0.55, h, 0, 1.1, 0.16, 2.6); k.box(TRIM, X + 1.05, h + 0.55, 0, 0.08, 0.9, 2.6); }
}

/** What moves on a building: it is drawn by itself. */
export interface Mover { what: "pudding" | "giraffe" | "pot"; x: number; y: number; h: number; a: number }
/** The building of a yard, with something on the roof that you know it by. */
function yard(k: Kit, C: Country, d: Depot, color: string, moves: Mover[]): void {
  const B = -YARD.deep / 2 - 0.2, X = YARD.shed, L = YARD.wide / 2, T = 8, look: Record<string, [string, string]> = { harbour: ["#d98a74", "stone"], town: ["#fff0d8", "corrugated"], hut: ["#c98a5a", "planks-blank"], market: ["#ffd9a0", "corrugated"], quarry: ["#e0a878", "corrugated"], zoo: ["#f4d58a", "corrugated"], mill: ["#f2dcd4", "stone"] }, [wall, cell] = look[d.look] ?? ["#e8e0e8", "corrugated"];
  k.go(d.x, d.h, d.y, d.a);
  // The front between the gates, the sides and the back.
  const front = (v0: number, v1: number, y0: number, y1: number, c = wall, p = cell, n = 1) => k.quad([[B, y0, v1], [B, y0, v0], [B, y1, v0], [B, y1, v1]], c, p, y0 < 1 ? 0.25 : 0, undefined, [Math.max(1, ((v1 - v0) / 6) * n), Math.max(1, (y1 - y0) / 6)]);
  front(-L, L, 5.6, T); let from = -L; for (const q of [0, 1, 2]) { const v = -25 + q * 9.5; front(from, v - 2.6, 0, 5.6); from = v + 2.6; } front(from, L, 0, 5.6);
  for (const s of [1, -1]) k.quad(s > 0 ? [[B - X, -2, L], [B, -2, L], [B, T, L], [B - X, T, L]] : [[B, -2, -L], [B - X, -2, -L], [B - X, T, -L], [B, T, -L]], wall, cell, 0.25, undefined, [2, 2]);
  k.quad([[B - X, -3, -L], [B - X, -3, L], [B - X, T, L], [B - X, T, -L]], wall, cell, 0.25, undefined, [10, 2]);
  // Big words on the back and the sides, because that is what most people see of it.
  k.quad([[B - X - 0.06, 3.6, -15], [B - X - 0.06, 3.6, 15], [B - X - 0.06, 7.2, 15], [B - X - 0.06, 7.2, -15]], "#ffffff", `yard${d.n}`);
  for (const s of [1, -1]) { const v = s * (L + 0.06), u = [B - X + 1.6, B - 1.6]; if (s < 0) u.reverse(); k.quad([[u[0], 1.8, v], [u[1], 1.8, v], [u[1], 6.7, v], [u[0], 6.7, v]], "#ffffff", `ad${(d.n * 2 + (s > 0 ? 1 : 0)) % ADS_MANY}`); }
  k.quad([[B, T - 0.15, L], [B, T - 0.15, -L], [B - X, T - 0.15, -L], [B - X, T - 0.15, L]], "#8d8494", "corrugated", 0, undefined, [10, 1]);
  for (const s of [1, -1]) k.box(color, B - X / 2, T + 0.15, s * L, X + 0.8, 0.7, 0.5); k.box(color, B, T + 0.15, 0, 0.5, 0.7, L * 2 + 0.5); k.box(color, B - X, T + 0.15, 0, 0.5, 0.7, L * 2 + 0.5);
  // Inside: you see it when you back up and the roof opens.
  k.quad([[B - 0.2, 0.86, 6], [B - 0.2, 0.86, -L + 0.5], [B - X + 0.3, 0.86, -L + 0.5], [B - X + 0.3, 0.86, 6]], "#b3a596", "stone", 0, undefined, [2, 6]); for (const [u, v, h, c] of [[-10, -29.6, 2.2, "#c98a4e"], [-8.4, -20.4, 1.4, "#5d86d0"], [-10.4, -20.2, 2.6, "#c98a4e"], [-10, -10.8, 1.8, "#e0a94e"], [-8.2, -10.6, 1.2, "#c98a4e"], [-10.4, -1.2, 2.4, "#5fa86a"]] as const) k.box(c, B + u, 0.86 + h / 2, v, 1.7, h, 1.7);
  for (const q of [0, 1, 2]) { const v = -25 + q * 9.5; for (const s of [1.75, -1.75]) k.box("#ffd23f", B - 4.6, 0.9, v + s, 8.6, 0.04, 0.22); }
  for (const q of [0, 1, 2]) {
    const v = -25 + q * 9.5;
    k.box("#3a3646", B - 0.35, 2.8, v, 0.5, 5.6, 5.2, { open: true }); k.quad([[B + 0.02, 0.7, v + 2.3], [B + 0.02, 0.7, v - 2.3], [B + 0.02, 5.3, v - 2.3], [B + 0.02, 5.3, v + 2.3]], "#ffffff", "gate");
    k.box("#ffd23f", B + 0.25, 0.45, v, 0.5, 0.9, 4.6, { cell: "hazard" }); for (const s of [-1.6, 1.6]) k.box("#23202b", B + 0.5, 1.05, v + s, 0.5, 0.7, 0.5); for (const s of [-2.6, 2.6]) k.box("#5a5468", B + 0.3, 2.4, v + s, 0.35, 5, 0.3);
    // A light above every gate, in the colour of the yard.
    k.box("#ffffff", B + 0.25, 5.75, v, 0.3, 0.22, 3.6, { cell: "white" }); k.box(color, B + 0.6, 6.1, v, 1.4, 0.16, 5);
  }
  // Behind this is where people work.
  for (const v of [9, 16, 23]) k.quad([[B + 0.04, 1, v + 2.5], [B + 0.04, 1, v - 2.5], [B + 0.04, 3.8, v - 2.5], [B + 0.04, 3.8, v + 2.5]], "#ffffff", "glass");
  k.box("#7a5a50", B + 0.06, 1.25, 29.5, 0.2, 2.5, 1.5); k.box("#ffffff", B + 0.2, 2.75, 29.5, 0.25, 0.2, 1.2, { cell: "warm" }); k.box(color, B + 0.9, 4.3, 18, 1.8, 0.18, 26, { cell: "awning", times: [6, 1] });
  k.box("#2a2636", B + 1.75, 7.2, 14, 0.3, 3.4, 13.4); k.quad([[B + 1.92, 5.7, 20.5], [B + 1.92, 5.7, 7.5], [B + 1.92, 8.7, 7.5], [B + 1.92, 8.7, 20.5]], "#ffffff", `yard${d.n}`);
  // The same name where you drive in, on a post.
  // It stands along the road, so you read it while you come and it is never between you and your truck.
  for (const s of [-1, 1]) {
    const v = s * (L + 3.6), c = 15; for (const u of [c - 3.2, c + 3.2]) k.box("#3a3648", u, 2.6, v, 0.3, 7, 0.3);
    k.box("#2a2636", c, 6.4, v, 7.6, 2, 0.4); k.quad([[c - 3.7, 5.5, v + 0.22], [c + 3.7, 5.5, v + 0.22], [c + 3.7, 7.3, v + 0.22], [c - 3.7, 7.3, v + 0.22]], "#ffffff", `yard${d.n}`); k.quad([[c + 3.7, 5.5, v - 0.22], [c - 3.7, 5.5, v - 0.22], [c - 3.7, 7.3, v - 0.22], [c + 3.7, 7.3, v - 0.22]], "#ffffff", `yard${d.n}`);
  }

  const M = B - X / 2, R = 23, roof = (what: Mover["what"], up = 0) => { const p = C.out(d, M, R); moves.push({ what, x: p.x, y: p.y, h: d.h + T + up, a: d.a }); };
  if (d.look === "harbour") {
    // Cranes and boxes at the quay behind the building.
    for (const [v, tall, reach] of [[-16, 25, 20], [18, 30, 24]] as const) {
      const u = B - X - 11, c = v < 0 ? "#f2a33c" : "#e4574f"; for (const a of [-3, 3]) for (const b of [-3, 3]) k.box(c, u + a, 5, v + b, 0.7, 14, 0.7); k.box(c, u, 12, v, 7.4, 0.9, 7.4); k.box(c, u, 12 + tall / 2 - 3, v, 1.6, tall - 12, 1.6); k.box("#fff3dc", u, 15, v, 3, 2.6, 3, { cell: "glass" });
      k.box(c, u - reach / 2 + 4, tall + 2, v, reach, 1, 1.2); k.box("#7a7486", u + 5.4, tall + 1, v, 3, 2, 2.2); k.box(c, u, tall + 4.6, v, 0.6, 5, 0.6); k.box("#443f52", u - reach + 6, tall - 3, v, 0.12, 9, 0.12); k.box(v < 0 ? "#4ea3ff" : "#7bd957", u - reach + 6, tall - 8.6, v, 6, 2.6, 2.5, { cell: "corrugated" }); k.box("#ffffff", u, tall + 7.3, v, 0.5, 0.5, 0.5, { cell: "red" });
    }
    const C2 = ["#e4574f", "#4ea3ff", "#ffb02e", "#7bd957", "#b9a2ff", "#fff0d8"]; for (let i = 0; i < 9; i++) for (let j = 0; j < 1 + (i % 3); j++) k.box(C2[(i * 2 + j) % 6], B - X - 5, 1.3 + j * 2.6, -30 + i * 7.4, 2.5, 2.6, 6.6, { cell: "corrugated", open: j > 0 });
  } else if (d.look === "town") { k.box("#fff3dc", M, T + 0.6, R, 11, 1, 11); roof("pudding", 1.1); }
  else if (d.look === "hut") {
    for (const s2 of [1, -1]) k.quad(s2 > 0 ? [[B + 1.5, T, L], [B + 1.5, T, 4], [M, T + 7, 4], [M, T + 7, L]] : [[B - X - 1.5, T, 4], [B - X - 1.5, T, L], [M, T + 7, L], [M, T + 7, 4]], "#c0553f", "tiles", 0, undefined, [6, 2]); for (const s2 of [1, -1]) k.box("#f7f8ff", M + s2 * 2.2, T + 5.4, (L + 4) / 2, 5.4, 0.6, L - 3.4, { turn: [0, 0, s2 * -0.68] }); k.tri([B + 1.5, T, 4], [B - X - 1.5, T, 4], [M, T + 7, 4], "#a8654a"); k.tri([B - X - 1.5, T, L], [B + 1.5, T, L], [M, T + 7, L], "#a8654a"); k.box("#b06a58", M - 2, T + 6, 25, 1.6, 6, 1.6, { cell: "stone" }); k.box("#ffffff", B - X / 2, T + 3, 3.9, 3, 2.4, 0.2, { cell: "warm" });
    for (const v of [-29, -17, -5]) k.box("#f7f8ff", M, T + 0.12, v, X - 0.6, 0.3, 10.6);
  } else if (d.look === "market") { for (let i = 0; i < 4; i++) { const v = 8 + i * 7.2; k.add(new THREE.ConeGeometry(5, 3.4, 4, 1, true), i % 2 ? "#ffffff" : "#ffd25a", [M, T + 1.7, v], [0, Math.PI / 4, 0], [1, 1, 1], "awning"); k.box("#ffffff", M, T + 3.8, v, 0.5, 0.5, 0.5, { cell: ["red", "yellow", "blue", "pink"][i] }); } }
  else if (d.look === "quarry") {
    k.box("#f2a33c", M, T + 5, R, 7, 10, 7, { cell: "corrugated" }); k.box("#8d5a3a", M, T + 10.4, R, 8, 1, 8); k.box("#ffffff", M + 3.6, T + 7, R, 0.2, 2, 4, { cell: "warm" }); k.box("#5a5468", M - 13, T + 1.5, R, 26, 1.4, 2.2, { turn: [0, 0, 0.5] }); for (let i = 0; i < 4; i++) k.box("#5a5468", M - 6 - i * 5, -1, R, 0.5, 14 - i * 4, 0.5); k.add(new THREE.ConeGeometry(9, 7, 9), "#cf9560", [M - 27, -1.5, R]); k.box("#ffffff", M, T + 11.2, R, 0.6, 0.6, 0.6, { cell: "amber" });
  } else if (d.look === "zoo") { k.box("#6aa84f", M, T + 1.2, R - 3, 11, 2.4, 14); for (const v of [R - 6, R + 1.5]) { const p = C.out(d, M, v); moves.push({ what: "giraffe", x: p.x, y: p.y, h: d.h + T + 1.6, a: d.a + (v < R - 3 ? -0.2 : 0.15) }); } for (let i = 0; i < 9; i++) k.box("#8a5a3a", B - 0.8, T + 1.7, R - 10 + i * 1.75, 0.3, 3, 0.3); }
  else if (d.look === "mill") { roof("pot"); k.box("#c9656a", M, T + 0.8, R, 9, 1.6, 9, { cell: "stone" }); for (const v of [-24, -14, -4]) { k.tube("#e8b0a0", M - 2, T + 4, v, 1.1, 9, { top: 0.8, sides: 9 }); k.tube("#c9423c", M - 2, T + 7.6, v, 0.95, 0.9, { sides: 9 }); } }
}

/** Two kinds: a red one that hangs on ropes, and one of stone with arches. */
function bridge(k: Kit, C: Country, r: Road): void {
  let i = 0;
  while (i < r.pts.length) {
    if (!r.pts[i].bridge) { i++; continue; }
    let j = i; while (j + 1 < r.pts.length && r.pts[j + 1].bridge) j++;
    const a = Math.max(0, i - 1), b = Math.min(r.pts.length - 1, j + 1), s0 = r.pts[a].s, s1 = r.pts[b].s, long = s1 - s0, H = r.half + 1, big = r.kind === "main", at = (s: number, o: number, up: number): [number, number, number] => { const q = C.at(r, s); return [q.x - q.dy * o, q.h + up, q.y + q.dx * o]; };
    const n = Math.ceil(long / 8), step = long / n, mid = C.at(r, (s0 + s1) / 2); k.go(mid.x, 0, mid.y); const L = (p: [number, number, number]): [number, number, number] => [p[0] - mid.x, p[1], p[2] - mid.y];
    const wall = (s: number, e: number, o: number, y0: number, y1: number, c: string, cell = "plain", y2 = y0, y3 = y1) => { const p = L(at(s, o, y0)), q = L(at(e, o, y2)), t = L(at(e, o, y3)), u = L(at(s, o, y1)); if (o > 0) k.quad([p, q, t, u], c, cell); else k.quad([q, p, u, t], c, cell); };
    const both = (s: number, e: number, o: number, y0: number, y1: number, c: string, cell = "plain", y2 = y0, y3 = y1) => { const p = L(at(s, o, y0)), q = L(at(e, o, y2)), t = L(at(e, o, y3)), u = L(at(s, o, y1)); k.quad([p, q, t, u], c, cell); k.quad([q, p, u, t], c, cell); };
    for (let m = 0; m < n; m++) {
      const s = s0 + m * step, e = s + step, flat = (o0: number, o1: number, up: number, c: string, down = false) => { const p = [L(at(s, o0, up)), L(at(e, o0, up)), L(at(e, o1, up)), L(at(s, o1, up))]; k.quad(down ? p : [p[3], p[2], p[1], p[0]], c); };
      for (const o of [1, -1]) {
        wall(s, e, o * (H + 0.4), big ? -1.3 : -1, 0.3, big ? "#c8473a" : "#cdbba8", big ? "plain" : "stone"); if (big) both(s, e, o * (H + 0.1), 0.75, 1.1, "#fff3e0"); else { both(s, e, o * H, 0, 1.05, "#d8c6b2", "stone"); }
        flat(o > 0 ? r.half - 0.1 : -(H + 0.4), o > 0 ? H + 0.4 : -(r.half - 0.1), big ? 0.12 : 0.1, big ? "#d9d0c4" : "#cbb9a6");
        if (big) for (const f of [0, 0.5]) { const q = C.at(r, s + step * f); k.go(q.x - q.dy * o * (H + 0.1), q.h, q.y + q.dx * o * (H + 0.1), Math.atan2(q.dy, q.dx)); k.box("#c8473a", 0, 0.55, 0, 0.16, 1.1, 0.16, { open: true }); k.go(mid.x, 0, mid.y); }
      }
      flat(-(H + 0.4), H + 0.4, big ? -1.3 : -1, "#6d5a60", true);
      if (!big) { // Arches: a pillar at each step, with a round top between them.
        const q = C.at(r, s), A = Math.atan2(q.dy, q.dx); k.go(q.x, 0, q.y, A); k.box("#c3b19e", 0, (q.h - 1) / 2 - 2.4, 0, 1.5, q.h + 4.2, H * 2 + 0.8, { cell: "stone", times: [2, 2] }); k.go(mid.x, 0, mid.y);
        for (const o of [1, -1]) for (const [f0, f1, d0, d1] of [[0.09, 0.3, 2.6, 0.9], [0.3, 0.5, 0.9, 0.35], [0.5, 0.7, 0.35, 0.9], [0.7, 0.91, 0.9, 2.6]]) wall(s + step * f0, s + step * f1, o * (H + 0.35), -1 - d0, -0.95, "#cdbba8", "stone", -1 - d1, -0.95);
      }
    }
    if (big) {
      const T = 19, t0 = s0 + long * 0.22, t1 = s0 + long * 0.78, rope = (s: number) => { if (s < t0) return 1 + (T - 1) * Math.max(0, (s - s0) / (t0 - s0)) ** 1.35; if (s > t1) return 1 + (T - 1) * Math.max(0, (s1 - s) / (s1 - t1)) ** 1.35; const u = ((s - t0) / (t1 - t0)) * 2 - 1; return 2.4 + (T - 2.4) * u * u; };
      for (const t of [t0, t1]) { const q = C.at(r, t); k.go(q.x, q.h, q.y, Math.atan2(q.dy, q.dx)); for (const o of [1, -1]) { k.box("#c8473a", 0, T / 2 - 5, o * (H + 1.3), 1.5, T + 10.5, 1.3, { foot: 0.3 }); k.box("#fff3e0", 0, T + 0.5, o * (H + 1.3), 1.9, 0.5, 1.7); k.box("#ffffff", 0, T + 1.1, o * (H + 1.3), 0.6, 0.7, 0.6, { cell: "red" }); } for (const y of [T - 2, T * 0.62]) k.box("#c8473a", 0, y, 0, 1.1, 1.3, H * 2 + 2.8); k.box("#8f8088", 0, -8, 0, 4, 6, H * 2 + 6, { cell: "stone", times: [1, 1] }); }
      k.go(mid.x, 0, mid.y);
      const N = 36; for (const o of [H + 1.3, -H - 1.3]) for (let m = 0; m < N; m++) { const s = s0 + (long * m) / N, e = s0 + (long * (m + 1)) / N; both(s, e, o, rope(s), rope(s) + 0.34, "#ffe9d0", "plain", rope(e), rope(e) + 0.34); if (m % 2) { both(s, s + 0.14, o, 0.2, rope(s), "#ffe9d0"); } if (m % 3 === 0) { const q = at(s, o, rope(s) - 0.1); k.box("#ffffff", q[0] - mid.x, q[1], q[2] - mid.y, 0.34, 0.34, 0.34, { cell: "warm", open: true }); } }
    }
    i = j + 1;
  }
}

/** Everything that people built. Returns what moves. */
export function build(k: Kit, C: Country, color: (n: number) => string): Mover[] {
  const moves: Mover[] = [];
  for (const b of C.boxes) if (b.kind === "house") house(k, b, b.h > 20);
  for (const d of C.depots) yard(k, C, d, color(d.n), moves);
  for (const r of C.roads) bridge(k, C, r);
  return moves;
}
