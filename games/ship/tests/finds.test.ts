import { expect, it } from "vitest";
import { aboard, finds } from "../client/finds.ts";
import { Piece, Room, Ship, ShipState } from "../schema.ts";

it("keeps the pick ahead of later finds and older shared parts, leaving out paint and other finders", () => {
  const state = new ShipState(), ship = new Ship();
  state.ships.set("ann", ship);
  ship.gold.push("bathtub");
  state.found.set("piano", "ann");
  state.shared.push("piano");
  state.found.set("phonebox", "ann");
  state.found.set("bottle", "bob");
  state.found.set("cuckoo", "ann");
  expect(finds(state, "ann")).toEqual(["phonebox", "cuckoo", "piano"]);
  expect(finds(state, "bob")).toEqual(["bottle"]);
  expect(finds(state, "late")).toEqual([]);
});

it("checks off your own rooms, leaving a borrowed room available to build", () => {
  const ship = new Ship(), room = new Room();
  room.part = "cannon";
  room.owner = "bob";
  ship.rooms.set("1", room);
  expect(aboard(ship, "cannon")).toBe(false);
  room.owner = "";
  expect(aboard(ship, "cannon")).toBe(true);
  ship.rooms.clear();
  expect(aboard(ship, "cannon")).toBe(false);
});

it("checks the actual pilot's seat even when it moved away from its original room", () => {
  const ship = new Ship(), seat = new Piece(), room = new Room();
  room.part = "bathtub";
  ship.rooms.set("1", room);
  seat.what = "fishtank";
  seat.x = 3000;
  ship.pieces.set("2", seat);
  expect(aboard(ship, "fishtank")).toBe(true);
  expect(aboard(ship, "bathtub")).toBe(false);
});
