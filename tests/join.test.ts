import type { Room } from "@colyseus/sdk";
import { expect, test, vi } from "vitest";
import { joinInTime, roundGone } from "../core/client/join.ts";

test("borrowed rounds survive expired reservations and rooms that are temporarily full", () => {
  expect(roundGone(new Error('room "match" not found'))).toBe(true);
  expect(roundGone("room not found")).toBe(true);
  for (const reason of ['room "match" is locked', "seat reservation expired.", "Server not found", "joining took too long"])
    expect(roundGone(new Error(reason))).toBe(false);
});

test("a slow connection frees its old seat and keeps the new one", async () => {
  vi.useFakeTimers();
  try {
    let finish!: (room: Room) => void;
    const old = joinInTime(new Promise<Room>(resolve => { finish = resolve; }));
    const failed = expect(old).rejects.toThrow("joining took too long");
    await vi.advanceTimersByTimeAsync(15_000);
    await failed;
    const leave = vi.fn(), next = { leave: vi.fn() } as unknown as Room;
    expect(await joinInTime(Promise.resolve(next))).toBe(next);
    finish({ leave } as unknown as Room);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(leave).toHaveBeenCalledOnce();
    expect(next.leave).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  } finally { vi.useRealTimers(); }
});
