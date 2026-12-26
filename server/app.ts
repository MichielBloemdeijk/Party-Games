import { defineRoom, defineServer } from "@colyseus/core";
import express from "express";
import { CrumbleRoom, FlareRoom, PaintballRoom } from "./games.ts";
import { live } from "./room.ts";

export default defineServer({
  rooms: { game: defineRoom(CrumbleRoom), paintball: defineRoom(PaintballRoom), flare: defineRoom(FlareRoom) },
  express: (app) => {
    // Who is where, for the page where you pick a game.
    app.get("/games", (_req, res) => {
      res.set({ "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" });
      res.json({ joinUrl: process.env.JOIN_URL ?? "", games: Object.fromEntries([...live].map(([id, info]) => [id, info()])) });
    });
    // `npm start` serves the built games from the same port, so there is only one address to share.
    if (process.argv.includes("--serve")) app.use(express.static("dist", { extensions: ["html"] }));
  },
});
