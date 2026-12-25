// 一時的な確認: 公開している見本サイトを、実際のブラウザで開いて操作する
import { mkdirSync } from "node:fs";
import { Key, remote } from "webdriverio";

const [base, out] = process.argv.slice(2);
const mac = process.platform === "darwin";
mkdirSync(out, { recursive: true });
const browser = await remote({
  logLevel: "error",
  capabilities: mac
    ? { browserName: "safari", "wdio:enforceWebDriverClassic": true }
    : {
        browserName: "chrome",
        "wdio:enforceWebDriverClassic": true,
        "goog:chromeOptions": { binary: "/tmp/pwb3/chromium-1260/chrome-linux64/chrome", args: ["no-sandbox", "headless=new"] },
        "wdio:chromedriverOptions": { binary: "/tmp/safari/cd/chromedriver-linux64/chromedriver" },
      },
});
console.log("ブラウザ", browser.capabilities.browserName, browser.capabilities.browserVersion);
console.log("UA", await browser.execute(() => navigator.userAgent));
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const say = (what, value) => console.log(`- ${what}: ${JSON.stringify(value)}`);
const focused = () => browser.execute(() => { const e = document.activeElement; return `${e.localName}${e.type ? `[${e.type}]` : ""} ${e.textContent.trim().replace(/\s+/g, " ").slice(0, 24)}`; });
const shot = async (name) => { await wait(350); await browser.saveScreenshot(`${out}/${name}.png`); };
const open = async (page) => { await browser.url(base + page); await wait(300); };

await browser.setWindowSize(800, 1000);
say("対応", await browser.execute(() => ({
  commandfor: "commandForElement" in HTMLButtonElement.prototype,
  closedby: "closedBy" in HTMLDialogElement.prototype,
  popover: "popover" in HTMLElement.prototype,
  hint: (() => { const e = document.createElement("div"); e.popover = "hint"; return e.popover; })(),
  interpolateSize: CSS.supports("interpolate-size", "allow-keywords"),
  detailsContent: CSS.supports("selector(::details-content)"),
  startingStyle: "CSSStartingStyleRule" in window,
  lightDark: CSS.supports("color", "light-dark(red, blue)"),
  overlay: CSS.supports("transition-property", "overlay"),
  cornerShape: CSS.supports("corner-shape", "squircle"),
  customizableSelect: CSS.supports("appearance", "base-select"),
  fieldSizing: CSS.supports("field-sizing", "content"),
})));

const pages = ["index", "pages/css", "pages/accordion", "pages/dialog", "pages/popover", "pages/color-scheme"];
for (const page of pages) {
  await open(`${page}.html`);
  const name = page.replace("pages/", "");
  say(`${name} 横にはみ出す量`, await browser.execute(() => document.documentElement.scrollWidth - document.documentElement.clientWidth));
  await shot(`${name}-light`);
  await browser.execute(() => { document.documentElement.style.colorScheme = "dark"; });
  await shot(`${name}-dark`);
}

console.log("## dialog");
await open("pages/dialog.html");
const opener = await browser.$('button[command="show-modal"]');
await opener.click();
await shot("dialog-open");
say("モーダルで開いた", await browser.execute(() => document.querySelector("dialog").matches(":modal")));
say("最初のフォーカス", await focused());
const walk = async (keys) => { const seen = []; for (let i = 0; i < 4; i += 1) { await browser.keys(keys); seen.push(await focused()); } return seen; };
say("Tab", await walk([Key.Tab]));
say("Option+Tab", await walk([Key.Alt, Key.Tab]));
await browser.keys([Key.Escape]);
await wait(350);
say("Esc で閉じた", await browser.execute(() => !document.querySelector("dialog").open));
say("閉じたあとのフォーカス", await focused());

console.log("## 閉じたあとのフォーカス");
for (const [page, selector] of [["dialog", 'button[command="show-modal"]'], ["popover", "button[popovertarget]"]]) {
  for (const how of ["マウス", "キーボード"]) {
    await open(`pages/${page}.html`);
    if (how === "マウス") await (await browser.$(selector)).click();
    else {
      await browser.execute((css) => { document.querySelector(css).focus(); }, selector);
      await browser.keys([Key.Enter]);
    }
    await wait(350);
    const opened = await browser.execute(() => document.querySelectorAll("dialog:modal, :popover-open").length);
    const inside = await focused();
    await browser.keys([Key.Escape]);
    await wait(350);
    const closed = await browser.execute(() => document.querySelectorAll("dialog:modal, :popover-open").length === 0);
    const after = await focused();
    await browser.keys(mac ? [Key.Alt, Key.Tab] : [Key.Tab]);
    say(`${page} を${how}で開いて Esc`, { opened, inside, closed, after, next: await focused() });
  }
}

console.log("## popover");
await open("pages/popover.html");
await (await browser.$("button[popovertarget], button[command='toggle-popover']")).click();
await shot("popover-open");
say("開いた", await browser.execute(() => document.querySelectorAll(":popover-open").length));
await browser.keys([Key.Escape]);
await wait(350);
say("Esc で閉じた", await browser.execute(() => document.querySelectorAll(":popover-open").length === 0));

console.log("## accordion");
await open("pages/accordion.html");
const states = () => browser.execute(() => [...document.querySelectorAll("details")].map((d) => d.open));
say("はじめ", await states());
for (const index of [1, 0]) { await (await browser.$$("summary"))[index].click(); await wait(350); say(`${index + 1} 番目の見出しを押したあと`, await states()); }
await shot("accordion-open");

console.log("## color-scheme");
await open("pages/color-scheme.html");
const scheme = () => browser.execute(() => ({ scheme: getComputedStyle(document.documentElement).colorScheme, background: getComputedStyle(document.body).backgroundColor, checked: document.querySelector("input[type=radio]:checked")?.value }));
say("はじめ", await scheme());
await (await browser.$('input[type=radio][value="dark"]')).click();
await shot("color-scheme-dark-chosen");
say("暗いを選んだあと", await scheme());
await open("pages/color-scheme.html");
say("読み込み直したあと", await scheme());
await open("index.html");
say("別のページ", await scheme());
await browser.deleteSession();
