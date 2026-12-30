import * as THREE from "three";
import { expect, test, vi } from "vitest";
import { heightAt, trackOf, type Track } from "../track.ts";
import { TRACKS, type TrackId } from "../tracks/index.ts";

// No scenery where a car drives: every track is built as a page builds it on Max, and no triangle of anything solid may be inside the space
// over the road, on the lap and in every shortcut.
//
// It cannot see what a shader moves or places (wind, waves, InstancedBufferGeometry), what is only there when the camera is close, moving things
// between the moments below, the air over a hole in the road, or anything see-through (also a solid-looking thing with a transparent material).

// A canvas that takes every call and draws nothing, and graphics that can do everything, so that this needs no browser and builds Max.
const pen: object = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === "width" ? 100 : k === "data" ? new Uint8ClampedArray(4) : pen), apply: () => pen, set: () => true });
const gl = { getExtension: () => ({ loseContext() {} }), getParameter: () => "a graphics chip", getInternalformatParameter: () => new Int32Array([4]) };
vi.stubGlobal("document", { documentElement: { dataset: {} }, createElement: () => ({ width: 0, height: 0, getContext: (kind: string) => (kind === "2d" ? pen : gl) }) });
const { World } = await import("../client/world/index.ts");
const { Bag } = await import("../client/world/kit.ts");
const { software } = await import("../../../core/client/device.ts");
const { defaultContent } = await import("../library.ts");
const rules = defaultContent().drive.main;

/** The space: from the middle to this far past the edge of the road, and between these heights above it. */
const PAST = 0.5, LOW = 0.4, HIGH = 2.5;
/** Moments in seconds at which the things that move are looked at again. */
const MOMENTS = [2.5, 5, 9, 14, 21, 33, 47];

/**
 * What is in that space today. All of it is a fault that still has to be repaired, so take a place out when it is repaired: the test says when one
 * is not found any more. `file` is where the shape is made, and a place is "track path: metres", path 0 being the lap.
 */
const KNOWN: { file: string; why: string; at: string[] }[] = [
  { file: "parts.ts", why: "A board beside the road that is wider than the room it has, so that its edge hangs over the road (Yard.sign).", at: ["airport 0: 842-843", "siesta 0: 1082-1083 1300-1301 1440-1441", "harbour 0: 1432-1433", "deep 0: 1043-1044", "volcano 0: 366-367 935-936 970-971", "house 0: 300-301 1829-1830 1903-1904", "bath 0: 344-345 778-792 909-910 1121-1122 1555-1556 1716-1717", "nap 0: 389-390 550-551 617-618 817-818 1052-1053 1338-1339 1768-1769 1830-1831", "funfair 0: 60-61 100-101 840-841 920-921 985-1001 1210-1211 1250-1251 1410-1411 1450-1451 1540-1541 1599-1600 1700-1701 1790-1791 1850-1851 2030-2031 2049-2051 2170-2171", "popup 0: 948-949 1322-1323", "soup 0: 182-183 262-263 470-471 640-641 820-821 940-941 1225-1226 1446-1447 1470-1471 1580-1581 2168-2169"] },
  { file: "parts.ts", why: "The tyres where a wall ends stand in the mouth of a shortcut (Yard.ends). One in moon is a board there.", at: ["airport 1: 67-69 300-302", "siesta 1: 77-79", "canyon 1: 62-72 233-235", "snow 1: 53-55 307-308", "jungle 1: 64-65 138-140", "deep 1: 49-60", "volcano 1: 30-32 90-93", "aisle 1: 46-47", "aisle 2: 33-34", "aisle 3: 22-40 105-118", "house 1: 134-140", "bath 1: 53-54", "popup 1: 185-187", "moon 1: 30-32 287-290"] },
  { file: "road.ts", why: "Where two roads meet: the wall or the surface of one stands above the other.", at: ["airport 1: 67-68", "siesta 1: 46-79", "canyon 1: 55-71 230-271", "jungle 1: 136-149", "deep 1: 35-45 329-345", "deep 0: 825-876", "aisle 3: 105-106", "house 0: 1965-2009 2209-2243", "nap 0: 696-716 953-966", "nap 1: 12-22 139-160", "funfair 1: 9-25 198-209", "popup 1: 186-187", "popup 0: 894-901", "soup 1: 33-113 272-285", "soup 0: 1863-1875", "moon 1: 30-32"] },
  { file: "airport.ts", why: "Small, and not looked at in a picture.", at: ["airport 1: 66-67", "airport 0: 1636-1637"] },
  { file: "land.ts", why: "Small, and not looked at in a picture.", at: ["canyon 1: 85-86", "nap 0: 712-716", "popup 0: 891-898", "soup 1: 89-115"] },
  { file: "snow.ts", why: "Penguins slide over the shortcut across the lake, and nothing says that they should.", at: ["snow 0: 667-669", "snow 1: 115-144 246-261"] },
  { file: "aisle.ts", why: "Small, and not looked at in a picture.", at: ["aisle 0: 2057-2058"] },
  { file: "house.ts", why: "Things of the party stand at the edge of the road and in the shortcut.", at: ["house 0: 183-197", "house 1: 56-68"] },
  { file: "nap.ts", why: "Blocks and toys stand in the shortcut and beside the lap.", at: ["nap 1: 135-147", "nap 0: 1361-1363"] },
  { file: "index.ts", why: "Small, and not looked at in a picture.", at: ["popup 0: 893-894"] },
  { file: "poppages.ts", why: "Small, and not looked at in a picture.", at: ["popup 0: 1619-1625"] },
  { file: "popup.ts", why: "Cut-outs of paper reach over the road.", at: ["popup 0: 56-57 99-103 751-753 855-857 929-931 1011-1013 1119-1121 1375-1376"] },
  { file: "soup.ts", why: "The pot and the land around it stand in the shortcut.", at: ["soup 1: 67-69 101-103"] },
];
/** How many metres a place may move before it counts as another one. */
const NEAR = 3;
const known = KNOWN.flatMap((k) => k.at.flatMap((place) => { const [, track, path, list] = /^(\w+) (\d+): (.+)$/.exec(place)!; return list.split(" ").map((span) => { const [from, to = from] = span.split("-").map(Number); return { track, path: Number(path), from, to, file: k.file }; }); }));

interface Hit { path: number; s: number; lat: number; up: number; points: number[]; mesh: THREE.Mesh }

type P = [u: number, v: number, h: number];
/** The part of a flat shape that is on the good side of `k·p[axis] <= most`. */
function cut(shape: P[], axis: 0 | 1 | 2, k: 1 | -1, most: number): P[] {
  const out: P[] = [];
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i], b = shape[(i + 1) % shape.length], da = k * a[axis] - most, db = k * b[axis] - most;
    if (da <= 0) out.push(a);
    if (da * db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
  }
  return out;
}

/** The road in pieces of one step, and which of them are near a place. */
function space(t: Track) {
  const CELL = 12, pieces: { path: number; i: number; x: number; y: number; z: number; dx: number; dy: number; long: number; rise: number; tilt: number; wide: number }[] = [], grid = new Map<number, number[]>();
  t.paths.forEach((p, path) => {
    for (let i = 0; i < (p.closed ? p.n : p.n - 1); i++) {
      const j = (i + 1) % p.n; if (p.hole[i] || p.hole[j]) continue;
      const long = Math.hypot(p.x[j] - p.x[i], p.y[j] - p.y[i]) || 1e-6, q = { path, i, x: p.x[i], y: p.y[i], z: p.z[i], dx: (p.x[j] - p.x[i]) / long, dy: (p.y[j] - p.y[i]) / long, long, rise: (p.z[j] - p.z[i]) / long, tilt: (p.tilt[i] + p.tilt[j]) / 2, wide: Math.min(p.half[i], p.half[j]) + PAST };
      const n = pieces.push(q) - 1, r = q.wide + long;
      for (let a = Math.floor((q.x - r) / CELL); a <= Math.floor((q.x + r) / CELL); a++) for (let b = Math.floor((q.y - r) / CELL); b <= Math.floor((q.y + r) / CELL); b++) { const key = a * 4096 + b; let l = grid.get(key); if (!l) grid.set(key, (l = [])); l.push(n); }
    }
  });
  const near = new Set<number>(), lowest = Math.min(...t.paths.map((p) => Math.min(...p.z))) - 4, highest = Math.max(...t.paths.map((p) => Math.max(...p.z))) + 6;
  /** Where this triangle is in the space, at most one place for every path. */
  return (v: number[], found: (path: number, s: number, lat: number, up: number) => void): void => {
    if (Math.max(v[1], v[4], v[7]) < lowest || Math.min(v[1], v[4], v[7]) > highest) return;
    const a0 = Math.floor(Math.min(v[0], v[3], v[6]) / CELL), a1 = Math.floor(Math.max(v[0], v[3], v[6]) / CELL), b0 = Math.floor(Math.min(v[2], v[5], v[8]) / CELL), b1 = Math.floor(Math.max(v[2], v[5], v[8]) / CELL);
    near.clear(); for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) for (const n of grid.get(a * 4096 + b) ?? []) near.add(n);
    let done = 0;
    for (const n of near) {
      const q = pieces[n]; if (done & (1 << q.path)) continue;
      let shape: P[] = [];
      for (let k = 0; k < 9; k += 3) { const x = v[k] - q.x, y = v[k + 2] - q.y, u = x * q.dx + y * q.dy, lat = y * q.dx - x * q.dy; shape.push([u, lat, v[k + 1] - q.z - q.rise * u - q.tilt * lat]); }
      // A little longer than the piece, so that nothing hides in the wedge between two pieces in a corner.
      shape = cut(cut(shape, 0, -1, 0.3), 0, 1, q.long + 0.3); if (!shape.length) continue;
      shape = cut(cut(shape, 1, -1, q.wide), 1, 1, q.wide); if (!shape.length) continue;
      shape = cut(cut(shape, 2, -1, -LOW), 2, 1, HIGH); if (!shape.length) continue;
      const mean = (axis: 0 | 1 | 2) => shape.reduce((sum, p) => sum + p[axis], 0) / shape.length;
      done |= 1 << q.path; const p = t.paths[q.path], s = q.i * p.step + mean(0);
      found(q.path, p.closed ? (s + p.length) % p.length : Math.max(0, Math.min(p.length, s)), mean(1), mean(2));
    }
  };
}

/** Solid: you cannot see through it, and it hides what is behind it. Smoke, light beams, glass, mist and particles do neither. */
const solidOne = (m: THREE.Material) => m.visible && !m.transparent && m.depthWrite;

/** Every triangle of solid scenery that is in the space. `seen` remembers where things were, so that a second look only takes what has moved. */
function look(root: THREE.Object3D, meet: ReturnType<typeof space>, seen: Map<string, string>, hits: Hit[]): void {
  const m = new THREE.Matrix4(), one = new THREE.Matrix4(), at = new THREE.Vector3(), v = new Array<number>(9);
  root.updateMatrixWorld(true);
  const visit = (o: THREE.Object3D) => {
    if (!o.visible) return;
    // Of something with more and less detail, only what you see close by.
    if (o instanceof THREE.LOD) { if (o.levels[0]) visit(o.levels[0].object); return; }
    for (const c of o.children) visit(c);
    const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
    const g = mesh.geometry, materials = [mesh.material].flat(), place = g.getAttribute("position");
    // Where a shader puts the copies of this, we cannot know.
    if (!place || (g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry || !materials.some(solidOne)) return;
    const many = mesh instanceof THREE.InstancedMesh ? mesh.count : 1, index = g.index, count = index ? index.count : place.count;
    for (let n = 0; n < many; n++) {
      if (mesh instanceof THREE.InstancedMesh) { mesh.getMatrixAt(n, one); m.multiplyMatrices(mesh.matrixWorld, one); } else m.copy(mesh.matrixWorld);
      const key = `${mesh.id} ${n}`, now = `${m.elements.join()} ${(place as THREE.BufferAttribute).version}`; if (seen.get(key) === now) continue; seen.set(key, now);
      if (!g.boundingBox) g.computeBoundingBox();
      const points = new Float64Array(place.count * 3); for (let i = 0; i < place.count; i++) at.fromBufferAttribute(place, i).applyMatrix4(m).toArray(points, i * 3);
      for (let f = 0; f + 2 < count; f += 3) {
        const group = materials.length > 1 ? g.groups.find((q) => f >= q.start && f < q.start + q.count) : undefined; if (materials.length > 1 && !(group && solidOne(materials[group.materialIndex ?? 0]))) continue;
        for (let k = 0; k < 3; k++) { const i = (index ? index.getX(f + k) : f + k) * 3; v[k * 3] = points[i]; v[k * 3 + 1] = points[i + 1]; v[k * 3 + 2] = points[i + 2]; }
        meet(v, (path, s, lat, up) => hits.push({ path, s, lat, up, points: v.slice(), mesh }));
      }
    }
  };
  visit(root);
}

interface Built { obj: THREE.Group; yard: { moving: ((time: number, dt: number) => void)[] }; dispose(): void }
function world(id: TrackId): Built {
  const w = new World({ track: trackOf(TRACKS[id]), id, rules }); w.build();
  return w as unknown as Built;
}
function check(id: TrackId, w: Built): Hit[] {
  const meet = space(trackOf(TRACKS[id])), seen = new Map<string, string>(), hits: Hit[] = [];
  look(w.obj, meet, seen, hits);
  let was = 0; for (const time of MOMENTS) { for (const move of w.yard.moving) move(time, time - was); was = time; look(w.obj, meet, seen, hits); }
  return hits;
}

const spotKey = (x: number, y: number, z: number) => `${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`;
/** Where in client/world a call comes from: the innermost places first, and not the tools in kit.ts. */
function caller(): string {
  const lines = [...(new Error().stack ?? "").matchAll(/client\/world\/(\w+\.ts):(\d+)/g)].filter((m) => m[1] !== "kit.ts");
  return lines.slice(0, 2).map((m) => `${m[1]}:${m[2]}`).join(" < ");
}
/** Builds the world once more and notes which line makes each of these triangles. Only when something was found, because it is slow. */
function sources(id: TrackId, hits: readonly Hit[]): (h: Hit) => string {
  const wanted = new Set(hits.flatMap((h) => [0, 3, 6].map((k) => spotKey(h.points[k], h.points[k + 1], h.points[k + 2])))), points = new Map<string, string>(), shapes = new WeakMap<THREE.BufferGeometry, string>(), copies = new WeakMap<THREE.Object3D, string>();
  const was = { point: Bag.prototype.point, set: THREE.BufferGeometry.prototype.setAttribute, put: THREE.InstancedMesh.prototype.setMatrixAt }, limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 30;
  Bag.prototype.point = function (this: InstanceType<typeof Bag>, ...all: Parameters<typeof was.point>) { const key = spotKey(all[0], all[1], all[2]); if (wanted.has(key) && !points.has(key)) points.set(key, caller()); return was.point.apply(this, all); };
  THREE.BufferGeometry.prototype.setAttribute = function (name, a) { if (name === "position" && !shapes.has(this)) { const from = caller(); if (from) shapes.set(this, from); } return was.set.call(this, name, a) as never; };
  THREE.InstancedMesh.prototype.setMatrixAt = function (i, matrix) { if (!copies.has(this)) copies.set(this, caller()); was.put.call(this, i, matrix); return this; };
  try {
    // The meshes of the new world are other objects, in the same order.
    const w = world(id), again = check(id, w), found = new Map<string, string>();
    for (const h of again) {
      const from = [0, 3, 6].map((k) => points.get(spotKey(h.points[k], h.points[k + 1], h.points[k + 2]))).find(Boolean) ?? copies.get(h.mesh) ?? shapes.get(h.mesh.geometry);
      if (from) found.set(h.points.map((k) => k.toFixed(2)).join(), from);
    }
    w.dispose();
    return (h) => found.get(h.points.map((k) => k.toFixed(2)).join()) ?? "";
  } finally { Bag.prototype.point = was.point; THREE.BufferGeometry.prototype.setAttribute = was.set; THREE.InstancedMesh.prototype.setMatrixAt = was.put; Error.stackTraceLimit = limit; }
}

/** One line for every thing: hits of the same line of code that are close together along the same path. */
function report(id: TrackId, hits: Hit[]): { line: string; path: number; from: number; to: number; source: string }[] {
  if (!hits.length) return [];
  const t = trackOf(TRACKS[id]), of = sources(id, hits), rows = hits.map((h) => ({ h, source: of(h) || `${h.mesh.name || h.mesh.geometry.type} (no line known)` })).sort((a, b) => a.source.localeCompare(b.source) || a.h.path - b.h.path || a.h.s - b.h.s), out: (typeof rows)[] = [];
  for (const row of rows) { const last = out.at(-1)?.at(-1); if (last && last.source === row.source && last.h.path === row.h.path && row.h.s - last.h.s < 8) out.at(-1)!.push(row); else out.push([row]); }
  return out.map((group) => {
    const { source, h: { path, mesh } } = group[0], span = (list: number[]) => { const a = Math.min(...list).toFixed(1), b = Math.max(...list).toFixed(1); return a === b ? a : `${a} to ${b}`; }, from = group[0].h.s, to = group.at(-1)!.h.s;
    const p = t.paths[path], onto = Math.max(...group.map((r) => p.half[Math.min(p.n - 1, Math.round(r.h.s / p.step))] - Math.abs(r.h.lat)));
    return { path, from, to, source, line: `${id}, ${path ? `shortcut ${path}` : "lap"}, at ${span(group.map((r) => r.h.s))} m, ${span(group.map((r) => r.h.lat))} m to the right, ${span(group.map((r) => r.h.up))} m up, ${onto > 0 ? `${onto.toFixed(1)} m onto the road` : "at its edge"}: ${mesh.name || mesh.type} from ${source} (${group.length} triangles)` };
  });
}

test("a box on the road is found", () => {
  expect(software).toBe(false);
  const id: TrackId = "harbour", t = trackOf(TRACKS[id]), p = t.paths[0], w = world(id), before = check(id, w).length;
  const s = 40, i = Math.round(s / p.step), side = p.half[i] - 0.3, box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial()); box.name = "a box";
  box.position.set(p.x[i] - Math.sin(p.a[i]) * side, heightAt(p, s, side) + 1, p.y[i] + Math.cos(p.a[i]) * side); w.obj.add(box);
  const found = check(id, w).filter((h) => h.mesh === box);
  expect(found.length).toBeGreaterThan(0);
  expect(found[0].path).toBe(0); expect(found[0].s).toBeCloseTo(s, 0); expect(found[0].lat).toBeCloseTo(side, 0);
  // Beside the road, under it, or see-through, the same box is allowed.
  for (const change of [() => { box.position.y += 3; }, () => { box.position.y -= 6; }, () => { box.position.y += 3; box.material.transparent = true; }]) { change(); expect(check(id, w).filter((h) => h.mesh === box)).toEqual([]); }
  w.obj.remove(box); expect(check(id, w).length).toBeLessThanOrEqual(before); w.dispose();
});

test.each(Object.keys(TRACKS) as TrackId[])("%s: nothing stands where a car drives", (id) => {
  const w = world(id), hits = check(id, w), list = report(id, hits); w.dispose();
  const here = known.filter((k) => k.track === id), is = (k: (typeof known)[number], r: (typeof list)[number]) => k.path === r.path && r.source.startsWith(`${k.file}:`) && r.from >= k.from - NEAR && r.to <= k.to + NEAR;
  expect(list.filter((r) => !here.some((k) => is(k, r))).map((r) => r.line)).toEqual([]);
  expect(here.filter((k) => !list.some((r) => is(k, r))), "not found any more: take it out of KNOWN").toEqual([]);
}, 60_000);
