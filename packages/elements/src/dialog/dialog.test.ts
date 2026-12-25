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

const apple = navigator.vendor.startsWith("Apple");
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

  if (!("closedBy" in HTMLDialogElement.prototype)) return;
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

describe("開いている間の、背後のページ（base.css、ADR-0045）", () => {
  const behind = '<p style="block-size: 200vh">背後のページ</p>';

  test.for(["1lh", "200vh"])(
    "本文の高さが %s のとき、中でも背景でもホイールで動かず、キーボードでも動かない",
    async (height) => {
      await render(usage.replace("<p>", `<p style="block-size: ${height}">`) + behind);
      /** 操作でページが動いた量を返し、先頭へ戻す */
      const movedBy = async (operate: () => Promise<void>): Promise<number> => {
        await operate();
        await settled();
        const { scrollY } = window;
        window.scrollTo(0, 0);
        return scrollY;
      };
      const wheelOver = async (target: typeof opener): Promise<void> => {
        await userEvent.wheel(target, { delta: { y: 5000 } });
      };
      const pageDown = (): Promise<void> => userEvent.keyboard("{PageDown}");
      if (!apple) expect(await movedBy(() => wheelOver(opener))).toBeGreaterThan(0);
      expect(await movedBy(pageDown)).toBeGreaterThan(0);

      await opener.click();
      if (!apple) expect(await movedBy(() => wheelOver(dialog))).toBe(0);
      if (!apple) expect(await movedBy(() => wheelOver(opener))).toBe(0);
      expect(await movedBy(pageDown)).toBe(0);
    },
  );

  // 画面のない実行では、Firefox と WebKit のスクロールバーは本文に重なり、場所を取らない
  test.runIf(server.browser === "chromium")(
    "スクロールバーが消えても、本文の幅は変わらない",
    async () => {
      await render(usage + behind);
      const { width } = document.body.getBoundingClientRect();
      expect(width).toBeLessThan(window.innerWidth);
      await opener.click();
      expect(document.body.getBoundingClientRect().width).toBe(width);
    },
  );
});

test.runIf(measuresLayoutShift)("描画しても、累積レイアウトシフトは 0（ADR-0021）", async () => {
  expect(await layoutShiftDuring(() => render(usage))).toBe(0);
});
