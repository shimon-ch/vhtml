# @shimon-ch/vhtml-elements

ネイティブ優先のコンポーネント。[`@shimon-ch/vhtml-vite`](https://www.npmjs.com/package/@shimon-ch/vhtml-vite) がビルド時に展開する。見た目は [`@shimon-ch/vhtml-css`](https://www.npmjs.com/package/@shimon-ch/vhtml-css) が持つ。

## 入れる

```sh
npm install -D vite @shimon-ch/vhtml-vite
npm install @shimon-ch/vhtml-css @shimon-ch/vhtml-elements
```

## 使い方

```js
// vite.config.js
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vhtml } from "@shimon-ch/vhtml-vite";
import { defineConfig } from "vite";

const elements = path.join(
  path.dirname(fileURLToPath(import.meta.resolve("@shimon-ch/vhtml-elements/package.json"))),
  "src",
);

export default defineConfig({
  // 先頭優先。同じ名前のコンポーネントを src/components に置けば、そちらが勝つ
  plugins: [vhtml({ roots: ["src/components", elements] })],
});
```

CSS をサイトのスタイルシートで読み込み、そのスタイルシートをページの `<link rel="stylesheet">` で読む。

```css
@import "@shimon-ch/vhtml-css";
```

ページの `<head>` には `<meta name="color-scheme" content="light dark">` を書く。

```html
<vhtml-accordion name="faq">
  <h3 slot="summary">質問</h3>
  <p>答え</p>
</vhtml-accordion>
```

## コンポーネント

| 参照名 | 中身 | JS |
|---|---|---|
| `<vhtml-accordion>` | `<details>`。同じ `name` で排他になる | なし |
| `<vhtml-dialog>` | モーダルの `<dialog>`。Invoker Commands で開閉する | なし |
| `<vhtml-popover>` | `popover` 属性の重ね表示 | なし |
| `<vhtml-color-scheme>` | 配色を「自動 / 明 / 暗」から選ぶラジオグループ | 選択の保存だけ |

どれも、Chromium、Firefox、WebKit（Safari のエンジン）でテストしている。引数、差し込み口、対応ブラウザ、使う側が守ることは、それぞれの `src/<名前>/spec.md` に書いてある（[GitHub で読む](https://github.com/shimon-ch/vhtml/tree/main/packages/elements/src)）。動く見本は[見本サイト](https://shimon-ch.github.io/vhtml/)にある。

## ライセンス

MIT
