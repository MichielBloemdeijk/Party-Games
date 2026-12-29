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
  // A controller has one button for both.
  const minus = () => dispatchEvent(new Event("pad-practise", { cancelable: true }));
  if (watch) document.querySelector<HTMLButtonElement>(".reel button")?.click(); else minus();
  const skipped = !document.querySelector(".reel");
  // With a late tap, the hit must still arrive before the countdown.
  let late: number[] | null = null;
  if (!watch) {
    state.timer = 1.6; draw(5000, 0x0000ff);
    minus(); draw(5700, 0x0000ff);
    late = pixel(innerWidth / 2);
  }
  state.phase = "countdown"; draw(6100, 0x00ff00);
  const textures = renderer.info.memory.textures, error = gl.getError();
  const resets: string[] = [];
  if (!watch) for (const reason of ["visibility", "timer"]) {
    const start = time, mark = (title: string, rank: 2 | 3) => replay.event({ id: "pip", title, rank });
    state.phase = "playing"; state.timer = 7;
    for (let t = 0; t <= 3200; t += 50) { draw(start + t, 0xff0000); if (t === 2250) mark("Last round", 3); }
    // Both results and countdown went by without a frame. A long absence can even land later on the clock.
    if (reason === "visibility") document.dispatchEvent(new Event("visibilitychange"));
    state.timer = reason === "timer" ? 1 : 8;
    for (let t = 14000; t <= 16000; t += 100) { draw(start + t, 0x00ff00); if (t === 15000) mark(reason, 2); }
    state.phase = "results"; state.timer = 9; draw(start + 16100, 0); draw(start + 17200, 0);
    document.querySelector<HTMLButtonElement>(".reel-open")?.click();
    resets.push(document.querySelector(".reel-caption b")?.textContent ?? "");
    state.phase = "countdown"; draw(start + 17300, 0);
  }
  renderer.dispose(); canvas.remove();
  return { live, corner, masked, showing, middle, skipped, textures, error, late, resets, cleared: !replay.offered && !document.querySelector(".reel") };
}

Object.assign(window, { checked: [check(false, false), check(true, true)] });
