# ADR-0036: 名前を vhtml にし、パッケージは個人スコープ `@shimon-ch` の下に置く

- 状態: 一部置換済み（`motion` のパッケージは ADR-0043 で消した。ほかは有効。ADR-0001 の名前とスコープ、ADR-0015 のパッケージ名、ADR-0028 の Pages の URL を置換）
- 日付: 2026-12-14

## 文脈

ADR-0001 は、名前を `flat-html`、npm スコープを `@flat-html/*` にした。この名前は仮決定で（[design-plan.md](../history/design-plan.md) の「命名」）、ADR-0028 は「名前がまだ確定していない」ことを npm への公開を見送る理由に挙げていた。

所有者は、正式な名前を `vhtml` に決めた。

npm での空き（2026-12-14 にレジストリで確認）:

- スコープなしの `vhtml` は、別の作者のパッケージが使っている（「Hyperscript reviver that constructs a sanitized HTML string」、v2.2.0、最終更新 2022-06-28）
- `@vhtml` スコープ（npm の組織）が空いているかは、確かめられなかった

npm のスコープは、公開する人のユーザー名か、その人が属する組織の名前である（[npm: scope](https://docs.npmjs.com/cli/v9/using-npm/scope/)）。GitHub Packages の npm レジストリでは、スコープはリポジトリを持つアカウントの名前になる（[GitHub: Working with the npm registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry)）。

## 決定

- 名前を `vhtml` にする。リポジトリも `shimon-ch/flat-html` から `shimon-ch/vhtml` に改名する
- npm スコープは、個人スコープ `@shimon-ch` にする。パッケージは 4 つのまま分け、名前の頭に `vhtml-` を付ける

```
packages/vite       @shimon-ch/vhtml-vite      vhtml 本体。Vite プラグイン（ADR-0020）
packages/css        @shimon-ch/vhtml-css       class なしで使える CSS
packages/elements   @shimon-ch/vhtml-elements  コンポーネント
packages/motion     @shimon-ch/vhtml-motion    アニメーション。枠だけ
apps/site                                      見本サイト。公開しない
```

- `flat` から派生した名前も、すべて `vhtml` にそろえる

| これまで | これから |
|---|---|
| `@flat-html/vite`、`@flat-html/css`、`@flat-html/elements`、`@flat-html/motion` | `@shimon-ch/vhtml-vite`、`@shimon-ch/vhtml-css`、`@shimon-ch/vhtml-elements`、`@shimon-ch/vhtml-motion` |
| プラグイン関数 `flatHtml()`、設定の型 `FlatHtmlOptions` | `vhtml()`、`VhtmlOptions` |
| Vite プラグインの名前 `flat-html`、ログの接頭辞 `[flat-html]` | `vhtml`、`[vhtml]` |
| 参照名の接頭辞 `flat-`（`<flat-dialog>` など） | `vhtml-`（`<vhtml-dialog>` など） |
| 出力の根要素に付く `data-flat` | `data-vhtml` |
| CSS のカスタムプロパティ `--flat-*` | `--vhtml-*` |
| `@flat-html/css` の主エントリ `flat.css` | `vhtml.css` |
| color-scheme のラジオの `name="flat-color-scheme"` | `name="vhtml-color-scheme"` |
| 見本サイトの URL `https://shimon-ch.github.io/flat-html/` | `https://shimon-ch.github.io/vhtml/` |

- これより前の ADR と `docs/history/` は書き換えない。古い名前は、上の表で読み替える

## 理由

- スコープなしの `vhtml` は取れない。個人スコープの下なら、ほかのパッケージと衝突しない
- スコープを GitHub のユーザー名と同じ `shimon-ch` にすると、ADR-0027 が配布手段の候補に挙げた npm と GitHub Packages のどちらにも、同じパッケージ名で出せる
- パッケージの分け方と依存の向き（ADR-0015、design.md）は、名前と関係なく有効である。分け方は変えず、名前だけを替える
- 個人スコープは一族をまとめる役を果たさない。代わりに `vhtml-` の接頭辞で一族を示す
- 派生した名前を残すと、名前の出どころが 2 つになる。npm に公開しておらず、外部の利用者がいない今なら、変えても壊れる利用者がいない

## 却下した選択肢

- `@vhtml` スコープ: 空いているかを確かめられなかった。所有者は個人スコープを選んだ
- 本体だけを `@shimon-ch/vhtml` にし、ほかを `vhtml-*` にする: 本体だけ名前の規則が違う
- 1 つのパッケージ `@shimon-ch/vhtml` にまとめ、`/vite`、`/css`、`/elements/*` のサブパスで出す: ADR-0015 の見直しと構成の作り替えになる。改名と一緒に行う理由がない
- 派生した名前（`data-flat`、`--flat-*` など）を残す: 名前の出どころが 2 つになる
- リポジトリ名を `flat-html` のまま残す: パッケージ名と見本サイトの URL で名前が食い違う

## 影響

- npm への公開は、引き続き見送る（ADR-0027）。公開すると決めたら、npm のユーザー名 `shimon-ch` を用意する。ADR-0027 の「個人に結びつかないメールアドレスで npm アカウントを用意する」はそのまま有効
- スコープ付きのパッケージは、npm では既定で非公開になる（[npm: Creating and publishing scoped public packages](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/)）。各 `package.json` の `publishConfig.access: public` は残す
- リポジトリを改名すると、web の URL と git の clone、fetch、push は新しい名前へ転送される。Pages の URL は転送されない（[Renaming a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)）。旧 URL `https://shimon-ch.github.io/flat-html/` は表示されなくなる
- 旧名 `flat-html` で新しいリポジトリを作ると、転送が効かなくなる。作らない
- 配信パス `/vhtml/` は、`pages.yml` の `SITE_BASE` と成果物の `path`、`lighthouserc.json` の URL に決め打ちしている。リポジトリの改名と、この変更の main への取り込みは続けて行う。どちらを先にしても、両方が済むまでは見本サイトが正しく表示されない
- 手元の clone は `git remote set-url origin https://github.com/shimon-ch/vhtml.git` で向け直す。転送されるので必須ではない
- 参照名、`data-vhtml`、`--vhtml-*` を使う側の書き方が変わる。今の利用者は見本サイトだけで、この変更で一緒に直した
