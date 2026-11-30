// QA 独立验证脚本（严守真）—— 不复用程序侧断言，直接查 DOM/状态与受控截图
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PAGE = resolve("prototypes/tuibu-xuan/index.html").replace(/\\/g, "/");
const OUT = resolve("tests/screenshots"); mkdirSync(OUT, { recursive: true });
const PORT = 9355;
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, "--headless=new", "--no-first-run", "--disable-gpu", "--window-size=1280,800", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); break; } catch { await sleep(200); } }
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
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) return "__EVALERR__" + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result?.result?.value; };
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64")); };
const nav = async (url) => { await send("Page.navigate", { url }); await sleep(1000); };
const log = (...a) => console.log(...a);

await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");

// --- 1) debug hook 默认是否可用（无 ?debug=1）---
await nav("file:///" + PAGE);
log("[A] __tbDebug without ?debug=1 =>", await ev("typeof window.__tbDebug"));
log("[A] __tb without ?debug=1 =>", await ev("typeof window.__tb"));

// --- 2) 未读线索目标隐藏 / 读后显现（独立复现）---
await ev("localStorage.clear(); location.reload();"); await sleep(900);
await ev("document.getElementById('btn-start').click();"); await sleep(300);
// 走完第1章文本节点但不以借力改状态：直接推进到 play（第一次进入，无线索）
await ev(`(function(){var g=document.getElementById('btn-go');if(g)g.click();})()`); await sleep(250);
log("[B] init state =>", await ev("__tb.state"));
// 观察目标幽灵点：unlocked constraints 数
log("[B] fen-box hidden (no clue yet) =>", await ev("document.getElementById('fen-box').classList.contains('hidden2')"));
// 手动把状态重置到全新故事，逐步读线索
await ev("location.reload();"); await sleep(900);
await ev("document.getElementById('btn-start').click();"); await sleep(200);
// scene c1s1 -> choose option0 (直陈, 无借力)
await ev("document.querySelector('#story-card button[data-opt=\"0\"]').click();"); await sleep(150);
log("[B] after s1 choice, hasClue c1_zouzhe =>", await ev("__tbDebug.hasClue('c1_zouzhe')"));
await ev("document.getElementById('btn-go').click();"); await sleep(250);
log("[B] before reading zouzhe, cons req count =>", await ev("__tb.cons.filter(c=>c.req).length"));
log("[B] goal-list text =>", await ev("JSON.stringify(document.getElementById('goal-list').textContent)"));
log("[B] fen-box hidden2 =>", await ev("document.getElementById('fen-box').classList.contains('hidden2')"));
await shot("qa-tb-goal-hidden");

// --- 3) gaze 文本在受控时间是否可见 ---
await ev("location.reload();"); await sleep(900);
await ev("document.getElementById('btn-start').click();"); await sleep(200);
for (let i = 0; i < 3; i++) {
  const has = await ev("!!document.querySelector('#story-card button[data-opt=\"0\"]')");
  if (has) await ev("document.querySelector('#story-card button[data-opt=\"0\"]').click()");
  else await ev("document.getElementById('btn-story-next').click()");
  await sleep(120);
}
await ev("document.getElementById('btn-go').click();"); await sleep(200);
// 直接触发 gaze 演出（走捷径仅用于截图观测文本可见性，非功能验收）
await ev("__tbDebug.evaluate||0; __tb.rings.forEach(r=>r.mode='idle');");
// 用正常解谜路径：设fen=2，转环
await ev("document.querySelector('#fen-box button[data-fen=\"2\"]').click();__tb.rings[1].theta=90;__tb.rings[0].theta=0;__tb.rings[2].theta=0;__tb.rings.forEach(r=>{r.mode='idle';r.snap=null;});");
await sleep(4200); // 等待 link+fade 结束进入 gaze，再等文本 transition 1.6s
log("[C] state at capture =>", await ev("__tb.state"));
log("[C] gaze-text class =>", await ev("document.getElementById('gaze-text').className"));
log("[C] gaze-text opacity =>", await ev("getComputedStyle(document.getElementById('gaze-text')).opacity"));
log("[C] gaze-text text =>", await ev("document.getElementById('gaze-text').textContent.slice(0,60)"));
await shot("qa-tb-gaze-visible");

// --- 4) 移动端 390x844 文本层/HUD ---
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await ev("location.reload();"); await sleep(900);
await ev("document.getElementById('btn-start').click();"); await sleep(300);
await shot("qa-tb-mobile-dialog");
log("[D] mobile politics display =>", await ev("getComputedStyle(document.getElementById('politics')).display"));
await send("Emulation.clearDeviceMetricsOverride");

log("\nERRORS:", errors.length ? errors : "none");
ws.close(); chrome.kill();
process.exit(0);
