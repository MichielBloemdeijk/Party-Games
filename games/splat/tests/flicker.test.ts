import * as THREE from "three";
import { expect, test, vi } from "vitest";
import { clashes } from "../../../core/tests/flicker.ts";
import { fieldOf } from "../level.ts";
import { defaultContent } from "../library.ts";

// The real models, without a screen: every picture that somebody draws is empty.
vi.mock("../../../core/client/device.ts", () => ({
  software: false, touch: false, solid: (options: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(options),
}));
const nothing: unknown = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const page = { addEventListener() {}, style: {}, classList: { add() {}, toggle() {} }, dataset: {} };
vi.stubGlobal("document", { ...page, createElement: () => ({ ...page, getContext: () => nothing, width: 1, height: 1 }), documentElement: page, body: page, querySelector: () => null });
vi.stubGlobal("window", { ...globalThis, ...page });
vi.stubGlobal("matchMedia", () => ({ ...page, matches: false }));
vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });

const { weapons, levels } = defaultContent(), square = (list: { area: number }[]) => list.reduce((sum, c) => sum + c.area, 0) * 1e4;

test("no weapon or machine has two colours in one spot, because those flicker", async () => {
  const { buildBow, buildHand, buildMarker, buildPod } = await import("../client/marker.ts"), { buildHeli, buildMissile, buildSentry } = await import("../client/machines.ts");
  const things: Record<string, THREE.BufferGeometry> = {
    ...Object.fromEntries(Object.entries(weapons).map(([id, w]) => [id, buildMarker(w, "#ff4d9d").geometry])),
    ...buildBow(weapons.bow ?? Object.values(weapons)[0], "#ff4d9d"), hand: buildHand(1, "#ff9a3d", "#3d6bff", [0.1, -0.2, -0.4]), pod: buildPod("#ff4d9d"),
    missile: buildMissile("#ff4d9d"), ...buildSentry("#ff4d9d"), ...buildHeli("#ff4d9d"),
  };
  for (const [name, g] of Object.entries(things)) expect(square(clashes([g])), `${name}, in cm2`).toBeLessThan(1.5);
});

test.each(["speedball", "dock", "killhouse", "crossing"])("walls, roofs and containers of %s are not in each other's way", async (id) => {
  const { Builder } = await import("../client/builder.ts"), { placeOf } = await import("../client/places.ts");
  const f = fieldOf(levels[id]), b = new Builder(f, levels[id], nothing as never), list: THREE.BufferGeometry[] = [];
  placeOf(levels[id]).build(b, false);
  const root = b.done();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    // Signs lie on a wall on purpose, and the card pulls those forward.
    if (m.isMesh && !(o instanceof THREE.InstancedMesh) && !m.material.polygonOffset && !m.material.transparent && m.geometry.getAttribute("color")) list.push(m.geometry.clone().applyMatrix4(m.matrixWorld));
  });
  const inside = ([x, y, z]: number[]) => f.solids.some((s) => {
    const u = (x - s.x) * s.c + (z - s.y) * s.n, v = (z - s.y) * s.c - (x - s.x) * s.n;
    return y > s.z0 && y < s.z1 && (s.kind === "can" ? Math.hypot(u, v) < s.w / 2 : s.kind === "box" && Math.abs(u) < s.w / 2 - 0.001 && Math.abs(v) < s.d / 2 - 0.001);
  });
  // Only what players can see up close: on the field, not inside of a wall, and not the bottom of things that stand on the ground.
  const seen = clashes(list, 0.0012).filter(({ at, out }) => Math.abs(at[0]) < f.hx + 1 && Math.abs(at[2]) < f.hy + 1 && !(out[1] < -0.5 && at[1] < 0.6) && !inside(at.map((v, k) => v + out[k] * 0.03)));
  expect(square(seen) / 1e4, "in m2").toBeLessThan(1);
}, 60000);
