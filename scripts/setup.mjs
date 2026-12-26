// Finishes `npm install` with the newer Node that lives inside this project.
// An older Node on the PC silently skips parts that the build needs.
import { execFileSync } from "node:child_process";
execFileSync(process.execPath, [process.env.npm_execpath, "install", "--no-audit", "--no-fund"], { stdio: "inherit" });
