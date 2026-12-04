// tb3-recheck.mjs — 定点复验（quality-lead / 严守真）
// 只验 P1-1 六组结局 + P2-1/P2-2/P2-3/P2-5 修复；不重跑 41 项全量。
// 不改原型、不改 tb2-smoke.mjs。用法：node tests/tb3-recheck.mjs
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PAGE = resolve("prototypes/tuibu-xuan/index.html").replace(/\\/g, "/");
const OUT = resolve("tests/screenshots");
mkdirSync(OUT, { recursive: true });
const PORT = 9346;
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, "--headless=new", "--no-first-run", "--disable-gpu", "--user-data-dir=C:/Users/elisa/AppData/Local/Temp/tb3-recheck-profile", "--window-size=1280,800", "--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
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
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("CONSOLE " + m.params.args.map((a) => a.value).join(" ")); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error("eval failed: " + expr + " => " + JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
  return r.result?.result?.value; };
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64")); return name + ".png"; };
const log = (...a) => console.log(...a);
const results = [];
const check = (tag, ok, detail) => { results.push({ tag, ok: !!ok, detail }); log(`${ok ? "OK  " : "FAIL"} | ${tag} | ${detail}`); };
async function goto(debug) { const url = "file:///" + PAGE + (debug ? "?debug=1" : "");
  await send("Page.navigate", { url }); await sleep(950); await ev("localStorage.clear()");
  await send("Page.navigate", { url }); await sleep(950); }
const ptr = (type, sel, xy, pid = 7, ptype = "touch") => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return 'MISSING';e.dispatchEvent(new PointerEvent(${JSON.stringify(type)},{bubbles:true,cancelable:true,composed:true,pointerId:${pid},pointerType:${JSON.stringify(ptype)},isPrimary:true,clientX:${xy.x},clientY:${xy.y},buttons:${type==="pointerup"?0:1}}));return 'ok';})()`);
const center = (sel) => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
await send("Runtime.enable"); await send("Page.enable"); await send("Log.enable");

const HIST_A = "崇祯十一年（1638）诏仍行《大统历》。";
const HIST_B = "崇祯十六年（1643）诏改历，未及颁行。";

log("========== P1-1 六组结局定档 ==========");
await goto(true);
async function endingFor(frags, placedIdx, P, T) {
  await ev(`(function(){var V=__tbDebug.v2();V.fragments=${JSON.stringify(frags)};V.stats={pressure:${P},trust:${T}};__tbDebug.showAccuse();})()`);
  for (const i of placedIdx) await ev(`(function(){var b=document.querySelector('#frag-list button[data-pick="${i}"]');if(!b)throw new Error('no pick '+${i});b.click();})()`);
  await ev("__tbDebug.showEnding()"); await sleep(260);
  return { title: await ev("document.getElementById('ending-title').textContent"), text: await ev("document.getElementById('ending-text').textContent") };
}
const ALL = [true, true, true];
const SIX = [
  { name: "① P95/T85 + 指认C", frags: ALL, placed: [2], P: 95, T: 85, want: "丙" },
  { name: "② n≤1 + 指认C", frags: [false, false, true], placed: [2], P: 50, T: 85, want: "丙" },
  { name: "③ P50/T85 + 指认C", frags: ALL, placed: [2], P: 50, T: 85, want: "甲" },
  { name: "④ P50/T85 + 指认A", frags: ALL, placed: [0], P: 50, T: 85, want: "乙" },
  { name: "⑤ P50/T85 + 指认B", frags: ALL, placed: [1], P: 50, T: 85, want: "丙" },
  { name: "⑥ 0/3 无指认", frags: [false, false, false], placed: [], P: 50, T: 85, want: "丙" },
];
for (const c of SIX) {
  const r = await endingFor(c.frags, c.placed, c.P, c.T);
  const hist = r.text.includes(HIST_A) && r.text.includes(HIST_B);
  check(`P1 ${c.name}`, r.title.startsWith(c.want) && hist, `实际=${r.title} / 期望前缀=${c.want} / HIST两句=${hist}`);
}
const shotCombo = await shot("tb3r-01-ending-combo");
log("  screenshot:", shotCombo);

log("========== P2-1 档案页 undefined 计数 ==========");
await goto(true);
await ev(`(function(){['c1_zouzhe','c1_gazette','c1_record','c1_ledger','c2_jiaozhong','c2_translation','c2_scope','c2_log','c3_weii','c3_catalog'].forEach(function(id){__tbDebug.addClue(id)});document.getElementById('btn-dossier').click();})()`);
await sleep(200);
const ids = JSON.parse(await ev("JSON.stringify(Array.prototype.map.call(document.querySelectorAll('.clue-item[data-id]'),e=>e.dataset.id))"));
let undefCount = 0; const detailTexts = [];
for (const cid of ids) {
  await ev(`(function(){var e=document.querySelector('.clue-item[data-id="${cid}"]');if(e)e.click();})()`); await sleep(30);
  const txt = await ev("document.getElementById('clue-detail').textContent");
  detailTexts.push([cid, txt.slice(0, 60)]);
  if (txt.includes("undefined")) undefCount++;
}
check("P2-1 10条详情 undefined 计数", ids.length === 10 && undefCount === 0, `条数=${ids.length}, undefined=${undefCount}`);
log("  detail sample:", JSON.stringify(detailTexts.slice(0, 3)));
await ev("(function(){var e=document.querySelector('.clue-item[data-id=\"c3_weii\"]');if(e)e.click();var b=document.querySelector('.dossier-box');if(b)b.scrollTop=b.scrollHeight;})()");
await sleep(200);
log("  screenshot:", await shot("tb3r-02-dossier"));

log("========== P2-2 intro 五字段（非 debug 390×844） ==========");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await goto(false);
await ev("document.getElementById('btn-start').click()"); await sleep(200);
for (let i = 0; i < 8; i++) {
  if (await ev("!document.getElementById('scr-intro').classList.contains('hidden')")) break;
  if (await ev("!document.getElementById('btn-story-next').classList.contains('hidden')")) await ev("document.getElementById('btn-story-next').click()");
  else await ev("(function(){var b=document.querySelector('#story-card button[data-opt]:not([disabled])');if(b)b.click();})()");
  await sleep(130);
}
const introState = await ev(`(function(){
  var f=['in-era','in-title','in-goal','in-story','in-note'].map(function(id){var e=document.getElementById(id),r=e.getBoundingClientRect();return {id:id,text:e.textContent.trim().slice(0,70),len:e.textContent.trim().length,over:e.scrollWidth>e.clientWidth+1,top:Math.round(r.top),bottom:Math.round(r.bottom)};});
  var p=document.getElementById('houbu-panel').getBoundingClientRect();var s=document.getElementById('scr-intro');
  return JSON.stringify({fields:f,panel:{top:Math.round(p.top),bottom:Math.round(p.bottom)},scroll:{top:s.scrollTop,max:s.scrollHeight-s.clientHeight},vw:innerWidth,vh:innerHeight});
})()`);
log("  introState:", introState);
const is = JSON.parse(introState);
check("P2-2a 五字段均有值", is.fields.length === 5 && is.fields.every((f) => f.len > 0), is.fields.map((f) => `${f.id}:${f.len}字`).join(" / "));
check("P2-2b 横向不溢出", is.fields.every((f) => !f.over), is.fields.filter((f) => f.over).map((f) => f.id).join(",") || "无溢出");
const lastField = is.fields[is.fields.length - 1];
check("P2-2c 文本区不与候簿面板重叠", lastField.bottom <= is.panel.top + 1, `末字段bottom=${lastField.bottom}, 候簿top=${is.panel.top}, intro滚动=${is.scroll.max}`);
await sleep(900); // 等上一屏 0.6s fade 结束，避免截图出现重影
log("  P2-2 storyHidden:", await ev("document.getElementById('scr-story').classList.contains('hidden')"));
log("  screenshot:", await shot("tb3r-03-intro-mobile"));

log("========== P2-3 390px 长 toast 不裁切 ==========");
// 非 debug ch2 play：拖游标越界触发 SH_FAIL 长 toast
await ev(`localStorage.setItem('tuibu_xuan_v2_save',JSON.stringify({version:2,chapter:2,sceneId:'c2s1',flags:{},stats:{pressure:40,trust:40},clues:['c2_scope'],archive:['c2_scope'],fragments:[false,false,false],puzzle:{},stars:{},settings:{muted:true},lost:[],attempts:0}))`);
await send("Page.navigate", { url: "file:///" + PAGE }); await sleep(1000);
await ev("document.getElementById('btn-continue').click()"); await sleep(200);
for (let i = 0; i < 8; i++) {
  if (await ev("!document.getElementById('scr-intro').classList.contains('hidden')")) break;
  if (await ev("!document.getElementById('btn-story-next').classList.contains('hidden')")) await ev("document.getElementById('btn-story-next').click()");
  else await ev("(function(){var b=document.querySelector('#story-card button[data-opt]:not([disabled])');if(b)b.click();})()");
  await sleep(130);
}
await ev("document.getElementById('btn-go').click()"); await sleep(250);
const diag = await ev(`(function(){var sh=document.getElementById('shadow-panel'),h=document.getElementById('hud');return JSON.stringify({introHidden:document.getElementById('scr-intro').classList.contains('hidden'),hudShow:h.classList.contains('show'),shDisplay:getComputedStyle(sh).display,shShow:sh.classList.contains('show'),cursors:document.querySelectorAll('.sh-cursor').length,tool:document.getElementById('sh-tool').textContent});})()`);
log("  P2-3 diag:", diag);
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 }); await sleep(200);
const c0Before = await ev("document.querySelector('.sh-cursor[data-c=\"0\"] b').textContent");
const sc = await center('.sh-cursor[data-c="0"]');
const rect = await ev("(function(){var r=document.getElementById('sh-scale').getBoundingClientRect();var c=document.querySelector('.sh-cursor[data-c=\"0\"]').getBoundingClientRect();return {left:r.left,width:r.width,y:c.top+c.height/2};})()");
await ptr("pointerdown", '.sh-cursor[data-c="0"]', sc);
await ptr("pointermove", '#sh-scale', { x: rect.left + rect.width * 0.95, y: rect.y });
await ptr("pointerup", '#sh-scale', { x: rect.left + rect.width * 0.95, y: rect.y });
await sleep(150);
const c0After = await ev("document.querySelector('.sh-cursor[data-c=\"0\"] b').textContent");
log("  P2-3 cursor c0:", c0Before, "→", c0After);
const toastInfo = await ev(`(function(){var t=document.getElementById('toast'),r=t.getBoundingClientRect(),cs=getComputedStyle(t);return JSON.stringify({shown:t.classList.contains('show'),text:t.textContent,left:Math.round(r.left),right:Math.round(r.right),w:Math.round(r.width),vw:innerWidth,ws:cs.whiteSpace,maxW:cs.maxWidth,lines:Math.round(r.height/parseFloat(cs.lineHeight||'24'))});})()`);
log("  toastInfo:", toastInfo);
const ti = JSON.parse(toastInfo);
check("P2-3 长 toast 不越界裁切", ti.shown && ti.left >= 0 && ti.right <= ti.vw + 1 && ti.ws === "normal", `left=${ti.left}, right=${ti.right}, vw=${ti.vw}, whiteSpace=${ti.ws}, 字数=${ti.text.length}`);
log("  screenshot:", await shot("tb3r-04-toast-mobile"));

log("========== P2-5 F1/F2/F3 背景非标题页 ==========");
await send("Emulation.clearDeviceMetricsOverride");
await goto(true);
for (const [id, want] of [["F1", "F1 · 开局不是胜利"], ["F2", "F2 · 影子落在尺素上"], ["F3", "F3 · 书成而未颁"]]) {
  const ret = await ev(`__tbDebug.freezeFrame(${JSON.stringify(id)})`); await sleep(1400);
  const info = await ev(`(function(){var t=document.getElementById('scr-title'),f=document.getElementById('freeze');return JSON.stringify({titleHidden:t.classList.contains('hidden'),freezeVisible:!f.classList.contains('hidden'),cap:document.getElementById('freeze-cap').textContent});})()`);
  const ii = JSON.parse(info);
  check(`P2-5 ${id} 背景隐藏标题页`, ret === "tb2-" + id && ii.titleHidden && ii.freezeVisible && ii.cap === want, JSON.stringify(ii));
  log("  screenshot:", await shot("tb3r-05-" + id));
}
// 退出定格应恢复标题页
const cleared = await ev("__tbDebug.freezeFrame(null)"); await sleep(700);
check("P2-5 退出恢复标题页", cleared === "tb2-clear" && await ev("!document.getElementById('scr-title').classList.contains('hidden')"), `ret=${cleared}, titleHidden=${await ev("document.getElementById('scr-title').classList.contains('hidden')")}`);

log("========== P2-4 源码门控确认 ==========");
const html = (await import("node:fs")).readFileSync(resolve("prototypes/tuibu-xuan/index.html"), "utf8");
const gateLine = html.split("\n").find((l) => l.includes("i===2&&!hasClue(\"c2_translation\")")) || "";
check("P2-4 1632–34 显式译书门控", gateLine.length > 0, gateLine.trim() || "未找到");

log("========== 汇总 ==========");
log("ERRORS:", errors.length ? errors : "none");
log("RESULT_JSON=" + JSON.stringify({ results, errors }));
ws.close(); chrome.kill();
process.exit(results.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
