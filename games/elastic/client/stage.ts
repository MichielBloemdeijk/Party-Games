import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { Floor, crackTexture, tileBlock } from "../../../core/client/floor.ts";
import { clock, noiseUniform, patch, WORLD, WORLD_AT } from "../../../core/client/shade.ts";
import { Studio } from "../../../core/client/studio.ts";
import { HEX_FLOOR, TILE } from "../../../core/shared/floor.ts";
import { HEX_SIZE } from "../../../core/shared/hex.ts";
import type { LevelDef } from "../spec.ts";

/** Paint on the rubber sports floor. Project onto the tops so the lines break up with the tiles. */
function court(): THREE.Material {
  const tile = solid({ vertexColors: true, roughness: 0.62, metalness: 0.08 });
  if (software) return tile;
  const c = document.createElement("canvas");
  c.width = c.height = 1536;
  const g = c.getContext("2d")!;
  g.translate(768, 768);
  g.scale(30, 30);
  function circle(x: number, radius: number, width: number, color: string): void {
    g.beginPath(); g.arc(x, 0, radius, 0, 2 * Math.PI);
    g.strokeStyle = color; g.lineWidth = width; g.stroke();
  }
  const chalk = "#e6ffff78";
  for (const r of [4, 10.5, 16, 22]) {
    circle(0, r, 0.12, chalk);
    g.setLineDash([0.38, 0.42]);
    circle(0, r - 0.33, 0.15, "#d5ffff50");
    g.setLineDash([]);
  }
  g.save();
  g.rotate(-0.3);
  for (const x of [-0.95, 0.95]) circle(x, 1.4, 0.56, x < 0 ? "#fcfaff99" : "#ffd063bc");
  g.restore();
  for (let i = 0; i < 12; i++) {
    g.rotate(Math.PI / 6);
    g.fillStyle = "#1824683d";
    g.beginPath(); g.moveTo(4.1, -0.5); g.lineTo(26, -3); g.lineTo(26, 3); g.lineTo(4.1, 0.5); g.fill();
    g.strokeStyle = chalk; g.lineWidth = 0.19;
    for (const x of [8.9, 9.5, 14.5, 15.1]) { g.beginPath(); g.moveTo(x, -0.55); g.lineTo(x - 0.32, 0); g.lineTo(x, 0.55); g.stroke(); }
  }
  const ink = new THREE.CanvasTexture(c);
  ink.colorSpace = THREE.SRGBColorSpace;
  return patch(tile, {
    key: "court", uniforms: { ink: { value: ink }, grain: noiseUniform },
    head: WORLD + "uniform sampler2D ink, grain; varying float height;",
    vertex: WORLD_AT + "height = position.y;",
    color: `
      vec4 paint = texture2D(ink, vAt.xz / 51.2 + .5);
      vec2 n = texture2D(grain, vAt.xz * .38).rg;
      diffuseColor.rgb *= .83 + .23 * n.x + .12 * n.y;
      if (vUp.y > .97) diffuseColor.rgb = mix(diffuseColor.rgb, paint.rgb, paint.a * .67);
      else if (height < .43) diffuseColor.rgb *= vec3(.16, .21, .45);
    `,
    end: "if (height < .16 && height > .04) outgoingLight += vec3(.08, .68, 1.3);",
  });
}

/** A level has holes and the edge moves. A short gold cap marks each exposed side, including around new holes. */
class Boundary {
  private caps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.99, 0.045, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffca4c").multiplyScalar(1.55) }), HEX_FLOOR.tiles.length * 6);
  private last = new Uint8Array(HEX_FLOOR.tiles.length).fill(255);
  private m = new THREE.Matrix4();

  constructor(scene: THREE.Scene) { this.caps.frustumCulled = false; scene.add(this.caps); }

  update(tiles: ArrayLike<number>): void {
    if (!this.last.some((v, i) => tiles[i] !== v)) return;
    this.last.set(tiles);
    const { caps } = this;
    caps.count = 0;
    HEX_FLOOR.tiles.forEach(({ x, y }, i) => {
      if (tiles[i] >= TILE.FALLING) return;
      for (let j = 0; j < 6; j++) {
        const a = j * Math.PI / 3, dx = Math.cos(a), dz = Math.sin(a), next = HEX_FLOOR.at(x + 2 * dx, y + 2 * dz);
        if (next < 0 || tiles[next] === TILE.GONE) caps.setMatrixAt(caps.count++, this.m.makeRotationY(Math.PI / 2 - a).setPosition(x + dx * 0.86, 0.01, y + dz * 0.86));
      }
    });
    if (caps.count) {
      caps.instanceMatrix.clearUpdateRanges();
      caps.instanceMatrix.addUpdateRange(0, caps.count * 16);
      caps.instanceMatrix.needsUpdate = true;
    }
  }
}

/** Spectators on the two tiers of a floating grandstand. They bob in a wave around the track. */
function stands() {
  const root = new THREE.Group();
  function ring(r: number, y: number, size: number, color: string, light = 0): void {
    const m = light ? new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(light) }) : solid({ color, roughness: 0.36, metalness: 0.35 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, size, 8, 128), m);
    rim.rotation.x = Math.PI / 2; rim.position.y = y;
    root.add(rim);
  }
  ring(19, -6.4, 0.52, "#383662");
  ring(18.64, -6.07, 0.1, "#62eeff", 1.7);
  ring(19.24, -5.95, 0.06, "#ff98cf", 1.6);
  ring(23, -5.1, 0.55, "#393960");
  ring(23, -4.58, 0.14, "#ffaf72", 1.7);
  ring(13.5, -12, 0.16, "#4eb8d9", 0.55);
  ring(14, -12, 0.44, "#282947");
  const count = software ? 72 : 120, total = count * 2, bounce = 0.44;
  const batch = (geo: THREE.BufferGeometry, n: number, move = true) => {
    const mat = new THREE.MeshLambertMaterial();
    if (move) patch(mat, {
      key: "fans", uniforms: { time: clock }, head: "uniform float time;",
      move: `vec2 at = instanceMatrix[3].xz; transformed.y += ${bounce} * pow(max(0., cos(atan(at.x, at.y) * 8. + time * 3.)), 3.);`,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    root.add(mesh); return mesh;
  };
  const heads = batch(new THREE.SphereGeometry(0.46, 9, 7), total), visors = batch(new THREE.SphereGeometry(0.34, 8, 5).scale(1, 0.65, 0.65), total);
  const eyes = batch(new THREE.SphereGeometry(0.055, 5, 4).scale(1, 1.65, 1), total * 2);
  const seats = batch(new THREE.BoxGeometry(1, 1, 1), total, false);
  const scarves = batch(new THREE.CylinderGeometry(0.33, 0.41, 0.28, 8), total);
  const color = new THREE.Color(), m = new THREE.Matrix4(), colors = ["#ae679a", "#5889d8", "#fcc867", "#8482d2", "#66cfc9", "#ed7764"];
  for (let i = 0; i < total; i++) {
    const tier = i < count ? 0 : 1, a = (i + tier * 0.5) * 2 * Math.PI / count, r = 20.25 + 1.38 * tier, h = -6.25 + 0.8 * tier;
    const at = (d: number, y: number, shift = 0) => m.makeRotationY(a).setPosition(Math.sin(a) * d + Math.cos(a) * shift, y, Math.cos(a) * d - Math.sin(a) * shift);
    heads.setMatrixAt(i, at(r, h + 0.64));
    heads.setColorAt(i, color.set(colors[(i * 13 + Math.floor(i * 5.34)) % colors.length]));
    visors.setMatrixAt(i, at(r - 0.29, h + 0.78));
    visors.setColorAt(i, color.set("#161735"));
    for (let j = 0; j < 2; j++) eyes.setMatrixAt(i * 2 + j, at(r - 0.49, h + 0.82, j ? -0.115 : 0.115));
    scarves.setMatrixAt(i, at(r, h + 0.19));
    scarves.setColorAt(i, color.set(i % 3 ? "#344073" : "#ffd66c"));
    seats.setMatrixAt(i, at(r, h - 0.73).scale(new THREE.Vector3(2 * Math.PI * r / count, 1.42, 1.55)));
    seats.setColorAt(i, color.set(i % 5 === 0 ? "#565587" : "#262558"));
  }

  // Bound four neighbours together, including the full height of their wave.
  const sections = Array.from({ length: total / 4 }, () => new THREE.Box3());
  const box = new THREE.Box3(), frustum = new THREE.Frustum();
  const batches = [heads, visors, eyes, seats, scarves].map((mesh) => {
    const size = mesh.count / sections.length;
    mesh.frustumCulled = false;
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      sections[Math.floor(i / size)].union(box.copy(mesh.geometry.boundingBox!).applyMatrix4(m));
    }
    const parts = [mesh.instanceMatrix, mesh.instanceColor].flatMap((attr) => {
      if (!attr) return [];
      const stride = size * attr.itemSize;
      attr.setUsage(THREE.DynamicDrawUsage);
      const blocks = sections.map((_, i) => attr.array.slice(i * stride, (i + 1) * stride));
      return [{ attr, stride, blocks }];
    });
    return { mesh, size, parts };
  });
  for (const section of sections) section.max.y += bounce;
  const packed = sections.map((_, i) => i);

  // Keep the five draws. Only repack when a section enters or leaves the view.
  function cull(camera: THREE.Camera): void {
    root.updateMatrix();
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(root.matrix));
    let n = 0, first = sections.length, end = 0;
    for (let i = 0; i < sections.length; i++) if (frustum.intersectsBox(sections[i])) {
      if (packed[n] !== i) {
        packed[n] = i;
        first = Math.min(first, n);
        end = n + 1;
      }
      n++;
    }
    for (const { mesh, size, parts } of batches) {
      mesh.count = n * size;
      mesh.visible = n > 0;
      if (first < end) for (const { attr, stride, blocks } of parts) {
        for (let i = first; i < end; i++) attr.array.set(blocks[packed[i]], i * stride);
        attr.clearUpdateRanges();
        attr.addUpdateRange(first * stride, (end - first) * stride);
        attr.needsUpdate = true;
      }
    }
  }
  return { root, cull };
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
  readonly floor = new Floor(this.scene, { tile: tileBlock(6, HEX_SIZE), material: court(), crack: crackTexture(), contrast: 0.022, grid: 0 }, HEX_FLOOR);
  readonly blob = new THREE.MeshBasicMaterial({ color: "#161136", transparent: true, depthWrite: false });
  private boundary = new Boundary(this.scene);
  private crowd = stands();
  readonly renderer: THREE.WebGLRenderer;
  private studio: Studio;
  private mobile = false;
  private projected = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "space", { below: "stars" });
    this.scene.add(this.crowd.root);
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  level(l: LevelDef): void {
    const sky = new THREE.Color(l.skyColor), floor = new THREE.Color(l.floorColor);
    this.studio.set("space", { below: "stars", look: { low: l.skyColor, mid: "#" + sky.lerp(new THREE.Color("#614bb4"), 0.65).getHexString(), stars: 1.2, from: [-0.65, 1, 0.32] }, grade: { tilt: 0.32 } });
    this.floor.setColor("#" + floor.offsetHSL(0, 0.03, -0.085).getHexString());
    this.crowd.root.scale.setScalar(Math.max(0.65, l.rings / 8));
  }

  aim(x: number, y: number, height: number, back: number, lift: number, turn = 0): void {
    this.camera.position.set(x + Math.sin(turn) * back, height, y + Math.cos(turn) * back);
    this.camera.lookAt(x, lift, y);
    this.camera.updateMatrixWorld();
    this.studio.look(x, 0, y, Math.max(12, height * 0.83));
  }
  toScreen(x: number, h: number, y: number): { x: number; y: number } {
    const v = this.projected.set(x, h, y).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  setMobile(on: boolean): void { this.mobile = on; this.resize(); }
  private resize(): void {
    this.studio.resize(innerWidth, innerHeight, this.mobile);
    this.camera.aspect = innerWidth / Math.max(1, innerHeight);
    this.camera.updateProjectionMatrix();
  }
  pace(ms: number): void { this.studio.pace(ms); }

  render(dt: number, tiles: ArrayLike<number>): void {
    this.blob.opacity = this.studio.shadows ? 0.24 : 0.48;
    this.boundary.update(tiles);
    this.floor.cull(this.camera);
    this.crowd.cull(this.camera);
    this.studio.render(dt);
  }
}
