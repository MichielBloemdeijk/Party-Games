import * as THREE from "three";

/** Light for a fighter on a card: warm from the front, and the colour of the card from behind. */
export function portraits(scene: THREE.Scene, color: string): void {
  const sun = new THREE.DirectionalLight("#fff1da", 3.1), back = new THREE.DirectionalLight(color, 5), side = new THREE.DirectionalLight("#9fc4ff", 1.4);
  sun.position.set(2.5, 4.5, 5); back.position.set(-3.5, 4, -4.5); side.position.set(4, 1.5, -2); scene.add(new THREE.HemisphereLight("#e0e8ff", "#4a4270", 1.5), sun, back, side);
}
