// 叙事正式化定点验证（原「叙事增强原型」测试）：冷开场三镜头 + 选项后内心戏 + 私册；
// 开关已删除，冷开场与内心戏为正式内容，默认对所有玩家生效。
// 零依赖：Node 内置 WebSocket 直连 Chrome DevTools Protocol
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PAGE = resolve("prototypes/tuibu-xuan/index.html").replace(/\\/g, "/");
const OUT = resolve("tests/screenshots"); mkdirSync(OUT, { recursive: true });
const PORT = 9362;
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
const shot = async name => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64")); };
const out = []; const check = (label, ok, detail = "") => out.push(`${ok ? "OK  " : "FAIL"} | ${label}${detail ? " | " + detail : ""}`);

await send("Page.navigate", { url: "file:///" + PAGE }); await sleep(700);

// 1. 标题页叙事开关整行消失，可见文案只剩三项
check("叙事开关按钮已删除", await ev("!document.getElementById('btn-narr')"));
check("叙事开关整行已删除", await ev("!document.querySelector('.narr-toggle') && !document.getElementById('narr-hint')"));
check("标题仅三项可见文案", await ev(`(function(){var s=document.getElementById('scr-title');var t=s.innerText.replace(/\\s+/g,' ').trim();return t==='推步 崇祯二年 · 钦天监 开始推步';})()`),
  await ev("document.getElementById('scr-title').innerText.replace(/\\s+/g,' ').trim()"));
check("日期纠错已生效", (await ev("document.body.innerHTML")).indexOf("崇祯四年十月初一日") >= 0 && (await ev("document.body.innerHTML")).indexOf("崇祯四年十月二十五日") < 0);
await shot("tb6-01-title");

// 2. 点开始 → 默认进冷开场（无开关、无参数）
await ev("document.getElementById('btn-start').click()"); await sleep(1400);
check("默认进入冷开场", await ev("!document.getElementById('scr-prologue').classList.contains('hidden')"));
check("第一镜头可见", await ev("document.querySelector('.pro-shot[data-k=\"0\"]').classList.contains('on')"));
await shot("tb6-02-prologue-shot1");
check("三镜头齐备", await ev("document.querySelectorAll('.pro-shot').length") === 3, "镜头数=" + await ev("document.querySelectorAll('.pro-shot').length"));

// 3. 点画面跳过 → 进入主剧情 story
await ev("document.getElementById('scr-prologue').click()"); await sleep(900);
check("跳过后进主剧情", await ev("!document.getElementById('scr-story').classList.contains('hidden')"),
  await ev("document.getElementById('scr-story').querySelector('.sp')?.textContent"));

// 4. 走到第一个有抉择的场景 c1s2，点选项 → 内心戏浮层出现
let found = false;
for (let i = 0; i < 12; i++) {
  found = await ev("!!document.querySelector('#scr-story:not(.hidden) .choices button[data-opt]') && document.getElementById('scr-story').querySelector('.sp')?.textContent==='奏折'");
  if (found) break;
  await ev(`(function(){var b=document.querySelector('#scr-story:not(.hidden) .choices button[data-opt]');if(b){b.click();return;}var n=document.getElementById('btn-story-next');if(n&&!n.classList.contains('hidden2')){n.click();return;}var s=document.getElementById('btn-story-skip');if(s&&!s.classList.contains('hidden2')){s.click();return;}})()`);
  await sleep(2400); // 内心戏阻塞 1.2s + 淡出 0.52s
}
check("到达 c1s2 抉择", found);
if (found) {
  await ev("document.querySelector('#scr-story .choices button[data-opt=\"1\"]').click()"); await sleep(500);
  check("内心戏浮层出现", await ev("document.getElementById('inner-line').classList.contains('show')"),
    await ev("document.getElementById('inner-line').textContent"));
  await shot("tb6-03-inner-line");
  check("私册已写入", await ev("JSON.parse(localStorage.getItem('tuibu_xuan_v2_save')).journal.length") >= 1);
  await sleep(2200);
  check("内心戏后自动翻页", await ev("document.getElementById('inner-line').textContent") !== (await ev("document.getElementById('scr-story').querySelector('.sp')?.textContent")));
}

// 5. 私册标签可回看
await ev("document.getElementById('btn-dossier').click()"); await sleep(400);
check("私册标签存在", (await ev("document.getElementById('dossier-tabs').innerHTML")).indexOf("journal") >= 0);
await ev("document.querySelector('#dossier-tabs button[data-tab=\"journal\"]').click()"); await sleep(300);
check("私册内容可回看", (await ev("document.getElementById('dossier-body').innerHTML")).indexOf("ji-t") >= 0);
check("私册无「开启叙事增强」旧文案", (await ev("document.getElementById('dossier-body').textContent")).indexOf("开启叙事增强") < 0);
await shot("tb6-04-journal");

// 6. 开关不可再关闭：合卷后回标题重开档，仍进冷开场
await ev("document.getElementById('btn-dossier-close').click()"); await sleep(200);
await ev("document.getElementById('btn-start').click()"); await sleep(900);
check("重开档仍进冷开场（不可关闭）", await ev("!document.getElementById('scr-prologue').classList.contains('hidden')"));
check("存档不再写入 narr 字段", await ev("!('narr' in JSON.parse(localStorage.getItem('tuibu_xuan_v2_save')))"));

check("无 JS 错误", errors.length === 0, errors.join(" | "));
console.log(out.join("\n"));
console.log("FAILS:", out.filter(x => x.startsWith("FAIL")).length);
chrome.kill();
process.exit(0);
