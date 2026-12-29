import * as THREE from "three";
import { initAudio, unlockAudio, volume } from "../../../core/client/audio.ts";
import { tellAround } from "../../../core/client/awake.ts";
import { askLoot } from "../../../core/client/loot.ts";
import { steer } from "../../../core/client/steer.ts";
import { OPENED, PRIZES } from "../../../core/shared/loot.ts";
import { SHIP } from "../../../core/shared/ship.ts";
import { store } from "../library.ts";
import { weave } from "./craft.ts";
import { Pictures } from "./pictures.ts";
import { OpenView } from "./rewards.ts";

// Only the opening of bags and loot boxes, on top of whatever page you are on. It joins no room and draws no ship.
const framed = parent !== window, say = (text: string) => { if (framed) parent.postMessage(text, location.origin); else location.assign(`/${SHIP}`); };
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }), pics = new Pictures(renderer);
renderer.setSize(1, 1, false);
weave(renderer);
const aboard = framed && parent.location.pathname === `/${SHIP}`, show = document.getElementById("show")!;
const view = new OpenView(pics, askLoot, (prizes) => say(prizes ? PRIZES : OPENED), aboard ? "My prizes" : "See them in my ship");
try { initAudio(); volume.value = store.defaultContent().view.main.volume; } catch (e) { console.warn("No sound on this device", e); }
for (const type of ["pointerdown", "keydown", "pointerup"]) addEventListener(type, unlockAudio);
unlockAudio();
if (framed) tellAround();
steer({ root: () => show, first: () => show.querySelector<HTMLElement>(".unseal, .pick, .next"), back: () => say(OPENED) });
void view.start();
(function frame() { requestAnimationFrame(frame); if (!document.hidden) pics.work(); })();
