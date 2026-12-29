import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SHARED, shared } from "./look.ts";
import type { Skin } from "./skins/skin.ts";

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
const materials = new Map<Skin | null, THREE.ShaderMaterial>(), closes = new Map<Skin | null, THREE.ShaderMaterial>(), bodies = new Map<Skin, THREE.ShaderMaterial>();
/** Drop the meshes of a retired skin or map. The model shaders are shared, including with wrecks still on the map. */
export function discard(obj: THREE.Object3D): void {
  obj.removeFromParent();
  release(obj);
}

/** Release GPU resources but keep the objects, ready to upload again when WebGL returns. */
export function release(obj: THREE.Object3D): void {
  const cached = new Set<THREE.Material>([...materials.values(), ...closes.values(), ...bodies.values()]);
  obj.traverse((part) => {
    if (!(part instanceof THREE.Mesh || part instanceof THREE.Points)) return;
    part.geometry.dispose();
    for (const m of [part.material].flat()) if (!cached.has(m)) m.dispose();
  });
}

const once = <K>(all: Map<K, THREE.ShaderMaterial>, key: K, make: () => THREE.ShaderMaterial): THREE.ShaderMaterial => { let m = all.get(key); if (!m) all.set(key, (m = make())); return m; };
const v3 = (v: readonly number[]) => `vec3(${v.map((x) => x.toFixed(3)).join(", ")})`;
/** Lit by the star of its own system (`lamp`), by a cool light from above, and along its edges. Set `lamp.w` to 1 when it goes around that star. */
export function modelMaterial(skin: Skin | null = null): THREE.ShaderMaterial {
  return once(materials, skin, () => new THREE.ShaderMaterial({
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
        vec3 col = paint * (${skin ? v3(skin.light.all) : "vec3(.1, .13, .24)"} + ${skin ? v3(skin.light.key) : "vec3(1.02, 1.05, 1.18)"} * top * 1.15 + vec3(1.5, .95, .5) * sun) + shine * vec3(.9, .95, 1.) + (c.rgb * .5 + vec3(.2, .3, .5)) * rim * .55;
        col = mix(col, (c.rgb * .8 + .28) * 2.6, glow); gl_FragColor = vec4(col * c.a, 1.);
      }`,
  }));
}

/**
 * The same ships from close by, for the battles of a film: plates, seams, rows of windows, a stripe in the colour of the empire, scars that
 * glow, and the light of the star below. All of that is worked out for every pixel, so the shape itself stays small. `lamp.w` is how badly it is hurt, 0..1.
 */
export function filmMaterial(skin: Skin | null = null): THREE.ShaderMaterial {
  return once(closes, skin, () => new THREE.ShaderMaterial({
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
        ${skin && !skin.close.seams ? "big = vec2(1., .5); small = big; fine = 0.;" : ""} float seam = big.x * mix(1., mix(.62, 1., small.x), fine), plate = .84 + .24 * big.y + .14 * (small.y - .5) * fine;
        vec3 paint = mix(k.rgb, c.rgb * (.35 + .65 * k.rgb), team);
        // A stripe over its back, and marks near the bow.
        float band = q.y > .55 ? step(abs(abs(o.z + .1) - .06), .022) + step(abs(o.z - abs(o.x) * .8 - .28), .016) : 0.; paint = mix(paint, c.rgb * .85, clamp(band, 0., 1.) * (1. - team) * .9);
        paint *= plate; float gloss = mix(18., 90., big.y), top = max(0., dot(N, key));
        float down = dot(N, L), sun = pow(clamp((down + .3) / 1.3, 0., 1.), 1.25), rim = pow(1. - max(0., dot(N, V)), 3.2), shine = pow(max(0., dot(N, normalize(key + V))), gloss) * (.4 + .9 * big.y), warm = pow(max(0., dot(N, normalize(L + V))), 22.) * .9;
        vec3 col = paint * (${skin ? v3(skin.light.all) : "vec3(.05, .07, .15)"} + ${skin ? v3(skin.light.key) : "vec3(.95, 1., 1.2)"} * top * .95 + star * sun * 1.55) * mix(.34, 1., seam) + shine * vec3(.75, .85, 1.) * seam + star * warm * seam + (c.rgb * .4 + vec3(.2, .3, .5)) * rim * (.35 + .4 * top) + star * rim * max(0., down) * .9;
        // Rows of windows on the sides, where people live.
        if (${skin && !skin.close.windows ? "false" : "q.x > .45 && q.y < .55 && glow < .5"}) { vec2 s = vec2(.026, .038), v = u / s, g = fract(v), id = floor(v); float on = step(.46, h2(id + 9.)) * step(.35, h2(vec2(floor(id.x / 9.), id.y))), a = clamp(fwidth(v.x) * 1.4, 0., 1.), pane = smoothstep(.2, .3, g.x) * smoothstep(.85, .75, g.x) * smoothstep(.3, .4, g.y) * smoothstep(.72, .62, g.y); col += mix(vec3(1., .78, .42), vec3(.6, .85, 1.), step(.72, h2(id + 2.))) * mix(pane, .16, a) * on * 1.5; }
        // Hit: black around the holes, and fire in the cracks.
        if (hurt > .01) { vec4 b = n4(u * .9 + o.y * .3), e = n4(u * 2.6 + .4); float v = b.r * .7 + e.g * .4, edge = .94 - .34 * hurt, soot = smoothstep(edge - .16, edge + .02, v), crack = (1. - smoothstep(.0, .028 + fwidth(e.b), abs(e.b - .5))) * smoothstep(edge - .02, edge + .1, v); col *= 1. - ${skin?.water ? ".7" : ".93"} * soot; col += ${skin?.water ? "vec3(.3, .85, .95)" : "vec3(1.5, .38, .05)"} * crack * (.75 + .35 * sin(t * 11. + b.g * 30.)) * min(1., hurt * 1.4); }
        col = mix(col, (c.rgb * .8 + .3) * 2.7, glow); gl_FragColor = vec4(col * c.a, 1.);
      }`,
  }));
}

/** A place on the map in a skin. `state` is how hot it is, how burnt, how frozen, and whether somebody has it. `tint.a` is how much light it gets. */
export function bodyMaterial(skin: Skin): THREE.ShaderMaterial {
  return once(bodies, skin, () => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared(), key: { value: new THREE.Vector3(-0.45, 0.8, 0.42).normalize() } },
    vertexShader: `attribute vec4 ink, at, turn, tint, state; varying vec3 n, w, o; varying vec4 k, c, s;
      void main() { float a = sin(turn.x), b = cos(turn.x), e = sin(turn.y), f = cos(turn.y); mat3 m = mat3(1., 0., 0., 0., f, e, 0., -e, f) * mat3(b, 0., -a, 0., 1., 0., a, 0., b);
        vec3 p = m * position * at.w + at.xyz; o = position; n = m * normal; w = p; k = ink; c = tint; s = state; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying vec3 n, w, o; varying vec4 k, c, s; uniform vec3 key; ${SHARED}
      void main() {
        vec3 N = normalize(n), V = normalize(cameraPosition - w); if (dot(N, V) < 0.) N = -N;
        float team = step(.5, k.a) * step(k.a, 1.5) * s.w, glow = step(1.5, k.a) * step(k.a, 2.5) * s.w, fire = clamp(k.a * 2. - 5., 0., 1.), top = max(0., dot(N, key)), rim = pow(1. - max(0., dot(N, V)), 3.);
        vec3 paint = mix(k.rgb, c.rgb * (.35 + .65 * k.rgb), team); paint *= .86 + .28 * n4(o.xz * .6 + o.y * .4).g;
        // Nobody has it yet: a little greyer. What is going to burst keeps all of its colour.
        paint = mix(vec3(dot(paint, vec3(.3, .5, .2))), paint, .62 + .38 * max(s.w, clamp(s.x * 5., 0., 1.)));
        paint = mix(paint, vec3(.72, .92, 1.) * (.55 + .45 * paint.g), s.z * .85); paint = mix(paint, vec3(.035, .022, .02), s.y * .9);
        vec3 col = paint * (${v3(skin.light.all)} + ${v3(skin.light.key)} * top * 1.15) + ${v3(skin.light.key)} * rim * .12;
        float boil = n4(o.xz * .5 + vec2(t * .05, o.y * .6 - t * .03)).g, h = clamp(s.x, 0., 1.);
        col = mix(col, mix(vec3(.9, .16, .03), vec3(1.6, .85, .3), smoothstep(.35, .75, boil + h * .25)) * (.7 + .9 * h), fire * (1. - s.z)); col = mix(col, (c.rgb * .8 + .28) * 2.2, glow);
        // Cracks where the burnt parts still glow.
        col += vec3(1.3, .32, .05) * s.y * (1. - smoothstep(0., .07, abs(n4(o.xz * .9 + o.y).b - .5))) * .7;
        col *= c.a;
        // Paint that gets hot never gets so bright that the picture turns it pale.
        col *= mix(1., min(1., .8 / max(.001, max(col.r, max(col.g, col.b)))), h * (1. - fire) * (1. - s.z)); gl_FragColor = vec4(col, 1.);
      }`,
  }));
}
