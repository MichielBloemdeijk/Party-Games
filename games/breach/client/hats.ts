import * as THREE from "three";
import { ball, bead, block, can, cone, hoop, mesh, slab, stick, type Rig } from "./looks/shapes.ts";

/** What somebody wears on top of the helmet: the hat of their own character, so that you know them in the cave. */
export function wear(rig: Rig, hat: string, color: string): Rig {
  const head = rig.head ?? rig.body; if (hat === "none") return rig;
  const box = new THREE.Box3(), on = new THREE.Group(); head.updateMatrixWorld(true);
  // Without a neck the head is a part of the body, and the arms don't count.
  if (rig.head) box.setFromObject(head); else for (const m of head.children) if (m instanceof THREE.Mesh) box.expandByObject(m);
  const o = head.getWorldPosition(new THREE.Vector3()), top = box.max.y - o.y, dark = "#20222e", soft = { roughness: 0.7 };
  on.position.set(-0.05, top - 0.05, 0); on.rotation.z = 0.12; head.add(on); if (rig.cap) { head.updateMatrixWorld(true); rig.cap.attach(on); }
  const both = (f: (s: number) => void) => { f(-1); f(1); };
  if (hat === "cap") { mesh(on, ball, color, [0, -0.02, 0], [0.19, 0.13, 0.19], soft); mesh(on, slab, color, [0.21, 0.0, 0], [0.2, 0.035, 0.26], soft, [0, 0, -0.12]); mesh(on, bead, "#ffffff", [0, 0.11, 0], [0.03, 0.03, 0.03]); }
  else if (hat === "tophat") { mesh(on, can, color, [0, 0.03, 0], [0.24, 0.035, 0.24], soft); mesh(on, can, color, [0, 0.2, 0], [0.155, 0.32, 0.155], soft); mesh(on, can, "#d9433b", [0, 0.09, 0], [0.16, 0.06, 0.16], soft); }
  else if (hat === "crown") { const gold = { metalness: 0.7, roughness: 0.3 }; mesh(on, can, color, [0, 0.06, 0], [0.18, 0.1, 0.18], gold); for (let n = 0; n < 6; n++) { const a = n / 6 * Math.PI * 2; mesh(on, cone, color, [Math.cos(a) * 0.15, 0.17, Math.sin(a) * 0.15], [0.055, 0.15, 0.055], gold); mesh(on, bead, "#ff4d6d", [Math.cos(a) * 0.178, 0.065, Math.sin(a) * 0.178], [0.028, 0.028, 0.028]); } }
  else if (hat === "horns") both((s) => { mesh(on, cone, color, [0, 0.0, s * 0.27], [0.075, 0.22, 0.075], soft, [s * 1.15, 0, 0]); mesh(on, cone, color, [0.0, 0.13, s * 0.36], [0.05, 0.22, 0.05], soft, [s * 0.15, 0, 0]); });
  else if (hat === "antenna") both((s) => { mesh(on, stick, "#8b93a8", [0, 0.14, s * 0.09], [0.016, 0.28, 0.016], {}, [s * 0.3, 0, 0]); mesh(on, bead, color, [0, 0.29, s * 0.135], [0.055, 0.055, 0.055], { emissive: color, emissiveIntensity: 0.7 }); });
  else if (hat === "mohawk") for (let n = 0; n < 6; n++) mesh(on, cone, color, [0.17 - n * 0.075, 0.1 - Math.abs(n - 2) * 0.022, 0], [0.065, 0.26, 0.045], soft, [0, 0, -0.35 + n * 0.16]);
  else if (hat === "party") { mesh(on, cone, color, [0, 0.17, 0], [0.15, 0.36, 0.15], soft); for (const y of [0.08, 0.2]) mesh(on, can, "#ffffff", [0, y, 0], [0.15 - y * 0.32, 0.03, 0.15 - y * 0.32], soft); mesh(on, bead, "#ffd23f", [0, 0.36, 0], [0.06, 0.06, 0.06]); }
  else if (hat === "halo") mesh(on, hoop, color, [0, 0.2, 0], [0.18, 0.09, 0.18], { emissive: "#ffe08a", emissiveIntensity: 0.9 });
  else if (hat === "bunny") both((s) => { mesh(on, ball, color, [-0.02, 0.22, s * 0.1], [0.05, 0.24, 0.075], soft, [s * 0.14, 0, 0.1]); mesh(on, ball, "#ff9db0", [0.02, 0.21, s * 0.1], [0.025, 0.18, 0.042], soft, [s * 0.14, 0, 0.1]); });
  else if (hat === "wizard") { mesh(on, can, color, [0, 0.02, 0], [0.31, 0.03, 0.31], soft); mesh(on, cone, color, [0, 0.17, 0], [0.19, 0.32, 0.19], soft); mesh(on, cone, color, [-0.06, 0.37, 0], [0.085, 0.24, 0.085], soft, [0, 0, 0.6]); mesh(on, can, "#ffd23f", [0, 0.06, 0], [0.185, 0.05, 0.185], soft); }
  else if (hat === "bear") both((s) => { mesh(on, ball, color, [0, 0.03, s * 0.17], [0.05, 0.1, 0.1], soft); mesh(on, ball, "#ffd9c0", [0.035, 0.03, s * 0.17], [0.03, 0.06, 0.06], soft); });
  else if (hat === "helmet") { mesh(on, block, dark, [0, 0.05, 0], [0.34, 0.05, 0.06]); for (let n = 0; n < 5; n++) mesh(on, ball, color, [0.13 - n * 0.075, 0.12 - n * n * 0.006, 0], [0.065, 0.1, 0.055], soft); }
  return rig;
}
