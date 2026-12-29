import * as THREE from "three";
import { solid, type Solid } from "./device.ts";
import { Face } from "./face.ts";
import { airLight, edgeLight, patch } from "./shade.ts";

/** What a part of a character is made of. */
export const CLOTH = 0, SHELL = 1, HAT = 2, DARK = 3, GLASS = 4, EYE = 5;
export interface Welded {
  mesh: THREE.SkinnedMesh;
  /** The shape in one flat colour, only there where something solid stands in front of it. Draws nothing until you make it visible. */
  through: THREE.SkinnedMesh;
  /** 0..1: lights up after a hit, in the colour of `tint`. */
  flash: { value: number }; tint: { value: THREE.Color };
  /** 0..1: only the outline lights up, for somebody that nothing can happen to. */ edge: { value: number };
  /** 0..1: black from an explosion. */ soot: { value: number };
  /** 1 is open and 0 is closed. */
  eyes: { value: number };
  /** The highest point above the bone called "head", hat and all, in the size of the model. */
  top: number;
  /** Fewer corners, for a small screen. The face stays as it is. */
  simple(on: boolean): void;
  dispose(): void;
}
interface Paint { data: Uint8ClampedArray; w: number; h: number }
const paints = new Map<unknown, Paint | null>();
/** The pixels of a texture, to give each point its own colour. */
function paintOf(t: THREE.Texture | null | undefined): Paint | null {
  if (!t) return null;
  let p = paints.get(t);
  if (p === undefined) {
    const img = t.image as HTMLCanvasElement, c = document.createElement("canvas"); c.width = Math.min(256, img.width); c.height = Math.min(256, img.height);
    const g = c.getContext("2d", { willReadFrequently: true })!; g.drawImage(img, 0, 0, c.width, c.height);
    paints.set(t, (p = { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }));
  }
  return p;
}
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** Balls with as many corners as you can see from where the camera is. */
const ball = new THREE.SphereGeometry(1, 16, 12), small = new THREE.SphereGeometry(1, 10, 8);

/**
 * Makes one mesh out of all parts of a character: body, arms, helmet, hat, cape and face. A dozen draw calls become one, and its shadow
 * is drawn from a rough copy with a tenth of the triangles. The shader knows of each part what it is made of: woven cloth with
 * seams, a helmet with a gloss and a darker band, dark metal, glass, and eyes that blink.
 *
 *     const w = weld(rig, (part) => (part instanceof THREE.SkinnedMesh ? CLOTH : HAT)); w.eyes.value = 0; w.flash.value = 1;
 *
 * With `own` the lower half of a hat gets that colour, so that you know from above who it is.
 *
 * `rig` must contain at least one SkinnedMesh. Everything else must hang on one of its bones, and must not move on that bone.
 */
export function weld(rig: THREE.Object3D, kind: (o: THREE.Mesh) => number, o: { rim?: number; own?: THREE.ColorRepresentation } = {}): Welded {
  const rimPower = o.rim ?? 2.6, own = new THREE.Color(o.own ?? "#ffffff");
  rig.updateWorldMatrix(true, true);
  const parts: THREE.Mesh[] = [], gone: THREE.Object3D[] = []; let main: THREE.SkinnedMesh | null = null;
  const shown = (o: THREE.Object3D | null): boolean => !o || o === rig || (o.visible && shown(o.parent));
  rig.traverse((o) => { if (o instanceof THREE.Mesh) { if (o instanceof THREE.SkinnedMesh) main ??= o; if (shown(o)) parts.push(o); else gone.push(o); } });
  const body = main as unknown as THREE.SkinnedMesh, bones = body.skeleton.bones, at: number[] = [], nor: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], is: number[] = [], lid: number[] = [], index: number[] = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(), mid = new THREE.Vector3(), m = new THREE.Matrix4(), nm = new THREE.Matrix3(), headBone = bones.findIndex((b) => b.name === "head");
  const geo = new THREE.BufferGeometry();
  let top = 0; const toHead = headBone >= 0 ? body.skeleton.boneInverses[headBone] : new THREE.Matrix4();
  for (const o of parts) {
    const mt = o.material as THREE.MeshStandardMaterial, what = kind(o), start = at.length / 3, skin = o instanceof THREE.SkinnedMesh;
    let g = o.geometry; if (g.type === "SphereGeometry" && !skin) g = what === EYE ? small : ball;
    const p = g.getAttribute("position"), q = g.getAttribute("normal"), uv = g.getAttribute("uv"), paint = uv ? paintOf(mt.map) : null, count = p.count;
    let bone = 0;
    if (skin) m.copy(o.bindMatrix);
    else {
      let b: THREE.Object3D | null = o.parent; while (b && !bones.includes(b as THREE.Bone)) b = b.parent;
      if (!b) continue;
      bone = bones.indexOf(b as THREE.Bone);
      // From the part to its bone, and from there to where that bone was when the model was made.
      m.copy(body.skeleton.boneInverses[bone]).invert().multiply(new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(o.matrixWorld));
    }
    nm.getNormalMatrix(m); mid.set(0, 0, 0).applyMatrix4(m); up.set(0, 1, 0).transformDirection(new THREE.Matrix4().copy(body.skeleton.boneInverses[Math.max(0, headBone)]).invert());
    // The face is still on the same bone, but its vertices now live in this mesh.
    // Games that move their own eyelids need the centre of the eyes in head space.
    const face = Face.of(g);
    if (face) { face.bind(geo, start, m); mid.set(0, 0.44, 0.5).applyMatrix4(m); }
    const double = mt.side === THREE.DoubleSide, glow = what === EYE ? 1 : mt.emissive && mt.emissive.r + mt.emissive.g + mt.emissive.b > 0.01 ? 0.5 : 0;
    for (let pass = 0; pass < (double ? 2 : 1); pass++) for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); if (pass) { n.negate(); v.addScaledVector(n, 0.004); }
      at.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z);
      let r = mt.color.r, gr = mt.color.g, b = mt.color.b;
      if (paint) { const x = Math.min(paint.w - 1, Math.max(0, Math.floor((uv.getX(i) % 1) * paint.w))), y = Math.min(paint.h - 1, Math.max(0, Math.floor((uv.getY(i) % 1) * paint.h))), k = (y * paint.w + x) * 4; r *= linear(paint.data[k] / 255); gr *= linear(paint.data[k + 1] / 255); b *= linear(paint.data[k + 2] / 255); }
      col.push(r, gr, b); is.push(what, mt.roughness ?? 0.6, mt.metalness ?? 0, glow);
      if (skin) { const a = g.getAttribute("skinIndex"), w = g.getAttribute("skinWeight"); si.push(a.getX(i), a.getY(i), a.getZ(i), a.getW(i)); sw.push(w.getX(i), w.getY(i), w.getZ(i), w.getW(i)); } else { si.push(bone, 0, 0, 0); sw.push(1, 0, 0, 0); }
      if (what === EYE && mid.distanceTo(v) < 0.5) { const d = mid.clone().sub(v).dot(up); lid.push(up.x * d, up.y * d, up.z * d); } else lid.push(0, 0, 0);
      if (bone === headBone && !skin) top = Math.max(top, v.clone().applyMatrix4(toHead).y);
    }
    const ix = g.index, tri = ix ? ix.count : count, flip = m.determinant() < 0;
    for (let pass = 0; pass < (double ? 2 : 1); pass++) for (let i = 0; i < tri; i += 3) { const s = start + pass * count, a = s + (ix ? ix.getX(i) : i), b = s + (ix ? ix.getX(i + 1) : i + 1), c = s + (ix ? ix.getX(i + 2) : i + 2); if (flip !== (pass === 1)) index.push(a, c, b); else index.push(a, b, c); }
  }
  const all = index.length; rough(at, is, index, all, 0.09); const small_ = index.length; rough(at, is, index, all, 0.052, true);
  const set = (k: string, a: number[], size: number) => geo.setAttribute(k, new THREE.Float32BufferAttribute(a, size));
  set("position", at, 3); set("normal", nor, 3); set("color", col, 3); set("skinWeight", sw, 4); set("is", is, 4); set("lid", lid, 3); geo.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(si, 4)); geo.setIndex(index); geo.setDrawRange(0, all);

  const flash = { value: 0 }, tint = { value: new THREE.Color(1, 1, 1) }, eyes = { value: 1 }, edge = { value: 0 }, soot = { value: 0 }, material = suit({ flash, tint, eyes, edge, soot, own: { value: new THREE.Vector4(own.r, own.g, own.b, o.own ? half(at, is, index, all) : -1e3) } }, headBone >= 0 ? new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(toHead).invert()).y : 1.2, rimPower), mesh = new THREE.SkinnedMesh(geo, material);
  mesh.bind(body.skeleton, new THREE.Matrix4()); mesh.bindMode = body.bindMode; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  let from = 0, count = all;
  mesh.onBeforeShadow = () => geo.setDrawRange(all, small_ - all); mesh.onAfterShadow = () => geo.setDrawRange(from, count);
  const holder = body.parent!; for (const o of [...parts, ...gone]) o.removeFromParent();
  holder.add(mesh);
  // Characters come after everything that is solid, and their outline just before them: so it never shows through a character, or through its own back.
  mesh.renderOrder = 2; const seen = outline(own), through = new THREE.SkinnedMesh(geo, seen); through.bind(body.skeleton, new THREE.Matrix4()); through.bindMode = body.bindMode; through.frustumCulled = through.visible = false; through.renderOrder = 1;
  through.onBeforeRender = () => geo.setDrawRange(all, small_ - all); through.onAfterRender = () => geo.setDrawRange(from, count); holder.add(through);
  return { mesh, through, flash, edge, soot, tint, eyes, top, simple: (on) => { from = on ? small_ : 0; count = on ? index.length - small_ : all; geo.setDrawRange(from, count); }, dispose: () => { geo.dispose(); material.dispose(); seen.dispose(); } };
}

/** Up to which height you see half of the hat, from above. */
function half(at: number[], is: number[], index: number[], n: number): number {
  const list: [number, number][] = []; let sum = 0;
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3]; if (is[index[i] * 4] !== HAT) continue;
    const seen = (at[b + 2] - at[a + 2]) * (at[c] - at[a]) - (at[b] - at[a]) * (at[c + 2] - at[a + 2]); if (seen > 0) { sum += seen; list.push([Math.max(at[a + 1], at[b + 1], at[c + 1]), seen]); }
  }
  list.sort((a, b) => a[0] - b[0]); let k = 0; for (const [y, seen] of list) if ((k += seen) >= sum * 0.55) return y + 0.012;
  return -1e3;
}

/** One flat colour, for the parts that are more than half a metre behind something. */
function outline(color: THREE.Color): THREE.Material {
  const m = new THREE.MeshBasicMaterial({ color: color.clone().offsetHSL(0, 0, 0.06), opacity: 0.58, fog: false, depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nvec3 c_ = mvPosition.xyz * (1. - .75 / max(1., length(mvPosition.xyz))); vec4 f_ = projectionMatrix * vec4(c_, 1.); gl_Position.z = f_.z / f_.w * gl_Position.w;"); };
  return m;
}

/**
 * A copy of a shape that costs less: its shadow comes from a rough copy, and with `small` so does the shape itself. Give the mesh both
 * callbacks, and free the geometry yourself.
 *
 *     const l = lighter(geo, phone); const m = new THREE.InstancedMesh(l.geo, mat, 20); l.on(m);
 */
export function lighter(from: THREE.BufferGeometry, small = false, size = 0.09): { geo: THREE.BufferGeometry; on(m: THREE.Mesh): void } {
  const geo = from.clone(), n = geo.getAttribute("position").count, at = Array.from(geo.getAttribute("position").array), index = geo.index ? Array.from(geo.index.array) : Array.from({ length: n }, (_, i) => i), is = new Array(n * 4).fill(0), all = index.length;
  rough(at, is, index, all, size); const end = index.length; if (small) { for (const c = geo.getAttribute("color"), i = { v: 0 }; c && i.v < n; i.v++) is[i.v * 4] = Math.round(c.getX(i.v) * 3) * 0.001 + Math.round(c.getY(i.v) * 3) * 0.004; rough(at, is, index, all, size * 0.62, true); }
  geo.setIndex(index); const a = small ? end : 0, b = small ? index.length - end : all; geo.setDrawRange(a, b);
  return { geo, on: (m) => { m.onBeforeShadow = () => geo.setDrawRange(all, end - all); m.onAfterShadow = () => geo.setDrawRange(a, b); } };
}

/** Adds a rough copy to the end of the index: all points in a cube of `size` metres become one of them. With `face` it keeps the eyes and the glass, and hard edges stay hard. */
function rough(at: number[], is: number[], index: number[], n: number, size: number, face = false): void {
  const first = new Map<number, number>(), to = new Int32Array(at.length / 3);
  for (let i = 0; i < to.length; i++) { const key = Math.round(at[i * 3] / size + 100) * 1e6 + Math.round(at[i * 3 + 1] / size + 100) * 1e3 + Math.round(at[i * 3 + 2] / size + 100) + (face ? is[i * 4] * 1e9 : 0), k = first.get(key); if (k === undefined) first.set(key, i); to[i] = k ?? i; }
  for (let i = 0; i < n; i += 3) { if (is[index[i] * 4] >= GLASS) { if (face) index.push(index[i], index[i + 1], index[i + 2]); continue; } const a = to[index[i]], b = to[index[i + 1]], c = to[index[i + 2]]; if (a !== b && b !== c && a !== c) index.push(a, b, c); }
}

function suit(own: Record<string, THREE.IUniform>, neck: number, rimPower: number): Solid {
  return patch(solid({ vertexColors: true, roughness: 1, metalness: 1 }), {
    key: "suit", uniforms: { ...own, neck: { value: neck }, rimFrom: edgeLight.from, rimColor: edgeLight.color, air: airLight, rimPower: { value: rimPower } },
    attributes: "attribute vec4 is; attribute vec3 lid; uniform float eyes;",
    head: "varying vec4 vIs; varying vec3 vB, vBn; uniform vec4 own; uniform float edge, soot, flash, neck, rimPower; uniform vec3 rimFrom, rimColor, air, tint;",
    move: "transformed += lid * (1. - eyes); vIs = is; vB = position; vBn = normal;",
    color: `float near = 1. - smoothstep(.006, .02, fwidth(vB.y) + fwidth(vB.x)), h = vB.y - neck; vec3 c = diffuseColor.rgb;
      // Cloth is woven from three sides, so that no stripes run to a pole on something round.
      vec3 side = vBn * vBn; side *= side; side /= side.x + side.y + side.z + .001; vec2 q = side.x > side.y && side.x > side.z ? vB.zy : side.y > side.z ? vB.xz : vB.xy;
      if (vIs.x < .5) {
        // Woven cloth, dirty at the feet, dark below the helmet, and a seam down the middle and around the waist.
        c *= 1. - near * .13 * (sin(q.y * 210. + sin(q.x * 210.) * 1.5) * .5 + .5);
        c *= mix(.6, 1., smoothstep(-.05, .7, vB.y)) * mix(.66, 1., smoothstep(.12, -.22, h));
        c *= 1. - .3 * near * smoothstep(.016, .006, abs(abs(vB.x) - .006));
      } else if (vIs.x < 1.5) {
        // A helmet with a darker band, a groove, and a stripe over the top.
        float e = fwidth(h) + .004; c *= mix(.5, 1., smoothstep(.27 - e, .27 + e, h)); c *= 1. - .55 * smoothstep(.02 + e, .008, abs(h - .285));
        float s = fwidth(vB.x) + .004, a = abs(vB.x), t = smoothstep(.5, .54, h); c = mix(c, mix(c, vec3(1.), .72), t * smoothstep(.075 + s, .075 - s, a)); c *= 1. - .35 * t * smoothstep(.012 + s, .004, abs(a - .085));
      } else if (vIs.x < 2.5) {
        // Felt, with stitches.
        float e = fwidth(vB.y) + .004, half_ = smoothstep(own.w + e, own.w - e, vB.y); c = mix(c, own.rgb * .92, half_); c *= 1. - .35 * smoothstep(.016 + e, .006, abs(vB.y - own.w));
        c *= 1. - .1 * near * (sin(q.x * 150. + sin(q.y * 75.) * 1.2) * .5 + .5);
      }
      diffuseColor.rgb = c * (1. - soot * .93 * (vIs.x > 4.5 ? 0. : 1.));`,
    rough: "roughnessFactor = vIs.x < .5 ? .82 : vIs.x < 1.5 ? min(vIs.y, .34) : vIs.x < 2.5 ? max(.3, vIs.y) : vIs.x > 3.5 ? .1 : vIs.y;",
    normal: "metalnessFactor = vIs.z;",
    light: "totalEmissiveRadiance += tint * flash * .8 + diffuseColor.rgb * vec3(.87, 1., 1.) * vIs.w * 1.6;",
    end: `vec3 rv = normalize(vViewPosition), rl = normalize((viewMatrix * vec4(rimFrom, 0.)).xyz); float d = saturate(dot(normal, rv)), up = (vec4(normal, 0.) * viewMatrix).y;
      outgoingLight += rimColor * (pow(1. - d, 2.1) * smoothstep(-.2, .6, dot(normal, rl)) * (.55 + .45 * up) * rimPower) * (.4 + .6 * diffuseColor.rgb) * (vIs.x > 3.5 ? .4 : 1.) * (1. - soot * .6); outgoingLight += tint * edge * pow(1. - d, 2.4) * 1.5;
      // The soft window of a photographer, in everything that shines.
      if (vIs.x > .5 && vIs.x < 1.5 || vIs.x > 3.5 && vIs.x < 4.5) { float s = dot(reflect(-rv, normal), normalize(vec3(-.42, .72, .55))); outgoingLight += air * (smoothstep(.84, .97, s) * .3 + smoothstep(.965, .98, s) * .4); }`,
  });
}
