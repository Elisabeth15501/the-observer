// tb8 交付截图：零依赖 CDP（Node 内置 WebSocket），六张图 + 布局自验
// 用法：node tests/tb8-shots.mjs
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PAGE = resolve("prototypes/tuibu-xuan/index.html").replace(/\\/g, "/");
const OUT = resolve("tests/screenshots"); mkdirSync(OUT, { recursive: true });
const PORT = 9372;
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, "--headless=new", "--no-first-run", "--disable-gpu", "--window-size=1280,800", "--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets; for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); break; } catch { await sleep(200); } }
const page = targets.find(t => t.type === "page"); const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map(); const errors = [];
ws.onmessage = e => { const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") errors.push("EXC " + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("CONSOLE " + m.params.args.map(a => a.value).join(" ")); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error("eval failed: " + expr + " => " + JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
  return r.result?.result?.value; };
const shot = async name => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64")); console.log("shot:", `tests/screenshots/${name}.png`); };
const out = []; const check = (label, ok, detail = "") => out.push(`${ok ? "OK  " : "FAIL"} | ${label}${detail ? " | " + detail : ""}`);
const fresh = async () => { await send("Page.navigate", { url: "file:///" + PAGE }); await sleep(700); await ev("localStorage.clear()"); await send("Page.reload"); await sleep(900); };

// 布局自验：抽屉与正文横向不溢出、面板在视口内
const panelFit = async label => {
  const r = JSON.parse(await ev(`(function(){var p=document.getElementById('help-panel'),b=document.getElementById('help-body');
    var pr=p.getBoundingClientRect();return JSON.stringify({right:pr.right,bottom:pr.bottom,vw:innerWidth,vh:innerHeight,
    overX:b.scrollWidth-b.clientWidth,tabs:document.querySelectorAll('#hp-tabs button').length,
    active:(document.querySelector('#hp-tabs button.on')||{}).dataset?.h||''});})()`));
  check(label, r.right <= r.vw + 1 && r.bottom <= r.vh + 1 && r.overX <= 1 && r.tabs === 4, JSON.stringify(r));
};

await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
await fresh();

// 1. 标题页（桌面）
check("标题仅三项可见文案", await ev(`document.getElementById('scr-title').innerText.replace(/\\s+/g,' ').trim()==='推步 崇祯二年 · 钦天监 开始推步'`));
check("无叙事开关 DOM", await ev("!document.getElementById('btn-narr') && !document.querySelector('.narr-toggle')"));
await shot("tb8-01-title");

// 2. 史实考据页（桌面，默认页签）
await ev("document.getElementById('btn-help').click()"); await sleep(250);
check("考据页列全 16 条文献", await ev("document.querySelectorAll('#help-body .src-item').length") === 16, String(await ev("document.querySelectorAll('#help-body .src-item').length")));
check("考据页含徐光启奏疏与李亮报道", await ev(`(function(){var t=document.getElementById('help-body').textContent;return t.indexOf('徐光启')>=0&&t.indexOf('光明日报')>=0&&t.indexOf('熙朝崇正集')>=0;})()`));
await panelFit("考据页桌面布局无溢出");
await shot("tb8-02-cogency");

// 3. 图鉴总览页
await ev("document.querySelector('[data-h=\"terms\"]').click()"); await sleep(200);
check("图鉴总览含进度与分组", await ev(`(function(){var t=document.getElementById('help-body').textContent;return /名词图鉴 · 已收录 \\d+ \\/ \\d+/.test(t)&&t.indexOf('分组总览')>=0&&t.indexOf('未收录')>=0;})()`));
await panelFit("图鉴页桌面布局无溢出");
await shot("tb8-03-glossary");
await ev("document.getElementById('btn-help-close').click()"); await sleep(150);

// 4. 冷开场
await ev("document.getElementById('btn-start').click()"); await sleep(1300);
check("冷开场默认生效", await ev("!document.getElementById('scr-prologue').classList.contains('hidden')"));
check("冷开场文案无标签 token", await ev(`!/[※◇⌀]|虚构|需核实|存疑/.test(document.getElementById('scr-prologue').innerText)`));
await shot("tb8-04-prologue");

// 5. 内心戏：走到 c1s2 并点一个选项
await ev("document.getElementById('scr-prologue').click()"); await sleep(800);
let found = false;
for (let i = 0; i < 12; i++) {
  found = await ev("document.querySelector('#scr-story .sp')?.textContent==='奏折' && !!document.querySelector('#scr-story .choices button[data-opt]')");
  if (found) break;
  await ev(`(function(){var b=document.querySelector('#scr-story:not(.hidden) .choices button[data-opt]');if(b){b.click();return;}var n=document.getElementById('btn-story-next');if(n&&!n.classList.contains('hidden2')){n.click();return;}var s=document.getElementById('btn-story-skip');if(s&&!s.classList.contains('hidden2')){s.click();return;}})()`);
  await sleep(2300);
}
check("抵达首个抉择场景", found);
if (found) {
  check("抉择提问句已渲染", await ev(`(function(){var p=document.querySelector('#scr-story .choice-prompt');return !!p&&p.textContent.indexOf('奏折边上的数字')>=0;})()`),
    await ev("document.querySelector('#scr-story .choice-prompt')?.textContent"));
  await shot("tb8-07-choice-prompt");
  await ev("document.querySelector('#scr-story .choices button[data-opt=\"1\"]').click()"); await sleep(420);
  check("内心戏浮层可见", await ev("document.getElementById('inner-line').classList.contains('show')"));
  const ir = JSON.parse(await ev(`(function(){var e=document.getElementById('inner-line'),r=e.getBoundingClientRect();return JSON.stringify({left:r.left,right:r.right,top:r.top,bottom:r.bottom,vw:innerWidth,vh:innerHeight});})()`));
  check("内心戏不越界", ir.left >= 0 && ir.right <= ir.vw + 1 && ir.top >= 0 && ir.bottom <= ir.vh + 1, JSON.stringify(ir));
  await shot("tb8-05-inner");
}

// 6. 移动端考据页（390×844）
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await fresh();
await ev("document.getElementById('btn-help').click()"); await sleep(250);
await panelFit("考据页移动端布局无溢出");
await shot("tb8-06-mobile-cogency");

// 7. 锁定目标暗纹轮廓（debug 通道下不取线索直接进游玩态）
await send("Emulation.clearDeviceMetricsOverride");
await send("Page.navigate", { url: "file:///" + PAGE + "?debug=1" }); await sleep(700);
await ev("localStorage.clear()"); await send("Page.reload"); await sleep(900);
await ev("document.getElementById('btn-go').click()"); await sleep(400);
check("锁定目标仍参与 allOk 判定", await ev("__tb.cons.some(c=>c.req) && document.getElementById('goal-list').textContent.indexOf('未读线索')>=0"));
const src = readFileSync(resolve("prototypes/tuibu-xuan/index.html"), "utf8");
check("暗纹轮廓代码路径存在", /const locked=!!\(c\.req&&!hasClue\(c\.req\)\)/.test(src) && /if\(locked\) ctx\.setLineDash/.test(src));
await shot("tb8-08-locked-ghost");

check("无 JS 错误", errors.length === 0, errors.join(" | "));
console.log(out.join("\n"));
console.log("FAILS:", out.filter(x => x.startsWith("FAIL")).length);
chrome.kill();
process.exit(0);
