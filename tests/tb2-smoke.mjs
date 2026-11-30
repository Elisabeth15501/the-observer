// v2.0 零依赖冒烟测试：Node 22 内置 WebSocket 直连 Chrome DevTools Protocol
// 用法：node tests/tb2-smoke.mjs   （需要本机有 Chrome/Edge）
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PAGE = resolve("prototypes/tuibu-xuan/index.html").replace(/\\/g, "/");
const OUT = resolve("tests/screenshots");
mkdirSync(OUT, { recursive: true });
const PORT = 9344;
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, "--headless=new", "--no-first-run", "--disable-gpu", "--window-size=1280,800", "--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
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
  if (r.result?.exceptionDetails) throw new Error("eval failed: " + expr + " => " + JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
  return r.result?.result?.value; };
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64")); };
const click = async (sel) => { const ok = await ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true;})()`); if (!ok) throw new Error("missing selector: " + sel); };
const log = (...a) => console.log(...a);

await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
await send("Page.navigate", { url: "file:///" + PAGE + "?debug=1" });
await sleep(1200);
log("title:", await ev("__tb.state"), "| save:", await ev("String(localStorage.getItem('tuibu_xuan_v2_save'))"));
await shot("tb2-01-title");

// 标题 → 第 1 章文本
await click("#btn-start"); await sleep(500);
log("story:", await ev("__tb.state"), "scene:", await ev("__tbDebug.v2().sceneId"));
log("audio context:", await ev("__tbDebug.audio().ctx?__tbDebug.audio().ctx.state:'none'"),
  "buses:", await ev("!!(__tbDebug.audio().musicGain&&__tbDebug.audio().sfxGain&&__tbDebug.audio().pressureGain&&__tbDebug.audio().noise)"));
await ev("__tbDebug.audio().setPressure(90,0.01)"); await sleep(350);
log("bed@90 gain:", await ev("__tbDebug.audio().pressureGain.gain.value.toFixed(4)"),
  "expect:", (0.15*Math.pow(10,-3/20)).toFixed(4), "music duck:", await ev("__tbDebug.audio().musicGain.gain.value.toFixed(3)"));
await ev("__tbDebug.audio().setPressure(__tbDebug.v2().stats.pressure,0.01)");
await shot("tb2-02-dialog");
log("politics visible:", await ev("getComputedStyle(document.getElementById('politics')).display"));
await shot("tb2-03-hud-bars");

// 奏折异常数字卡（关键截图）
await click("#btn-story-next"); await sleep(350);
log("scene2:", await ev("__tbDebug.v2().sceneId"), "clue:", await ev("__tbDebug.hasClue('c1_zouzhe')"));
await shot("tb2-04-memo-anomaly");
// 立场选择：借力（持 1 条线索，可选）
await ev("document.querySelector('#story-card button[data-opt=\"2\"]').click()"); await sleep(250);
log("after choice stats:", await ev("JSON.stringify(__tbDebug.v2().stats)"), "flags:", await ev("JSON.stringify(__tbDebug.v2().flags)"));
// 邸报（诱饵校记）+ 交食记录
await ev("document.querySelector('#story-card button[data-opt=\"0\"]').click()"); await sleep(250);
log("gazette clue:", await ev("__tbDebug.hasClue('c1_gazette')"), "scene:", await ev("__tbDebug.v2().sceneId"));
await ev("document.querySelector('#story-card button[data-opt=\"0\"]').click()"); await sleep(250);
log("record clue:", await ev("__tbDebug.hasClue('c1_record')"), "state:", await ev("__tb.state"));

// 进入星盘：目标由线索解锁
await click("#btn-go"); await sleep(400);
log("play:", await ev("__tb.state"), "locked goals:", await ev("JSON.stringify(__tb.cons.map(c=>!!c.req))"),
  "goal text:", await ev("document.getElementById('goal-list').textContent.slice(0,40)"));
await click('#fen-box button[data-fen="2"]'); await sleep(150);
await ev("__tb.rings[1].theta=90;__tb.rings[0].theta=0;__tb.rings[2].theta=0;__tb.rings.forEach(r=>{r.mode='idle';r.snap=null;});");
await sleep(1100);
log("L1 solved state:", await ev("__tb.state"), "rating:", await ev("__tbDebug.v2().puzzle.ch1"), "fragments:", await ev("JSON.stringify(__tbDebug.v2().fragments)"));
await sleep(3200);
log("gaze:", await ev("__tb.state"), "echo:", await ev("document.getElementById('gaze-text').textContent.slice(-30)"));
await shot("tb2-05-gaze-echo");

// 章末邸报
await click("#btn-next"); await sleep(450);
log("chapter end:", await ev("__tb.state"), "stats:", await ev("JSON.stringify(__tbDebug.v2().stats)"));
await shot("tb2-06-chapter-gazette");
await click("#btn-chapter-next"); await sleep(400);
log("chapter2 story:", await ev("__tbDebug.v2().chapter"), await ev("__tb.state"));

// 第 2 章：快速走完文本节点（每次选借力或第一项）
for (let i = 0; i < 4; i++) {
  const hasChoice = await ev("!!document.querySelector('#story-card button[data-opt=\"0\"]')");
  if (hasChoice) { const hasBorrow = await ev("!document.querySelector('#story-card button[data-opt=\"2\"]').disabled");
    await ev(`document.querySelector('#story-card button[data-opt="${hasBorrow?2:0}"]').click()`); }
  else await click("#btn-story-next");
  await sleep(180);
}
log("ch2 end state:", await ev("__tb.state"), "clues:", await ev("__tbDebug.v2().clues.length"));
await click("#btn-go"); await sleep(300);
await ev("__tb.rings[1].theta=0;__tb.rings[2].theta=0;__tb.rings[3].theta=0;__tb.rings.forEach(r=>{r.mode='idle';r.snap=null;});");
await sleep(1100);
log("L2:", await ev("__tb.state"), "rating:", await ev("__tbDebug.v2().puzzle.ch2"));
await sleep(3300); await click("#btn-next"); await sleep(350); await click("#btn-chapter-next"); await sleep(350);

// 第 3 章
for (let i = 0; i < 5; i++) {
  const hasChoice = await ev("!!document.querySelector('#story-card button[data-opt=\"0\"]')");
  if (hasChoice) { const hasBorrow = await ev("!document.querySelector('#story-card button[data-opt=\"2\"]').disabled");
    await ev(`document.querySelector('#story-card button[data-opt="${hasBorrow?2:0}"]').click()`); }
  else await click("#btn-story-next");
  await sleep(180);
}
log("ch3 end state:", await ev("__tb.state"));
await click("#btn-go"); await sleep(300);
await ev(`(function(){const R=__tb.rings;const drag=(i,to)=>{const d=((to-R[i].theta)%360+540)%360-180;R[i].theta+=d;for(const dr of R[i].drive){R[dr.ring].theta+=d*dr.ratio;}R[i].mode='idle';};drag(0,0);drag(2,180);})()`);
await sleep(1100);
log("L3:", await ev("__tb.state"), "rating:", await ev("__tbDebug.v2().puzzle.ch3"));
await sleep(3400); await click("#btn-next"); await sleep(350);
log("finale button:", await ev("document.getElementById('btn-again').textContent"));
await click("#btn-chapter-next"); await sleep(400);
await click("#btn-again"); await sleep(400);

// 终章指认：三片段卡 + 点选路径
log("accuse:", await ev("__tb.state"), "fragments:", await ev("JSON.stringify(__tbDebug.v2().fragments)"));
await shot("tb2-07-accuse-panel");
const picks = await ev("document.querySelectorAll('#frag-list button[data-pick]').length");
for (let i = 0; i < picks; i++) await ev(`document.querySelectorAll('#frag-list button[data-pick]')[${i}].click()`);
log("placed:", await ev("Object.keys(__tbDebug.v2().fragments).length"), "dropzone:", await ev("document.getElementById('dropzone').textContent"));
await click("#btn-accuse"); await sleep(2500);
log("reveal:", await ev("document.getElementById('reveal').textContent"));
await shot("tb2-08-reveal-3of3");
await click("#btn-reveal-next"); await sleep(900);
log("ending:", await ev("document.getElementById('ending-title').textContent"));
await shot("tb2-09-ending");

// 分支 2/3 与 ≤1
await ev("__tbDebug.v2().fragments=[true,true,false];__tbDebug.showAccuse();"); await sleep(250);
await ev("document.querySelectorAll('#frag-list button[data-pick]')[0].click();document.querySelectorAll('#frag-list button[data-pick]')[1].click();document.getElementById('btn-accuse').click();");
await sleep(1300);
log("2of3 reveal:", await ev("document.getElementById('reveal').textContent"));
await shot("tb2-10-reveal-2of3");
await ev("__tbDebug.v2().fragments=[false,false,false];__tbDebug.showAccuse();document.getElementById('btn-accuse').click();");
await sleep(1200);
log("0of3 ending:", await ev("document.getElementById('ending-title').textContent"));

// 四个阈值（人为造数，验证章末邸报确实触发）
await ev("__tbDebug.v2().stats={pressure:95,trust:35};__tbDebug.v2().flags={};__tbDebug.v2().chapter=2;__tbDebug.showChapterEnd();");
await sleep(200);
log("thresholds high-P:", await ev("JSON.stringify(__tbDebug.v2().flags)"), "| events:", await ev("document.getElementById('chapter-card').textContent.replace(/\\s+/g,' ').slice(-140)"));
await shot("tb2-12-threshold-events");
await ev("__tbDebug.v2().stats={pressure:40,trust:85};__tbDebug.v2().flags={};__tbDebug.showChapterEnd();");
await sleep(200);
log("thresholds high-T:", await ev("JSON.stringify(__tbDebug.v2().flags)"));

// 存档字段 + 损坏静默重置
const saveShape = await ev(`(function(){var o=JSON.parse(localStorage.getItem('tuibu_xuan_v2_save'));return Object.keys(o).sort().join(',');})()`);
log("save keys:", saveShape);
await ev("localStorage.setItem('tuibu_xuan_v2_save','{broken');location.reload();"); await sleep(1200);
log("after corrupt reload:", await ev("__tb.state"), "stats:", await ev("JSON.stringify(__tbDebug.v2().stats)"));

// 未读线索不显示目标（独立页面状态验证）
await ev("__tbDebug.startStory(1,true);document.getElementById('btn-go').click();"); await sleep(250);
log("locked before clue:", await ev("document.getElementById('goal-list').textContent.indexOf('未读线索')>=0"));
await ev("__tbDebug.addClue('c1_zouzhe');"); await sleep(100);
log("cons with req:", await ev("__tb.cons.filter(c=>c.req).length"));

// 移动端：文字卡 + 双条不重叠
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await sleep(500); await shot("tb2-11-mobile-story"); await send("Emulation.clearDeviceMetricsOverride");

// 零依赖扫描（Node 侧）
const html = readFileSync(resolve("prototypes/tuibu-xuan/index.html"), "utf8");
const hits = ["http://", "https://", "fetch(", "import "].map(k => [k, html.split(k).length - 1]);
log("zero-dep scan:", JSON.stringify(hits));

// 无 ?debug=1 的正式打开：两个全局钩子都必须不存在
await send("Page.navigate", { url: "file:///" + PAGE }); await sleep(900);
log("no-debug typeof:", await ev("typeof window.__tb"), await ev("typeof window.__tbDebug"));

log("\nERRORS:", errors.length ? errors : "none");
ws.close(); chrome.kill();
process.exit(errors.length ? 1 : 0);
