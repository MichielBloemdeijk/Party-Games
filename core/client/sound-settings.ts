import { el } from "./dom.ts";
import { heard, onLevels, setLevel, slideMusic } from "./levels.ts";
import { menuSounds, wake } from "./menu-sounds.ts";

/** Your own volume, only on this device. The host's volume in the console still counts for everybody. */
export function soundSettings(): HTMLElement {
  function row(name: string, get: () => number, set: (level: number) => void, done?: () => void) {
    const bar = el("input", { type: "range", min: "0", max: "100", step: "5", ariaLabel: `${name} volume` }), says = el("span", { ariaHidden: "true" });
    bar.oninput = () => set(Number(bar.value) / 100);
    bar.onchange = () => done?.();
    const show = () => {
      const percent = Math.round(get() * 100);
      if (Number(bar.value) !== percent) bar.value = String(percent);
      bar.ariaValueText = `${percent}%`; says.textContent = `${percent}%`;
    };
    show(); onLevels(show);
    return el("label", { className: "quality" }, el("b", {}, name), bar, says);
  }
  const effects = row("Effects", () => heard("effects"), (level) => setLevel("effects", level), () => { wake(); menuSounds.ready(); });
  const music = row("Music", () => heard("music"), slideMusic);
  return el("div", { className: "graphics sound", role: "group", ariaLabel: "Sound" },
    el("div", { className: "quality" }, el("b", { className: "fat" }, "Sound")), effects, music,
    el("p", { className: "note2" }, "Only on this device."));
}
