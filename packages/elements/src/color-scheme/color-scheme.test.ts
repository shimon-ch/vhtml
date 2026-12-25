import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { page, server, userEvent } from "vite-plus/test/browser";
import { layoutShiftDuring, measuresLayoutShift, render, settled, pressTab } from "../../tests/browser.ts";
import "./index.css";

const usage = "<vhtml-color-scheme></vhtml-color-scheme>";

const system = page.getByRole("radio", { name: "自動" });
const light = page.getByRole("radio", { name: "明" });
const dark = page.getByRole("radio", { name: "暗" });

/** ページに効いている配色 */
const scheme = (): string => getComputedStyle(document.documentElement).colorScheme;

// `render` は innerHTML で書き込むので、テンプレートの <script> は動かない
describe("JS なしで到達できる状態", () => {
  test("3 つから選べ、はじめは「自動」が選ばれている", async () => {
    await render(usage);
    await expect.element(document.body).toMatchAriaInlineSnapshot(`
      - group "配色":
        - text: 配色
        - radio "自動" [checked]
        - text: 自動
        - radio "明"
        - text: 明
        - radio "暗"
        - text: 暗
    `);
    expect(scheme()).toBe("light dark");
  });

  test("選ぶと、ページの配色が変わる", async () => {
    await render(usage);
    await light.click();
    expect(scheme()).toBe("light");
    await dark.click();
    expect(scheme()).toBe("dark");
    await system.click();
    expect(scheme()).toBe("light dark");
  });
});

describe("APG（Radio Group）", () => {
  test("Tab で選択中のラジオへ移り、矢印キーで選択が隣へ移る", async () => {
    await render(usage);
    await pressTab();
    await expect.element(system).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(light).toHaveFocus();
    await expect.element(light).toBeChecked();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(dark).toHaveFocus();
    expect(scheme()).toBe("dark");
    await userEvent.keyboard("{ArrowUp}");
    await expect.element(light).toHaveFocus();
    expect(scheme()).toBe("light");
  });

  test("端で矢印キーを押すと反対の端へ移る。WebKit だけは端で止まる", async () => {
    await render(usage);
    await pressTab();
    await userEvent.keyboard("{ArrowUp}");
    const last = navigator.vendor.startsWith("Apple") ? system : dark;
    await expect.element(last).toHaveFocus();
    await expect.element(last).toBeChecked();
  });
});

describe("JS が足す強化", () => {
  /** `index.js` と同じ値を、別に書いて突き合わせる */
  const KEY = "vhtml-color-scheme";
  let loads = 0;

  /** ページを開き直したときのように、固有の JS を先頭から動かす。同じ URL のモジュールは 1 回しか動かないので、毎回変える。 */
  async function load(): Promise<void> {
    loads += 1;
    await import(/* @vite-ignore */ `./index.js?${loads}`);
  }

  beforeEach(() => {
    localStorage.clear();
  });

  test("選択を保存し、次に開いたときに復元する", async () => {
    await render(usage);
    await load();
    await dark.click();
    expect(localStorage.getItem(KEY)).toBe("dark");

    await render(usage);
    await expect.element(system).toBeChecked();
    await load();
    await expect.element(dark).toBeChecked();
    expect(scheme()).toBe("dark");
  });

  test.for([null, "sepia"])("保存された値が %s なら、「自動」のまま", async (saved) => {
    if (saved !== null) localStorage.setItem(KEY, saved);
    await render(usage);
    await load();
    await expect.element(system).toBeChecked();
  });

  test("localStorage が遮断されていても、配色は選べる", async () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("遮断", "SecurityError");
    });
    await render(usage);
    await load();
    await dark.click();
    vi.restoreAllMocks();
    expect(scheme()).toBe("dark");
  });

  test.runIf(measuresLayoutShift)(
    "保存した選択が復元されるまでの、累積レイアウトシフトは 0（ADR-0021）",
    async () => {
      localStorage.setItem(KEY, "dark");
      const shift = await layoutShiftDuring(async () => {
        await render(usage);
        await settled();
        await load();
      });
      expect(shift).toBe(0);
      await expect.element(dark).toBeChecked();
    },
  );
});
