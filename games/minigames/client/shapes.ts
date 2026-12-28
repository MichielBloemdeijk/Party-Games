import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import { fuse } from "../../../core/client/fuse.ts";

/** Simple shapes of size 1, shared by everything on screen. */
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.SphereGeometry(1, 20, 14),
  low: new THREE.IcosahedronGeometry(1, 1),
  tube: new THREE.CylinderGeometry(1, 1, 1, 20),
  disc: new THREE.CylinderGeometry(1, 1, 1, 64),
  cone: new THREE.ConeGeometry(1, 1, 16),
  ring: new THREE.TorusGeometry(1, 0.12, 8, 40).rotateX(Math.PI / 2),
  rim: new THREE.TorusGeometry(1, 0.03, 6, 72).rotateX(Math.PI / 2),
  flat: new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2),
  spot: new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
  plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  half: new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
};
const mats = new Map<string, THREE.Material>();
/** A coloured material. The same colour is only made once. */
export function mat(color: string, o: { glow?: number; rough?: number; metal?: number; side?: THREE.Side; clear?: number } = {}): THREE.Material {
  const key = color + JSON.stringify(o);
  let m = mats.get(key);
  if (!m) mats.set(key, (m = solid({ color, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, ...(o.clear ? { transparent: true, opacity: o.clear } : {}), ...(o.glow ? { emissive: color, emissiveIntensity: o.glow } : {}) })));
  return m;
}
/** A see-through colour without light on it, for rings and marks on the floor. */
export const paint = (color: string, opacity = 1, add = false) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, ...(add ? { blending: THREE.AdditiveBlending } : {}) });

const dyes = new Map<string, THREE.BufferGeometry>();
/** The same shape with a colour in it, for a material with `vertexColors`. So parts in many colours become one shape in `still`. Shared, never dispose of it. */
export function dyed(geo: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const key = geo.uuid + color;
  let g = dyes.get(key);
  if (!g) { const c = new THREE.Color(color), n = geo.getAttribute("position").count; dyes.set(key, (g = geo.clone())); g.setAttribute("color", new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); }
  return g;
}

type Size = number | [number, number, number];
export function put(to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, s: Size = 1, shadow = true): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  if (typeof s === "number") mesh.scale.setScalar(s); else mesh.scale.set(...s);
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  to.add(mesh);
  return mesh;
}
/** Turns a group of many still shapes into one shape per material, which is much faster. */
export function still(g: THREE.Group): THREE.Group {
  const free = fuse(g, () => true);
  g.userData.free = free;
  g.traverse((o) => { if (o instanceof THREE.Mesh) o.receiveShadow = true; });
  return g;
}
/** A picture for a floor, drawn once. `draw` works in a square of `size` pixels. */
export function drawn(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export const shade = (color: string, by: number) => `#${new THREE.Color(color).offsetHSL(0, 0, by).getHexString()}`;

/** A round floor with a rim. Scale it to change its size. */
export function roundFloor(color: string, edge: string, draw?: (g: CanvasRenderingContext2D, s: number) => void, height = 1.2): THREE.Group {
  const g = new THREE.Group(), map = drawn(1024, (c, s) => {
    c.fillStyle = color; c.fillRect(0, 0, s, s);
    draw?.(c, s);
  });
  const top = new THREE.Mesh(G.spot, solid({ map, roughness: 0.8 }));
  top.receiveShadow = true; top.position.y = 0;
  g.add(top);
  put(g, G.disc, mat(edge), 0, -height / 2 - 0.02, 0, [1.03, height, 1.03], false);
  g.userData.free = () => { map.dispose(); (top.material as THREE.Material).dispose(); };
  return g;
}

const signs = new Map<string, THREE.SpriteMaterial>();
/** A short text that always faces the camera, such as a number above something. Size 1 is one unit high. */
export function sign(text: string, color = "#ffffff"): THREE.SpriteMaterial {
  const key = text + color;
  let m = signs.get(key);
  if (!m) {
    const map = drawn(256, (g, s) => {
      g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
      let px = 200;
      do g.font = `900 ${px}px system-ui, sans-serif`; while (g.measureText(text).width > s * 0.86 && (px -= 10) > 20);
      g.lineWidth = px * 0.18; g.strokeStyle = "#1b1424"; g.strokeText(text, s / 2, s / 2);
      g.fillStyle = color; g.fillText(text, s / 2, s / 2);
    });
    signs.set(key, (m = new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false })));
  }
  return m;
}
export function sprite(size = 1): THREE.Sprite { const s = new THREE.Sprite(); s.scale.setScalar(size); s.renderOrder = 5; return s; }
/** Planks, for wooden floors. */
export function planks(g: CanvasRenderingContext2D, s: number, color: string, wide = 12): void {
  const w = s / wide;
  for (let i = 0; i < wide; i++) {
    g.fillStyle = shade(color, ((i * 37) % 7) / 100 - 0.03); g.fillRect(i * w, 0, w, s);
    g.strokeStyle = shade(color, -0.1); g.lineWidth = 4; g.strokeRect(i * w, ((i * 53) % 10) * s / 10 - s, w, s);
    g.globalAlpha = 0.25; g.lineWidth = 2;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(i * w + (k + 0.7) * w / 5, 0); g.bezierCurveTo(i * w + (k + 1) * w / 5, s * 0.3, i * w + (k + 0.3) * w / 5, s * 0.7, i * w + (k + 0.8) * w / 5, s); g.stroke(); }
    g.globalAlpha = 1;
  }
}
