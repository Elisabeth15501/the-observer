// 零依赖冒烟测试：用 Node 22 内置 WebSocket 直连 Chrome DevTools Protocol
// 用法：node tests/tb-smoke.mjs   （需要本机有 Chrome/Edge）
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PAGE = resolve("prototypes/tuibu-xuan/index.html").replace(/\\/g, "/");
const OUT = resolve("tests/screenshots");
mkdirSync(OUT, { recursive: true });
const PORT = 9333;
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, "--headless=new", "--no-first-run", "--disable-gpu", "--window-size=1280,800", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let targets;
for (let i = 0; i < 30; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); break; } catch { await sleep(200); } }
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(); const errors = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") errors.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("CONSOLE " + m.params.args.map((a) => a.value).join(" "));
  if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push("LOG " + m.params.entry.text); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error("eval failed: " + JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
  return r.result?.result?.value; };
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64")); };
const mouse = async (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
const click = async (x, y) => { await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y); };

await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
await send("Page.navigate", { url: "file:///" + PAGE });
await sleep(1200);
console.log("title state:", await evalJs("window.__tb && __tb.state"));
await shot("01-title");

await evalJs("document.getElementById('btn-start').click()"); await sleep(900);
console.log("after start:", await evalJs("__tb.state")); await shot("02-intro-L1");
await evalJs("document.getElementById('btn-go').click()"); await sleep(900);
console.log("after go:", await evalJs("__tb.state"), "tutorial:", await evalJs("__tb.tutActive")); await shot("03-play-L1");

// 真实拖拽：外环（日环）上一点，向右拖 ~60px
const geo = await evalJs("JSON.stringify({cx:__tb.cx,cy:__tb.cy,R:__tb.R,r:(__tb.rings[0].r0+__tb.rings[0].r1)/2})");
const g = JSON.parse(geo); const px = g.cx, py = g.cy - g.r * g.R;
const before = await evalJs("__tb.rings[0].theta");
await mouse("mousePressed", px, py);
for (let i = 1; i <= 12; i++) { await mouse("mouseMoved", px + i * 6, py); await sleep(16); }
await sleep(120); // 停住再松手 → 不应惯性
await mouse("mouseReleased", px + 72, py);
await sleep(500);
const after = await evalJs("__tb.rings[0].theta"), mode = await evalJs("__tb.rings[0].mode");
console.log("drag: theta", before.toFixed(2), "→", after.toFixed(2), "mode:", mode, "tutorial active:", await evalJs("__tb.tutActive"));
console.log("snap ok:", Math.abs(after / 2 - Math.round(after / 2)) < 1e-6);
await shot("04-play-L1-dragged");

// 偏差反馈：远离目标时 close 应为 0；解出 L1：井(宿环 idx1, 局部 270°)对准针 → 宿 θ=90；日、月 θ=0
console.log("far ring close (日环, 应≈0):", await evalJs("__tb.rings[0].close.toFixed(3)"));
await evalJs("__tb.rings[1].theta=90;__tb.rings[0].theta=0;__tb.rings[2].theta=0;__tb.rings.forEach(r=>{r.mode='idle';r.snap=null;})"); await sleep(1200);
console.log("solved L1 → state:", await evalJs("__tb.state"), "cons:", await evalJs("JSON.stringify(__tb.cons.map(c=>[c.err.toFixed(2),c.st]))"));
await shot("05-link-L1");
await sleep(3200); console.log("gaze state:", await evalJs("__tb.state")); await shot("06-gaze-L1");
await sleep(2000); await evalJs("document.getElementById('btn-next').click()"); await sleep(900);
console.log("next level:", await evalJs("__tb.li"), await evalJs("__tb.state")); await shot("07-intro-L2");
await evalJs("document.getElementById('btn-go').click()"); await sleep(600); await shot("08-play-L2");

// 手机竖屏
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await sleep(700); await shot("09-mobile-play-L2");
await evalJs("document.getElementById('btn-title').click()"); await sleep(700); await shot("10-mobile-title");
await send("Emulation.clearDeviceMetricsOverride");

// L2 可解性：日/月/交点三环归零（宿环锁定，尾宿初始在准针）
await evalJs("__tbDebug.openIntro(1); document.getElementById('btn-go').click();"); await sleep(500);
const l2 = await evalJs(`(function(){ const R=__tb.rings; R[1].theta=0;R[2].theta=0;R[3].theta=0; R.forEach(r=>{r.mode='idle';r.snap=null;}); return {locked:R[0].locked, cons:__tb.cons.length}; })()`);
await sleep(1200); console.log("L2 solve:", JSON.stringify(l2), "state:", await evalJs("__tb.state")); await shot("08b-link-L2");
await sleep(3200); await evalJs("document.getElementById('btn-next').click()"); await sleep(600);

// L3 联动验证（页面内真实数据）：进入第三关，拖日环 150→0、月环 60→180（望），昴宿应正好对准针并触发成功
await send("Emulation.clearDeviceMetricsOverride");
await evalJs("__tbDebug.openIntro(2); document.getElementById('btn-go').click();"); await sleep(500);
await shot("11-play-L3");
const l3 = await evalJs(`(function(){ const R=__tb.rings; const out={locked:R[1].locked};
  const drag=(i,to)=>{ const d=((to-R[i].theta)%360+540)%360-180; R[i].theta+=d; for(const dr of R[i].drive){ R[dr.ring].theta+=d*dr.ratio; } R[i].mode='idle'; };
  drag(0,0); drag(2,180); out.mao=((R[1].theta+R[1].d.markers[17].angle)%360+360)%360; return out; })()`);
await sleep(1200);
console.log("L3 drive:", JSON.stringify(l3), "state:", await evalJs("__tb.state"));
await sleep(3600); console.log("L3 gaze:", await evalJs("__tb.state")); await shot("12-gaze-L3");
await evalJs("document.getElementById('btn-next').click()"); await sleep(800);
console.log("finale:", await evalJs("__tb.state")); await sleep(4600); await shot("13-finale"); // 等终章三帧全部浮现

console.log("\nERRORS:", errors.length ? errors : "none");
ws.close(); chrome.kill();
process.exit(errors.length ? 1 : 0);
