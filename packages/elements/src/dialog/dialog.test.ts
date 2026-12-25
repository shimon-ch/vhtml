import { describe, expect, test } from "vite-plus/test";
import { commands, page, server, userEvent } from "vite-plus/test/browser";
import { layoutShiftDuring, measuresLayoutShift, render, settled, pressTab } from "../../tests/browser.ts";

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

const pressCenter = async (target: typeof opener): Promise<void> => {
  const box = target.element().getBoundingClientRect();
  await commands.pressAt(box.x + box.width / 2, box.y + box.height / 2);
};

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

test('参照タグに `closedby="any"` を書くと、外側を押しても閉じる。書かなければ閉じない', async () => {
  await render(usage);
  await opener.click();
  await pressCenter(opener);
  await settled();
  await expect.element(dialog).toBeVisible();

  await render(usage.replace('id="notice"', 'id="notice" closedby="any"'));
  await opener.click();
  await pressCenter(opener);
  await expect.element(dialog).not.toBeVisible();
});

describe("APG（Dialog (Modal)）", () => {
  test("開くと中の最初のフォーカスできる要素へ移り、閉じると開いたボタンへ戻る", async () => {
    await render(usage);
    await pressTab();
    await userEvent.keyboard("{Enter}");
    await expect.element(link).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await expect.element(opener).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    await pressTab();
    await expect.element(close).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(opener).toHaveFocus();
  });

  test("`autofocus` を書いた要素があれば、開いたときのフォーカスはそこへ移る", async () => {
    await render(usage.replace("<p>", '<p tabindex="-1" autofocus>'));
    await opener.click();
    await expect.element(dialog.getByRole("paragraph")).toHaveFocus();
  });

  test.for(["Tab", "Shift+Tab"])(
    "開いている間は、%s を繰り返しても外の要素へ移らない",
    async (key) => {
      await render(usage);
      await opener.click();
      const outside = new Set<Element | null>();
      for (let count = 0; count < 6; count += 1) {
        await pressTab({ shift: key === "Shift+Tab" });
        const focused = document.activeElement;
        if (!dialog.element().contains(focused)) outside.add(focused);
      }
      // 端から先へ進むと、いったん文書の外（ブラウザの UI。ここでは vitest の画面）へ出る。その間は body になる
      outside.delete(document.body);
      expect(outside).toEqual(new Set());
    },
  );
});

test("題の上と、閉じるボタンの下で、枠からの距離が揃う（base.css）", async () => {
  await render(usage);
  await opener.click();
  await settled();
  const box = dialog.element().getBoundingClientRect();
  const title = dialog.getByRole("heading").element().getBoundingClientRect();
  const button = close.element().getBoundingClientRect();
  expect(title.top - box.top).toBeCloseTo(box.bottom - button.bottom, 1);
});

// Playwright の Firefox は、ホイールを実際の操作とは別の経路で処理し、overscroll-behavior を無視する（ADR-0044）
test.skipIf(server.browser === "firefox")(
  "開いている間は、中を端まで動かしても、背景の上でも、背後のページは動かない（base.css）",
  async () => {
    await render(`
<button type="button" commandfor="notice" command="show-modal">開く</button>
<vhtml-dialog id="notice" style="block-size: 50vh">
  <span slot="title">お知らせ</span>
  <p style="block-size: 200vh">長い本文</p>
</vhtml-dialog>
<p style="block-size: 200vh">背後のページ</p>`);
    /** `target` の位置でホイールを回し、ページが動いた量を返す */
    const wheelOver = async (target: typeof opener): Promise<number> => {
      await userEvent.wheel(target, { delta: { y: 5000 } });
      await settled();
      const { scrollY } = window;
      window.scrollTo(0, 0);
      return scrollY;
    };
    expect(await wheelOver(opener)).toBeGreaterThan(0);
    await opener.click();
    expect(await wheelOver(dialog)).toBe(0);
    expect(dialog.element().scrollTop).toBeGreaterThan(0);
    expect(await wheelOver(opener)).toBe(0);
  },
);

test.runIf(measuresLayoutShift)("描画しても、累積レイアウトシフトは 0（ADR-0021）", async () => {
  expect(await layoutShiftDuring(() => render(usage))).toBe(0);
});
