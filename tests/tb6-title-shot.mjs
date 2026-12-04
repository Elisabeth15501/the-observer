// tb6-title-shot.mjs — 标题页精简后定点截图 + 布局诊断（零依赖 CDP）
// 用法：node tests/tb6-title-shot.mjs   （需本机 Chrome；输出 tests/screenshots/tb6-0{1,2}-title-*.png）
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PAGE = resolve("prototypes/tuibu-xuan/index.html").replace(/\\/g, "/");
const OUT = resolve("tests/screenshots");
mkdirSync(OUT, { recursive: true });
const PORT = 9358;
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, "--headless=new", "--no-first-run", "--disable-gpu", "--window-size=1280,800", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let targets;
for (let i = 0; i < 40; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); break; }
  catch { await sleep(200); }
}
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error("eval failed: " + expr + " => " + JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
  return r.result?.result?.value; };
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64")); return name + ".png"; };
const diag = async (label) => {
  const info = await ev(`(function(){
    var t=document.getElementById('scr-title');
    var q=function(s){var e=t.querySelector(s);if(!e)return null;var r=e.getBoundingClientRect(),c=getComputedStyle(e);return {text:e.textContent.trim().slice(0,40),x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height),fs:c.fontSize,color:c.color,bg:c.backgroundColor,border:c.border,shadow:c.boxShadow};};
    return JSON.stringify({vw:innerWidth,vh:innerHeight,visibleText:t.innerText,
      rects:{h1:q('h1'),era:q('.era'),start:q('#btn-start'),cont:q('#btn-continue'),narr:q('.narr-toggle')},
      overflow:{sw:t.scrollWidth,cw:t.clientWidth,sh:t.scrollHeight,ch:t.clientHeight},canvas:!!document.getElementById('cv')});
  })()`);
  console.log(label + " DIAG: " + info);
};

await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: "file:///" + PAGE }); await sleep(1100);
await diag("DESKTOP 1280x800");
console.log("shot:", await shot("tb6-01-title-desktop"));

await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await sleep(400); await send("Page.reload"); await sleep(1100);
await diag("MOBILE 390x844");
console.log("shot:", await shot("tb6-02-title-mobile"));

ws.close(); chrome.kill();
