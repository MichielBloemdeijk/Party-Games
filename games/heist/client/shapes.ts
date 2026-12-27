import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import { fuse } from "../../../core/client/fuse.ts";

/** Simple shapes of size 1, shared by everything on screen. */
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.SphereGeometry(1, 18, 12),
  low: new THREE.IcosahedronGeometry(1, 1),
  tube: new THREE.CylinderGeometry(1, 1, 1, 18),
  cone: new THREE.ConeGeometry(1, 1, 16),
  cup: new THREE.CylinderGeometry(1, 0.6, 1, 16),
  ring: new THREE.TorusGeometry(1, 0.14, 8, 32).rotateX(Math.PI / 2),
  flat: new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2),
  spot: new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2),
  half: new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2),
};
const mats = new Map<string, THREE.Material>();
/** A coloured material. The same colour is only made once. */
export function mat(color: string, o: { glow?: number; rough?: number; metal?: number; clear?: number } = {}): THREE.Material {
  const key = color + JSON.stringify(o);
  let m = mats.get(key);
  if (!m) mats.set(key, (m = solid({ color, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, ...(o.clear ? { transparent: true, opacity: o.clear } : {}), ...(o.glow ? { emissive: color, emissiveIntensity: o.glow } : {}) })));
  return m;
}
/** A see-through colour without light on it, for rings and marks on the floor. */
export const paint = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

type Size = number | [number, number, number];
/** Puts a shape somewhere: x to the right, y up, z to the viewer. */
export function put(to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, s: Size = 1, turn: [number, number, number] = [0, 0, 0]): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(...turn);
  if (typeof s === "number") mesh.scale.setScalar(s); else mesh.scale.set(...s);
  mesh.castShadow = mesh.receiveShadow = true;
  to.add(mesh);
  return mesh;
}
/** Turns a group of many still shapes into one shape per material, which is much faster. */
export function still(g: THREE.Group): THREE.Group {
  const free = fuse(g, (m) => !(m as THREE.MeshStandardMaterial).transparent);
  g.userData.free = free;
  g.traverse((o) => { if (o instanceof THREE.Mesh) o.receiveShadow = true; });
  return g;
}
/** Takes something out of the picture and gives its memory back. */
export function drop(o: THREE.Object3D): void {
  o.removeFromParent();
  const all: THREE.Object3D[] = [];
  o.traverse((x) => { if (x.userData.free) all.push(x); });
  for (const x of all) (x.userData.free as () => void)();
}
export const shade = (color: string, by: number) => `#${new THREE.Color(color).offsetHSL(0, 0, by).getHexString()}`;

const signs = new Map<string, THREE.SpriteMaterial>();
/** A short text that always faces the camera, such as a question mark above a guard. */
export function sign(text: string, color = "#ffffff"): THREE.SpriteMaterial {
  const key = text + color;
  let m = signs.get(key);
  if (!m) {
    const c = document.createElement("canvas"), g = (c.width = c.height = 128, c.getContext("2d")!);
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.font = "900 104px system-ui, sans-serif";
    g.lineWidth = 20; g.strokeStyle = "#1b1424"; g.strokeText(text, 64, 68);
    g.fillStyle = color; g.fillText(text, 64, 68);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    signs.set(key, (m = new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false })));
  }
  return m;
}
/** The same number for the same spot, to make things look different from each other. */
export const some = (n: number): number => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
