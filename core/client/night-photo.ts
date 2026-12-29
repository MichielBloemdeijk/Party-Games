import * as THREE from "three";
import { SKINS, SKIN_FIELDS, type SkinDef } from "../shared/common.ts";
import type { NightPlayer } from "../shared/night.ts";
import { mixed } from "../shared/outfit.ts";
import { COLORS } from "./character.ts";
import { software } from "./device.ts";
import { el } from "./dom.ts";
import { ModernBody } from "./models.ts";
import { snapshot, still, studio } from "./portraits.ts";

const W = 1440, H = 840;
const plain = Object.fromEntries(Object.entries(SKIN_FIELDS).map(([k, f]) => [k, f.def])) as unknown as SkinDef;
export const outfit = (p: NightPlayer) => ({ color: COLORS[p.color] ?? COLORS[0], skin: mixed(p.skin) ?? { ...plain, ...SKINS[p.skin] } });

/** The back rows stand on steps, so everybody gets a place even when people swapped seats during the evening. */
function lineup(people: NightPlayer[]) {
  const count = people.length, rows = Math.ceil(Math.sqrt(count / 7)), wide = Math.ceil(count / rows);
  const step = Math.min(365, (W - 104) / wide), size = Math.min(.82 * step, (H - 228) / (2.35 + (rows - 1) * 1.92));
  return people.map((p, i) => {
    const row = Math.floor(i / wide), n = Math.min(wide, count - row * wide), col = i % wide - (n - 1) / 2;
    const x = W / 2 + col * step, y = 510 + (row - (rows - 1) / 2) * size * 1.92 + size * .85 - 34 * (col / (wide / 2)) ** 2;
    return { ...outfit(p), x, y, size, row };
  });
}

/** Take a single still in the existing portrait studio. It needs no running render loop of its own. */
export async function groupPhoto(people: NightPlayer[], date: string): Promise<HTMLCanvasElement> {
  const cast = lineup(people), scale = software ? 2 / 3 : 1;
  const blob = await snapshot(W * scale, H * scale, () => {
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(0, W, H, 0, -2000, 2000);
    studio(scene);
    const bodies = cast.map(({ x, y, size, row, color, skin }, i) => {
      const body = new ModernBody(color, skin), aim = Math.PI / 2 + (x / W - .5) * .8;
      const cheer = Math.random() < .75;
      for (let j = 0, frames = 3 + Math.random() * 12; j < frames; j++) body.pose({ ...still, dt: .08, aim, cheer });
      body.obj.scale.setScalar(size);
      body.obj.position.set(x, H - y, row * size);
      body.obj.rotation.x = .08;
      body.obj.rotation.z = Math.sin(i * 7.3) * .065;
      scene.add(body.obj);
      return body;
    });
    return { scene, camera, done: () => bodies.forEach((b) => b.dispose()) };
  });
  if (!blob) throw new Error("No picture");
  const photo = el("canvas", { width: W, height: H, role: "img", ariaLabel: `Group photo of ${people.map((p) => p.name).join(", ")}` });
  const ctx = photo.getContext("2d")!, picture = await createImageBitmap(blob);
  try {
    await document.fonts.ready;
    sky(ctx, date);
    for (const { x, y, size, color } of cast) {
      ctx.fillStyle = "#191044aa";
      ctx.beginPath(); ctx.ellipse(x, y + 6, size * .51, size * .12, 0, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.stroke();
    }
    ctx.drawImage(picture, 0, 0, W, H);
  } finally { picture.close(); }
  return photo;
}

/** A souvenir from the party planet. No names or codes are painted into the file. */
function sky(c: CanvasRenderingContext2D, date: string): void {
  const sky = c.createLinearGradient(0, 0, 0, H);
  for (const [at, color] of [[0, "#181065"], [.38, "#673fd7"], [.64, "#ff80ab"], [.88, "#ffc677"]] as const) sky.addColorStop(at, color);
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  const dot = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  };
  for (let i = 0; i < 145; i++) dot(Math.random() * W, Math.random() * 540, 1 + Math.random() * 2.4, "#fffa");
  // A ringed planet and its moons.
  c.save(); c.translate(1230, 170); c.rotate(-.43);
  c.strokeStyle = "#ffda79"; c.lineWidth = 16;
  c.beginPath(); c.ellipse(0, 0, 169, 30, 0, Math.PI, 2 * Math.PI); c.stroke();
  const globe = c.createLinearGradient(0, -96, 0, 96);
  globe.addColorStop(0, "#83f9f0"); globe.addColorStop(.7, "#408fea"); globe.addColorStop(1, "#4f39b5");
  c.fillStyle = globe; c.beginPath(); c.arc(0, 0, 96, 0, 2 * Math.PI); c.fill();
  c.beginPath(); c.ellipse(0, 0, 169, 30, 0, 0, Math.PI); c.stroke(); c.restore();
  dot(1120, 65, 16, "#ff839f"); dot(1362, 234, 26, "#ffeebe");
  const colors = ["#fc668d", "#8effd7", "#ffcb4b", "#fff4d9", "#6aeaff"];
  for (const [x, y, radius] of [[160, 173, 120], [325, 280, 62], [1046, 290, 84]]) {
    c.save(); c.translate(x, y); c.lineCap = "round";
    for (let i = 0; i < 21; i++) {
      c.rotate(2 * Math.PI / 21);
      const r = radius * (.66 + Math.random() * .34);
      c.strokeStyle = colors[i % 5]; c.lineWidth = 8; c.beginPath(); c.moveTo(r * .54, 0); c.lineTo(r, 0); c.stroke();
      dot(r * 1.18, 0, 4, colors[i % 5]);
    }
    c.restore();
  }
  const ground = c.createLinearGradient(0, 375, 0, H);
  ground.addColorStop(0, "#6981fa"); ground.addColorStop(1, "#2c1a8c");
  c.beginPath(); c.ellipse(W / 2, H + 78, 945, 490, 0, 0, 2 * Math.PI);
  c.fillStyle = ground; c.fill(); c.strokeStyle = "#a7eaff"; c.lineWidth = 9; c.stroke();
  for (let i = 0; i < 92; i++) {
    c.save(); c.translate(Math.random() * W, Math.random() * H); c.rotate(Math.random() * 6);
    c.fillStyle = colors[i % 5]; c.fillRect(-6, -12, 12, 24); c.restore();
  }
  c.textAlign = "center"; c.lineJoin = "round"; c.strokeStyle = "#1b1240"; c.lineWidth = 20;
  c.font = "108px Party, sans-serif"; c.strokeText("GAME NIGHT", W / 2, 135);
  c.fillStyle = "#ffc93d"; c.fillText("GAME NIGHT", W / 2, 128);
  c.font = "40px Party, sans-serif"; c.lineWidth = 12; c.strokeText(date, W / 2, 192);
  c.fillStyle = "#fff3d8"; c.fillText(date, W / 2, 192);
}
