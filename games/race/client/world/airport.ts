import { standIn } from "./standin.ts";

// STAND-IN: only flat land with stones and a few stands, to keep the place in the list. An airport at sunrise.

export const airport = standIn({ mood: "dusk", haze: "#ffc9a3", land: "#b9bccb", stones: ["#8f94a8", "#a4a8ba", "#c8cbd8"], road: "#5b6076", mark: "#ff6b35", lamp: "#ffe2b0" });
