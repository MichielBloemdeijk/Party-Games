import * as THREE from "three";
import type { Body } from "../../../core/client/look.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { rim } from "../../../core/client/shade.ts";
import type { SkinDef } from "../../../core/shared/common.ts";

const SPOT = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const spotLook = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, vertexShader: "varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 p; void main() { float r = dot(p, p); if (r > 1.) discard; gl_FragColor = vec4(.03, .02, .08, .5 * (1. - r) * (1. - r)); }" });

/** A character with light along its edge, and a soft shadow where its feet are. */
export function fighter(color: string, skin: SkinDef): Body {
  const body = new ModernBody(color, skin), spot = new THREE.Mesh(SPOT, spotLook), pose = body.pose.bind(body); spot.position.y = 0.03; spot.scale.setScalar(0.72); spot.renderOrder = 1;
  body.obj.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) if (m instanceof THREE.MeshStandardMaterial) rim(m, o instanceof THREE.SkinnedMesh ? 1.7 : 1.3); });
  body.obj.add(spot);
  body.pose = (p) => { spot.visible = p.fall === 0; pose(p); };
  return body;
}
