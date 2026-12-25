// 一時的な確認: iPhone のシミュレーターの Safari で、公開している見本サイトを開いて操作する
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const mac = process.platform === "darwin";
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const port = 4466;
const driver = mac
  ? spawn("safaridriver", ["--port", String(port)], { stdio: "inherit" })
  : spawn("/tmp/safari/cd/chromedriver-linux64/chromedriver", [`--port=${port}`], { stdio: "ignore" });
/** 起動したばかりのシミュレーターと同じ機械なので、準備ができるまで待つ */
const deadline = Date.now() + 120_000;
for (;;) {
  try { await fetch(`http://localhost:${port}/status`, { signal: AbortSignal.timeout(10_000) }); break; }
  catch (error) { if (Date.now() > deadline) throw error; await wait(500); }
}
console.log("ドライバーの準備ができた");
const call = async (method, path, body) => {
  const response = await fetch(`http://localhost:${port}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
    signal: AbortSignal.timeout(150_000),
  });
  const { value } = await response.json();
  if (value?.error) throw new Error(`${path}: ${value.error}: ${value.message}`);
  return value;
};
const { sessionId, capabilities } = await call("POST", "/session", {
  capabilities: {
    alwaysMatch: mac
      ? { browserName: "safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceUDID": process.env.UDID }
      : { browserName: "chrome", "goog:chromeOptions": { binary: "/tmp/pwb3/chromium-1260/chrome-linux64/chrome", args: ["no-sandbox", "headless=new"], mobileEmulation: { deviceMetrics: { width: 402, height: 800, pixelRatio: 2, touch: true } } } },
  },
});
const s = `/session/${sessionId}`;
const run = (script, ...args) => call("POST", `${s}/execute/sync`, { script: `return (${script}).apply(null, arguments)`, args });
const say = (what, value) => console.log(`- ${what}: ${JSON.stringify(value)}`);
const open = async (page) => { await call("POST", `${s}/url`, { url: base + page }); await wait(400); };
const shot = async (name) => { await wait(400); writeFileSync(`${out}/${name}.png`, Buffer.from(await call("GET", `${s}/screenshot`), "base64")); };
const tap = async (css, index = 0) => {
  const found = await call("POST", `${s}/elements`, { using: "css selector", value: css });
  await call("POST", `${s}/element/${Object.values(found[index])[0]}/click`);
  await wait(450);
};
const finger = async (steps) => {
  await call("POST", `${s}/actions`, { actions: [{ type: "pointer", id: "finger", parameters: { pointerType: "touch" }, actions: steps }] });
  await call("DELETE", `${s}/actions`);
};
const tapAt = async (x, y) => {
  await finger([{ type: "pointerMove", duration: 0, x, y }, { type: "pointerDown", button: 0 }, { type: "pause", duration: 60 }, { type: "pointerUp", button: 0 }]);
  await wait(500);
};
const swipeUp = async (x, y, by) => {
  await finger([{ type: "pointerMove", duration: 0, x, y }, { type: "pointerDown", button: 0 }, { type: "pause", duration: 40 }, { type: "pointerMove", duration: 300, x, y: y - by }, { type: "pointerUp", button: 0 }]);
  await wait(mac ? 1000 : 250);
};
/** 1 つの確認が失敗しても、残りを続ける */
const part = async (name, check) => { try { await check(); } catch (error) { console.log(`- ${name}: 失敗 ${error.message}`); } };
const focused = () => run(() => { const e = document.activeElement; return `${e.localName} ${e.textContent.trim().replace(/\s+/g, " ").slice(0, 16)}`; });
const opened = () => run(() => document.querySelectorAll("dialog:modal, :popover-open").length);

console.log("ブラウザ", JSON.stringify(capabilities));
console.log("UA", await run(() => navigator.userAgent));
for (const page of ["index", "pages/css", "pages/accordion", "pages/dialog", "pages/popover", "pages/color-scheme"]) {
  await open(`${page}.html`);
  const name = page.replace("pages/", "");
  say(`${name} 幅と、横にはみ出す量`, await run(() => [innerWidth, document.documentElement.scrollWidth - document.documentElement.clientWidth]));
  await shot(`ios-${name}`);
}
say("対応", await run(() => ({
  commandfor: "commandForElement" in HTMLButtonElement.prototype,
  closedby: "closedBy" in HTMLDialogElement.prototype,
  hint: (() => { const e = document.createElement("div"); e.popover = "hint"; return e.popover; })(),
  interpolateSize: CSS.supports("interpolate-size", "allow-keywords"),
  lightDark: CSS.supports("color", "light-dark(red, blue)"),
  cornerShape: CSS.supports("corner-shape", "squircle"),
})));
const boxOf = (css) => run((selector) => { const r = document.querySelector(selector).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight].map(Math.round); }, css);

await part("dialog", async () => {
  await open("pages/dialog.html");
  await tap('button[command="show-modal"]');
  say("dialog 開いた、フォーカス", [await opened(), await focused()]);
  await shot("ios-dialog-open");
  await tap('dialog button[command="close"]');
  say("dialog 閉じるボタンで閉じたあと、フォーカス", [await opened(), await focused()]);
});
await part("dialog の外側", async () => {
  await open("pages/dialog.html");
  await tap('button[command="show-modal"]');
  const [, top] = await boxOf("dialog");
  await tapAt(60, Math.round(top / 2));
  say("closedby なし。外側を押したあと開いている数", await opened());
  await open("pages/dialog.html");
  await run(() => { document.querySelector("dialog").setAttribute("closedby", "any"); });
  await tap('button[command="show-modal"]');
  await tapAt(60, Math.round(top / 2));
  say('closedby="any"。外側を押したあと開いている数', await opened());
});
await part("背後のスクロール", async () => {
  const off = "dialog:modal, dialog::backdrop { overscroll-behavior: auto !important }";
  const lock = `${off} html { scrollbar-gutter: stable } html:has(dialog:modal) { overflow: hidden !important }`;
  const rules = { current: "", none: off, lock };
  const prepare = async (css, long) => {
    await open("pages/dialog.html");
    await run((extra, tallDialog) => {
      const tall = document.createElement("p");
      tall.style.blockSize = "3000px";
      tall.textContent = "背後のページ";
      document.body.append(tall);
      if (tallDialog) {
        const dialog = document.querySelector("dialog");
        dialog.style.blockSize = "300px";
        const text = document.createElement("p");
        text.style.blockSize = "900px";
        text.textContent = "長い本文";
        text.tabIndex = -1;
        text.autofocus = true;
        dialog.querySelector("h2").after(text);
      }
      const style = document.createElement("style");
      style.textContent = extra;
      document.head.append(style);
      scrollTo(0, 0);
    }, css, long);
  };
  const state = () => run(() => [Math.round(scrollY), Math.round(document.querySelector("dialog").scrollTop)]);
  await prepare("", false);
  await swipeUp(200, 500, 300);
  say("閉じているとき、ページを払ったあと [ページ, 中]", await state());
  for (const [name, css] of Object.entries(rules)) for (const long of [false, true]) {
    await prepare(css, long);
    await tap('button[command="show-modal"]');
    const [, top, , bottom, , height] = await boxOf("dialog");
    const seen = { はじめ: await state() };
    await swipeUp(200, Math.round((bottom + height) / 2) + 60, 120);
    seen.背景を払う = await state();
    await run(() => { scrollTo(0, 0); });
    for (let count = 0; count < (long ? 5 : 2); count += 1) await swipeUp(200, bottom - 25, Math.min(200, bottom - top - 40));
    seen.中を払う = await state();
    say(`${name} ${long ? "長い" : "短い"}`, seen);
  }
  for (const [name, css] of Object.entries(rules)) {
    await prepare(css, false);
    await swipeUp(200, 600, 350);
    await swipeUp(200, 600, 350);
    const seen = { ページを払ったあと: [...await state(), await run(() => innerHeight)] };
    await run(() => { document.querySelector("dialog").showModal(); });
    await wait(400);
    seen.開いた = [...await state(), await run(() => innerHeight)];
    const [, , , bottom, , height] = await boxOf("dialog");
    await swipeUp(200, Math.round((bottom + height) / 2) + 60, 150);
    await swipeUp(200, Math.round((bottom + height) / 2) + 60, 150);
    seen.背景を払う = await state();
    await swipeUp(200, bottom - 25, 60);
    seen.中を払う = await state();
    say(`${name} 先にページを払ってから開く [ページ, 中, 高さ]`, seen);
  }
  await prepare(rules.lock, false);
  say("lock: 400px 送ってから開いて閉じたときのページの位置", await run(() => {
    scrollTo(0, 400);
    const dialog = document.querySelector("dialog");
    const seen = [Math.round(scrollY)];
    dialog.showModal();
    seen.push(Math.round(scrollY), document.documentElement.getBoundingClientRect().width);
    dialog.close();
    seen.push(Math.round(scrollY));
    return seen;
  }));
});
await part("popover", async () => {
  await open("pages/popover.html");
  await tap("button[popovertarget]");
  say("popover 開いた", await opened());
  await shot("ios-popover-open");
  await tap("button[popovertarget]");
  say("popover もう一度押したあと", await opened());
  await tap("button[popovertarget]");
  await tapAt(200, 40);
  say("popover 外側を押したあと", await opened());
  await run(() => { document.querySelector("[popover]").popover = "hint"; });
  await tap("button[popovertarget]");
  const count = await opened();
  await tapAt(200, 40);
  say('popover="hint" 開いた、外側を押したあと', [count, await opened()]);
});
await part("accordion", async () => {
  await open("pages/accordion.html");
  const states = () => run(() => [...document.querySelectorAll("details")].map((d) => d.open));
  const seen = [await states()];
  await tap("summary", 1);
  seen.push(await states());
  say("accordion はじめと、2 番目を押したあと", seen);
});
await part("color-scheme", async () => {
  await open("pages/color-scheme.html");
  await tap('input[type=radio][value="dark"]');
  await shot("ios-color-scheme-dark");
  const scheme = () => run(() => getComputedStyle(document.documentElement).colorScheme);
  const chosen = await scheme();
  await open("pages/color-scheme.html");
  say("color-scheme 暗いを選んだあと、読み込み直したあと", [chosen, await scheme()]);
});
await call("DELETE", s);
driver.kill();
