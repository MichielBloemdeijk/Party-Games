// Everything of the graphics kit in one scene. `npm run dev minigames`, and then open /docs/gallery/?mood=dusk
import * as THREE from "three";
import { Effects } from "../../core/client/effects.ts";
import type { Mood } from "../../core/client/film.ts";
import { Lamps } from "../../core/client/light.ts";
import { feet, flowers, grass, rocks, scatter, trees, water } from "../../core/client/nature.ts";
import { rim } from "../../core/client/shade.ts";
import { skyline } from "../../core/client/sky.ts";
import { Studio } from "../../core/client/studio.ts";
import { bevel, puck, surface, type Surface } from "../../core/client/surface.ts";

const q = new URLSearchParams(location.search), mood = (q.get("mood") ?? "day") as Mood, renderer = new THREE.WebGLRenderer({ canvas: document.querySelector("canvas")!, powerPreference: "high-performance" });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400), studio = new Studio(renderer, scene, camera, mood, { below: "clouds" }), fx = new Effects(scene), look = studio.rig.look;
const size = () => studio.resize(innerWidth, innerHeight, q.has("phone")); size(); addEventListener("resize", size);
const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };

add(puck(30, 2, 0.3, 96), surface("grass", { color: "#6fa354", second: "#5a8f4a" }), 0, -1, 0);
const pond = (x: number, z: number) => 1.1 - Math.hypot((x + 9) / 4.6, (z - 3) / 3.2) * 1.1;
const dry = (x: number, z: number) => pond(x, z) < -0.05 && Math.hypot(x, z) < 29 && !(Math.abs(x - 6) < 7.4 && Math.abs(z - 1) < 5.4);
scene.add(grass(scatter(26000, -29, -29, 29, 29, (x, z, r) => (dry(x, z) ? 0.7 + r() * 0.6 : 0)), { high: 0.32 }));
scene.add(flowers(scatter(700, -29, -29, 29, 29, (x, z, r) => (dry(x, z) && r() < 0.6 ? 0.8 + r() * 0.5 : 0)).map((s, i) => ({ ...s, color: ["#ffffff", "#ffd84a", "#ff9ac0", "#b79cff"][i % 4] }))));
scene.add(water(-15, -1, -3, 7, 0.03, look, pond));
scene.add(trees("round", [{ x: -8, z: -5 }, { x: -12, z: -7, size: 1.2 }, { x: -3.5, z: -8 }]), trees("round", [{ x: 1, z: -8.5 }], { dark: "#b0487a", light: "#ffb3cf" }), trees("tall", [{ x: 4, z: -9 }, { x: 5.6, z: -9.4 }]), trees("pine", [{ x: 9, z: -8.5 }, { x: 11.5, z: -9.6, size: 1.2 }, { x: 13.5, z: -8 }]), trees("bush", [{ x: -5, z: -4 }, { x: -13.5, z: -2 }, { x: 0, z: -6 }], { dots: "#ff5a6e" }), trees("hedge", [{ x: -6, z: 8, turn: 0 }, { x: -4, z: 8, turn: 0 }]));
scene.add(rocks([{ x: -13.4, z: 2.5, size: 0.9 }, { x: -12.6, z: 5, size: 0.6 }, { x: -5, z: 1, size: 0.55 }, { x: -4.4, z: 1.8, size: 0.35 }, { x: -9, z: 6.6, size: 0.5 }]));
scene.add(skyline("mountains", look, { near: 90, far: 160, layers: 3, high: 26 }), skyline("hills", look, { near: 45, far: 80, layers: 3, high: 4 }));
const all: [Surface, string, string?][] = [["wood", "#c08a55"], ["tiles", "#c9bda8"], ["bricks", "#b8604d"], ["carpet", "#a63d4c", "#e0b25a"], ["metal", "#8d9bb0"], ["snow", "#f4f8ff"], ["sand", "#eec98a"], ["dirt", "#93673f"], ["fabric", "#5b7fd0"], ["plaster", "#e6d3b8"], ["tar", "#6b6178"], ["roofing", "#6b5a70"], ["paint", "#e86a5a"]];
all.forEach(([k, color, second], i) => add(bevel(3.2, 0.6, 3, 0.07), surface(k, { color, second }), 1 + (i % 4) * 3.4, 0.3, -2.4 + Math.floor(i / 4) * 3.3));
const ball = new THREE.SphereGeometry(0.55, 32, 24); for (const [i, c] of ["#ff6b6b", "#4cc9f0", "#ffd166", "#80ed99", "#c77dff"].entries()) add(ball, rim(new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 })), -5 + i * 1.4, 0.55, 4.5 + (i % 2) * 0.6);
const lamps = new Lamps(8); scene.add(lamps.obj); for (const x of [-2, 7.5]) { add(puck(0.07, 2.4, 0.02, 10), surface("paint", { color: "#3b3f58" }), x, 1.2, 6.4); add(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd58a").multiplyScalar(2.6) }), x, 2.5, 6.4); lamps.add({ x, y: 2.5, z: 6.4, color: "#ffb45e", size: 1.6, pool: 4, power: mood === "day" ? 0.2 : 1 }); }

const view = (q.get("at") ?? "0,2,17,46").split(",").map(Number); let last = performance.now(), time = 0, turn = 0;
const from = new THREE.Vector3();
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt; turn -= dt;
  if (turn < 0) { turn = 2.4; fx.floor = 0; fx.boom(-2, 0.8, 7.5, 1.6); fx.confetti(4, 1, 7.4, 60); fx.smoke(1, 0.4, 7.6, 6); fx.ring(-5, 7, 1.4, "#fff3c0"); fx.star(-5, 1, 7, 0.8); }
  fx.update(dt); feet.clear(); feet.add(Math.sin(time) * 3 - 8, 0, 9, 1);
  const [x, z, d, down] = view, a = (down * Math.PI) / 180; from.set(x, Math.sin(a) * d, z + Math.cos(a) * d); camera.position.copy(from); camera.lookAt(x, 0, z); camera.updateMatrixWorld();
  studio.look(x, 0, z, 18); studio.render(dt);
}
requestAnimationFrame(frame);
Object.assign(window, { kit: { renderer, scene, camera, studio, fx, view } });
