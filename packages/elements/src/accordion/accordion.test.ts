import { describe, expect, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { layoutShiftDuring, measuresLayoutShift, render } from "../../tests/browser.ts";

const faq = `
<vhtml-accordion name="faq" open>
  <h3 slot="summary">質問 1</h3>
  <p>答え 1</p>
</vhtml-accordion>
<vhtml-accordion name="faq">
  <h3 slot="summary">質問 2</h3>
  <p>答え 2</p>
</vhtml-accordion>`;

const question1 = page.getByRole("heading", { name: "質問 1" });
const question2 = page.getByRole("heading", { name: "質問 2" });
const answer1 = page.getByText("答え 1");
const answer2 = page.getByText("答え 2");

test("JS なし: はじめは open を書いた項目だけが開き、見出しを押すと開閉する。同じ name の項目は 1 つだけが開く", async () => {
  await render(faq);
  await expect.element(answer1).toBeVisible();
  await expect.element(answer2).not.toBeVisible();
  await question2.click();
  await expect.element(answer2).toBeVisible();
  await expect.element(answer1).not.toBeVisible();
  await question2.click();
  await expect.element(answer2).not.toBeVisible();
});

test("APG: Tab で見出しから見出しへ移り、Enter と Space で開閉する", async () => {
  await render(faq);
  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  await expect.element(answer1).not.toBeVisible();
  await userEvent.keyboard("[Space]");
  await expect.element(answer1).toBeVisible();
  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  await expect.element(answer2).toBeVisible();
});

describe("見た目（base.css）", () => {
  const boxOf = (index: number): DOMRect =>
    page.getByRole("group").nth(index).element().getBoundingClientRect();

  test("見出しは、開閉の印と同じ行に並ぶ", async () => {
    await render(faq);
    const heading = question1.element().getBoundingClientRect();
    // 印だけが上の行に残ると、見出しの上に 1 行分の空きができる
    expect(heading.top - boxOf(0).top).toBeLessThan(heading.height);
  });

  test("同じ name の項目は枠線を 1px 重ね、境界が 1 本の線になる", async () => {
    await render(faq);
    expect(boxOf(1).top - boxOf(0).bottom).toBeCloseTo(-1, 1);
  });
});

test.runIf(measuresLayoutShift)("描画しても、累積レイアウトシフトは 0（ADR-0021）", async () => {
  expect(await layoutShiftDuring(() => render(faq))).toBe(0);
});
