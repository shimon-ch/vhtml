import { describe, expect, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { layoutShiftDuring, render } from "../../tests/browser.ts";

/** 開くボタンは利用者が書く。ダイアログの外の要素として、後ろにもボタンを置く */
const usage = `
<button type="button" commandfor="notice" command="show-modal">開く</button>
<vhtml-dialog id="notice">
  <span slot="title">お知らせ</span>
  <p>本文 <a href="#more">詳しく</a></p>
</vhtml-dialog>
<button type="button">後ろのボタン</button>`;

const opener = page.getByRole("button", { name: "開く" });
const dialog = page.getByRole("dialog", { name: "お知らせ", includeHidden: true });
const link = dialog.getByRole("link", { name: "詳しく" });
const close = dialog.getByRole("button", { name: "閉じる" });

describe("JS なしで到達できる状態", () => {
  test("開くボタンを押すと、題を名前に持つモーダルが開く", async () => {
    await render(usage);
    await expect.element(dialog).not.toBeVisible();
    await opener.click();
    await expect.element(dialog).toMatchAriaInlineSnapshot(`
      - dialog "お知らせ":
        - heading "お知らせ" [level=2]
        - paragraph:
          - text: 本文
          - link "詳しく":
            - /url: "#more"
        - button "閉じる"
    `);
    expect(dialog.element().matches(":modal")).toBe(true);
  });

  test("閉じるボタンでも、Esc でも閉じる", async () => {
    await render(usage);
    await opener.click();
    await close.click();
    await expect.element(dialog).not.toBeVisible();
    await opener.click();
    await expect.element(dialog).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog).not.toBeVisible();
  });
});

describe("APG（Dialog (Modal)）", () => {
  test("開くと中の最初のフォーカスできる要素へ移り、閉じると開いたボタンへ戻る", async () => {
    await render(usage);
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    await expect.element(link).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await expect.element(opener).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    await userEvent.tab();
    await expect.element(close).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(opener).toHaveFocus();
  });

  test.for(["Tab", "Shift+Tab"])(
    "開いている間は、%s を繰り返しても外の要素へ移らない",
    async (key) => {
      await render(usage);
      await opener.click();
      const stops = new Set<string | undefined>();
      for (let count = 0; count < 6; count += 1) {
        await userEvent.tab({ shift: key === "Shift+Tab" });
        // 端から先へ進むと、いったん文書の外（ブラウザの UI。ここでは vitest の画面）へ出る
        if (document.hasFocus()) stops.add(document.activeElement?.textContent.trim());
      }
      expect(stops).toEqual(new Set(["詳しく", "閉じる"]));
    },
  );
});

test("題の上と、閉じるボタンの下で、枠からの距離が揃う（base.css）", async () => {
  await render(usage);
  await opener.click();
  const box = dialog.element().getBoundingClientRect();
  const title = dialog.getByRole("heading").element().getBoundingClientRect();
  const button = close.element().getBoundingClientRect();
  expect(title.top - box.top).toBeCloseTo(box.bottom - button.bottom, 1);
});

test("描画しても、累積レイアウトシフトは 0（ADR-0021）", async () => {
  expect(await layoutShiftDuring(() => render(usage))).toBe(0);
});
