# vhtml

素朴な HTML 部品群のモノレポ。見本サイトは https://shimon-ch.github.io/vhtml/ 。使い方は各パッケージの README にある。

| パッケージ | 役割 |
|---|---|
| [`@shimon-ch/vhtml-vite`](./packages/vite/README.md) | HTML の解析から変換までを担う Vite プラグイン。展開と集約だけを行う |
| [`@shimon-ch/vhtml-css`](./packages/css/README.md) | class なしで使える CSS |
| [`@shimon-ch/vhtml-elements`](./packages/elements/README.md) | ネイティブ優先のコンポーネント |
| `@shimon-ch/vhtml-motion` | アニメーション。枠だけ予約。公開しない |
| `apps/site` | 見本サイト。GitHub Pages に出す。公開パッケージではない |

## 根底にある問い

> 「これは本当に JS / Custom Element でなければ実現できないのか？」を常に先に問い、答えが No なら足さない。

## 文書

- [AGENTS.md](./AGENTS.md) — このリポジトリを変更する人と AI エージェントのための、判断の原則と手順
- [docs/design.md](./docs/design.md) — 思想の本文
- [docs/decisions/](./docs/decisions/) — 決定記録（ADR）。1 件 1 ファイル
- [docs/glossary.md](./docs/glossary.md) — 用語集
- [docs/history/](./docs/history/) — 検討の経緯

## 依存の向き

```
vite → css → elements → 消費するサイト
```

一方向。サイト固有の都合をライブラリやツールへ逆流させない。

## 版を上げて公開する

1. `packages/css`、`packages/elements`、`packages/vite` の `version` を同じ値に上げ、main に取り込む
2. main で `git tag v0.1.1` のように版と同じ名前のタグを作り、`git push origin v0.1.1` する

`publish.yml` が検査とテストを通してから npm に公開する（[ADR-0038](./docs/decisions/0038-publish-to-npm.md)）。
