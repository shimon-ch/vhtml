import { describe, expect, test, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { layoutShiftDuring, measuresLayoutShift, render, pressTab } from "../../tests/browser.ts";

const tipFrom = (button: string): string => `
<button type="button" ${button}>ヒント</button>
<vhtml-popover id="tip">
  <p>補足の内容</p>
</vhtml-popover>`;

/** 外側の押下に使うボタン。開くボタンのすぐ下に来て、画面の中央に出る popover とは重ならない */
const outside = '<p><button type="button">別の操作</button></p>';

const opener = page.getByRole("button", { name: "ヒント" });
const tip = page.getByText("補足の内容");
const other = page.getByRole("button", { name: "別の操作" });

describe("JS なしで到達できる状態", () => {
  test.for(['popovertarget="tip"', 'commandfor="tip" command="toggle-popover"'])(
    "%s のボタンを押すと開き、もう一度押すと閉じる",
    async (button) => {
      await render(tipFrom(button));
      await expect.element(tip).not.toBeVisible();
      await opener.click();
      await expect.element(tip).toBeVisible();
      await opener.click();
      await expect.element(tip).not.toBeVisible();
    },
  );

  test("外側を押すと閉じ、押した先の操作も妨げられない。Esc でも閉じる", async () => {
    await render(tipFrom('popovertarget="tip"') + outside);
    const onClick = vi.fn();
    other.element().addEventListener("click", onClick);
    await opener.click();
    await expect.element(tip).toBeVisible();
    await other.click();
    await expect.element(tip).not.toBeVisible();
    expect(onClick).toHaveBeenCalledOnce();

    await opener.click();
    await expect.element(tip).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(tip).not.toBeVisible();
  });
});

describe("APG（Disclosure の開閉と、Dialog の閉じ方）", () => {
  /** popover を開くボタンから離し、間にリンクを挟む */
  const menu = `
<button type="button" popovertarget="menu">開く</button>
<p><a href="#after">後ろのリンク</a></p>
<vhtml-popover id="menu">
  <p><a href="#inside">中のリンク</a></p>
  <p><button type="button">中のボタン</button></p>
</vhtml-popover>`;

  test("Tab で開くボタンへ移り、Enter と Space で開閉する", async () => {
    await render(tipFrom('popovertarget="tip"'));
    await pressTab();
    await expect.element(opener).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(tip).toBeVisible();
    await userEvent.keyboard("[Space]");
    await expect.element(tip).not.toBeVisible();
  });

  test("開いたあとの Tab は中へ移り、中を抜けると、開いたボタンの次へ移る", async () => {
    await render(menu);
    await pressTab();
    await userEvent.keyboard("{Enter}");
    await pressTab();
    await expect.element(page.getByRole("link", { name: "中のリンク" })).toHaveFocus();
    await pressTab();
    await expect.element(page.getByRole("button", { name: "中のボタン" })).toHaveFocus();
    await pressTab();
    await expect.element(page.getByRole("link", { name: "後ろのリンク" })).toHaveFocus();
    await expect.element(page.getByRole("link", { name: "中のリンク" })).toBeVisible();
  });

  test("中にフォーカスがあるときに Esc で閉じると、開いたボタンへフォーカスが戻る", async () => {
    await render(menu);
    await pressTab();
    await userEvent.keyboard("{Enter}");
    await pressTab();
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("button", { name: "開く" })).toHaveFocus();
    await expect.element(page.getByText("中のリンク")).not.toBeVisible();
  });
});

describe('対応ブラウザが足す強化（popover="hint"）', () => {
  const hint = `
<button type="button" popovertarget="menu">メニュー</button>
<vhtml-popover id="menu"><p>メニューの内容</p></vhtml-popover>
<button type="button" popovertarget="tip">ヒント</button>
<vhtml-popover id="tip" popover="hint"><p>補足の内容</p></vhtml-popover>`;

  test("開いても、開いている auto の popover は閉じない", async () => {
    await render(hint);
    await page.getByRole("button", { name: "メニュー" }).click();
    // ボタンを押して開くと、メニューの外側を押したことになって閉じるので、キーボードで開く
    await pressTab();
    await expect.element(opener).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(tip).toBeVisible();
    await expect.element(page.getByText("メニューの内容")).toBeVisible();
  });

  test.runIf(Object.assign(document.createElement("div"), { popover: "hint" }).popover === "hint")("外側を押しても、Esc でも閉じる", async () => {
    await render(hint + outside);
    await opener.click();
    await expect.element(tip).toBeVisible();
    await other.click();
    await expect.element(tip).not.toBeVisible();
    await opener.click();
    await expect.element(tip).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(tip).not.toBeVisible();
  });
});

test.runIf(measuresLayoutShift)("描画しても、累積レイアウトシフトは 0（ADR-0021）", async () => {
  expect(await layoutShiftDuring(() => render(tipFrom('popovertarget="tip"')))).toBe(0);
});
