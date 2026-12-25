// 一時的な確認: iPhone のシミュレーターの Safari に、XCUITest から指の操作を送り、部品の開閉と、モーダルの背後のページを見る
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { readPng } from "./png.mjs";
import { expand } from "./tests/expand.ts";

const [dist, out] = process.argv.slice(2);
const mac = process.platform === "darwin";
const udid = process.env.UDID;
const port = 4977;
const folder = "/tmp/finger";
rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const started = Date.now();
const say = (what, value) => { console.log(`- [${Math.round((Date.now() - started) / 1000)}s] ${what}: ${JSON.stringify(value)}`); };
const until = async (what, ms, check) => {
  const deadline = Date.now() + ms;
  for (;;) {
    const value = check();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`${what} を ${ms / 1000} 秒待った`);
    await wait(50);
  }
};

// 確認用のページ。配るときと同じ層に CSS を入れ、比べる規則を層の外から足す
const styles = await import("./styles.mjs").then((it) => it.styles);
const body = async (long) => expand(`
<button type="button" id="open" commandfor="notice" command="show-modal" style="position: fixed; inset: 12px auto auto 12px">開く</button>
<vhtml-dialog id="notice"${long ? ' style="block-size: 300px"' : ""}>
  <span slot="title">お知らせ</span>
  <p${long ? ' style="block-size: 1200px"' : ""}>本文</p>
</vhtml-dialog>
<main style="padding: 72px 16px">${Array.from({ length: 60 }, (_, i) => `<p style="block-size: 60px">背後のページ ${i + 1}</p>`).join("")}</main>`);
const full = await expand(`
<button type="button" id="open" commandfor="notice" command="show-modal" style="position: fixed; inset: 12px auto auto 12px">開く</button>
<vhtml-dialog id="notice"><span slot="title">お知らせ</span>${Array.from({ length: 40 }, (_, i) => `<p>本文 ${i + 1}</p>`).join("")}</vhtml-dialog>
<main style="padding: 72px 16px">${Array.from({ length: 60 }, (_, i) => `<p style="block-size: 60px">背後のページ ${i + 1}</p>`).join("")}</main>`);
const bodies = { short: await body(false), long: await body(true), full };
const agent = `<script>(() => {
  const page = String(Math.random()).slice(2);
  const pointers = [];
  addEventListener("pointerdown", (e) => { pointers.push([Math.round(e.clientX), Math.round(e.clientY), e.pointerType, e.target.localName]); }, { capture: true, passive: true });
  window.agent = { pointers };
  (async () => { for (;;) { try {
    const response = await fetch("/agent/next?page=" + page + "&at=" + encodeURIComponent(location.pathname + location.search));
    const { n, code } = await response.json();
    if (code === null) continue;
    let value; try { value = await (0, eval)(code); } catch (error) { value = { error: String(error) }; }
    await fetch("/agent/result?n=" + n, { method: "POST", body: JSON.stringify(value ?? null) });
  } catch { await new Promise((resolve) => { setTimeout(resolve, 200); }); } } })();
})();</script>`;
const testPage = (query) => {
  const { rule, dialog, cover } = Object.fromEntries(new URLSearchParams(query));
  return `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1${cover ? ", viewport-fit=cover" : ""}"><meta name="color-scheme" content="light dark"><title>${rule} ${dialog}</title><style>${styles[rule]}</style>${bodies[dialog]}${agent}`;
};

let poller = null;
let count = 0;
const answers = new Map();
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript" };
createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  if (url.pathname === "/agent/next") {
    const mine = { page: url.searchParams.get("page"), at: url.searchParams.get("at"), response };
    poller = mine;
    const timer = setTimeout(() => { if (poller === mine) { poller = null; response.end(JSON.stringify({ n: 0, code: null })); } }, 8000);
    response.on("close", () => { clearTimeout(timer); if (poller === mine) poller = null; });
    return;
  }
  if (url.pathname === "/agent/result") {
    let text = "";
    request.on("data", (part) => { text += part; }).on("end", () => { answers.get(Number(url.searchParams.get("n")))?.(JSON.parse(text)); response.end(); });
    return;
  }
  if (url.pathname === "/test") { response.setHeader("content-type", types[".html"]); response.end(testPage(url.search)); return; }
  // 手元のビルドは /assets を、公開しているものは /vhtml/assets を指す
  const file = join(dist, url.pathname.replace(/^\/vhtml\//, "/"));
  if (!existsSync(file) || statSync(file).isDirectory()) { response.writeHead(404).end(); return; }
  response.setHeader("content-type", types[extname(file)] ?? "application/octet-stream");
  response.end(extname(file) === ".html" ? readFileSync(file, "utf8").replace("</body>", `${agent}</body>`) : readFileSync(file));
}).listen(port);

let page = null;
/** ページの中で式を動かし、値を受け取る */
const run = async (code) => {
  const { page: at, response } = await until("ページの応答", 40_000, () => poller);
  page = at;
  poller = null;
  count += 1;
  const n = count;
  const answer = new Promise((resolve, reject) => { answers.set(n, resolve); setTimeout(() => { reject(new Error(`返事がない: ${code.slice(0, 60)}`)); }, 40_000); });
  response.end(JSON.stringify({ n, code }));
  const value = await answer;
  if (value?.error) throw new Error(value.error);
  return value;
};
const go = async (path) => {
  await run(`setTimeout(() => { location.assign(${JSON.stringify(path)}); }, 30); 0`);
  const before = page;
  const opened = () => until(`${path} が開くの`, 20_000, () => poller && poller.page !== before && poller.at === path);
  await opened().catch(async (error) => {
    if (!mac) throw error;
    say("開かないので、外から開き直す", path);
    execFileSync("xcrun", ["simctl", "openurl", udid, `http://localhost:${port}${path}`], { stdio: "inherit" });
    await opened();
  });
  await wait(400);
};

const { chromium } = mac ? {} : await import("playwright");
const browser = mac ? null : await chromium.launch();
const tab = mac ? null : await browser.newPage({ viewport: { width: 402, height: 740 }, isMobile: true, hasTouch: true });
const cdp = mac ? null : await tab.context().newCDPSession(tab);
let steps = 0;
/** 指の操作を 1 つ送る。座標は画面の左上から */
const gesture = async (kind, x, y, x2 = x, y2 = y) => {
  steps += 1;
  if (!mac) {
    if (kind === "tap") await tab.touchscreen.tap(x, y);
    if (kind === "drag") {
      const touch = (type, at) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at === null ? [] : [{ x, y: at }] });
      await touch("touchStart", y);
      for (let i = 1; i <= 10; i += 1) { await touch("touchMove", y + ((y2 - y) * i) / 10); await wait(16); }
      await touch("touchEnd", null);
    }
    return;
  }
  const mine = steps;
  writeFileSync(`${folder}/next.tmp`, JSON.stringify({ id: mine, kind, x, y, x2, y2 }));
  renameSync(`${folder}/next.tmp`, `${folder}/next.json`);
  if (kind !== "done") await until(`操作 ${kind}`, 90_000, () => existsSync(`${folder}/done-${mine}`));
};
const shot = (name) => {
  if (mac) execFileSync("xcrun", ["simctl", "io", udid, "screenshot", `${out}/${name}.png`], { stdio: "ignore" });
};
const part = async (name, check) => { try { await check(); } catch (error) { say(`${name} の途中で失敗`, String(error.message)); shot(`fail-${name}`); } };

let offset = [0, 0];
const tapAt = async (x, y) => { await gesture("tap", x + offset[0], y + offset[1]); await wait(500); };
const drag = async (x, y, by) => { await gesture("drag", x + offset[0], y + offset[1], x + offset[0], y + offset[1] + by); await wait(200); };
const boxOf = (selector, index = 0) => run(`(() => { const r = document.querySelectorAll(${JSON.stringify(selector)})[${index}].getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); })()`);
const tap = async (selector, index = 0) => { const [left, top, right, bottom] = await boxOf(selector, index); await tapAt((left + right) / 2, (top + bottom) / 2); };
const state = () => run(`(() => { const d = document.querySelector("dialog"); const e = document.activeElement; return {
  ページ: Math.round(scrollY), 見える所の上端: Math.round(visualViewport.pageTop), 高さ: innerHeight, 中: d && d.open ? Math.round(d.scrollTop) : null,
  開いている数: document.querySelectorAll("dialog:modal, :popover-open").length, フォーカス: e === document.body ? "body" : e.localName + " " + e.textContent.trim().slice(0, 12) }; })()`);
/** 動きが止まるまで待って、状態を返す */
const settled = async () => {
  let before = JSON.stringify(await state());
  for (let i = 0; i < 40; i += 1) {
    await wait(200);
    const after = JSON.stringify(await state());
    if (after === before) return JSON.parse(after);
    before = after;
  }
  return { 止まらない: true, ...JSON.parse(before) };
};

const first = `/test?rule=after&dialog=short`;
const arrived = (ms) => until("最初のページ", ms, () => poller?.at === first);
if (mac) {
  // 起動した直後は、Safari が応えないことがある。先に立ち上げ、開くまで頼み直す
  for (let i = 1; ; i += 1) {
    try {
      execFileSync("xcrun", ["simctl", "launch", udid, "com.apple.mobilesafari"], { stdio: "ignore", timeout: 40_000 });
      await wait(3000);
      execFileSync("xcrun", ["simctl", "openurl", udid, `http://localhost:${port}${first}`], { stdio: "ignore", timeout: 40_000 });
      await arrived(40_000);
      break;
    } catch (error) {
      say(`${i} 回目は開けなかった`, String(error.message).slice(0, 80));
      if (i === 5) throw error;
    }
  }
} else {
  await tab.goto(`http://localhost:${port}${first}`);
  await arrived(20_000);
}
say("最初のページが開いた", await run("[innerWidth, innerHeight, navigator.userAgent]"));
shot("start");
const log = `${out}/xcodebuild.txt`;
let tool = null;
if (mac) {
  const file = openSync(log, "w");
  tool = spawn("xcodebuild", ["test-without-building", "-project", "finger/Finger.xcodeproj", "-scheme", "Finger", "-destination", `id=${udid}`, "-derivedDataPath", process.env.DERIVED, "-parallel-testing-enabled", "NO"], { stdio: ["ignore", file, file] });
  const ended = new Promise((resolve) => { tool.on("exit", (code) => { tool = null; resolve(code); }); });
  await Promise.race([until("指を動かす道具の準備", 240_000, () => existsSync(`${folder}/ready`)), ended.then((code) => { throw new Error(`xcodebuild が ${code} で終わった`); })]).catch((error) => {
    console.log(String(error.message)); console.log(readFileSync(log, "utf8").split("\n").slice(-60).join("\n")); shot("fail-tool"); process.exit(1);
  });
  say("指を動かす道具の準備ができた", true);
}

// 画面とページの座標の差を、1 度押して測る。はじめの案内が出ていれば、それも閉じる
for (let i = 0; i < 4; i += 1) {
  await run("agent.pointers.length = 0; 0");
  await gesture("tap", 300, 420 + i * 40);
  await wait(700);
  const [pointer] = await run("agent.pointers");
  if (pointer) { offset = [300 - pointer[0], 420 + i * 40 - pointer[1]]; say("押した所", { 画面: [300, 420 + i * 40], ページ: pointer, 差: offset }); break; }
  say("押したことがページに届かない", i + 1);
  shot(`calibrate-${i + 1}`);
}

const look = (scheme) => { if (mac) execFileSync("xcrun", ["simctl", "ui", udid, "appearance", scheme]); };
/** 画面を続けて撮り、[経った秒, 上の帯, ページ, 下の帯] の明るさ（0〜255）を読む */
const bars = async (times) => {
  const start = Date.now();
  const seen = [];
  for (let i = 0; i < times; i += 1) {
    const at = ((Date.now() - start) / 1000).toFixed(1);
    if (!mac) { seen.push(at); continue; }
    execFileSync("xcrun", ["simctl", "io", udid, "screenshot", "--type=png", `${folder}/bars.png`], { stdio: "ignore" });
    const { light } = readPng(`${folder}/bars.png`);
    seen.push(`${at}s ${light(0.03, 0.05)}/${light(0.03, 0.55)}/${light(0.03, 0.985)}`);
    await wait(300);
  }
  return seen.join("  ");
};
// 開いたとき、閉じたとき、そのあと指で払ったときの、画面の上下の帯の明るさを読む
const cycle = async (name, path, opener, photo) => {
  await go(path);
  await run("scrollTo(0, 300); 0");
  await settled();
  const seen = { 閉じている: await bars(1) };
  await tap(opener);
  seen.開いた = await bars(3);
  if (photo) shot(`${name}-open`);
  await tap('dialog button[command="close"]');
  seen.閉じた = await bars(4);
  if (photo) shot(`${name}-closed`);
  await drag(200, 500, -120);
  seen.払った = await bars(1);
  say(name, seen);
};
await part("慣らし", () => cycle("慣らし", "/test?rule=plain&dialog=short", "#open", false));
for (const round of [1, 2, 3]) for (const rule of ["before", "low20", "plain", "low12", "after"]) await part(`${rule} ${round}`, () => cycle(`${rule} ${round}`, `/test?rule=${rule}&dialog=short`, "#open", round === 1 && rule !== "after"));
await part("low20-full", () => cycle("low20-full", "/test?rule=low20&dialog=full", "#open", false));
await part("low20-dark", async () => {
  look("dark");
  await wait(1500);
  await cycle("low20-dark", "/test?rule=low20&dialog=short", "#open", true);
  look("light");
});
await gesture("done", 0, 0);
if (mac) {
  await until("道具が終わるの", 60_000, () => tool === null).catch(() => { tool?.kill(); });
  console.log(readFileSync(log, "utf8").split("\n").filter((line) => /error|Test (Case|Suite)|Executed|SUCCEEDED|FAILED/.test(line)).slice(-12).join("\n"));
} else await browser.close();
process.exit(0);
