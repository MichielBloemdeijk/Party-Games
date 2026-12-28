import * as THREE from "three";
import type { LevelDef, ObstacleDef, WeaponDef } from "../spec.ts";
import { HEX_SIZE } from "../../../core/shared/hex.ts";
import { SQUARE_SIZE } from "../grid.ts";
import { Arena, WALL_HEIGHT } from "./arena.ts";
import { TILE_HEIGHT } from "../../../core/client/floor.ts";
import { Effects } from "../../../core/client/effects.ts";
import { software } from "../../../core/client/device.ts";
import { gunKind, type Act, type Body, type BombLook, type Look, type Pose, type Shot, type WallLook } from "./look.ts";
import { BOMB, BOOM_FRAMES, DIRS, HERO, HERO_FEET, bombSprite, boltSprite, boomSprite, brick, crackSprite, ghostSprite, hero, obstacleSprite, stars, squareTop, tileSide, tileTop } from "./sprites.ts";
import { BOMB_R, BULLET_R } from "../config.ts";
import type { SkinDef } from "../../../core/shared/common.ts";

/** Art pixels per world unit. Everything is drawn at this one size, so all pixels on screen are equally big. */
const PPU = 16;

const textures = new Map<HTMLCanvasElement, THREE.CanvasTexture>();
/** Frees graphics memory. A texture that is still in use is simply uploaded again. */
function freeTextures(): void { for (const t of textures.values()) t.dispose(); textures.clear(); }
function tex(c: HTMLCanvasElement): THREE.CanvasTexture {
  let t = textures.get(c);
  if (!t) {
    if (textures.size > 1500) freeTextures();
    t = new THREE.CanvasTexture(c);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    textures.set(c, t);
  }
  return t;
}
const quads = new Map<number, THREE.PlaneGeometry>();
const quad = (px: number) => { let g = quads.get(px); if (!g) quads.set(px, (g = new THREE.PlaneGeometry(px / PPU, px / PPU))); return g; };

type Sprite = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

class RetroBody implements Body {
  readonly obj = new THREE.Group();
  private sprite: Sprite;
  private shadow: Sprite;
  private walk = 0;
  private time = Math.random();
  private throwT = 0;
  private spawnT = 0;
  private look: RetroLook;
  private color: string;
  private skin: SkinDef;

  constructor(look: RetroLook, color: string, skin: SkinDef) {
    this.look = look; this.color = color; this.skin = skin;
    this.sprite = look.sprite(HERO);
    this.shadow = look.blob(0.52);
    this.obj.add(this.sprite, this.shadow);
  }

  act(a: Act): void {
    if (a === "throw") this.throwT = 0.25;
    if (a === "spawn") this.spawnT = 0.3;
  }

  pose(p: Pose): void {
    const speed = Math.hypot(p.vx, p.vy);
    this.time += p.dt;
    this.throwT = Math.max(0, this.throwT - p.dt);
    this.spawnT = Math.max(0, this.spawnT - p.dt);
    this.walk += p.dt * Math.min(14, 3 + speed * 1.5);
    const turn = (a: number) => ((Math.round((Math.atan2(Math.sin(a) * this.look.squash, Math.cos(a)) / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS;
    const mode = p.fall > 0 ? "fall" : p.dashing ? "dash" : p.cheer ? "cheer" : speed > 0.8 ? "run" : "idle";
    const frame = mode === "run" ? Math.floor(this.walk) & 3 : mode === "cheer" ? Math.floor(this.time * 6) & 1 : mode === "idle" ? (Math.floor(this.time * 1.6) & 1) * 2 : 0;
    this.sprite.material.map = tex(hero(this.color, this.skin, {
      dir: turn(p.dashing ? p.dashDir : p.aim), frame, mode, kick: p.kick > 0.35, flash: p.flash > 0.35 || (this.spawnT > 0 && Math.floor(this.spawnT * 20) % 2 === 1),
      reload: p.reloading, throwing: this.throwT > 0, gun: gunKind(p.weapon), gunColor: p.weapon?.color ?? "#dddddd",
    }));
    this.shadow.visible = p.fall === 0;
    this.shadow.scale.setScalar(p.size);
    if (p.fall > 0) {
      // Classic pit fall: spin in quarter turns and shrink away.
      const k = Math.max(0, 1 - p.fall / 0.75);
      this.look.place(this.sprite, 0, 0, 0, 0);
      this.sprite.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.floor(p.fall * 9) * (Math.PI / 2)));
      this.sprite.scale.setScalar(Math.max(0.01, (Math.ceil(k * 8) / 8) * p.size));
    } else {
      this.sprite.scale.setScalar(p.size);
      this.look.place(this.sprite, 0, HERO_FEET - HERO / 2, 0, 0.6);
    }
  }
  dispose(): void { this.sprite.material.dispose(); }
}

class RetroGhost implements Body {
  readonly obj = new THREE.Group();
  private sprite: Sprite;
  private time = Math.random() * 9;
  private boo = 0;
  private look: RetroLook;
  private color: string;

  constructor(look: RetroLook, color: string, mine: boolean) {
    this.look = look; this.color = color;
    this.sprite = look.sprite(HERO);
    Object.assign(this.sprite.material, { transparent: true, opacity: mine ? 0.8 : 0.55, alphaTest: 0.2 });
    this.obj.add(this.sprite);
  }
  act(a: Act): void { if (a === "shot") this.boo = 0.4; }
  pose(p: Pose): void {
    this.time += p.dt;
    this.boo = Math.max(0, this.boo - p.dt);
    const dir = ((Math.round((Math.atan2(Math.sin(p.aim) * this.look.squash, Math.cos(p.aim)) / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS;
    this.sprite.material.map = tex(ghostSprite(this.color, dir, this.boo > 0 ? 4 : Math.floor(this.time * 5) & 3));
    this.sprite.scale.setScalar(p.size);
    this.look.place(this.sprite, 0, HERO_FEET - HERO / 2 + Math.round(Math.sin(this.time * 2.4) * 2), 0, 0.6);
  }
  dispose(): void { this.sprite.material.dispose(); }
}

/** 16-bit style: pixel sprites, an even pixel grid and a limited, dithered palette. */
export class RetroLook implements Look {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  readonly arena: Arena;
  readonly fx: Effects;
  /** How much the ground is flattened by the camera angle. */
  squash = 0.86;
  /** Sprites always face the camera, so the height that clears their head depends on its angle. */
  get plate(): number { return 2.3 / Math.max(0.2, Math.sqrt(1 - this.squash ** 2)); }
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
  private scale = 0;
  private device = { w: 2, h: 2 };
  private visible = 20;
  private sky: Sprite;
  private skyMap: THREE.CanvasTexture | null = null;
  private brick: THREE.CanvasTexture;
  private blobGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  private blobMat = new THREE.MeshBasicMaterial({ color: "#1b182e", transparent: true, opacity: 0.38, depthWrite: false });
  private booms: { mesh: Sprite; t: number; r: number }[] = [];
  private right = new THREE.Vector3(1, 0, 0);
  private up = new THREE.Vector3(0, 0, -1);
  private toward = new THREE.Vector3(0, 1, 0);
  private v = new THREE.Vector3();
  private screen: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private screenScene = new THREE.Scene();
  private screenCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.renderer = renderer;
    this.scene = scene;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = false;
    this.brick = tex(brick());
    this.brick.wrapS = this.brick.wrapT = THREE.RepeatWrapping;

    // 5 bits per colour with ordered dithering, like the consoles of the time.
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { map: { value: this.target.texture }, size: { value: new THREE.Vector2(2, 2) } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `uniform sampler2D map; uniform vec2 size; varying vec2 vUv;
        float bayer(vec2 p) { vec2 q = mod(p, 2.0); return (q.x * 2.0 + q.y * 3.0 - 4.0 * q.x * q.y) / 4.0 - 0.375; }
        void main() {
          vec3 c = texture2D(map, vUv).rgb;
          c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
          gl_FragColor = vec4(floor(clamp(c, 0.0, 1.0) * 31.0 + 0.5 + bayer(floor(vUv * size)) * 0.7) / 31.0, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    }));
    this.screen.frustumCulled = false;
    this.screenScene.add(this.screen);

    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ depthWrite: false }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    scene.add(this.sky);
    this.fx = new Effects(scene, 2 / PPU);
    const top = Math.round(HEX_SIZE * 2 * PPU), side = tex(tileSide());
    side.wrapS = side.wrapT = THREE.RepeatWrapping;
    const sides = new THREE.MeshBasicMaterial({ map: side }), under = new THREE.MeshBasicMaterial({ color: "#222" });
    /** A square block that uses the same three materials as the hexagons: sides, top and underside. */
    const box = (w: number, h: number) => { const g = new THREE.BoxGeometry(w, h, w); g.groups.forEach((v, i) => { v.materialIndex = i === 2 ? 1 : i === 3 ? 2 : 0; }); return g; };
    this.arena = new Arena(scene, {
      tile: { hex: new THREE.CylinderGeometry(HEX_SIZE * 0.975, HEX_SIZE * 0.975, TILE_HEIGHT, 6), square: box(SQUARE_SIZE, TILE_HEIGHT) },
      material: { hex: [sides, new THREE.MeshBasicMaterial({ map: tex(tileTop(top)) }), under], square: [sides, new THREE.MeshBasicMaterial({ map: tex(squareTop(Math.round(SQUARE_SIZE * PPU))) }), under] },
      wall: box(SQUARE_SIZE, TILE_HEIGHT + WALL_HEIGHT).translate(0, WALL_HEIGHT / 2, 0),
      wallMaterial: [new THREE.MeshBasicMaterial({ map: this.brick, color: "#8d86a8" }), new THREE.MeshBasicMaterial({ color: "#ffffff" }), under],
      crack: tex(crackSprite(29)), contrast: 0.035, grid: 1 / PPU,
    });
  }

  sprite(px: number): Sprite {
    const m = new THREE.Mesh(quad(px) as THREE.BufferGeometry, new THREE.MeshBasicMaterial({ alphaTest: 0.5, transparent: false }));
    m.frustumCulled = false;
    return m;
  }
  blob(r: number): Sprite {
    const m = new THREE.Mesh(this.blobGeo as THREE.BufferGeometry, this.blobMat);
    m.geometry = this.blobGeo;
    m.position.y = 0.025;
    m.scale.setScalar(r);
    const g = new THREE.Group();
    g.add(m);
    return g as unknown as Sprite;
  }
  /**
   * Turns a sprite to the camera and snaps it to the pixel grid. `lift` is in pixels up the screen,
   * `height` in world units, and `front` moves it closer to the camera without changing where it appears.
   */
  place(s: THREE.Object3D, right: number, lift: number, height: number, front: number): void {
    const at = this.v.copy(s.parent!.position);
    at.y += height;
    const snap = (d: number) => Math.round(d * PPU) / PPU - d, r = snap(at.dot(this.right)) + right / PPU, u = snap(at.dot(this.up)) + lift / PPU;
    s.position.set(0, height, 0).addScaledVector(this.right, r).addScaledVector(this.up, u).addScaledVector(this.toward, front);
    s.quaternion.copy(this.camera.quaternion);
  }

  level(l: LevelDef): void {
    this.arena.setColors(l.floorColor, l.wallColor);
    this.skyMap = tex(stars(l.skyColor, l.floorColor));
    this.skyMap.wrapS = this.skyMap.wrapT = THREE.RepeatWrapping;
    this.sky.material.map = this.skyMap;
    this.sky.material.needsUpdate = true;
  }

  body(color: string, skin: SkinDef): Body { return new RetroBody(this, color, skin); }
  ghost(color: string, mine: boolean): Body { return new RetroGhost(this, color, mine); }

  shot(w: WeaponDef | undefined, vx: number, vy: number): Shot {
    const obj = new THREE.Group(), radius = Math.max(1.6, Math.round(BULLET_R * (w?.size ?? 1) * PPU * 0.95)), length = Math.round(Math.min(20, Math.hypot(vx, vy) * 0.2));
    const dir = ((Math.round((Math.atan2(vy * this.squash, vx) / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS;
    const image = boltSprite(w?.color ?? "#ffffff", length, radius, dir), s = this.sprite(image.width);
    s.material.map = tex(image);
    s.onBeforeRender = () => {};
    obj.add(s);
    // Bullets move every frame, so snap right before the matrix is computed.
    const update = obj.updateMatrixWorld.bind(obj);
    obj.updateMatrixWorld = (force) => { this.place(s, 0, 0, 0, 0.6); update(force); };
    return { obj, dispose: () => s.material.dispose() };
  }

  bomb(color: string, w: WeaponDef | undefined): BombLook {
    const obj = new THREE.Group(), s = this.sprite(BOMB), shadow = this.blob(0.3), size = w?.size ?? 1;
    s.material.map = tex(bombSprite(color, false, 0));
    obj.add(s, shadow);
    return {
      obj,
      set: (height, fuse) => {
        const now = performance.now(), hot = Math.sin(now * (fuse < 0.4 ? 0.06 : 0.025)) > 0;
        s.material.map = tex(bombSprite(color, hot, Math.floor(now / 70) & 1));
        s.scale.setScalar(size * (fuse < 0.15 ? 1.5 : 1));
        this.place(s, 0, 2, height - BOMB_R, 0.6);
      },
      dispose: () => s.material.dispose(),
    };
  }

  /** A brick wall in the owner's colour. */
  wall(color: string, length: number): WallLook {
    const obj = new THREE.Group(), geo = new THREE.BoxGeometry(0.42, 1.15, length), uv = geo.attributes.uv;
    // Faces come in the order +x -x +y -y +z -z, four corners each. One brick texture covers one unit.
    const size = [[length, 1.15], [length, 1.15], [0.42, length], [0.42, length], [0.42, 1.15], [0.42, 1.15]];
    for (let i = 0; i < uv.count; i++) { const [a, b] = size[i >> 2]; uv.setXY(i, uv.getX(i) * a, uv.getY(i) * b); }
    const base = new THREE.Color(color), shades = [0.78, 0.6, 1.15, 0.3, 0.85, 0.5], mats = shades.map((k) => new THREE.MeshBasicMaterial({ map: this.brick, color: base.clone().multiplyScalar(k) }));
    const mesh = new THREE.Mesh(geo, mats);
    obj.add(mesh);
    return {
      obj,
      set(grow, health, shake, blink) {
        const h = Math.max(0.05, Math.round(grow * (0.45 + 0.55 * health) * 8) / 8);
        mesh.scale.y = h;
        mesh.position.set(shake > 0.3 ? (Math.random() < 0.5 ? -1 : 1) / PPU : 0, (1.15 * h) / 2, 0);
        mesh.visible = !blink;
        mats.forEach((m, i) => { if (shake > 0.6) m.color.set("#ffffff"); else m.color.copy(base).multiplyScalar(shades[i]); });
      },
      dispose() { geo.dispose(); for (const m of mats) m.dispose(); },
    };
  }

  /** One flat sprite, drawn for exactly this size and camera angle. */
  obstacle(d: ObstacleDef): WallLook {
    const obj = new THREE.Group(), rise = Math.sqrt(1 - this.squash ** 2), squash = this.squash;
    const art = (health: number, white: boolean) => obstacleSprite(d.look, d.color, Math.round(d.size * PPU), Math.round(d.height * PPU * rise), Math.round(squash * 20) / 20, health > 0.99 ? 0 : health > 0.5 ? 1 : 2, white);
    const s = this.sprite(art(1, false).width);
    obj.add(s);
    return {
      obj,
      set: (grow, health, shake) => {
        s.material.map = tex(art(health, shake > 0.7));
        s.scale.setScalar(Math.max(0.05, Math.round(grow * 8) / 8));
        this.place(s, shake > 0.3 ? (Math.random() < 0.5 ? -1 : 1) : 0, 0, 0, 0.6);
      },
      dispose: () => s.material.dispose(),
    };
  }

  boom(x: number, y: number, r: number): void {
    const px = Math.round(r * PPU), image = boomSprite(px, 0), mesh = this.sprite(image.width), holder = new THREE.Group();
    mesh.material.map = tex(image);
    mesh.renderOrder = 5;
    holder.position.set(x, 0, y);
    holder.add(mesh);
    this.scene.add(holder);
    this.booms.push({ mesh, t: 0, r: px });
    this.fx.burst(x, 0.3, y, 16, "#ffb840", { speed: r * 5, up: 8, size: 0.24, life: 0.6 });
    this.fx.burst(x, 0.3, y, 10, "#46385c", { speed: r * 3, up: 10, size: 0.34, life: 0.9 });
  }

  aim(x: number, y: number, height: number, back: number): void {
    const dist = Math.hypot(height, back), cam = this.camera;
    this.squash = height / dist;
    // The same amount of world as the modern camera shows (48 degrees), rounded so that pixels stay whole.
    this.visible = 0.8905 * dist;
    this.fit();
    cam.position.set(0, height, back).multiplyScalar(60 / dist);
    cam.lookAt(0, 0, 0);
    this.right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    this.up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    this.toward.set(0, 0, 1).applyQuaternion(cam.quaternion);
    const at = this.v.set(x, 0, y), r = Math.round(at.dot(this.right) * PPU), u = Math.round(at.dot(this.up) * PPU);
    cam.position.addScaledVector(this.right, r / PPU).addScaledVector(this.up, u / PPU);
    // Moving along `up` leaves the ground, which is fine: an orthographic camera only sees directions.
    cam.updateMatrixWorld();

    this.sky.position.copy(cam.position).addScaledVector(this.toward, -300);
    this.sky.quaternion.copy(cam.quaternion);
    if (this.skyMap) this.skyMap.offset.set(Math.round(r * 0.3) / 128, Math.round(u * 0.3) / 128);
  }

  /** Draws only the art pixels and lets the browser enlarge them, which saves a lot of work on slow devices. */
  private small = false;

  resize(_mobile: boolean, quality: number): void {
    this.small = software || quality >= 2;
    const dpr = Math.min(3, devicePixelRatio);
    this.device = { w: Math.max(2, Math.round(innerWidth * dpr)), h: Math.max(2, Math.round(innerHeight * dpr)) };
    this.renderer.setPixelRatio(1);
    this.renderer.domElement.style.cssText = "";
    if (!this.small) this.renderer.setSize(this.device.w, this.device.h, false);
    this.scale = 0;
    this.fit();
  }

  /** Picks how many screen pixels one art pixel covers. Always a whole number. */
  private fit(): void {
    const exact = this.device.h / (this.visible * PPU);
    // Only switch when clearly closer to another size, so the zoom does not flicker.
    if (this.scale && Math.abs(exact - this.scale) < 0.6) return;
    const scale = Math.max(1, Math.round(exact));
    if (scale === this.scale) return;
    this.scale = scale;
    const w = 2 * Math.ceil(this.device.w / scale / 2), h = 2 * Math.ceil(this.device.h / scale / 2), cam = this.camera;
    this.target.setSize(w, h);
    if (this.small) {
      const k = innerWidth / this.device.w, left = Math.floor((this.device.w - w * scale) / 2) * k, top = Math.floor((this.device.h - h * scale) / 2) * k;
      this.renderer.setSize(w, h, false);
      this.renderer.domElement.style.cssText = `inset:auto;left:${left}px;top:${top}px;width:${w * scale * k}px;height:${h * scale * k}px`;
    }
    this.screen.material.uniforms.size.value.set(w, h);
    cam.right = w / 2 / PPU; cam.left = -cam.right; cam.top = h / 2 / PPU; cam.bottom = -cam.top;
    cam.updateProjectionMatrix();
    this.sky.scale.set(w / PPU, h / PPU, 1);
    const uv = this.sky.geometry.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, (i & 1) * (w / 128), (i < 2 ? 1 : 0) * (h / 128));
    uv.needsUpdate = true;
  }

  render(dt: number): void {
    this.booms = this.booms.filter((b) => {
      b.t += dt / 0.45;
      const holder = b.mesh.parent!;
      if (b.t >= 1) { this.scene.remove(holder); b.mesh.material.dispose(); return false; }
      b.mesh.material.map = tex(boomSprite(b.r, Math.floor(b.t * BOOM_FRAMES)));
      this.place(b.mesh, 0, 4, 0, 3);
      return true;
    });
    const R = this.renderer, w = this.target.width * this.scale, h = this.target.height * this.scale;
    this.arena.cull(this.camera);
    R.setRenderTarget(this.target);
    R.render(this.scene, this.camera);
    R.setRenderTarget(null);
    if (this.small) { R.setViewport(0, 0, this.target.width, this.target.height); R.render(this.screenScene, this.screenCam); return; }
    R.setViewport(Math.floor((this.device.w - w) / 2), Math.floor((this.device.h - h) / 2), w, h);
    R.render(this.screenScene, this.screenCam);
    R.setViewport(0, 0, this.device.w, this.device.h);
  }

  dispose(): void {
    for (const b of this.booms) { this.scene.remove(b.mesh.parent!); b.mesh.material.dispose(); }
    this.arena.dispose();
    this.fx.dispose();
    this.scene.remove(this.sky);
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.blobGeo.dispose();
    this.blobMat.dispose();
    this.screen.geometry.dispose();
    this.screen.material.dispose();
    this.target.dispose();
    this.renderer.domElement.style.cssText = "";
    freeTextures();
  }
}
