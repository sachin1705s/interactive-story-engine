// Saves the placeholder picture of every page of The Three Apples (the stick sketch, or an older painting where one exists),
// named by its picture number, into exports/three-apples/layouts. These go to the image model as the layout of each page.
// Needs the dev server on :3210.  node scripts/capture-layouts.mjs <a scratch folder>
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
const S = process.argv[2], out = "exports/three-apples/layouts", port = 9844;
const story = JSON.parse(readFileSync("published/stories/three-apples.json", "utf8"));
const scenes = (story.inquiry ?? story).scenes;
const ch = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", `--user-data-dir=${S}/lay`, `--remote-debugging-port=${port}`, "--window-size=1360,765", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);
const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let n = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) wait.get(d.id)(d.result); };
const send = (method, params = {}) => new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true })).result.value;
await send("Emulation.setDeviceMetricsOverride", { width: 1360, height: 765, deviceScaleFactor: 1, mobile: false });
const label = () => ev(`(document.querySelector('.ms-head')?.textContent.match(/Scene (\\d+) · Picture (\\d+)/)||[]).slice(1).join(',')`);
const got = new Set();
for (const [id, sc] of Object.entries(scenes)) {
  for (const has of ["", "hasty"]) {
    await send("Page.navigate", { url: `http://localhost:3210/story/three-apples?at=${id}${has ? "&has=" + has : ""}` });
    await sleep(3500);
    await ev(`(()=>{const s=document.createElement('style');s.textContent='.ms-head,.ms-text,.ms-pointer,.ms-headpiece,.ms-zone,.ms-choices,.ms-pin,.ms-pins{visibility:hidden!important}.ms-folio::before,.ms-folio::after{display:none!important}';document.head.append(s)})()`);
    const first = (await label()).split(",")[0];
    for (let i = 0; i < (sc.frames?.length ?? 1); i++) {
      await sleep(1300);
      const [scene, pic] = (await label()).split(",");
      if (scene !== first || !pic) break;
      if (!got.has(pic)) { got.add(pic); writeFileSync(`${out}/${pic}.png`, Buffer.from((await send("Page.captureScreenshot", {})).data, "base64")); }
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: 680, y: 330, button: "left", clickCount: 1 });
    }
  }
}
console.log(got.size, "layouts", [...got].sort((a, b) => a - b).join(" "));
ws.close(); ch.kill();
