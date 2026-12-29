import { standIn } from "./standin.ts";

// STAND-IN: only flat land with stones and a few stands, to keep the place in the list. Around the edge of a bath.

export const bath = standIn({ mood: "day", haze: "#e2f8f6", land: "#bfe8e4", stones: ["#ffffff", "#2ec4c6", "#ffd60a"], road: "#7aa8b0", mark: "#2ec4c6", lamp: "#ffffff", walls: "#a8e0dc" });
