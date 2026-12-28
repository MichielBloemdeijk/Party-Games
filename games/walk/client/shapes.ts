import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import { fuse } from "../../../core/client/fuse.ts";
import { WORLD, WORLD_AT, noiseUniform, patch } from "../../../core/client/shade.ts";
import { AIR } from "./air.ts";
import { bevel, puck } from "../../../core/client/surface.ts";

/** Simple shapes of size 1, shared by everything on screen. */
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  /** Cubes and a disc with round edges. Not for anything very flat. */ soft: bevel(1, 1, 1, 0.09), plush: bevel(1, 1, 1, 0.24), coin: puck(1, 1, 0.12, 24),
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
  if (!m) { mats.set(key, (m = solid({ color, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, ...(o.clear ? { transparent: true, opacity: o.clear } : {}), ...(o.glow ? { emissive: color, emissiveIntensity: o.glow } : {}) }))); if (!o.glow && !o.clear && !o.metal && !o.side) m.userData.flat = new THREE.Color(color); }
  return m;
}
/** A see-through colour without light on it, for rings and marks on the floor. */
export const paint = (color: string, opacity = 1, add = false) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...(add ? { blending: THREE.AdditiveBlending } : {}) });

type Size = number | [number, number, number];
export function put(to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, s: Size = 1, shadow = true): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  if (typeof s === "number") mesh.scale.setScalar(s); else mesh.scale.set(...s);
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  to.add(mesh);
  return mesh;
}
/** People are packed from the first slot. Send only the filled part, replacing any range waiting for a draw. */
export function uploadPeople(attribute: THREE.InstancedBufferAttribute | null, count: number): void {
  if (!attribute || !count) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

/** All plain colours of still things in one material: the colour is in the points. */
const PAINTED = patch(solid({ color: "#ffffff", vertexColors: true, roughness: 0.72 }), { key: "painted", uniforms: { noise: noiseUniform }, head: `${WORLD} uniform sampler2D noise;`, vertex: WORLD_AT,
  // Never quite flat: a bit of dirt, and darker where it stands on the ground.
  color: "vec2 q = abs(vUp.y) > .6 ? vAt.xz : vec2(vAt.x + vAt.z, vAt.y); vec4 n = texture2D(noise, q * .13), m = texture2D(noise, q * .8); diffuseColor.rgb *= (.8 + .34 * n.r) * (.92 + .16 * m.b);" });
/** The same with a shine, for paint on metal. */
const GLOSSY = PAINTED.clone(); (GLOSSY as THREE.MeshStandardMaterial).roughness = 0.34; GLOSSY.onBeforeCompile = PAINTED.onBeforeCompile; GLOSSY.customProgramCacheKey = PAINTED.customProgramCacheKey;
/** Everything that gives light by itself, in one material. In `uv.x` is how much of it is left by day. */
const LIT = patch(new THREE.MeshBasicMaterial({ color: "#ffffff", vertexColors: true }), { key: "lit", uniforms: { night: AIR.night }, head: "varying float vDay; uniform float night;", vertex: "vDay = uv.x;", attributes: "",
  color: "diffuseColor.rgb *= mix(vDay, 1., min(1., night * 1.6));" });
/** Turns a group of many still shapes into one shape per material, which is much faster. All plain colours become one, and so does all that glows. */
export function still(g: THREE.Group, glossy = false): THREE.Group {
  const paint = glossy ? GLOSSY : PAINTED;
  g.updateWorldMatrix(true, true);
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const m = o.material as THREE.MeshBasicMaterial & { emissiveIntensity?: number; emissive?: THREE.Color }, flat = m.userData.flat as THREE.Color | undefined, shine = !flat && !m.map && !m.transparent && (m.userData.day !== undefined || m.isMeshBasicMaterial || (m.emissive && m.emissiveIntensity! > 0.05 && m.emissive.getHex() > 0));
    if (!flat && !shine) return;
    const c = flat ?? new THREE.Color((m.userData.night as THREE.Color | undefined) ?? m.color); if (shine && m.emissive) c.multiplyScalar(0.5 + m.emissiveIntensity! * 0.9);
    const from = o.geometry as THREE.BufferGeometry, geo = new THREE.BufferGeometry(), n = from.attributes.position.count, col = new Float32Array(n * 3);
    for (const k of ["position", "normal"]) geo.setAttribute(k, from.attributes[k]);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setIndex(from.index);
    if (shine) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2).fill((m.userData.day as number | undefined) ?? 1), 2));
    o.geometry = geo; o.material = shine ? LIT : paint;
  });
  const free = fuse(g, (m) => m === paint || !m.transparent && !(m instanceof THREE.MeshBasicMaterial));
  g.userData.free = free;
  g.traverse((o) => { if (o instanceof THREE.Mesh) { o.receiveShadow = true; o.frustumCulled = true; } });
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
