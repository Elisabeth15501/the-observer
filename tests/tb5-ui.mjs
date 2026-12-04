// 临时定点检查：悬停词条 / 图鉴收录 / 第一关分步教学
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PAGE = resolve("prototypes/tuibu-xuan/index.html").replace(/\\/g, "/");
const OUT = resolve("tests/screenshots"); mkdirSync(OUT, { recursive: true });
const PORT = 9352;
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, "--headless=new", "--no-first-run", "--disable-gpu", "--window-size=1280,800", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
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
const shot = async name => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64")); };
const out = [];
const check = (label, ok, detail = "") => { out.push(`${ok ? "OK  " : "FAIL"} | ${label}${detail ? " | " + detail : ""}`); };
await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");
await send("Page.navigate", { url: "file:///" + PAGE + "?plain=1" }); await sleep(700); // plain=1：测试通道，跳过冷开场/内心戏，走纯文本卡流程
await ev("localStorage.clear()"); await send("Page.reload"); await sleep(900);

// 走文本卡到引言（非 debug）
await ev("document.getElementById('btn-start').click()"); await sleep(500);
let reached = false;
for (let i = 0; i < 40; i++) {
  reached = await ev("!document.getElementById('scr-intro').classList.contains('hidden')");
  if (reached) break;
  await ev(`(function(){var b=document.querySelector('#scr-story:not(.hidden) .choices button[data-opt]');if(b){b.click();return;}var n=document.getElementById('btn-story-next');if(n&&!n.classList.contains('hidden2')){n.click();return;}var s=document.getElementById('btn-story-skip');if(s&&!s.classList.contains('hidden2')){s.click();return;}})()`);
  await sleep(90);
}
check("文本卡可走到引言", reached);
await ev("document.getElementById('btn-go').click()"); await sleep(500);
check("第一关教学条出现", await ev("!document.getElementById('coach').classList.contains('hidden')"),
  await ev("document.getElementById('coach-step').textContent"));
check("第一步高亮读数条", await ev("!!document.querySelector('#astro-strip .coach-hi')"));
await shot("tb5-01-coach-step1");

await ev("document.getElementById('coach-next').click()"); await sleep(120);
check("第二步讲差数", (await ev("document.getElementById('coach-step').textContent")).indexOf("看差数") >= 0);
check("第二步高亮目标列表", await ev("!!document.querySelector('#goal.coach-hi')"));
await shot("tb5-02-coach-step2");

await ev("document.getElementById('coach-next').click()"); await sleep(120);
check("第三步讲转动", (await ev("document.getElementById('coach-step').textContent")).indexOf("转动") >= 0);
await ev("document.querySelector('[data-turn=\"2\"]').click()"); await sleep(180);
check("转动后自动进吸附步", (await ev("document.getElementById('coach-step').textContent")).indexOf("吸附") >= 0);
await ev("document.getElementById('ap-snap').click()"); await sleep(180);
check("吸附后自动进验天步", (await ev("document.getElementById('coach-step').textContent")).indexOf("验天") >= 0);
await ev("document.getElementById('coach-next').click()"); await sleep(150);
check("教学完成后收起", await ev("document.getElementById('coach').classList.contains('hidden')"));

// 释义抽屉：图鉴 + 渐进规则
check("新词条角标出现", await ev("!document.getElementById('help-badge').classList.contains('hidden')"));
await ev("document.getElementById('btn-help').click()"); await sleep(180);
check("默认落在史实考据页", /史实考据 · 引用文献一览/.test(await ev("document.getElementById('help-body').textContent")));
await ev("document.querySelector('[data-h=\"terms\"]').click()"); await sleep(150); // 图鉴总览为第二页，默认页已改为史实考据
const termsBody = await ev("document.getElementById('help-body').textContent");
check("名词页显示图鉴计数", /名词图鉴 · 已收录 \d+ \/ \d+/.test(termsBody), (termsBody.match(/名词图鉴 · 已收录 \d+ \/ \d+/) || [""])[0]);
const got = +(termsBody.match(/已收录 (\d+)/) || [0, 0])[1], total = +(termsBody.match(/\/ (\d+)/) || [0, 0])[1];
check("图鉴不是一次全解锁", got > 0 && got < total, `${got}/${total}`);
check("未收录条目不露全文", /未收录 · 继续游玩/.test(termsBody));
await shot("tb5-03-glossary");

await ev("document.querySelector('[data-h=\"rules\"]').click()"); await sleep(150);
const rulesBody = await ev("document.getElementById('help-body').textContent");
check("玩法页显示已解锁计数", /已解锁 \d+ \/ \d+ 条/.test(rulesBody), (rulesBody.match(/已解锁 \d+ \/ \d+ 条/) || [""])[0]);
check("完整数值表默认折叠", await ev("!!document.querySelector('.hp-details') && !document.querySelector('.hp-details').open"));
await shot("tb5-04-rules-progressive");
await ev("document.querySelector('.hp-details summary').click()"); await sleep(120);
check("展开后可见完整表", /压力 P 与信任 T：具体机制/.test(await ev("document.getElementById('help-body').textContent")));
await ev("document.getElementById('btn-help-close').click()"); await sleep(120);

// 悬停气泡：HUD 目标里的名词
const termInfo = await ev(`(function(){var e=document.querySelector('#goal-list .term');if(!e)return null;var r=e.getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2,k:e.dataset.term});})()`);
check("存在可悬停名词", !!termInfo, termInfo || "");
if (termInfo) {
  const t = JSON.parse(termInfo);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: Math.round(t.x), y: Math.round(t.y) });
  await sleep(180);
  check("悬停出现小气泡", await ev("!document.getElementById('term-tip').classList.contains('hidden')"));
  const tip = await ev("document.getElementById('term-tip').textContent");
  check("气泡含该词释义", tip.indexOf(t.k) >= 0 && tip.indexOf("完整词条") >= 0, tip.slice(0, 60));
  check("悬停不弹释义页", await ev("document.getElementById('help-panel').classList.contains('hidden2')"));
  await shot("tb5-05-hover-tip");
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 640, y: 700 });
  await sleep(320);
  check("移开后气泡消失", await ev("document.getElementById('term-tip').classList.contains('hidden')"));
  await ev(`document.querySelector('#goal-list .term[data-term="${t.k}"]').click()`); await sleep(150);
  check("点按仍进完整词条", await ev("!document.getElementById('help-panel').classList.contains('hidden2')") && /当前词条/.test(await ev("document.getElementById('help-body').textContent")));
}
// 移动端教学条布局
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await ev("localStorage.clear()"); await send("Page.reload"); await sleep(700);
await ev("document.getElementById('btn-go').click()"); await sleep(400);
const mrect = await ev(`(function(){var c=document.getElementById('coach'),a=document.getElementById('astro-strip'),b=document.querySelector('#hud .bottom');if(!c||c.classList.contains('hidden'))return null;var x=c.getBoundingClientRect(),y=a.getBoundingClientRect(),z=b.getBoundingClientRect();return JSON.stringify({coach:[x.top,x.bottom],astro:[y.top,y.bottom],bottom:[z.top,z.bottom],w:window.innerWidth});})()`);
check("移动端教学条出现", !!mrect, mrect || "");
if (mrect) { const r = JSON.parse(mrect);
  check("移动端教学条不压读数条", r.coach[1] <= r.astro[0] + 1, JSON.stringify(r));
  check("移动端教学条在屏内", r.coach[1] < 844); }
await shot("tb5-06-mobile-coach");
check("无 JS 错误", errors.length === 0, errors.join(" | "));
console.log(out.join("\n"));
console.log("FAILS:", out.filter(x => x.startsWith("FAIL")).length);
chrome.kill();
