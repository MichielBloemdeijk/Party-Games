import * as THREE from "three";
import { software } from "../../../core/client/device.ts";

const px = { value: new THREE.Vector2(0.002, 0.003) };
/** Call it when the size of the picture changes. Two and a half pixels on a laptop, a little more on a big screen. */
export function outlineFor(w: number, h: number): void { const p = Math.max(2, Math.min(w, h) / 330); px.value.set((p * 2) / w, (p * 2) / h); }

function line(color: string): THREE.Material {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, toneMapped: false });
  m.onBeforeCompile = (s) => {
    s.uniforms.px = px;
    s.vertexShader = s.vertexShader.replace("void main() {", "uniform vec2 px;\nvoid main() {").replace("#include <project_vertex>", `#include <project_vertex>
      #ifdef USE_SKINNING
      vec3 on = transformedNormal;
      #else
      vec3 on = normalMatrix * normal;
      #endif
      vec2 oe = on.xy / max(.0001, length(on.xy)); gl_Position.xy += oe * px * gl_Position.w;`);
  };
  m.customProgramCacheKey = () => "own-line"; return m;
}
/** What you see of yourself where something stands in front: your own colour, with stripes. It only covers things, never other people. */
function through(color: string): THREE.Material {
  const m = new THREE.MeshBasicMaterial({ color, depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", "if (fract((gl_FragCoord.x + gl_FragCoord.y) / 9.) > .62) discard;\n#include <opaque_fragment>"); };
  m.customProgramCacheKey = () => "own-through"; return m;
}

/**
 * A line around yourself that you see through everything that is not a person, so that you never lose who you are.
 * Fighters are drawn third (renderOrder 2), after the props and after your shape behind them.
 */
export function outline(root: THREE.Object3D, color: string): { on: boolean; dispose(): void } {
  const all: THREE.Mesh[] = [], edge = line("#ffffff"), ghost = through(color);
  root.traverse((o) => { if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent) all.push(o); });
  const made = all.flatMap((o) => (software ? [edge] : [edge, ghost]).map((m) => {
    let c: THREE.Mesh;
    if (o instanceof THREE.SkinnedMesh) { const k = new THREE.SkinnedMesh(o.geometry, m); k.bind(o.skeleton, o.bindMatrix); k.boundingSphere = o.boundingSphere; c = k; } else c = new THREE.Mesh(o.geometry, m);
    c.position.copy(o.position); c.quaternion.copy(o.quaternion); c.scale.copy(o.scale); c.renderOrder = m === edge ? 2 : 1; c.frustumCulled = o.frustumCulled; o.parent!.add(c); return { c, o };
  }));
  return {
    set on(v: boolean) { for (const { c, o } of made) c.visible = v && o.visible; },
    get on() { return made[0]?.c.visible ?? false; },
    dispose() { for (const { c } of made) c.removeFromParent(); edge.dispose(); ghost.dispose(); },
  };
}
