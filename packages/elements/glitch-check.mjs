// 一時的な確認: 開き終わりに、濃さが一瞬戻ることがあるかを、本物の Safari で数える
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { expand } from "./tests/expand.ts";
import { styles } from "./styles.mjs";
const where = process.argv[2];
const dialog = await expand(`<vhtml-dialog id="notice"><span slot="title">お知らせ</span><p>本文</p></vhtml-dialog>`);
const popover = await expand(`<vhtml-popover id="p"><p>本文</p></vhtml-popover>`);
const page = (css, body) => `<!doctype html><html lang="ja"><meta charset="utf-8"><title>t</title><style>${css}</style>${body}`;
const cases = { "前の CSS": page(styles.before, dialog), "直した CSS": page(styles.after, dialog), "背景は動かさない": page(styles.plain, dialog), popover: page(styles.after, popover) };
const inner = `
// ページの中で動く。iframe を読み込んだ直後にダイアログを開き、濃さが途中で戻った回を数える
window.countGlitches = async (srcdoc, times, lanes) => {
  const bad = []; let done = 0;
  const one = () => new Promise((resolve) => {
    const frame = document.createElement("iframe"); frame.style.cssText = "inline-size: 100%; block-size: 300px; border: 0"; frame.srcdoc = srcdoc;
    frame.onload = () => {
      const w = frame.contentWindow, doc = frame.contentDocument, d = doc.querySelector("dialog, [popover]"); const start = w.performance.now(); if (d.showModal) d.showModal(); else d.showPopover(); let last = [0, 0]; let found = null;
      const step = () => {
        const t = Math.round(w.performance.now() - start); const now = [Number(w.getComputedStyle(d, "::backdrop").opacity), Number(w.getComputedStyle(d).opacity)];
        if (now[0] < last[0] - 0.02 || now[1] < last[1] - 0.02) found ??= [t, ...now.map((v) => v.toFixed(2)), last.map((v) => v.toFixed(2)).join("/")];
        last = now;
        if (t < 260) w.requestAnimationFrame(step); else { frame.remove(); resolve(found); }
      };
      w.requestAnimationFrame(step);
    };
    document.body.append(frame);
  });
  await Promise.all(Array.from({ length: lanes }, async () => { while (done < times) { done += 1; const found = await one(); if (found) bad.push(found); } }));
  return { 回数: done, 戻った回数: bad.length, 例: bad.slice(0, 5) };
};

(async () => {
  const post = (value) => fetch("/result", { method: "POST", body: JSON.stringify(value) });
  await post({ 始め: navigator.userAgent, 見えている: document.visibilityState });
  for (const [name, html] of Object.entries(await (await fetch("/cases")).json())) for (const [times, lanes] of [[240, 3], [50, 1]]) {
    const start = performance.now();
    const value = await window.countGlitches(html, times * ${process.env.SCALE ?? 1}, lanes);
    await post({ 場合: name, 並び: lanes, ...value, 秒: Math.round((performance.now() - start) / 1000) });
  }
  await post({ 終わり: true });
})();`;
let finish;
const finished = new Promise((resolve) => { finish = resolve; });
createServer((request, response) => {
  if (request.url === "/result") {
    let text = "";
    request.on("data", (part) => { text += part; }).on("end", () => { response.end(); console.log(`- ${text}`); if (JSON.parse(text).終わり) finish(0); });
    return;
  }
  response.setHeader("content-type", request.url === "/cases" ? "application/json" : "text/html; charset=utf-8");
  response.end(request.url === "/cases" ? JSON.stringify(cases) : `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>count</title><body><script>${inner}</script>`);
}).listen(4988);
const address = "http://localhost:4988/";
if (where === "mac") execFileSync("open", ["-a", "Safari", address]);
if (where === "ios") execFileSync("xcrun", ["simctl", "openurl", process.env.UDID, address]);
if (where === "here") { const { webkit } = await import("playwright"); const browser = await webkit.launch(); const tab = await browser.newPage(); await tab.goto(address); }
setTimeout(() => { console.log("- 時間切れ"); finish(1); }, 330_000);
process.exit(await finished);
