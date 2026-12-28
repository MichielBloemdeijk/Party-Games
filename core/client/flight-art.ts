import * as THREE from "three";
import type { SkinDef } from "../shared/common.ts";
import { Actor } from "./actor.ts";
import { software } from "./device.ts";
import { rocket } from "./places.ts";
import { snapshot, studio } from "./portraits.ts";

/** What flies past between two screens: flight.js. The pictures of the sky, the planet and the stones are made by `npm run covers`, and your own rocket on your own computer. */
const WIDE = 900, HIGH = 560;
/** Your rocket on its side, with you in it. */
export function shipPicture(color: string, skin: SkinDef): Promise<Blob | null> {
  return snapshot(software ? WIDE / 2 : WIDE, software ? HIGH / 2 : HIGH, () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, WIDE / HIGH, 0.1, 60), paint = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.1 }), ship = rocket(paint), lying = new THREE.Group(); studio(scene);
    const warm = new THREE.PointLight("#ff9a3d", 30, 9); warm.position.set(-3.6, -0.4, 1.5); scene.add(warm);
    // The nose points to the right, and a window looks at us. You sit on top, below a dome of glass.
    ship.position.y = -2.7; lying.add(ship); lying.rotation.z = -Math.PI / 2; const all = new THREE.Group(); all.add(lying);
    const who = new Actor(color, skin); who.face = 0.62; for (let i = 0; i < 30; i++) who.update(0.05, 0.25); who.obj.position.set(0.35, 0.05, 0.05); who.obj.scale.setScalar(1.62); all.add(who.obj);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.1, 12, 48).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#ffbf3d", metalness: 0.6, roughness: 0.3 })); ring.position.set(0.35, 1.08, 0); all.add(ring);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1.32, 40, 28), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: "varying vec3 n, e; void main() { n = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec3 n, e; void main() { float f = pow(1. - clamp(dot(n, e), 0., 1.), 2.4), s = smoothstep(.955, .985, dot(normalize(vec3(-.5, .62, .6)), n)); gl_FragColor = vec4(mix(vec3(.62, .85, 1.), vec3(1.), s), clamp(f * .85 + s * .8 + .05, 0., 1.)); }" }));
    glass.position.set(0.35, 1.95, 0); glass.scale.set(1, 1.12, 1); all.add(glass);
    all.rotation.set(0.16, -0.42, 0.06); scene.add(all); camera.position.set(-0.1, 1.5, 17.2); camera.lookAt(-0.1, 0.72, 0);
    return { scene, camera, done: () => { who.obj.removeFromParent(); who.body.dispose(); scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); paint.dispose(); } };
  });
}
