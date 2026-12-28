import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import { fuse } from "../../../core/client/fuse.ts";
import type { Body, GunKind } from "../../../core/client/look.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { rim } from "../../../core/client/shade.ts";
import { bevel, puck } from "../../../core/client/surface.ts";
import type { SkinDef } from "../../../core/shared/common.ts";

const SPOT = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const spotLook = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, vertexShader: "varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 p; void main() { float r = dot(p, p); if (r > 1.) discard; gl_FragColor = vec4(.03, .02, .08, .5 * (1. - r) * (1. - r)); }" });

const BALL = new THREE.SphereGeometry(1, 20, 14), RING = new THREE.TorusGeometry(1, 0.3, 10, 26), CONE = new THREE.ConeGeometry(1, 1, 16);
/** What somebody carries besides their gun, so that you see from any side what is coming at you. It follows from the gun. Returns how to clean it up. */
function gear(obj: THREE.Object3D, kind: GunKind): () => void {
  // All of it is one material with the colours in the shapes: a crowd of twelve has to stay cheap.
  const free: (() => void)[] = [], coat = solid({ color: "#ffffff", vertexColors: true, roughness: 0.4, metalness: 0.12 }), lamp = solid({ color: "#aafff2", emissive: "#5affea", emissiveIntensity: 1.3 }), m = (color: string) => new THREE.Color(color), glow = m("#aafff2");
  if (coat instanceof THREE.MeshStandardMaterial) rim(coat, 1.3);
  const on = (bone: string, build: (add: (g: THREE.BufferGeometry, m: THREE.Color, x: number, y: number, z: number, s?: number | [number, number, number], turn?: [number, number, number]) => void) => void) => {
    const at = obj.getObjectByName(bone), g = new THREE.Group(), made: THREE.BufferGeometry[] = []; if (!at) return;
    build((geo, c, x, y, z, s = 1, turn = [0, 0, 0]) => {
      const shape = geo.clone(), n = shape.attributes.position.count, rgb = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(rgb, i * 3); shape.deleteAttribute("uv"); shape.setAttribute("color", new THREE.BufferAttribute(rgb, 3)); made.push(shape);
      const o = new THREE.Mesh(shape, c === glow ? lamp : coat); o.position.set(x, y, z); if (typeof s === "number") o.scale.setScalar(s); else o.scale.set(...s); o.rotation.set(...turn); g.add(o);
    });
    free.push(fuse(g, () => false)); for (const v of made) v.dispose(); at.add(g);
  };
  const steel = m("#4a5170");
  if (kind === "minigun") {
    // A drum of bullets on the back, and armour on the shoulders.
    const brass = m("#ffb52e"), red = m("#d8453a");
    on("chest", (add) => { add(puck(0.36, 0.5, 0.05, 20), steel, 0, 0.16, -0.44, 1, [Math.PI / 2, 0, Math.PI / 2]); add(puck(0.38, 0.12, 0.03, 20), red, 0, 0.16, -0.44, 1, [Math.PI / 2, 0, Math.PI / 2]); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; add(puck(0.065, 0.62, 0.02, 8), brass, 0, 0.16 + Math.sin(a) * 0.28, -0.44 + Math.cos(a) * 0.28, 1, [0, 0, Math.PI / 2]); } for (const v of [-1, 1]) { add(BALL, red, v * 0.42, 0.3, -0.02, [0.25, 0.2, 0.27]); add(BALL, brass, v * 0.56, 0.4, -0.02, 0.07); } });
  } else if (kind === "sniper") {
    // A long scarf, and a scope over one eye.
    const cloth = m("#25c9c0");
    on("chest", (add) => { add(RING, cloth, 0, 0.34, 0.02, [0.3, 0.3, 0.42], [Math.PI / 2, 0, 0]); add(bevel(0.24, 0.7, 0.07, 0.03), cloth, 0.12, 0.05, -0.42, 1, [0.5, 0, 0.16]); add(bevel(0.2, 0.5, 0.07, 0.03), cloth, -0.1, 0.1, -0.42, 1, [0.62, 0, -0.22]); });
    on("head", (add) => { add(puck(0.12, 0.24, 0.02, 14), steel, 0.24, 0.5, 0.52, 1, [Math.PI / 2, 0, 0]); add(puck(0.085, 0.05, 0.01, 14), glow, 0.24, 0.5, 0.66, 1, [Math.PI / 2, 0, 0]); });
  } else if (kind === "shotgun") {
    // One huge fist, and a headband that flies behind.
    const red = m("#f0384a"), white = m("#fff4e2");
    on("handl", (add) => { add(BALL, red, 0, 0.1, 0, [0.34, 0.36, 0.34]); add(BALL, red, 0.2, 0.08, 0.2, 0.15); add(RING, white, 0, -0.14, 0, [0.22, 0.22, 0.3], [Math.PI / 2, 0, 0]); });
    on("head", (add) => { add(RING, red, 0, 0.62, 0, [0.385, 0.385, 0.32], [Math.PI / 2, 0, 0]); add(bevel(0.16, 0.6, 0.06, 0.03), red, 0.12, 0.5, -0.66, 1, [0.75, 0, 0.3]); add(bevel(0.14, 0.46, 0.06, 0.03), red, -0.1, 0.52, -0.64, 1, [0.95, 0, -0.35]); });
  } else if (kind === "launcher") {
    // Spare rockets on the back.
    const pink = m("#ff5fc4"), white = m("#fdf3ff");
    on("chest", (add) => { add(bevel(0.62, 0.36, 0.2, 0.05), steel, 0, 0.1, -0.34); for (const v of [-1, 1]) { const x = v * 0.24, t = -v * 0.24; add(puck(0.13, 0.66, 0.03, 16), white, x * 1.25, 0.3, -0.5, 1, [0, 0, t]); add(CONE, pink, x * 1.25 + v * 0.115, 0.76, -0.5, [0.15, 0.3, 0.15], [0, 0, t]); add(puck(0.15, 0.09, 0.02, 16), pink, x * 1.25 - v * 0.03, 0.16, -0.5, 1, [0, 0, t]); for (const w of [-1, 1]) add(bevel(0.05, 0.2, 0.16, 0.02), pink, x * 1.25 - v * 0.09 + w * 0.13, -0.02, -0.5, 1, [0, 0, t]); } });
  } else {
    // A round shield with a star.
    const blue = m("#3f7bff"), gold = m("#ffd34a");
    on("chest", (add) => { add(puck(0.44, 0.1, 0.04, 28), gold, 0, 0.12, -0.38, 1, [Math.PI / 2, 0, 0]); add(puck(0.36, 0.13, 0.03, 28), blue, 0, 0.12, -0.39, 1, [Math.PI / 2, 0, 0]); add(puck(0.17, 0.17, 0.03, 5), gold, 0, 0.12, -0.39, 1, [Math.PI / 2, 0, 0]); });
  }
  return () => { for (const f of free) f(); coat.dispose(); lamp.dispose(); };
}

/** A character with the things that go with their gun, light along its edge, and a soft shadow where its feet are. */
export function fighter(color: string, skin: SkinDef, kind: GunKind = "blaster"): Body {
  const body = new ModernBody(color, skin), spot = new THREE.Mesh(SPOT, spotLook), pose = body.pose.bind(body), dispose = body.dispose.bind(body); spot.position.y = 0.03; spot.scale.setScalar(0.72); spot.renderOrder = 1;
  body.obj.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) if (m instanceof THREE.MeshStandardMaterial) rim(m, o instanceof THREE.SkinnedMesh ? 1.7 : 1.3); });
  const drop = gear(body.obj, kind); body.obj.add(spot);
  // Nobody sees the shadow of a button, and nobody draws who is out of the picture.
  body.obj.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return; o.frustumCulled = true;
    if (o instanceof THREE.SkinnedMesh) { o.computeBoundingSphere(); o.boundingSphere!.radius *= 1.7; return; }
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.attributes.position.count < 300) o.castShadow = false;
  });
  body.pose = (p) => { spot.visible = p.fall === 0; pose(p); };
  body.dispose = () => { drop(); dispose(); };
  return body;
}
