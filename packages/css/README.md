# @shimon-ch/vhtml-css

class なしで使える CSS。正しい HTML を書けばそのまま整う。

## 入れる

```sh
npm install @shimon-ch/vhtml-css
```

## 使い方

```html
<meta name="color-scheme" content="light dark" />
<link rel="stylesheet" href="…/vhtml.css" />
```

または CSS から:

```css
@import "@shimon-ch/vhtml-css";
```

`<meta name="color-scheme" content="light dark">` はページ側に必ず書く。トークンは `light-dark()` で定義されているので、`color-scheme` を切り替えるだけで全体が追従する。

## 層

層を使うスタイルシートは、どれも冒頭で同じ順序 `@layer reset, base, components, site;` を宣言する（ADR-0024）。`vhtml.css` もその 1 つ。宣言は冪等なので、どのファイルが先に読み込まれても順序は変わらず、後の層が必ず勝つ。

| 層 | 中身 |
|---|---|
| `reset` | 最小の初期化 |
| `base` | トークンと、ネイティブ要素・ARIA 状態への既定スタイル |
| `components` | `@shimon-ch/vhtml-elements` が使う |
| `site` | 消費するサイトが書く。常に最後に勝つ |

上書きは `site` 層に書く。打ち消し用の属性はない。

```css
@layer site {
  :root {
    --vhtml-accent: rebeccapurple;
  }
  button {
    border-radius: 0;
  }
}
```

## セレクタ

要素と ARIA 状態にだけ当てる（`details[open]`、`[role="tab"][aria-selected="true"]` など）。クラスは使わない。見た目の変種は data 属性で表す（`button[data-variant="primary"]`）。

## トークン

| 名前 | 既定値 |
|---|---|
| `--vhtml-bg` | `light-dark(#ffffff, #121212)` |
| `--vhtml-fg` | `light-dark(#1a1a1a, #e6e6e6)` |
| `--vhtml-accent` | `light-dark(#0b57d0, #8ab4f8)` |
| `--vhtml-border` | `light-dark(#c8c8c8, #444444)` |
| `--vhtml-space` | `0.5rem`。倍数は `calc()` で使う側が導く |
| `--vhtml-radius` | `0.25rem` |
| `--vhtml-font` | `system-ui, sans-serif` |
| `--vhtml-font-size` | `1rem` |
| `--vhtml-line-height` | `1.6` |

## ライセンス

MIT
