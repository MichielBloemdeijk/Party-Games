import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SHARED, shared } from "./look.ts";

/**
 * Turns a model of many parts into one shape that can be drawn hundreds of times. Every point gets a colour, and says
 * how much of that is the colour of the empire (1), or light in that colour (2).
 */
export function bakeModel(model: THREE.Object3D): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  model.updateMatrixWorld(true);
  model.traverse((m) => {
    if (!(m instanceof THREE.Mesh) || m.userData.skip) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (mat.blending === THREE.AdditiveBlending || (mat as unknown as THREE.ShaderMaterial).isShaderMaterial) return;
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()) as THREE.BufferGeometry, c = mat.color ?? new THREE.Color("#fff"), n = g.attributes.position.count, ink = new Float32Array(n * 4), what = (mat.userData.ink as number | undefined) ?? 0;
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
    for (let i = 0; i < n; i++) ink.set([Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b), what], i * 4);
    g.setAttribute("ink", new THREE.BufferAttribute(ink, 4));
    g.applyMatrix4(m.matrixWorld);
    // Hard edges, so that small ships catch the light.
    if (!mat.userData.smooth) g.computeVertexNormals();
    parts.push(g);
  });
  return mergeGeometries(parts)!;
}

let material: THREE.ShaderMaterial | null = null;
/** Lit by the star of its own system (`lamp`), by a cool light from above, and along its edges. Set `lamp.w` to 1 when it goes around that star. */
export function modelMaterial(): THREE.ShaderMaterial {
  return (material ??= new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared(), key: { value: new THREE.Vector3(-0.45, 0.8, 0.42).normalize() } },
    vertexShader: `attribute vec4 ink, at, turn, tint, lamp; varying vec3 n, w, l; varying vec4 k, c; varying float seat;
      mat3 rot(vec3 a) { float s = sin(a.x), c = cos(a.x); mat3 y = mat3(c, 0., -s, 0., 1., 0., s, 0., c); s = sin(a.y); c = cos(a.y); mat3 x = mat3(1., 0., 0., 0., c, s, 0., -s, c); s = sin(a.z); c = cos(a.z); mat3 z = mat3(c, s, 0., -s, c, 0., 0., 0., 1.); return y * x * z; }
      void main() { mat3 m = rot(turn.xyz); vec3 p = position * at.w; p.z *= 1. + turn.w; p = m * p + at.xyz; n = m * normal; w = p; k = ink; c = tint; seat = lamp.w; l = lamp.xyz - p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying vec3 n, w, l; varying vec4 k, c; varying float seat; uniform vec3 key; ${SHARED}
      void main() {
        vec3 N = normalize(n), V = normalize(cameraPosition - w); if (dot(N, V) < 0.) N = -N;
        float team = clamp(k.a, 0., 1.), glow = clamp(k.a - 1., 0., 1.), d = length(l); vec3 L = l / max(.001, d);
        vec3 paint = mix(k.rgb, c.rgb * (.35 + .65 * k.rgb), team);
        float sun = max(0., dot(N, L)) * 1.5 / (.35 + d * d) * (seat > .5 ? .55 : 1.), top = max(0., dot(N, key)), rim = pow(1. - max(0., dot(N, V)), 3.);
        vec3 H = normalize(key + V); float shine = pow(max(0., dot(N, H)), 38.) * .7;
        vec3 col = paint * (vec3(.1, .13, .24) + vec3(1.02, 1.05, 1.18) * top * 1.15 + vec3(1.5, .95, .5) * sun) + shine * vec3(.9, .95, 1.) + (c.rgb * .5 + vec3(.2, .3, .5)) * rim * .55;
        col = mix(col, (c.rgb * .8 + .28) * 2.6, glow); gl_FragColor = vec4(col * c.a, 1.);
      }`,
  }));
}
