import { PerspectiveCamera, WebGLRenderer } from "three";
import { Replay, type Highlight } from "../core/client/replay.ts";

// This test page alternates solid colours so that a single pixel says which frame is showing.
function check(watch: boolean, antialias: boolean) {
  history.replaceState(null, "", watch ? "?watch" : "?play");
  const canvas = document.createElement("canvas");
  canvas.id = "game"; document.body.append(canvas);
  const renderer = new WebGLRenderer({ canvas, antialias }), gl = renderer.getContext(), camera = new PerspectiveCamera();
  renderer.setSize(innerWidth, innerHeight);
  const state = { phase: "playing", timer: 9, players: new Map([["pip", { name: "Pip", x: 0, y: -8 }]]) };
  const replay = new Replay((e: Highlight) => e, watch ? undefined : "pip");
  let time = 0;
  performance.now = () => time;
  const draw = (t: number, colour: number) => {
    time = t; renderer.setClearColor(colour); renderer.clear(); replay.frame(state, camera, renderer);
  };
  const pixel = (x: number) => {
    const p = new Uint8Array(4); gl.readPixels(x, 40, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); return [...p.slice(0, 3)];
  };
  document.body.classList.add("dark");
  for (let t = 0; t < 1000; t += 100) draw(t, 0x0000ff);
  const masked = renderer.info.memory.textures;
  document.body.classList.remove("dark");
  for (let t = 1000; t < 3000; t += 100) draw(t, 0xff0000);
  replay.event({ id: "pip", title: "Liftoff!", rank: 3 });
  for (let t = 3000; t < 3700; t += 100) draw(t, 0x00ff00);
  const live = pixel(innerWidth / 2), corner = pixel(innerWidth - 50);
  if (!watch) {
    state.phase = "results"; draw(3700, 0x00ff00); draw(4800, 0x00ff00);
    document.querySelector<HTMLButtonElement>(".reel-open")?.click(); draw(4900, 0x00ff00);
  }
  const showing = !!document.querySelector(".reel"), middle = pixel(innerWidth / 2);
  document.querySelector<HTMLButtonElement>(".reel button")?.click();
  const skipped = !document.querySelector(".reel");
  // With a late tap, the hit must still arrive before the countdown.
  let late: number[] | null = null;
  if (!watch) {
    state.timer = 1.6; draw(5000, 0x0000ff);
    document.querySelector<HTMLButtonElement>(".reel-open")?.click(); draw(5700, 0x0000ff);
    late = pixel(innerWidth / 2);
  }
  state.phase = "countdown"; draw(6100, 0x00ff00);
  const textures = renderer.info.memory.textures, error = gl.getError();
  renderer.dispose(); canvas.remove();
  return { live, corner, masked, showing, middle, skipped, textures, error, late, cleared: !replay.offered && !document.querySelector(".reel") };
}

Object.assign(window, { checked: [check(false, false), check(true, true)] });
