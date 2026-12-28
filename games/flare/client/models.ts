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

/** The light of the star below a battle. */
export const starlight = { value: new THREE.Color(1, 0.7, 0.4) };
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

let close: THREE.ShaderMaterial | null = null;
/**
 * The same ships from close by, for the battles of a film: plates, seams, rows of windows, a stripe in the colour of the empire, scars that
 * glow, and the light of the star below. All of that is worked out for every pixel, so the shape itself stays small. `lamp.w` is how badly it is hurt, 0..1.
 */
export function filmMaterial(): THREE.ShaderMaterial {
  return (close ??= new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared(), key: { value: new THREE.Vector3(-0.45, 0.8, 0.42).normalize() }, star: starlight },
    vertexShader: `attribute vec4 ink, at, turn, tint, lamp; varying vec3 n, w, l, o, m; varying vec4 k, c; varying float hurt;
      mat3 rot(vec3 a) { float s = sin(a.x), c = cos(a.x); mat3 y = mat3(c, 0., -s, 0., 1., 0., s, 0., c); s = sin(a.y); c = cos(a.y); mat3 x = mat3(1., 0., 0., 0., c, s, 0., -s, c); s = sin(a.z); c = cos(a.z); mat3 z = mat3(c, s, 0., -s, c, 0., 0., 0., 1.); return y * x * z; }
      void main() { mat3 r = rot(turn.xyz); vec3 p = position * at.w; p.z *= 1. + turn.w; p = r * p + at.xyz; o = position; m = normal; n = r * normal; w = p; k = ink; c = tint; hurt = lamp.w; l = lamp.xyz - p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying vec3 n, w, l, o, m; varying vec4 k, c; varying float hurt; uniform vec3 key, star; ${SHARED}
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.55); }
      // Seams of plates that lie like bricks. x: the seam, y: a number of this plate.
      vec2 plates(vec2 u, vec2 size) { vec2 q = u / size; q.x += h1(floor(q.y) + 3.) * 3.; vec2 f = fract(q), e = min(f, 1. - f) * size, a = fwidth(u) * .8 + .0012; float s = min(smoothstep(0., a.x + .0016, e.x), smoothstep(0., a.y + .0016, e.y)), far = clamp(max(a.x, a.y) / min(size.x, size.y) * 2.2, 0., 1.); return vec2(mix(s, 1., far), h2(floor(q))); }
      void main() {
        vec3 N = normalize(n), V = normalize(cameraPosition - w); if (dot(N, V) < 0.) N = -N;
        float team = clamp(k.a, 0., 1.), glow = clamp(k.a - 1., 0., 1.); vec3 L = normalize(l), q = abs(m);
        vec2 u = q.y > .55 ? o.xz : q.x > .5 ? o.zy : o.xy; if (q.y > .55) u.x = abs(u.x);
        vec2 big = plates(u.yx, vec2(.23, .125)), small = plates(u + 3.7, vec2(.074, .043)); float fine = step(.42, big.y);
        float seam = big.x * mix(1., mix(.62, 1., small.x), fine), plate = .84 + .24 * big.y + .14 * (small.y - .5) * fine;
        vec3 paint = mix(k.rgb, c.rgb * (.35 + .65 * k.rgb), team);
        // A stripe over its back, and marks near the bow.
        float band = q.y > .55 ? step(abs(abs(o.z + .1) - .06), .022) + step(abs(o.z - abs(o.x) * .8 - .28), .016) : 0.; paint = mix(paint, c.rgb * .85, clamp(band, 0., 1.) * (1. - team) * .9);
        paint *= plate; float gloss = mix(18., 90., big.y), top = max(0., dot(N, key));
        float down = dot(N, L), sun = pow(clamp((down + .3) / 1.3, 0., 1.), 1.25), rim = pow(1. - max(0., dot(N, V)), 3.2), shine = pow(max(0., dot(N, normalize(key + V))), gloss) * (.4 + .9 * big.y), warm = pow(max(0., dot(N, normalize(L + V))), 22.) * .9;
        vec3 col = paint * (vec3(.05, .07, .15) + vec3(.95, 1., 1.2) * top * .95 + star * sun * 1.55) * mix(.34, 1., seam) + shine * vec3(.75, .85, 1.) * seam + star * warm * seam + (c.rgb * .4 + vec3(.2, .3, .5)) * rim * (.35 + .4 * top) + star * rim * max(0., down) * .9;
        // Rows of windows on the sides, where people live.
        if (q.x > .45 && q.y < .55 && glow < .5) { vec2 s = vec2(.026, .038), v = u / s, g = fract(v), id = floor(v); float on = step(.46, h2(id + 9.)) * step(.35, h2(vec2(floor(id.x / 9.), id.y))), a = clamp(fwidth(v.x) * 1.4, 0., 1.), pane = smoothstep(.2, .3, g.x) * smoothstep(.85, .75, g.x) * smoothstep(.3, .4, g.y) * smoothstep(.72, .62, g.y); col += mix(vec3(1., .78, .42), vec3(.6, .85, 1.), step(.72, h2(id + 2.))) * mix(pane, .16, a) * on * 1.5; }
        // Hit: black around the holes, and fire in the cracks.
        if (hurt > .01) { vec4 b = n4(u * .9 + o.y * .3), e = n4(u * 2.6 + .4); float v = b.r * .7 + e.g * .4, edge = .9 - .27 * hurt, hole = smoothstep(edge - .05, edge + .05, v), rim2 = smoothstep(edge - .06, edge, v) * smoothstep(edge + .1, edge + .02, v); col *= 1. - .9 * hole; col += vec3(1.9, .55, .08) * (rim2 * .6 + hole * smoothstep(.5, .85, e.b)) * (.8 + .3 * sin(t * 13. + b.g * 30.)) * min(1., hurt * 1.4); }
        col = mix(col, (c.rgb * .8 + .3) * 2.7, glow); gl_FragColor = vec4(col * c.a, 1.);
      }`,
  }));
}
