# ADR-0045: モーダルの間は、ページの側を動かなくする

- 状態: 採択
- 日付: 2026-12-25

## 文脈

`base.css` は、`dialog:modal` と `::backdrop` に `overscroll-behavior: contain` を当て、そこからスクロールが背後のページへ伝わるのを切っていた。[Chrome の指針](https://github.com/GoogleChrome/modern-web-guidance/blob/main/skills/modern-web-guidance/guides/ui-behaviors/prevent-page-scroll-under-modal-dialog.md)も勧める方法で、Playwright の Chromium と WebKit のテストも通っていた。

2026-12-25 に、出荷されている Safari 27.2（macOS 26.7.3）へ OS のスクロールとキーの操作を送ると、背後のページは動いた。動いた量は次のとおり（単位は px）。

| 操作 | 規則なし | `overscroll-behavior` | 下の決定 |
|---|---|---|---|
| 短いダイアログの上でホイールを回す | 2400 | 2400 | 0 |
| あふれるほど長いダイアログの中で回す | 2400 | 0 | 0 |
| 背景の上で回す | 2400 | 2400 | 0 |
| 短いダイアログで PageDown を押す | 498 | 498 | 0 |

iPhone 17 Pro（iOS 26.5 のシミュレーター）の Safari で、指で上へ払っても同じだった。`overscroll-behavior` では、短いダイアログの上でも背景の上でも、背後のページが 450 px 以上動いた。下の決定では動かなかった。

原因は 2 つある。

- Safari は、中身があふれていない要素の `overscroll-behavior` を無視する（[WebKit bug 243452](https://bugs.webkit.org/show_bug.cgi?id=243452)。2026-12-23 の時点で未修正）。効くのは Chrome 144 と Firefox 150 からで、Baseline には達していない
- キーボードのスクロールは、`overscroll-behavior` では止まらない。Safari のほか、Playwright の Firefox 162 と WebKit 27.2 でも、PageDown で背後のページが動いた

## 決定

- モーダルの間は、`html:has(dialog:modal)` を `overflow: hidden` にして、ページの側を動かなくする。`overscroll-behavior` は使わない
- `html` は、いつも `scrollbar-gutter: stable` にして、スクロールバーの場所を空けておく

## 理由

- 動かしたくないのはページなので、ページに当てれば 1 つの規則で済む。ダイアログの長さにも、ホイール、指、キーボードの違いにも左右されない。ダイアログ自身のスクロールには触らないので、長い本文は中で読み進められる
- `:has()`、`:modal`、`scrollbar-gutter` は、どれも Baseline に達している
- Chrome の指針は、`html` に `overflow: hidden` を当てる方法を、横ずれ、スクロール位置の飛び、`position: sticky` の崩れを理由に勧めていない。横ずれは、スクロールバーの場所を空けておけば起きない。スクロール位置は 3 つのブラウザのどれでも変わらず、`position: sticky` が崩れるのは、下の制約に書いた場合に限られた
- スクロールバーの場所を空けておくと、accordion を開いてページが伸び、スクロールバーが出たときにも、本文がずれない
- 3 つのブラウザのどれでも、自動のテストで確かめられる。ADR-0044 では、Firefox でホイールのテストを飛ばしていた

## 引き受ける制約

- スクロールバーが場所を取る環境（Windows や、マウスをつないだ macOS）では、スクロールしない短いページにも、端に十数 px の空きができる。モーダルの背景も、そこは覆わない。要らないサイトは、`site` 層で `scrollbar-gutter: auto` に戻せる
- サイトが `body` に `overflow-x: hidden` を当てていると、開いている間、`body` の中の `position: sticky` の要素が元の場所へ戻る。`html` に `overflow` が付くと、`body` の指定がページではなく `body` 自身に効くため。`overflow-x: clip` なら起きない
- サイトが `html` の `overflow-y` を決めていると、そちらが勝ち、ページは止まらない

## 却下した選択肢

- `overscroll-behavior` のまま、Safari の違いを仕様書に書く: 短いダイアログでは何も止まらず、対応の遅れを書くだけでは目的を果たせない
- `overflow: hidden` だけを当てる: スクロールバーが消えた分だけ、開くたびに本文がずれる。中央に寄せた本文が、Chromium で 7.5 px、macOS の Safari で 8.5 px 動いた
- 開いている間だけ `scrollbar-gutter: stable` にする: もともとスクロールバーのない短いページで、逆にずれる
- `html` ではなく `body` に当てる: サイトが `html` に `overflow-x: hidden` を当てているだけで、ページが止まらなくなる
- JS でページを止める: CSS で足りる
