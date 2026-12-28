import * as THREE from "three";
import { Clay, ball } from "../../core/client/clay.ts";
import { PartyPlanet, type Place } from "../../core/client/party-planet.ts";
import { furnish } from "../../core/client/places.ts";
import { SKINS, SKIN_FIELDS, type SkinDef } from "../../core/shared/common.ts";
import { shipPicture } from "../../core/client/flight-art.ts";
import { loadModels } from "../../core/client/models.ts";
import { snapshot, studio } from "../../core/client/portraits.ts";
import { toys } from "../../core/client/toys.ts";

const text = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(b); });
/** The pictures of the flight between two screens: the sky, the planet of the party, a stone, and a rocket for whoever has none yet. */
export async function flightArt(): Promise<Record<"sky" | "home" | "rock" | "ship", string>> {
  await loadModels(); await Promise.all(["prizes", "war", "ship"].map((f) => new Promise<void>((ok) => toys(f).whenReady(ok))));
  const HOME: Place[] = ["sign", "party", "war", "arcade", "mirror"], canvas = Object.assign(document.createElement("canvas"), { width: 1280, height: 720 }); canvas.style.cssText = "position:fixed;left:0;top:0;width:1280px;height:720px"; document.body.append(canvas);
  const w = new PartyPlanet(canvas, HOME, "sign"); furnish(w, HOME); await new Promise((r) => setTimeout(r, 1500)); for (let i = 0; i < 60; i++) w.draw(0.05, false);
  // ---- the sky alone. Its large planets would stand in the way of where you go.
  w.globe.visible = false; w.scene.children.filter((o) => o instanceof THREE.Mesh).forEach((o) => { o.visible = false; }); w.shot = { from: [0, 30, 60], to: [0, 46, 0], fov: 60 }; w.cut(); for (let i = 0; i < 20; i++) w.draw(0.05, false);
  w.draw(0.016, false); const small = Object.assign(document.createElement("canvas"), { width: 1280, height: 720 }); small.getContext("2d")!.drawImage(canvas, 0, 0, 1280, 720); const sky = small.toDataURL("image/webp", 0.62);
  // ---- the planet, on nothing
  const globe = w.globe; w.scene.remove(globe); globe.visible = true; for (const s of Object.values(w.sites)) s!.root.visible = true; globe.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.visible = true; }); globe.position.set(0, 0, 0); globe.rotation.set(0.72, 0, 0.42);
  const home = await snapshot(760, 760, () => { const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 400); studio(scene); globe.scale.setScalar(1); scene.add(globe); camera.position.set(0, 0, 118); camera.lookAt(0, 0, 0); return { scene, camera, done: () => {} }; });
  const rock = await snapshot(220, 200, () => { const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1.1, 0.1, 50), c = new Clay(); studio(scene); c.add(new THREE.IcosahedronGeometry(1, 1), "#6f64a8", 0, 0, 0, { size: [1.25, 0.85, 1], turn: [0.4, 0.5, 0.2], top: "#b9aee8" }); for (const [x, y, z, r] of [[0.45, 0.35, 0.72, 0.24], [-0.5, -0.1, 0.82, 0.17], [-0.1, 0.62, 0.55, 0.13]]) c.add(ball(16), "#4b4288", x, y, z, { size: [r, r, 0.08], top: "#5a4f98" }); scene.add(c.bake()); camera.position.set(0, 0, 6.6); return { scene, camera, done: () => {} }; });
  const plain = Object.fromEntries(Object.entries(SKIN_FIELDS).map(([k, f]) => [k, f.def])), ship = await shipPicture("#ff5f6d", { ...plain, ...Object.values(SKINS)[0] } as SkinDef);
  canvas.remove(); return { sky, home: await text(home!), rock: await text(rock!), ship: await text(ship!) };
}
