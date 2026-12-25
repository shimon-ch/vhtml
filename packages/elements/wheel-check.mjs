// 一時的な確認: WebDriver ではホイールを回せないので、OS のスクロールの操作を Safari へ送り、背後のページが動かないかを見る
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { expand } from "./tests/expand.ts";

const css = ["tokens", "base"].map((name) => readFileSync(`../css/src/${name}.css`, "utf8")).join("\n");
const body = await expand(`
<button type="button" commandfor="notice" command="show-modal">開く</button>
<vhtml-dialog id="notice" style="block-size: 300px">
  <span slot="title">お知らせ</span>
  <p style="block-size: 1500px">長い本文</p>
</vhtml-dialog>
<p style="block-size: 6000px; background: repeating-linear-gradient(#ddd 0 100px, #fff 100px 200px)">背後のページ</p>`);
const withoutRules = css.replaceAll("overscroll-behavior: contain;", "");
let state = null;
const html = (query) => `<!doctype html><html lang="ja"><meta charset="utf-8"><title>${query}</title><style>${query.includes("norule") ? withoutRules : css}</style>${body}
<script>
if (${query.includes("open")}) notice.showModal();
const box = notice.getBoundingClientRect();
const report = () => fetch("/state", { method: "POST", body: JSON.stringify({
  query: ${JSON.stringify("")} + location.search, page: Math.round(scrollY), dialog: Math.round(notice.scrollTop),
  chrome: [screenX, screenY, outerWidth, outerHeight, innerWidth, innerHeight],
}) }).finally(() => setTimeout(report, 80));
report();
</script>`;
createServer((request, response) => {
  if (request.url === "/state") {
    let text = "";
    request.on("data", (part) => { text += part; }).on("end", () => { state = JSON.parse(text); response.end("ok"); });
    return;
  }
  response.setHeader("content-type", "text/html; charset=utf-8");
  response.end(request.url.startsWith("/?") ? html(request.url.slice(2)) : "");
}).listen(4600);

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
writeFileSync("scroll.swift", `
import CoreGraphics
import Foundation
let a = CommandLine.arguments.dropFirst().compactMap { Double($0) }
let at = CGPoint(x: a[0], y: a[1])
CGWarpMouseCursorPosition(at)
CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: at, mouseButton: .left)?.post(tap: .cghidEventTap)
usleep(200_000)
for _ in 0..<60 {
  let e = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: -60, wheel2: 0, wheel3: 0)
  e?.location = at
  e?.post(tap: .cghidEventTap)
  usleep(12_000)
}
`);
if (process.platform !== "darwin") { console.log("予行: 状態の受け口だけ確かめる"); await wait(12000); console.log(JSON.stringify(state)); process.exit(0); }
execFileSync("swiftc", ["-O", "scroll.swift", "-o", "scroll-tool"], { stdio: "inherit" });
try { execFileSync("killall", ["Safari"], { stdio: "ignore" }); } catch { /* 動いていなければ、それでよい */ }
await wait(1500);
let run = 0;
for (const [query, where] of [["closed", "center"], ["open", "center"], ["open", "backdrop"], ["open-norule", "center"], ["open-norule", "backdrop"]]) {
  run += 1;
  state = null;
  execFileSync("open", ["-a", "Safari", `http://localhost:4600/?${query}&${run}`]);
  for (let i = 0; i < 100 && !state?.query.startsWith(`?${query}&${run}`); i += 1) await wait(100);
  await wait(700);
  if (state === null) { console.log(`- ${query} ${where}: 開けなかった`); continue; }
  const [x, y, , outerHeight, innerWidth, innerHeight] = state.chrome;
  const top = y + (outerHeight - innerHeight);
  const point = where === "center" ? [x + innerWidth / 2, top + innerHeight / 2] : [x + 40, top + innerHeight - 40];
  execFileSync("./scroll-tool", point.map((n) => String(Math.round(n))));
  await wait(900);
  console.log(`- ${query} の ${where} で回したあと: ${JSON.stringify(state)} 位置 ${point.map(Math.round)}`);
  execFileSync("screencapture", ["-x", `${process.argv[2]}/wheel-${run}-${query}-${where}.png`]);
}
process.exit(0);
