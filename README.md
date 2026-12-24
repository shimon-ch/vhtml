# vhtml

素朴な HTML 部品群のモノレポ。見本サイトは https://shimon-ch.github.io/vhtml/ 。

| パッケージ | 役割 |
|---|---|
| [`@shimon-ch/vhtml-vite`](./packages/vite/README.md) | HTML の解析から変換までを担う Vite プラグイン。展開と集約だけを行う |
| [`@shimon-ch/vhtml-css`](./packages/css/README.md) | class なしで使える CSS |
| [`@shimon-ch/vhtml-elements`](./packages/elements/README.md) | ネイティブ優先のコンポーネント |

使い方は、それぞれの README にある。npm にはまだ公開していない（2026-12-25 時点）。README の「入れる」は、公開した後の手順である。

## 文書

- [AGENTS.md](./AGENTS.md) — 変更する人と AI エージェントのための、判断の原則と手順
- [docs/design.md](./docs/design.md) — 思想の本文
- [docs/decisions/](./docs/decisions/) — 決定記録（ADR）。1 件 1 ファイル
- [docs/glossary.md](./docs/glossary.md) — 用語集
- [docs/history/](./docs/history/) — 検討の経緯

## 版を上げて公開する

初回は、npm への登録が要るので手順が違う（[ADR-0038](./docs/decisions/0038-publish-to-npm.md)）。2 回目からは次のとおり。

1. `packages/css`、`packages/elements`、`packages/vite` の `version` を同じ値に上げ、main に取り込む
2. main で `git tag v0.1.1` のように版と同じ名前のタグを作り、`git push origin v0.1.1` する

`publish.yml` が検査とテストを通してから npm に公開する。
