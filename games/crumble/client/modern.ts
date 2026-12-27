import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { LevelDef, ObstacleDef, WeaponDef } from "../spec.ts";
import { HEX_SIZE } from "../../../core/shared/hex.ts";
import { SQUARE_SIZE, type Grid } from "../grid.ts";
import { Arena, TILE_HEIGHT, WALL_HEIGHT, crackTexture } from "./arena.ts";
import { Effects } from "../../../core/client/effects.ts";
import { fuse } from "../../../core/client/fuse.ts";
import { ModernGhost } from "./ghost.ts";
import { software, solid } from "../../../core/client/device.ts";
import type { Body, BombLook, Look, Shot, WallLook } from "./look.ts";
import { Looks, type Scene } from "../../../core/client/looks/index.ts";
import { PixelBody } from "./pixels.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { ModernObstacles } from "./obstacles.ts";
import { BOMB_R, BULLET_R } from "../config.ts";
import type { SkinDef } from "../../../core/shared/common.ts";

/** The same block with as few triangles as possible: a top, one slanted edge and the sides. Nobody sees the underside. */
function simpleTile(kind: Grid["kind"]): THREE.BufferGeometry {
  const n = kind === "hex" ? 6 : 4, r = (n === 6 ? HEX_SIZE : SQUARE_SIZE * Math.SQRT1_2) * 0.97, off = n === 6 ? 0 : Math.PI / 4, angle = (i: number) => (i * Math.PI * 2) / n + off, top = TILE_HEIGHT / 2, pos: number[] = [], col: number[] = [];
  const at = (i: number, k: number, y: number): [number, number, number] => [Math.sin(angle(i)) * r * k, y, Math.cos(angle(i)) * r * k];
  const tri = (v: number[], ...p: [number, number, number][]) => p.forEach((q, i) => { pos.push(...q); col.push(v[i], v[i], v[i]); });
  for (let i = 0; i < n; i++) {
    const a = at(i, 0.93, top), b = at(i + 1, 0.93, top), c = at(i, 1, top - 0.07), d = at(i + 1, 1, top - 0.07), e = at(i, 1, -top), f = at(i + 1, 1, -top);
    if (i > 0 && i < n - 1) tri([1, 1, 1], at(0, 0.93, top), a, b);
    tri([1.45, 1.45, 1.45], a, c, d); tri([1.45, 1.45, 1.45], a, d, b);
    tri([0.6, 0.16, 0.16], c, e, f); tri([0.6, 0.16, 0.6], c, f, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

/** A block of wall without seams between neighbours. The top is light, and the sides get darker towards the floor. */
function wallGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(SQUARE_SIZE, WALL_HEIGHT + TILE_HEIGHT, SQUARE_SIZE).translate(0, WALL_HEIGHT / 2, 0);
  const p = geo.attributes.position, n = geo.attributes.normal, colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = n.getY(i) > 0.5 ? 1.25 : p.getY(i) > 0 ? 0.8 : 0.12; colors.set([v, v, v], i * 3); }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** A block of floor with soft edges. Vertex colours darken it towards the bottom. */
function tileGeometry(kind: Grid["kind"]): THREE.BufferGeometry {
  const sides = kind === "hex" ? 6 : 4, r = sides === 6 ? HEX_SIZE * 0.93 : SQUARE_SIZE * Math.SQRT1_2 * 0.93, bevel = 0.06, shape = new THREE.Shape();
  for (let i = 0; i < sides; i++) { const a = (i * Math.PI * 2) / sides + (sides === 6 ? Math.PI / 2 : Math.PI / 4); shape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: TILE_HEIGHT - bevel * 2, bevelEnabled: true, bevelSize: bevel * 0.7, bevelThickness: bevel, bevelSegments: 2, curveSegments: 1 });
  geo.rotateX(-Math.PI / 2).translate(0, -TILE_HEIGHT / 2 + bevel, 0);
  const p = geo.attributes.position, n = geo.attributes.normal, colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / TILE_HEIGHT + 0.5, up = n.getY(i), v = up > 0.98 ? 1 : up > 0.15 ? 1.45 : 0.16 + 0.5 * h * h;
    colors.set([v, v, v], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

function radial(stops: [number, string][], size = 256): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!, f = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) f.addColorStop(at, color);
  g.fillStyle = f;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Pixels per frame at each quality step when the processor does the drawing. */
const SOFT_PIXELS = [1280 * 720, 1024 * 576, 800 * 450, 640 * 360];

/** Clean toy-like 3D with soft light, glowing weapons and animated characters. */
export class ModernLook implements Look {
  readonly camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
  readonly arena: Arena;
  readonly fx: Effects;
  readonly looks: Looks;
  /** What the looks want to know about the picture. */
  readonly about: Scene = { focus: new THREE.Vector3() };
  readonly plate = 1.95;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private stage = new THREE.Group();
  private sun = new THREE.DirectionalLight("#fff1dc", 2.5);
  private env: THREE.WebGLRenderTarget | null = null;
  private glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private rocks: THREE.InstancedMesh;
  private rings: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number; r: number }[] = [];
  /** Fills the picture behind everything. Drawn after the solid things, so covered pixels cost nothing. */
  private sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: null as THREE.Texture | null } }, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.99999, 1.0); }",
    fragmentShader: "uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }",
  }));
  private time = 0;
  private height = 20;
  private m = new THREE.Matrix4();
  private geo = {
    ball: new THREE.SphereGeometry(1, 20, 14), band: new THREE.TorusGeometry(1, 0.16, 8, 28), box: new THREE.BoxGeometry(1, 1, 1),
    bolt: new THREE.CapsuleGeometry(0.5, 1, 4, 10).rotateZ(Math.PI / 2), ring: new THREE.RingGeometry(0.9, 1, 56).rotateX(-Math.PI / 2),
  };
  /** Soft spots under the characters, used when real shadows are off. */
  private blobGeo = new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2);
  private blobMat = new THREE.MeshBasicMaterial({ map: radial([[0, "rgba(10,14,34,.6)"], [0.45, "rgba(10,14,34,.4)"], [1, "rgba(10,14,34,0)"]], 64), transparent: true, depthWrite: false, fog: false, visible: false });
  private bolts = new Map<string, [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial]>();

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.looks = new Looks(renderer);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = software ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    if (!software) {
      const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
      this.env = pmrem.fromScene(room, 0.04);
      pmrem.dispose();
      room.dispose();
      scene.environment = this.env.texture;
      scene.environmentIntensity = 0.35;
    }

    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    Object.assign(this.sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 80 });
    this.sun.position.set(-9, 26, 7);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radial([[0, "#ffffff"], [0.35, "#8a8a8a"], [1, "#000000"]]), blending: THREE.AdditiveBlending, transparent: true, opacity: 0.4, depthWrite: false, fog: false }));
    this.glow.scale.setScalar(66);
    this.glow.position.y = -9;
    this.glow.visible = !software;
    this.rocks = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 0.7, 1.2, 6), new THREE.MeshLambertMaterial({ flatShading: true }), software ? 24 : 46);
    this.rocks.renderOrder = 10;
    this.rocks.frustumCulled = false;
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 20;
    this.stage.add(this.sky, new THREE.HemisphereLight("#d5e4ff", "#3d4270", 0.95), this.sun, this.sun.target, this.glow, this.rocks);
    scene.add(this.stage);

    this.fx = new Effects(scene);
    const block = software ? simpleTile : tileGeometry, paint = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.arena = new Arena(scene, { tile: { hex: block("hex"), square: block("square") }, material: { hex: paint, square: paint }, wall: wallGeometry(), wallMaterial: new THREE.MeshLambertMaterial({ vertexColors: true }), crack: crackTexture(), contrast: 0.03, grid: 0 });
    this.warmUp();
  }

  /** Keeps one tiny object per material type alive, so shaders compile at load instead of mid-fight. */
  private warmUp(): void {
    for (const v of [this.shot(undefined, 1, 0), this.bomb("#ffffff", undefined), this.wall("#ffffff", 1)]) {
      v.obj.scale.setScalar(0.001);
      v.obj.position.set(0, -2, 0);
      v.obj.traverse((o) => { o.frustumCulled = false; });
      this.stage.add(v.obj);
    }
  }

  level(l: LevelDef): void {
    const sky = new THREE.Color(l.skyColor), floor = new THREE.Color(l.floorColor);
    this.sky.material.uniforms.map.value?.dispose();
    this.sky.material.uniforms.map.value = radial([[0, `#${sky.clone().lerp(floor, 0.42).getHexString()}`], [0.55, `#${sky.clone().lerp(floor, 0.14).getHexString()}`], [1, `#${sky.getHexString()}`]]);
    // Copied to the screen as it is, so it needs no colour conversion.
    this.sky.material.uniforms.map.value.colorSpace = THREE.NoColorSpace;
    this.sky.material.uniforms.map.value.generateMipmaps = false;
    this.sky.material.uniforms.map.value.minFilter = THREE.LinearFilter;
    this.about.sky = l.skyColor;
    this.about.hide = [this.sky, this.glow];
    this.scene.fog = new THREE.Fog(sky.clone().lerp(floor, 0.12));
    // Light adds a lot of white, so start from a deeper tone to end up at the chosen colour.
    this.arena.setColor(`#${floor.clone().offsetHSL(0, 0.14, -0.1).getHexString()}`, l.wallColor);
    this.glow.material.color.copy(floor);
    (this.rocks.material as THREE.MeshLambertMaterial).color.copy(floor).lerp(sky, 0.55);
  }

  body(color: string, skin: SkinDef): Body {
    const body = new PixelBody(new ModernBody(color, skin), color, skin, () => this.looks.now === "pixel", this.camera), blob = new THREE.Mesh(this.blobGeo, this.blobMat), pose = body.pose.bind(body);
    blob.position.set(0.12, 0.025, -0.08);
    body.obj.add(blob);
    body.pose = (p) => { blob.visible = p.fall === 0; pose(p); };
    return body;
  }

  ghost(color: string, mine: boolean): Body { return new ModernGhost(color, mine); }

  shot(w: WeaponDef | undefined, vx: number, vy: number): Shot {
    const color = w?.color ?? "#ffffff", obj = new THREE.Group(), size = BULLET_R * (w?.size ?? 1), length = Math.max(size * 1.4, Math.min(1.5, Math.hypot(vx, vy) * 0.024));
    let mats = this.bolts.get(color);
    if (!mats) {
      mats = [new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.35), toneMapped: false }), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })];
      this.bolts.set(color, mats);
    }
    const core = new THREE.Mesh(this.geo.bolt, mats[0]), halo = new THREE.Mesh(this.geo.bolt, mats[1]);
    core.scale.set(length * 0.8, size * 1.25, size * 1.25);
    halo.scale.set(length * 1.3, size * 2.5, size * 2.5);
    halo.position.x = -length * 0.35;
    obj.add(core, halo);
    obj.rotation.y = -Math.atan2(vy, vx);
    return { obj, dispose() {} };
  }

  bomb(color: string, w: WeaponDef | undefined): BombLook {
    const obj = new THREE.Group(), body = new THREE.Group(), r = BOMB_R * 1.35 * (w?.size ?? 1);
    const shell = solid({ color: "#272d40", roughness: 0.25, metalness: 0.7 }), light = solid({ color, emissive: color, emissiveIntensity: 1.2 });
    const ball = new THREE.Mesh(this.geo.ball, shell), band = new THREE.Mesh(this.geo.band, light), cap = new THREE.Mesh(this.geo.ball, light);
    ball.castShadow = true;
    cap.position.y = 0.92;
    cap.scale.setScalar(0.32);
    body.add(ball, band, cap);
    const free = fuse(body, (m) => m === shell);
    obj.add(body);
    const spin = Math.random() * 6;
    return {
      obj,
      set(height, fuse) {
        const hot = Math.sin(performance.now() * (fuse < 0.4 ? 0.06 : 0.025)) > 0;
        body.position.y = height + r * 0.3;
        body.rotation.set(spin + fuse * 6, 0, fuse * 4);
        body.scale.setScalar(r * (fuse < 0.15 ? 1.4 : 1));
        shell.emissive.set(hot ? "#ff2a1a" : "#000000");
      },
      dispose() { free(); shell.dispose(); light.dispose(); },
    };
  }

  /** An energy shield between two posts. */
  wall(color: string, length: number): WallLook {
    const obj = new THREE.Group(), box = this.geo.box;
    const panel = solid({ color, emissive: color, emissiveIntensity: 0.35, transparent: true, opacity: 0.6, roughness: 0.15 });
    const edge = solid({ color: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.4), emissive: color, emissiveIntensity: 1 }), post = solid({ color: "#2b3249", roughness: 0.35, metalness: 0.6 });
    const put = (m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const mesh = new THREE.Mesh(box, m);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = mesh.receiveShadow = true;
      obj.add(mesh);
    };
    put(panel, 0, 0.55, 0, 0.2, 0.96, length - 0.3);
    put(edge, 0, 1.06, 0, 0.26, 0.09, length - 0.3);
    put(post, 0, 0.08, 0, 0.4, 0.16, length);
    for (const s of [-1, 1]) { put(post, 0, 0.6, s * (length / 2 - 0.14), 0.36, 1.2, 0.28); put(edge, 0, 1.23, s * (length / 2 - 0.14), 0.24, 0.07, 0.18); }
    const free = fuse(obj, (m) => m !== edge), base = obj.position;
    let x0: number | null = null, z0 = 0;
    return {
      obj,
      set(grow, health, shake, blink) {
        if (x0 === null) { x0 = base.x; z0 = base.z; }
        obj.scale.y = Math.max(0.01, grow * (0.6 + 0.4 * health));
        base.x = x0 + (Math.random() - 0.5) * 0.14 * shake;
        base.z = z0 + (Math.random() - 0.5) * 0.14 * shake;
        panel.opacity = blink ? 0.2 : 0.3 + 0.35 * health;
        panel.emissiveIntensity = 0.35 + shake * 1.4;
      },
      dispose() { free(); panel.dispose(); edge.dispose(); post.dispose(); },
    };
  }

  private obstacles = new ModernObstacles();
  obstacle(d: ObstacleDef): WallLook { return this.obstacles.make(d); }

  boom(x: number, y: number, r: number): void {
    this.fx.flash(x, y, r * 0.95, "#ff9a3d", 0.32);
    this.fx.flash(x, y, r * 0.55, "#fff6d8", 0.2);
    this.fx.burst(x, 0.3, y, 30, "#ffb04a", { speed: r * 5, up: 8, size: 0.26, life: 0.6 });
    this.fx.burst(x, 0.3, y, 16, "#596180", { speed: r * 3, up: 10, size: 0.4, life: 1 });
    const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(this.geo.ring, new THREE.MeshBasicMaterial({ color: "#ffe2b0", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    mesh.position.set(x, 0.12, y);
    this.scene.add(mesh);
    this.rings.push({ mesh, t: 0, r });
  }

  aim(x: number, y: number, height: number, back: number): void {
    this.height = height;
    this.about.focus!.set(x, 0, y);
    this.camera.position.set(x, height, y + back);
    this.camera.lookAt(x, 0, y);
    this.camera.updateMatrixWorld();
    this.glow.position.x = x * 0.5;
    this.glow.position.z = y * 0.5;
  }

  resize(mobile: boolean, quality: number): void {
    let ratio = Math.min(mobile ? 1.5 : 2, devicePixelRatio) * [1, 0.8, 0.8, 0.6][quality];
    // Without graphics acceleration every pixel counts, so draw a fixed number and stretch the picture.
    if (software) ratio = Math.min(ratio, Math.sqrt(SOFT_PIXELS[quality] / (innerWidth * Math.max(1, innerHeight))));
    this.renderer.setPixelRatio(ratio);
    this.sun.castShadow = !software && quality < 2;
    this.blobMat.visible = !this.sun.castShadow;
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / Math.max(1, innerHeight);
    this.camera.updateProjectionMatrix();
    const size = mobile ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.setScalar(size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  render(dt: number): void {
    this.time += dt;
    for (let i = 0; i < this.rocks.count; i++) {
      const a = i * 2.4 + this.time * 0.012 * (1 + (i % 3)), r = 17 + ((i * 7.7) % 17), s = 0.4 + ((i * 3.1) % 1.3);
      this.m.makeRotationFromEuler(new THREE.Euler(Math.sin(this.time * 0.2 + i) * 0.3, i + this.time * 0.05, 0)).scale(new THREE.Vector3(s, s, s)).setPosition(Math.cos(a) * r, -6 - ((i * 5.3) % 9) + Math.sin(this.time * 0.5 + i) * 0.5, Math.sin(a) * r);
      this.rocks.setMatrixAt(i, this.m);
    }
    this.rocks.instanceMatrix.needsUpdate = true;
    this.rings = this.rings.filter((v) => {
      v.t += dt / 0.38;
      if (v.t >= 1) { this.scene.remove(v.mesh); v.mesh.material.dispose(); return false; }
      v.mesh.scale.setScalar(v.r * (0.3 + 0.95 * Math.sqrt(v.t)));
      v.mesh.material.opacity = 0.9 * (1 - v.t);
      return true;
    });
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) { fog.near = this.height + 14; fog.far = this.height + 45; }
    this.arena.cull(this.camera);
    this.looks.use("crumble");
    if (!this.looks.render(this.scene, this.camera, this.about)) this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.obstacles.dispose();
    for (const v of this.rings) { this.scene.remove(v.mesh); v.mesh.material.dispose(); }
    this.arena.dispose();
    this.fx.dispose();
    this.scene.remove(this.stage);
    this.stage.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) { m.map?.dispose(); m.dispose(); } });
    this.glow.geometry.dispose();
    this.rocks.geometry.dispose();
    this.rocks.dispose();
    this.sun.shadow.map?.dispose();
    this.sun.dispose();
    for (const g of Object.values(this.geo)) g.dispose();
    for (const m of this.bolts.values()) for (const x of m) x.dispose();
    this.sky.material.uniforms.map.value?.dispose();
    this.sky.geometry.dispose();
    this.scene.fog = this.scene.environment = null;
    this.env?.dispose();
    this.blobGeo.dispose();
    this.blobMat.map!.dispose();
    this.blobMat.dispose();
  }
}
