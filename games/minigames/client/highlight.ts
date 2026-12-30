import type { Highlight } from "../../../core/client/replay.ts";
import type { Fx } from "../schema.ts";

export function highlight(f: Fx): Highlight | undefined {
  if (f.k === "out") {
    const title = { up: "Lift off!", down: "Going down!", poof: "Gone in a puff!", away: "Sent flying!" }[f.how];
    return { id: f.id, by: f.by, at: f, title, rank: f.left ? 1 : f.by ? 2 : 3 };
  }
  if (f.k === "greet" && f.kind === "trick") return { id: f.other, by: f.id, at: f, title: "Too slow!", rank: 2 };
  if (f.k === "do" && f.id) {
    if (f.what === "swap" && f.n === 2) return { id: f.id, at: f, title: "Last second swap!", rank: 3 };
    if (f.what === "top") return { id: f.id, at: "all", title: "Picture perfect!", rank: 1 };
    if (f.what === "buck") return { id: f.id, at: f, title: "Out of the lift!", rank: 2 };
    if (f.what === "fall" || f.what === "drop") return { id: f.id, at: f, title: "Watch your step!", rank: 2 };
    if (f.what === "crash") return { id: f.id, at: f, title: "What a smash!", rank: 2 };
    if (f.what === "serve") return { id: f.id, at: f, title: `Table ${f.n} served!`, rank: f.n >= 5 ? 2 : 1 };
    if (f.what === "spill") return { id: f.id, at: f, title: "Mind the beer!", rank: 1 };
    if (f.what === "snatch") return { id: f.id, at: f, title: "Snack attack!", rank: 3 };
    if (f.what === "bonk" || f.what === "trip" || f.what === "slip") return { id: f.id, at: f, title: f.what === "bonk" ? "Direct hit!" : "Whoops!", rank: 1 };
  }
}
