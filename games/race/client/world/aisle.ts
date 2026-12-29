import { standIn } from "./standin.ts";

// STAND-IN: only flat land with stones and a few stands, to keep the place in the list. A supermarket, and you are ten centimetres tall.

export const aisle = standIn({ mood: "indoor", haze: "#eef2f4", land: "#d8dce0", stones: ["#e8435a", "#ffd23d", "#3d9bff"], road: "#7a8494", mark: "#e8435a", lamp: "#ffffff", walls: "#cfe4dc" });
