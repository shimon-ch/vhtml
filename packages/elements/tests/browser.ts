import { commands, userEvent } from "vite-plus/test/browser";
// elements は css に依存するので（docs/design.md）、いつも CSS を当てて確かめる。
// 主エントリの指定子には拡張子がなく、`*.css` の型宣言が当たらないので、ファイル名まで書く。
import "@shimon-ch/vhtml-css/vhtml.css";

declare module "vite-plus/test/browser" {
  /** `vite.config.ts` で渡す、Node.js の側で動く処理 */
  interface BrowserCommands {
    /** 変換はブラウザでは動かない */
    expand: (html: string) => Promise<string>;
    /** いまのポインタの位置でホイールを回す。`userEvent.wheel` は、背景に覆われた要素の上では回せない */
    wheel: (deltaY: number) => Promise<void>;
    /** 一時的な確認用。覆われた要素の位置でも、そのまま押す */
    pressAt: (x: number, y: number) => Promise<void>;
  }
}

/** `html` の中の参照を展開して描画する。前の描画は消える。 */
export async function render(html: string): Promise<void> {
  document.body.innerHTML = await commands.expand(html);
  // 前のテストで文書の外へ出たフォーカスを戻し、次の Tab が文書の先頭から始まるようにする
  window.focus();
}

/** ここまでの変更が描かれ、`base.css` の遷移（0.2 秒）が終わるのを待つ。 */
export function settled(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 300);
  });
}

/** 累積レイアウトシフト（CLS）を測れるブラウザか。測れないブラウザでは、`layoutShiftDuring` がいつも 0 を返す。 */
export const measuresLayoutShift = PerformanceObserver.supportedEntryTypes.includes("layout-shift");

/** TypeScript の DOM の型にはない。 */
declare class LayoutShift extends PerformanceEntry {
  readonly value: number;
}

/**
 * `change` の間に起きた CLS を返す（ADR-0021）。`change` の中では操作をしない。
 * 操作から 0.5 秒以内のずれ（`hadRecentInput`）も数える。直前のテストの操作が残っていて、見逃すため。
 */
export async function layoutShiftDuring(change: () => Promise<void>): Promise<number> {
  let total = 0;
  const add = (entries: PerformanceEntryList): void => {
    for (const entry of entries) if (entry instanceof LayoutShift) total += entry.value;
  };
  const observer = new PerformanceObserver((list) => {
    add(list.getEntries());
  });
  observer.observe({ type: "layout-shift" });
  await change();
  await settled();
  add(observer.takeRecords());
  observer.disconnect();
  return total;
}

/** 一時的な確認用。Safari の既定では Tab がリンクとボタンに止まらないので、Option+Tab を押す */
export function pressTab({ shift = false } = {}): Promise<void> {
  if (!navigator.vendor.startsWith("Apple")) return userEvent.tab({ shift });
  return userEvent.keyboard(shift ? "{Alt>}{Shift>}{Tab}{/Shift}{/Alt}" : "{Alt>}{Tab}{/Alt}");
}
