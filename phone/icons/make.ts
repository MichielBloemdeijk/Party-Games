// npx tsx phone/icons/make.ts : draws the icons for the home screen from the pictures of the flight.
import { readFileSync, writeFileSync } from "node:fs";
import { openBrowser } from "../../scripts/browser.ts";
const b = (await openBrowser())!, p = await b.newPage(), data = (f: string) => `data:image/webp;base64,${readFileSync(`core/client/flight/${f}.webp`).toString("base64")}`;
for (const size of [180, 192, 512]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<body style="margin:0;width:100vw;height:100vh;overflow:hidden;background:url(${data("sky")}) center/cover"><img src="${data("home")}" style="position:absolute;width:62%;right:-12%;top:-10%"><img src="${data("ship")}" style="position:absolute;width:82%;left:8%;top:34%;rotate:-28deg">`);
  await p.waitForTimeout(300); writeFileSync(`phone/icons/${size}.png`, await p.screenshot());
}
await b.close();
