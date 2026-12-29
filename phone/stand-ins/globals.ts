// What the room library expects from Node. Import this before anything else.
import { Buffer } from "buffer/";
import process from "process/browser";
import "./clock.ts";
Object.assign(globalThis, { Buffer, process, global: globalThis });
process.env.NODE_ENV = "production";
// In Node a timer is an object that can be told not to keep the program running.
for (const k of ["ref", "unref"]) Object.defineProperty(Number.prototype, k, { value() { return this; }, configurable: true });
