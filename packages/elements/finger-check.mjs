// 一時的な確認: iPhone のシミュレーターの Safari に、XCUITest から指の操作を送り、部品の開閉と、モーダルの背後のページを見る
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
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
const read = (name) => readFileSync(`../css/src/${name}.css`, "utf8");
const css = read("vhtml").replace(/@import url\("\.\/(\w+)\.css"\) layer\(([\w.-]+)\);/g, (_, name, layer) => `@layer ${layer} {\n${read(name)}\n}`);
if (css.includes("@import")) throw new Error("取り込みが残っている");
const none = "html { scrollbar-gutter: auto } html:has(dialog:modal) { overflow: visible }";
const rules = { new: "", none, old: `${none} dialog:modal { overscroll-behavior: contain } dialog::backdrop { overflow: hidden; overscroll-behavior: contain }` };
const body = async (long) => expand(`
<button type="button" id="open" commandfor="notice" command="show-modal" style="position: fixed; inset: 12px auto auto 12px">開く</button>
<vhtml-dialog id="notice"${long ? ' style="block-size: 300px"' : ""}>
  <span slot="title">お知らせ</span>
  <p${long ? ' style="block-size: 1200px"' : ""}>本文</p>
</vhtml-dialog>
<main style="padding: 72px 16px">${Array.from({ length: 60 }, (_, i) => `<p style="block-size: 60px">背後のページ ${i + 1}</p>`).join("")}</main>`);
const bodies = { short: await body(false), long: await body(true) };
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
  const { rule, dialog } = Object.fromEntries(new URLSearchParams(query));
  return `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>${rule} ${dialog}</title><style>${css}</style><style>${rules[rule]}</style>${bodies[dialog]}${agent}`;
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
  await until(`${path} が開くの`, 40_000, () => poller && poller.page !== before && poller.at === path);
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

const first = `/test?rule=new&dialog=short`;
if (mac) execFileSync("xcrun", ["simctl", "openurl", udid, `http://localhost:${port}${first}`], { stdio: "inherit" });
else await tab.goto(`http://localhost:${port}${first}`);
await until("最初のページ", 180_000, () => poller?.at === first);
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

await part("dialog", async () => {
  await go("/vhtml/pages/dialog.html");
  say("見本サイトの dialog", await settled());
  await tap('button[command="show-modal"]');
  say("開くボタンを押したあと", await settled());
  shot("site-dialog-open");
  await tap('dialog button[command="close"]');
  say("閉じるボタンを押したあと", await settled());
  await tap('button[command="show-modal"]');
  const [, top] = await boxOf("dialog");
  await tapAt(60, Math.max(40, top / 2));
  say("もう一度開き、外側を押したあと（closedby なし）", await settled());
});
await part("閉じているとき", async () => {
  await go(first);
  await run("scrollTo(0, 300); 0");
  await drag(200, 560, -250);
  say("閉じているとき、下から上へ払ったあと（300 から）", await settled());
});
await part("背後のスクロール", async () => {
  for (const rule of ["none", "old", "new"]) for (const dialog of ["short", "long"]) {
    await go(`/test?rule=${rule}&dialog=${dialog}`);
    await run("scrollTo(0, 300); 0");
    await tap("#open");
    await run('document.querySelector("dialog").scrollTop = 1e6; 0');
    const seen = { はじめ: await settled() };
    const [, top, , bottom] = await boxOf("dialog");
    if (rule === "new") shot(`new-${dialog}-open`);
    const short = ({ ページ, 見える所の上端, 中 }) => [ページ, 見える所の上端, 中];
    await drag(200, bottom - 24, -220);
    seen["中を上へ"] = short(await settled());
    await run("scrollTo(0, 300); 0");
    const below = Math.min(bottom + 110, seen.はじめ.高さ - 70);
    await drag(200, below, -240);
    seen["下の背景を上へ"] = short(await settled());
    await run("scrollTo(0, 300); 0");
    await drag(200, Math.max(60, top - 130), 240);
    seen["上の背景を下へ"] = short(await settled());
    say(`${rule} ${dialog} [ページ, 見える所の上端, 中]`, seen);
  }
});
await part("先に払ってから開く", async () => {
  for (const rule of ["old", "new"]) {
    await go(`/test?rule=${rule}&dialog=short`);
    await drag(200, 600, -350);
    await drag(200, 600, -350);
    const seen = { 払ったあと: await settled() };
    await tap("#open");
    seen.開いたあと = await settled();
    if (rule === "new") shot("new-scrolled-open");
    const [, top, , bottom] = await boxOf("dialog");
    await drag(200, Math.min(bottom + 110, seen.開いたあと.高さ - 70), -240);
    seen["背景を上へ"] = await settled();
    await drag(200, Math.max(60, top - 130), 240);
    seen["背景を下へ"] = await settled();
    await run('document.querySelector("dialog").close(); 0');
    seen.閉じたあと = await settled();
    say(`${rule} 先に払ってから開く`, seen);
  }
});
await part("popover", async () => {
  await go("/vhtml/pages/popover.html");
  await tap("button[popovertarget]");
  say("popover を押したあと", await settled());
  shot("site-popover-open");
  await tap("button[popovertarget]");
  say("popover をもう一度押したあと", await settled());
  await tap("button[popovertarget]");
  const [left, , , bottom] = await boxOf("h1");
  await tapAt(left + 250, bottom - 10);
  say("popover を開き、外側を押したあと", await settled());
});
await part("accordion", async () => {
  await go("/vhtml/pages/accordion.html");
  const opened = () => run('[...document.querySelectorAll("details")].map((d) => d.open)');
  const seen = [await opened()];
  await tap("summary", 1);
  seen.push(await opened());
  await tap("summary", 1);
  seen.push(await opened());
  say("accordion のはじめ、2 番目を押したあと、もう一度押したあと", seen);
});
await part("color-scheme", async () => {
  await go("/vhtml/pages/color-scheme.html");
  await tap('input[type=radio][value="dark"]');
  const scheme = () => run("getComputedStyle(document.documentElement).colorScheme");
  const seen = [await scheme()];
  shot("site-color-scheme-dark");
  await go("/vhtml/pages/color-scheme.html");
  seen.push(await scheme());
  say("暗いを選んだあと、読み込み直したあと", seen);
});
await gesture("done", 0, 0);
if (mac) {
  await until("道具が終わるの", 60_000, () => tool === null).catch(() => { tool?.kill(); });
  console.log(readFileSync(log, "utf8").split("\n").filter((line) => /error|Test (Case|Suite)|Executed|SUCCEEDED|FAILED/.test(line)).slice(-12).join("\n"));
} else await browser.close();
process.exit(0);
