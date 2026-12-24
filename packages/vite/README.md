# @shimon-ch/vhtml-vite

HTML のコンポーネントをビルド時に展開する Vite プラグイン。ブラウザには展開済みの HTML だけが渡る。記法は `<slot>`、`<template>`、`<link>` など、HTML が既に持つ語彙を借りる。

行うのは展開と集約だけ。クライアントで動く JS は足さない。

## 入れる

```sh
npm install -D vite @shimon-ch/vhtml-vite
```

Vite 7 か 8 と、Node.js 22.12 以上が要る。ESM だけを提供する。

## 使い方

```js
// vite.config.js
import { vhtml } from "@shimon-ch/vhtml-vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [vhtml({ roots: ["src/components"] })],
});
```

コンポーネントを `src/components/card.html`（または `src/components/card/index.html`）に書く。

```html
<article>
  <h2><slot name="title"></slot></h2>
  <slot></slot>
</article>
```

ページから `vhtml-` を付けた名前で参照する。

```html
<vhtml-card id="about">
  <span slot="title">概要</span>
  <p>本文</p>
</vhtml-card>
```

展開後:

```html
<article id="about" data-vhtml="card">
  <h2><span>概要</span></h2>
  <p>本文</p>
</article>
```

既製のコンポーネントは [`@shimon-ch/vhtml-elements`](https://www.npmjs.com/package/@shimon-ch/vhtml-elements) にある。

## 設定

| 名前 | 型 | 内容 |
|---|---|---|
| `roots` | `string[]` | コンポーネントの探索先。先頭優先。相対パスは Vite の root 基準 |
| `data` | `Record<string, unknown>` | ページとレイアウトの式から見えるデータ。省略できる |

## 記法

| 書き方 | 働き |
|---|---|
| `<vhtml-名前>` | コンポーネントに置き換わる。中の式が使わない属性は、出力の根要素へ移る |
| `<slot>`、`<slot name="…">` | 子要素の差し込み先。中身は差し込みがないときの既定 |
| `{{ title }}` | 値の展開。常に HTML エスケープする |
| `<template if="…">` | 条件が真のときだけ中身を出す |
| `<template each="item of items">` | 繰り返し |
| `<template html="…">` | エスケープせずに HTML を差し込む。信頼できる値だけを渡す |
| `<link rel="layout" href="…">` | ページの `<head>` に書き、レイアウトと合流させる |

- 式に書けるのは、プロパティ参照、`==`、`!=`、`!`、`&&`、`||` とリテラルだけ。関数呼び出しと算術は書けない
- `each` と `html` は、同じ `<template>` には書けない。項目ごとに HTML を差し込むときは、入れ子にする
- コンポーネントの中から見えるのは、それに渡した属性だけ。ページのデータは属性で渡す
- コンポーネントに書いた `<link rel="stylesheet">` と `<script type="module">` は `<head>` へ移し、同じものは 1 つにまとめる。相対 URL は、それを書いたファイルの位置を基準に解決する

細目は[決定記録](https://github.com/shimon-ch/vhtml/tree/main/docs/decisions)にある。

## 既知の制約

`<select>` の中には `<option>`、`<optgroup>`、`<hr>`、`<template>`、`<script>` しか書けない。それ以外のタグは解析で捨てられる（[ADR-0031](https://github.com/shimon-ch/vhtml/blob/main/docs/decisions/0031-defer-customizable-select.md)）。

## ライセンス

MIT
