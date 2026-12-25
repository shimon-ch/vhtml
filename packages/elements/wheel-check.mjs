// 一時的な確認: OS のスクロールとキーの操作を Safari へ送り、モーダルの背後のページが動くかを、規則ごとに見る
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { expand } from "./tests/expand.ts";

const css = ["reset", "tokens", "base"].map((name) => readFileSync(`../css/src/${name}.css`, "utf8")).join("\n");
const old = "html { scrollbar-gutter: auto } html:has(dialog:modal) { overflow: visible } dialog:modal { overscroll-behavior: contain } dialog::backdrop { overflow: hidden; overscroll-behavior: contain }";
const rules = { new: "", old, nogutter: "html { scrollbar-gutter: auto }" };
const body = async (long) => expand(`
<button type="button" commandfor="notice" command="show-modal">開く</button>
<vhtml-dialog id="notice"${long ? ' style="block-size: 300px"' : ""}>
  <span slot="title">お知らせ</span>
  <p${long ? ' style="block-size: 1500px"' : ""}>本文</p>
</vhtml-dialog>
<p id="mid" style="block-size: 6000px; inline-size: 400px; margin-inline: auto">背後のページ</p>`);
const bodies = { short: await body(false), long: await body(true) };
let want = "?rule=new&dialog=closed&id=0";
let state = null;
const html = (query) => {
  const { rule, dialog } = Object.fromEntries(new URLSearchParams(query));
  if (rule === "plain") return `<!doctype html><title>plain</title><h1 style="color:red">PLAIN TEXT</h1><p>vhtml を使わない、ただの文章</p>`;
  return `<!doctype html><html lang="ja"><meta charset="utf-8"><title>${rule} ${dialog}</title><style>${css}${rules[rule]}</style>${bodies[dialog === "long" ? "long" : "short"]}
<script>
const left = () => mid.getBoundingClientRect().left;
scrollTo(0, 300);
const closedLeft = left();
if (${dialog !== "closed"}) notice.showModal();
const report = async () => {
  const response = await fetch("/state", { method: "POST", body: JSON.stringify({
    query: location.search, page: Math.round(scrollY), dialog: Math.round(notice.scrollTop), shift: left() - closedLeft,
    chrome: [screenX, screenY, outerWidth, outerHeight, innerWidth, innerHeight], bar: innerWidth - document.documentElement.clientWidth,
  }) });
  const next = await response.text();
  if (next === location.search) setTimeout(report, 50); else location.replace("/" + next);
};
report();
</script>`;
};
createServer((request, response) => {
  if (request.url === "/state") {
    let text = "";
    request.on("data", (part) => { text += part; }).on("end", () => { state = JSON.parse(text); response.end(want); });
    return;
  }
  response.setHeader("content-type", "text/html; charset=utf-8");
  response.end(request.url.startsWith("/?") ? html(request.url.slice(1)) : "");
}).listen(4600);

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const mac = process.platform === "darwin";
writeFileSync("send.swift", `
import CoreGraphics
import Foundation
let a = CommandLine.arguments
if a[1] == "key" {
  let code = CGKeyCode(UInt16(a[2])!)
  CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: true)?.post(tap: .cghidEventTap)
  usleep(40_000)
  CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: false)?.post(tap: .cghidEventTap)
} else {
  let at = CGPoint(x: Double(a[2])!, y: Double(a[3])!)
  CGWarpMouseCursorPosition(at)
  CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: at, mouseButton: .left)?.post(tap: .cghidEventTap)
  usleep(150_000)
  for _ in 0..<40 {
    let e = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: -60, wheel2: 0, wheel3: 0)
    e?.location = at
    e?.post(tap: .cghidEventTap)
    usleep(8_000)
  }
}
`);
if (mac) {
  execFileSync("swiftc", ["-O", "send.swift", "-o", "send-tool"], { stdio: "inherit" });
  try { execFileSync("killall", ["Safari"], { stdio: "ignore" }); } catch { /* 動いていなければ、それでよい */ }
  await wait(1500);
  execFileSync("open", ["-a", "Safari", `http://localhost:4600/${want}`]);
}
for (let i = 0; i < 300 && state === null; i += 1) await wait(100);
if (state === null) { console.log("開けなかった"); process.exit(1); }
await wait(1500);
let id = 0;
const measure = async (rule, dialog, act) => {
  id += 1;
  want = `?rule=${rule}&dialog=${dialog}&id=${id}`;
  for (let i = 0; i < 100 && state.query !== want; i += 1) await wait(50);
  await wait(500);
  const before = state;
  const [x, y, , outerHeight, innerWidth, innerHeight] = state.chrome;
  const top = y + (outerHeight - innerHeight);
  if (mac) {
    if (act === "PageDown") execFileSync("./send-tool", ["key", "121"]);
    else {
      const point = act === "中" ? [x + innerWidth / 2, top + innerHeight / 2] : [x + 40, top + innerHeight - 40];
      execFileSync("./send-tool", ["wheel", ...point.map((n) => String(Math.round(n)))]);
    }
  }
  await wait(700);
  const after = state;
  return `${after.query === want ? "" : "（ページが違う）"}ページ ${before.page}→${after.page} 中 ${before.dialog}→${after.dialog} 横のずれ ${after.shift} バー ${after.bar}`;
};
console.log(`- 窓 ${JSON.stringify(state.chrome)} スクロールバーの幅 ${state.bar}`);
console.log(`- 閉じている、ページの上でホイール: ${await measure("new", "closed", "中")}`);
console.log(`- 閉じている、PageDown: ${await measure("new", "closed", "PageDown")}`);
for (const rule of ["old", "nogutter", "new"]) for (const dialog of ["short", "long"]) for (const act of ["中", "背景", "PageDown"]) {
  console.log(`- ${rule} ${dialog} ${act}: ${await measure(rule, dialog, act)}`);
}
if (mac) {
  execFileSync("screencapture", ["-x", `${process.argv[2]}/wheel-last.png`]);
  execFileSync("open", ["-a", "Safari", "http://localhost:4600/?rule=plain"]);
  await wait(3000);
  execFileSync("screencapture", ["-x", `${process.argv[2]}/plain.png`]);
}
process.exit(0);
