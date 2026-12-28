// Makes public/models/<name>.glb out of art/models/<name>.py. This needs Blender 5, but only for whoever changes a model.
// Run: node scripts/make-models.mjs [war minigames ...]
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";

const blender = process.env.BLENDER ?? ["/Applications/Blender.app/Contents/MacOS/Blender", "C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe"].find(existsSync) ?? "blender";
const all = readdirSync("art/models").filter((f) => f.endsWith(".py") && f !== "kit.py").map((f) => f.slice(0, -3)), wanted = process.argv.slice(2);
for (const name of wanted.length ? wanted : all) {
  const r = spawnSync(blender, ["-b", "--factory-startup", "--python-exit-code", "1", "-P", `art/models/${name}.py`, "--", `public/models/${name}.glb`], { encoding: "utf8" });
  console.log(r.stdout.split("\n").filter((l) => /triangles|\.glb|Error|line \d|^\s+\S+\(/.test(l)).join("\n"), r.status ? r.stderr : "");
  if (r.status) process.exit(r.status);
}
