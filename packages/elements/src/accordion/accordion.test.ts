import { beforeEach, describe, expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import { assetBytes, expand, layoutShiftOf, render, squash } from "../../tests/browser.ts";

const faq = `
<vhtml-accordion name="faq" open>
  <h3 slot="summary">質問 1</h3>
  <p>答え 1</p>
</vhtml-accordion>
<vhtml-accordion name="faq">
  <h3 slot="summary">質問 2</h3>
  <p>答え 2</p>
</vhtml-accordion>`;

function items(): HTMLDetailsElement[] {
  return [...document.querySelectorAll("details")];
}

function summaryOf(details: HTMLDetailsElement): HTMLElement {
  const summary = details.querySelector("summary");
  if (!summary) throw new Error("summary がない");
  return summary;
}

beforeEach(() => {
  render("");
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
});

describe("構造", () => {
  test("出力の根は <details data-vhtml=accordion> で、参照名 vhtml-accordion は残らない", async () => {
    const html = await expand(faq);
    expect(squash(html)).toBe(
      '<details name="faq" open="" data-vhtml="accordion"><summary><h3>質問 1</h3></summary><p>答え 1</p></details>' +
        '<details name="faq" data-vhtml="accordion"><summary><h3>質問 2</h3></summary><p>答え 2</p></details>',
    );
    render(html);
    expect(document.querySelector("vhtml-accordion")).toBeNull();
    expect(items().map((d) => d.dataset["vhtml"])).toEqual(["accordion", "accordion"]);
  });

  test("name と open はテンプレートが使わないので <details> へ透過する", async () => {
    render(await expand(faq));
    const [first, second] = items();
    expect(first?.getAttribute("name")).toBe("faq");
    expect(second?.getAttribute("name")).toBe("faq");
    expect(first?.open).toBe(true);
    expect(second?.open).toBe(false);
  });

  test("slot=summary の見出しは <summary> の中へ移り、slot 属性は消える", async () => {
    render(await expand(faq));
    expect(document.querySelector("[slot]")).toBeNull();
    const headings = items().map((d) => summaryOf(d).querySelector("h3")?.textContent);
    expect(headings).toEqual(["質問 1", "質問 2"]);
  });
});

describe("JS なしで到達できる状態（ADR-0004 / ADR-0009）", () => {
  test("summary をクリックすると開き、もう一度クリックすると閉じる", async () => {
    render(await expand(faq));
    const [, second] = items();
    if (!second) throw new Error("2 つ目の details がない");
    await userEvent.click(summaryOf(second));
    expect(second.open).toBe(true);
    await userEvent.click(summaryOf(second));
    expect(second.open).toBe(false);
  });

  test("同じ name を持つ項目は排他になり、片方を開くともう片方が閉じる", async () => {
    render(await expand(faq));
    const [first, second] = items();
    if (!first || !second) throw new Error("details が 2 つない");
    expect(first.open).toBe(true);
    await userEvent.click(summaryOf(second));
    expect(second.open).toBe(true);
    expect(first.open).toBe(false);
  });
});

describe("APG（Disclosure / Accordion のキーボード操作）", () => {
  test("Tab で summary にフォーカスが移る", async () => {
    render(await expand(faq));
    const [first] = items();
    if (!first) throw new Error("details がない");
    await userEvent.tab();
    expect(document.activeElement).toBe(summaryOf(first));
  });

  test("フォーカス中の summary は Enter と Space で開閉する", async () => {
    render(await expand(faq));
    const [first] = items();
    if (!first) throw new Error("details がない");
    await userEvent.tab();
    expect(first.open).toBe(true);
    await userEvent.keyboard("{Enter}");
    expect(first.open).toBe(false);
    await userEvent.keyboard("[Space]");
    expect(first.open).toBe(true);
  });
});

describe("連結の見た目（base.css）", () => {
  test("summary の中の見出しは、開閉の印と同じ行に並ぶ", async () => {
    render(await expand(faq));
    const [first] = items();
    if (!first) throw new Error("details がない");
    const summary = summaryOf(first);
    const heading = summary.querySelector("h3");
    if (!heading) throw new Error("見出しがない");
    const style = getComputedStyle(summary);
    const content =
      summary.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    expect(content).toBeLessThan(heading.getBoundingClientRect().height * 2);
  });

  test("同じ name の項目は枠線を 1px 重ね、境界が 1 本の線になる", async () => {
    render(await expand(faq));
    const [first, second] = items();
    if (!first || !second) throw new Error("details が 2 つない");
    const gap = second.getBoundingClientRect().top - first.getBoundingClientRect().bottom;
    expect(gap).toBeCloseTo(-1, 1);
  });
});

describe("Web Vitals（ADR-0021）", () => {
  test("展開結果の描画で累積レイアウトシフトが 0", async () => {
    const html = await expand(faq);
    expect(await layoutShiftOf(html)).toBe(0);
  });

  test("固有の CSS と JS を持たない（base.css で足りる）", async () => {
    const bytes = await assetBytes("accordion");
    expect(bytes.files).toEqual([]);
    expect(bytes.css).toBe(0);
    expect(bytes.js).toBe(0);
  });
});
