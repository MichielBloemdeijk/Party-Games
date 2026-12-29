import * as THREE from "three";

// Nothing may stand between you and your truck. What does, and what brushes past the camera, turns into a fine grid that you look through.

/** Where the truck in view is, in the world. `w` is 1 when there is one. */
const truck = { value: new THREE.Vector4() };
/** The door of a hall that you back up to: the roof above it opens. `w` is how far. */
const hall = { value: new THREE.Vector4() };

/** Makes everything with this material open up in front of the truck. */
export function clears<M extends THREE.Material>(m: M): M {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); s.uniforms.uTruck = truck; s.uniforms.uHall = hall;
    s.fragmentShader = s.fragmentShader.replace("void main() {", `uniform vec4 uTruck; uniform vec4 uHall;
float gridOf(vec2 p) { p = floor(mod(p, 4.0)); vec2 a = mod(p, 2.0), b = floor(p * 0.5); return (4.0 * mod(a.x * 2.0 + a.y * 3.0, 4.0) + mod(b.x * 2.0 + b.y * 3.0, 4.0) + 0.5) / 16.0; }
void main() {
  float gone = 1.0 - smoothstep(2.0, 5.0, length(vViewPosition));
  if (uTruck.w > 0.5) {
    vec3 to = -(viewMatrix * vec4(uTruck.xyz, 1.0)).xyz; float far = length(to), along = dot(vViewPosition, to) / far;
    // What lies on the ground hides nothing.
    float high = dot(to - vViewPosition, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    gone = max(gone, 0.82 * smoothstep(-1.0, 0.2, high) * (1.0 - smoothstep(1.5, 3.4, length(vViewPosition - to * along / far))) * (1.0 - smoothstep(far - 5.0, far - 3.0, along)));
  }
  if (uHall.w > 0.01) {
    vec3 from = -vViewPosition - (viewMatrix * vec4(uHall.xyz, 1.0)).xyz, up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; float over = dot(from, up);
    gone = max(gone, uHall.w * smoothstep(5.7, 5.9, over) * (1.0 - smoothstep(6.5, 9.0, length(from - up * over))));
  }
  if (gone > gridOf(gl_FragCoord.xy)) discard;`);
  };
  const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `${key}|clear`;
  return m;
}
export function lookAt(x: number, h: number, y: number, on: boolean): void { truck.value.set(x, h, y, on ? 1 : 0); }
/** Opens the roof above a door, 0 to 1. */
export function openAt(x: number, h: number, y: number, k: number): void { hall.value.set(x, h, y, k); }
