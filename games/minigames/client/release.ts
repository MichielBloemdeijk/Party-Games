import type * as THREE from "three";

/**
 * Calls `userData.free` of everything below `root`. Things may take their neighbours along, such as a dog its leash,
 * so this makes the list first: three.js can't go through children that change on the way.
 */
export function release(root: THREE.Object3D): void {
  const all: THREE.Object3D[] = [];
  root.traverse((o) => { if (o.userData.free) all.push(o); });
  for (const o of all) (o.userData.free as () => void)();
}
