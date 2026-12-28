import * as THREE from "three";
import { SKIN_FIELDS, type SkinDef } from "../shared/common.ts";
import { software } from "./device.ts";
import { ModernBody, loadModels } from "./models.ts";

/** Light for characters that are shown to look at, from the front, with a cold edge from behind. */
export function studio(scene: THREE.Scene): void {
  const sun = new THREE.DirectionalLight("#fff3dd", 2.7), rim = new THREE.DirectionalLight("#7fb0ff", 2.4);
  sun.position.set(3, 5, 5); rim.position.set(-4, 4, -5);
  scene.add(new THREE.HemisphereLight("#d5e4ff", "#3d4270", 1.5), sun, rim);
}
export const still = { vx: 0, vy: 0, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, cheer: false, size: 1, bare: true };

const PLAIN = Object.fromEntries(Object.entries(SKIN_FIELDS).map(([k, f]) => [k, f.def])) as unknown as SkinDef;
const SIZE = 192, done = new Map<string, Promise<string>>();
let tools: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null, queue: Promise<unknown> = Promise.resolve(), before: ModernBody | null = null;
/** Waits until everything is really drawn, without stopping the page. Gives up after a few seconds. */
async function drawn(gl: WebGL2RenderingContext): Promise<void> {
  const sign = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!sign) return;
  gl.flush();
  for (let i = 0; i < 200 && gl.getSyncParameter(sign, gl.SYNC_STATUS) === gl.UNSIGNALED; i++) await new Promise((r) => setTimeout(r, software ? 30 : 4));
  gl.deleteSync(sign);
}
async function warm(color: string, skin: SkinDef): Promise<NonNullable<typeof tools>> {
  if (tools) return tools;
  const renderer = new THREE.WebGLRenderer({ antialias: !software, alpha: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(22, 1, 0.1, 20);
  renderer.setSize(SIZE, SIZE, false); renderer.debug.checkShaderErrors = !software; renderer.toneMapping = THREE.NeutralToneMapping;
  studio(scene); camera.position.set(0.5, 1.6, 3.6); camera.lookAt(0, 1.16, 0);
  tools = { renderer, scene, camera };
  // Somebody with a cape uses every program there is. Made now, while the page is still loading, nobody waits for them in the dressing room.
  before = new ModernBody(color, { ...skin, cape: true }); before.pose({ ...still, dt: 0.1, aim: 1.35 }); scene.add(before.obj); await renderer.compileAsync(scene, camera); renderer.render(scene, camera); scene.remove(before.obj);
  return tools;
}
/** Any other picture, in the same queue and with the same renderer. `make` builds it when it is its turn. */
export function snapshot(w: number, h: number, make: () => { scene: THREE.Scene; camera: THREE.Camera; done(): void }): Promise<Blob | null> {
  const made = queue.then(loadModels).then(async () => {
    const { renderer } = await warm("#4cc9f0", PLAIN), { scene, camera, done } = make();
    try { renderer.setSize(w, h, false); await renderer.compileAsync(scene, camera); renderer.render(scene, camera); await drawn(renderer.getContext() as WebGL2RenderingContext); return await new Promise<Blob | null>((r) => renderer.domElement.toBlob(r, "image/webp", 0.86)); }
    finally { renderer.setSize(SIZE, SIZE, false); done(); }
  }).catch((e) => { console.warn("No picture", e); return null; });
  queue = made; return made;
}
/** A picture of the head and shoulders of somebody, or of all of them, as an address for an image. The same person is only drawn once. */
export function portrait(color: string, skin: SkinDef, whole = false): Promise<string> {
  const key = color + JSON.stringify(skin) + (whole ? "whole" : ""), old = done.get(key);
  if (old) return old;
  const made = queue.then(loadModels).then(async () => {
    // One at a time, so that the page stays smooth. Without a graphics card every picture costs a lot, so there is more time in between.
    await new Promise((r) => setTimeout(r, software ? 60 : 4));
    const tools = await warm(color, skin);
    const body = new ModernBody(color, skin);
    tools.scene.add(body.obj);
    for (let i = 0; i < 8; i++) body.pose({ ...still, dt: 0.1, aim: 1.35 });
    // Both of these wait in the background. Asking for the picture at once would stop the page for seconds on a slow computer.
    await tools.renderer.compileAsync(tools.scene, tools.camera);
    if (whole) { tools.camera.position.set(0.7, 1.15, 4.75); tools.camera.lookAt(0, 0.8, 0); } else { tools.camera.position.set(0.5, 1.6, 3.6); tools.camera.lookAt(0, 1.16, 0); }
    tools.renderer.render(tools.scene, tools.camera);
    await drawn(tools.renderer.getContext() as WebGL2RenderingContext);
    const { domElement } = tools.renderer, blob = await new Promise<Blob | null>((r) => domElement.toBlob(r)), url = blob ? URL.createObjectURL(blob) : "";
    // The last body stays until there is a new one. With it the graphics card keeps its programs, or it makes the same ones again for every picture.
    tools.scene.remove(body.obj); before?.dispose(); before = body;
    return url;
  }).catch((e) => { console.warn("No portrait", e); done.delete(key); return ""; });
  done.set(key, made); queue = made;
  return made;
}
/** An image that fills itself in as soon as the picture is there. */
export function face(color: string, skin: SkinDef, className = "face"): HTMLImageElement {
  const img = document.createElement("img");
  img.className = className; img.alt = "";
  void portrait(color, skin).then((url) => { if (url) img.src = url; });
  return img;
}

interface Someone { id: string; color: string; skin: SkinDef; happy: boolean }
/**
 * Everybody in the lobby, standing in the boxes on the page that belong to them. `spot` finds the box of somebody.
 * The canvas lies over the list of players and is as large as that.
 */
export class LineUp {
  readonly canvas = document.createElement("canvas");
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(0, 1, 1, 0, -20, 20);
  private bodies = new Map<string, { body: ModernBody; key: string; born: number; stand: THREE.Mesh }>();
  private last = 0;
  private skip = 0;
  private ready = false;

  constructor() { this.canvas.className = "line-up"; void loadModels().then(() => { this.ready = true; }); }

  draw(all: Someone[], spot: (id: string) => Element | null): void {
    const now = performance.now() / 1000, dt = Math.min(0.05, now - this.last), box = this.canvas.parentElement?.getBoundingClientRect();
    this.last = now;
    if (!this.ready || !box?.width || (software && this.skip++ % 3)) return;
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !software, alpha: true });
      this.renderer.setPixelRatio(Math.min(2, devicePixelRatio) * (software ? 0.6 : 1));
      this.renderer.toneMapping = THREE.NeutralToneMapping;
      studio(this.scene);
    }
    const w = Math.round(box.width), h = Math.round(box.height);
    if (this.camera.right !== w || this.camera.top !== h) {
      this.renderer.setSize(w, h, false);
      this.camera.right = w; this.camera.top = h; this.camera.near = -2000; this.camera.far = 2000;
      this.camera.updateProjectionMatrix();
    }
    const gone = new Set(this.bodies.keys());
    all.forEach((p, i) => {
      gone.delete(p.id);
      const key = p.color + JSON.stringify(p.skin), at = spot(p.id)?.getBoundingClientRect();
      let b = this.bodies.get(p.id);
      if (b && b.key !== key) { this.drop(p.id); b = undefined; }
      if (!b) {
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.12, 40), new THREE.MeshStandardMaterial({ color: "#26315a", emissive: p.color, emissiveIntensity: 0.22, roughness: 0.5 }));
        b = { body: new ModernBody(p.color, p.skin), key, born: now, stand };
        this.bodies.set(p.id, b);
        this.scene.add(b.body.obj, stand);
      }
      b.body.obj.visible = b.stand.visible = !!at?.width;
      if (!at?.width) return;
      const unit = Math.min(at.height / 2.75, at.width / 1.6), pop = Math.min(1, (now - b.born) / 0.35), grow = unit * (pop < 1 ? 1 - (1 - pop) ** 3 : 1), x = at.left - box.left + at.width / 2, y = box.bottom - at.bottom + unit * 0.36;
      b.body.pose({ ...still, dt: software ? dt * 3 : dt, aim: Math.PI / 2 + Math.sin(now * 0.7 + i * 2.1) * 0.35, cheer: p.happy });
      b.body.obj.position.set(x, y, 0); b.body.obj.scale.setScalar(grow); b.body.obj.rotation.x = 0.12;
      b.stand.position.set(x, y - unit * 0.06, 0); b.stand.scale.setScalar(unit); b.stand.rotation.x = 0.3;
    });
    for (const id of gone) this.drop(id);
    this.renderer.render(this.scene, this.camera);
  }
  private drop(id: string): void {
    const b = this.bodies.get(id)!;
    this.scene.remove(b.body.obj, b.stand); b.body.dispose(); b.stand.geometry.dispose(); (b.stand.material as THREE.Material).dispose();
    this.bodies.delete(id);
  }
}
