// 完整星空原型验证：全天/北望切换、四幕切换、彩蛋解锁、叙事注解
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PAGE = resolve("prototypes/tuibu-xuan/sky-full.html").replace(/\\/g, "/");
const OUT = resolve("tests/screenshots"); mkdirSync(OUT, { recursive: true });
const PORT = 9371;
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
  if (r.result?.exceptionDetails) throw new Error("eval failed: " + JSON.stringify(r.result.exceptionDetails.exception?.description));
  return r.result?.result?.value; };
const shot = async name => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64")); };
const out = []; const check = (l, ok, d = "") => out.push(`${ok ? "OK  " : "FAIL"} | ${l}${d ? " | " + d : ""}`);
await send("Page.navigate", { url: "file:///" + PAGE }); await sleep(700);

check("全天视图默认", await ev("document.getElementById('view-all').classList.contains('on')"));
check("星表已注入", (await ev("document.getElementById('vis').textContent")).indexOf("/ 66") >= 0,
  await ev("document.getElementById('vis').textContent"));
check("叙事注解可见", (await ev("document.getElementById('scene-note').textContent")).indexOf("叙事作用") >= 0);
await shot("tb7-01-all-1629");

// 第二幕全天
await ev("document.querySelector('[data-scene=\"第二幕夜\"]').click()"); await sleep(400);
check("第二幕切星表", (await ev("document.getElementById('date').textContent")).indexOf("1631-10-25") >= 0);
await shot("tb7-02-all-1631");
// 第三幕全天
await ev("document.querySelector('[data-scene=\"第三幕夜\"]').click()"); await sleep(400);
await shot("tb7-03-all-1634");
// 北望视图
await ev("document.getElementById('view-north').click()"); await sleep(400);
check("北望视图切换", await ev("document.getElementById('view-north').classList.contains('on')"));
await shot("tb7-04-north-1634");

// 彩蛋：三幕各认全七颗北斗；认全一幕浮一句季节暗号，三幕贯通才现全四句。
// 关键：全程无「今夜」按钮，彩蛋不点破。
check("今夜按钮已移除", !(await ev("!!document.getElementById('btn-now')")));
const eggScene = async scene => {
  await ev(`document.querySelector('[data-scene="${scene}"]').click()`); await sleep(250);
  for (let i = 0; i < 7; i++) await ev(`(function(){const s=DATA['${scene}'].stars[${i}];const p=project(s[1],s[2]);if(!p)return;cv.dispatchEvent(new MouseEvent('click',{clientX:p.x,clientY:p.y,bubbles:true}));})()`);
  await sleep(150);
};
await eggScene("第一幕夜");
check("第一幕北斗 7/7", await ev("document.getElementById('got').textContent") === "7");
check("第一幕浮现夏句", (await ev("document.getElementById('scene-note').textContent")).indexOf("天下皆夏") >= 0);
check("仅一幕时不现全句", !(await ev("document.getElementById('echo').classList.contains('show')")));
await shot("tb7-05-egg-one-scene");
await eggScene("第二幕夜");
check("第二幕浮现秋句", (await ev("document.getElementById('scene-note').textContent")).indexOf("天下皆秋") >= 0);
check("两幕仍不现全句", !(await ev("document.getElementById('echo').classList.contains('show')")));
await eggScene("第三幕夜");
check("第三幕浮现春句", (await ev("document.getElementById('scene-note').textContent")).indexOf("天下皆春") >= 0);
check("三幕贯通 3/3", await ev("document.getElementById('seen').textContent") === "3");
await sleep(900);
check("三幕贯通后现全四句", await ev("document.getElementById('echo').classList.contains('show')"));
check("彩蛋不点破同一片星空", (await ev("document.body.innerText")).indexOf("同一片星空") < 0);
await shot("tb7-06-egg-full");

check("无 JS 错误", errors.length === 0, errors.join(" | "));
console.log(out.join("\n"));
console.log("FAILS:", out.filter(x => x.startsWith("FAIL")).length);
chrome.kill(); process.exit(0);
