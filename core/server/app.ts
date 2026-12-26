import { resolve } from "node:path";
import { defineRoom, defineServer } from "@colyseus/core";
import express from "express";
import type { Overview } from "../shared/game.ts";
import { gameIds, rooms } from "./games.ts";
import { live } from "./room.ts";

export default defineServer({
  rooms: Object.fromEntries(Object.entries(rooms).map(([id, room]) => [id, defineRoom(room)])),
  express: (app) => {
    // Who is where, for the page where you pick a game.
    app.get("/games", (_req, res) => {
      res.set({ "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" });
      res.json({ joinUrl: process.env.JOIN_URL ?? "", games: Object.fromEntries([...live].map(([id, info]) => [id, info()])) } satisfies Overview);
    });
    // `npm start` serves the built games from the same port, so there is only one address to share.
    if (!process.argv.includes("--serve")) return;
    for (const id of gameIds) app.get(`/${id}`, (_req, res) => res.sendFile(resolve(`dist/games/${id}/index.html`)));
    app.use(express.static("dist"));
  },
});
