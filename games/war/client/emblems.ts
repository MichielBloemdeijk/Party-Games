import * as THREE from "three";
import { COLORS } from "../../../core/client/character.ts";
import { el } from "../../../core/client/dom.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { stock } from "./armada.ts";

/** A simple shape for every colour, so that nobody has to tell red from pink. In the order of COLORS, on a square of 24. */
const SHAPES = [
  "M12 1.500c5 6 8 9.500 8 13.500a8 8 0 0 1-16 0c0-4 3-7.500 8-13.500z", "M12 2.500 23 21.500H1z", "M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zm0 6.200a4.300 4.300 0 1 1 0 8.600 4.300 4.300 0 0 1 0-8.600z", "M12 .500 23.500 12 12 23.500.500 12z",
  "M15.500 1.500a10.700 10.700 0 1 0 7 15.500A10 10 0 0 1 15.500 1.500z", "M12 2 22.500 12.500v9.500L12 11.500 1.500 22v-9.500z", "M12 22.500C4 16.500 1 12.500 1 8a5.600 5.600 0 0 1 11-1.700A5.600 5.600 0 0 1 23 8c0 4.500-3 8.500-11 14.500z", "M8.500 1.500h7v7h7v7h-7v7h-7v-7h-7v-7h7z",
  "M2.500 2.500h19v19h-19zM8.500 8.500v7h7v-7z", "M12 .800 22 6.400v11.200L12 23.200 2 17.600V6.400z", "M3 2h7v20H3zM14 2h7v20h-7z", "M5.700 1.300 12 7.600l6.300-6.300 4.400 4.400-6.300 6.300 6.300 6.300-4.400 4.400L12 16.400l-6.300 6.300-4.400-4.400L7.600 12 1.300 5.700z",
];
/** The light of space makes orange and yellow look the same. Out there one is a bit redder and the other a bit greener. */
const CLEAR: Record<string, string> = { "#ff9f1c": "#ff7d0c", "#ffd166": "#ffe84a" };
export const clear = (color: string): string => CLEAR[color] ?? color;
const nr = (color: string) => { const i = COLORS.findIndex((c) => c === color || clear(c) === color); return i < 0 ? 9 : i % SHAPES.length; };
/** The emblem of whoever has this colour, in the colour of the text around it. */
export const emblem = (color: string): SVGSVGElement => { const i = nr(color), s = drawing(`crest-${i}`, () => ({ viewBox: "0 0 24 24", svg: `<path fill="currentColor" fill-rule="evenodd" d="${SHAPES[i]}"/>` })); s.classList.add("crest-of"); return s; };
/** A small field in their colour, with their emblem on it. */
export const chip = (color: string): HTMLElement => { const i = el("i", { className: "dot" }, emblem(color)); i.style.background = color; return i; };

/** The emblems on the land of everybody, on the outside of their home. */
export class Crests {
  readonly mesh: THREE.Mesh; private fill: ReturnType<typeof stock>; private key = "";
  constructor() {
    const S = 128, c = document.createElement("canvas"); c.width = S * 4; c.height = S * 3; const x = c.getContext("2d")!; x.fillStyle = "#fff";
    SHAPES.forEach((d, i) => { x.setTransform(S / 30, 0, 0, S / 30, (i % 4) * S + S * 0.1, Math.floor(i / 4) * S + S * 0.1); x.fill(new Path2D(d), "evenodd"); });
    const map = new THREE.CanvasTexture(c), flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), g = new THREE.InstancedBufferGeometry(); map.anisotropy = 4;
    g.index = flat.index; for (const k of ["position", "uv"]) g.setAttribute(k, flat.getAttribute(k)); this.fill = stock(g, SHAPES.length, ["at", "tint"]);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { map: { value: map }, k: { value: 1 } },
      vertexShader: "attribute vec4 at; attribute vec4 tint; varying vec2 u; varying vec3 c; varying float d; void main() { u = (vec2(mod(tint.a, 4.), 2. - floor(tint.a / 4.)) + uv) / vec2(4., 3.); c = tint.rgb; vec4 m = modelViewMatrix * vec4(at.xyz + position * at.w, 1.); d = length(m.xyz); gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform sampler2D map; uniform float k; varying vec2 u; varying vec3 c; varying float d; void main() { gl_FragColor = vec4(c * texture2D(map, u).a * .5 * k * smoothstep(22., 48., d), 1.); }" }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -1;
  }
  set(all: { x: number; z: number; color: string }[]): void {
    const key = JSON.stringify(all); if (key === this.key) return; this.key = key; const c = new THREE.Color();
    this.fill([all.flatMap((o) => { const d = Math.hypot(o.x, o.z) || 1; return [o.x * (1 + 5.4 / d), -2.5, o.z * (1 + 5.4 / d), 4.2]; }), all.flatMap((o) => [...c.set(o.color).toArray(), nr(o.color)])]); this.mesh.visible = all.length > 0;
  }
  update(show: number): void { (this.mesh.material as THREE.ShaderMaterial).uniforms.k.value = show; }
}
