// Looks for broken pixels: colours that are not a number, which glow and blur turn into black holes. `tests/film.test.ts` opens this page.
import * as THREE from "three";
import { Effects, Ribbon } from "../../core/client/effects.ts";
import { LOOKS, Lamps } from "../../core/client/light.ts";
import { Marks, Scorch } from "../../core/client/marks.ts";
import { flowers, grass, scatter, trees, water } from "../../core/client/nature.ts";
import { rim } from "../../core/client/shade.ts";
import { makePuffs } from "../../core/client/space.ts";
import { Studio } from "../../core/client/studio.ts";
import { bevel, puck, surface } from "../../core/client/surface.ts";

const W = 400, H = 225, renderer = new THREE.WebGLRenderer({ canvas: document.querySelector("canvas")!, preserveDrawingBuffer: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 400);
const studio = new Studio(renderer, scene, camera, "night", { below: "clouds" }), fx = new Effects(scene), marks = new Marks(scene), lamps = new Lamps(4), film = studio.film;
studio.resize(W, H);
const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
put(puck(9, 1, 0.1, 48), surface("roofing", { color: "#6b5a70", wear: 1 }), 0, -0.5, 0); put(bevel(2, 1, 2), surface("bricks", { color: "#a9604e" }), -4, 0.5, -2);
for (let i = 0; i < 5; i++) put(new THREE.SphereGeometry(0.5, 24, 16), rim(new THREE.MeshStandardMaterial({ color: ["#ff6b6b", "#4cc9f0", "#ffd166", "#80ed99", "#c77dff"][i], roughness: 0.4 })), i * 1.4 - 1, 0.5, -3);
scene.add(grass(scatter(900, 3, 0, 8, 5, () => 1)), flowers(scatter(60, 3, 0, 8, 5, () => 1)), trees("round", [{ x: 5, z: -5 }]), water(-8, 1, -3, 6, 0.05, LOOKS.night, (x, z) => 1 - Math.hypot(x + 5.5, z - 3.5) * 0.5, { lamps: [{ x: -6, y: 2, z: 3, color: "#ffb45e" }] }), lamps.obj);
for (let i = 0; i < 3; i++) new Scorch(scene).add(i * 2 - 2, 1, 1.5);
lamps.add({ x: 1, y: 2, z: 1, color: "#ffb45e", size: 1.6, pool: 4 });
// They run through a white cloud of light, because there a hole shows best.
const lines = ["#ff4d6d", "#ffffff", "#4cc9f0"].map((c) => { const r = new Ribbon(c, 0.5, 15, 3); scene.add(r.obj); return r; });

/** Draws half a second of everything at once, and counts the pixels that are not a number. */
async function flight(frames = 36): Promise<{ bad: number; frames: number }> {
  let bad = 0; const raw = film.raw!, buf = new Uint16Array(raw.width * raw.height * 4);
  for (let f = 0; f < frames; f++) {
    await new Promise((r) => setTimeout(r));
    const t = f / 60, a = f * 0.11;
    if (f % 15 === 0) { fx.floor = 0; fx.boom(1, 0.7, 1, 2); fx.flash(-1, 1, 2, "#ffffff"); fx.star(2, 1, 1, 1.4); fx.ring(0, 1, 2); fx.confetti(0, 1, 2, 20); for (const kind of ["mix", "stars", "wool", "feathers", "leaves", "stones"] as const) fx.burst(-2, 1, 2, 12, "#ffffff", { kind }); fx.dust(2, 2, 4); }
    lines.forEach((r, i) => { r.strength = f % 20 < 16 ? 1 : 0.4; r.add(Math.cos(a + i * 2) * (2 + i), 0.5, 1 + Math.sin(a + i * 2) * 2); });
    marks.ring(0, 0, 1, "#ff3b30", { urgent: 1 }); marks.line(-3, 0, 3, 1, "#ff3b30", { urgent: 1 }); marks.spot(2, 3, 1, "#ff3b30", 0.5); marks.draw();
    fx.update(1 / 60); camera.position.set(Math.sin(t) * 3, 5, 9 - t * 3); camera.lookAt(0, 0.5, 0); camera.updateMatrixWorld(); studio.look(0, 0, 0, 12); studio.render(1 / 60);
    renderer.readRenderTargetPixels(raw, 0, 0, raw.width, raw.height, buf);
    for (let i = 0; i < buf.length; i++) if ((buf[i] & 0x7c00) === 0x7c00) { bad++; break; }
  }
  return { bad, frames };
}
/** How dark the picture gets around one broken pixel on a white wall. Without a guard that is a big black hole. */
function hole(): number {
  scene.clear(); scene.background = new THREE.Color("#ffffff").multiplyScalar(3); const g = new THREE.PlaneGeometry(0.06, 0.06), m = new THREE.ShaderMaterial({ uniforms: { k: { value: -1 } }, vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "uniform float k; void main() { gl_FragColor = vec4(vec3(sqrt(k)), 1.); }" });
  put(g, m, 0, 0, 0); camera.position.set(0, 0, 9); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); film.render(0);
  const gl = renderer.getContext(), w = renderer.domElement.width, h = renderer.domElement.height, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let dark = 0; for (let i = 0; i < px.length; i += 4) if (px[i] < 200) dark++;
  return dark / (w * h);
}
/** A plain floor makes false bands stand out. The only shading should come from the box and the lamp. */
function floorLight() {
  scene.clear(); scene.fog = null;
  film.set("plain"); film.grade.bloom = film.grade.vignette = 0;
  const floor = new THREE.MeshBasicMaterial({ color: "#aaaabb" });
  put(new THREE.PlaneGeometry(32, 32).rotateX(-Math.PI / 2), floor, 0, 0, 0);
  const box = put(new THREE.BoxGeometry(1.6, 1.4, 1.6), new THREE.MeshBasicMaterial({ color: "#e4a654" }), 0, 0.7, 0);
  const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, pixels = new Uint8Array(w * h * 4);
  camera.setViewOffset(w, h, -w * 0.06, h * 0.05, w, h);
  const draw = (x: number) => {
    camera.position.set(x, 4, 5.6); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    film.render(0); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  };
  const red = (x: number, z: number) => {
    const p = new THREE.Vector3(x, 0, z).project(camera);
    const i = Math.floor((p.y * 0.5 + 0.5) * h) * w + Math.floor((p.x * 0.5 + 0.5) * w);
    return pixels[i * 4];
  };
  draw(0);
  const edge = red(0, 0.9), open = red(0, 1.9);
  const clear = Array.from({ length: 60 }, (_, i) => red(-1.9, i * 0.04));
  box.visible = false; floor.color.set("#444455"); film.grade.ao = 0;
  const lights = new Lamps(1); scene.add(lights.obj);
  lights.add({ x: 0, y: 1.55, z: 0, color: "#ffb45e", pool: 3.2 });
  // Two points at the same distance from the lamp. The glint switches sides with the viewer.
  draw(-2); const left = red(-0.55, 1.56) - red(0.55, 1.56);
  draw(2); const right = red(0.55, 1.56) - red(-0.55, 1.56);
  lights.dispose();
  return { edge, open, bands: Math.max(...clear) - Math.min(...clear), left, right, error: gl.getError() };
}
/** With no direct light, polished metal goes black if the graphics card forgets the sky. */
async function reflections() {
  const canvas = renderer.domElement, gl = renderer.getContext(), ext = gl.getExtension("WEBGL_lose_context");
  if (!ext) return null;
  scene.clear();
  scene.background = new THREE.Color(0);
  camera.position.set(0, 0, 5); camera.lookAt(0, 0, 0);
  put(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.3 }), 0, 0, 0);
  studio.rig.set(LOOKS.day);
  studio.rig.set(LOOKS.night, false); // A change of light that deliberately keeps the previous reflections.
  const pixels = () => {
    renderer.render(scene, camera);
    const image = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, image);
    return image.filter((v, i) => i % 4 === 0 && v > 30).length;
  };
  const clouds = makePuffs(renderer), sample = new Uint16Array(32 * 32 * 4);
  const density = () => {
    sample.fill(0);
    renderer.readRenderTargetPixels(clouds, 0, 0, 32, 32, sample);
    return sample.reduce((sum, value) => sum + value, 0);
  };
  const before = pixels(), gas = density();
  await new Promise<void>(resolve => {
    canvas.addEventListener("webglcontextrestored", () => resolve(), { once: true });
    canvas.addEventListener("webglcontextlost", () => setTimeout(() => ext.restoreContext(), 150), { once: true });
    ext.loseContext();
  });
  const after = pixels(), repainted = density();
  clouds.dispose();
  return { before, after, gas, repainted, error: gl.getError() };
}
if (location.search === "?restore") Object.assign(window, { recovery: await reflections() });
else if (location.search === "?floor") Object.assign(window, { floorLight: floorLight() });
else Object.assign(window, { check: { ...await flight(), hole: hole() } });
