# ADR-0040: リポジトリの中では TypeScript のソースを直接読み、npm に出す包みだけがビルドした出力を指す

- 状態: 採択（ADR-0020 を補う）
- 日付: 2026-12-25

## 文脈

elements のテストと見本サイトは、`packages/vite` をビルドした `dist` を読んでいた。`packages/vite/src` を変えたあとにビルドを忘れると、古い変換のままテストが通る。そのため、手元の検査、CI、配信、公開のそれぞれに「先に `vp -C packages/vite pack`」と書いていた。

今の道具は、ビルドせずに TypeScript のソースを読める（2026-12-25 に確認）。

- Node.js は、型を消すだけで JavaScript になる `.ts` を、そのまま実行する。v22.18.0 と v23.6.0 から既定で有効で、`node_modules` の下の `.ts` は実行しない（[Modules: TypeScript](https://nodejs.org/api/typescript.html)）。pnpm の workspace のパッケージはシンボリックリンクで、実体は `node_modules` の外にあるので、当たらない
- tsdown の `exports.devExports` は、`package.json` の `exports` をソースに向け、ビルドした出力を指す `exports` を `publishConfig` に書く（[Package Exports](https://tsdown.dev/options/package-exports)）
- pnpm は、包むときに `publishConfig` の `exports` で `package.json` の `exports` を置き換える（[package.json](https://pnpm.io/10.x/package_json)）。npm は置き換えない

## 決定

- `packages/vite` の `exports` は `src/index.ts` を指し、`publishConfig.exports` は `dist/index.mjs` を指す。どちらも `vp pack` が `devExports` で書く
- `packages/vite/src` には、型を消すだけで JavaScript になる書き方だけを使う。`erasableSyntaxOnly` で確かめる
- 検査、CI、配信から、先にビルドする手順をなくす。ビルドが通ることは `vp run -r build` で確かめる

## 理由

- 忘れると誤る手順は、注意書きで守らせるより、手順ごと要らなくするほうがよい
- 型検査もソースに対して行われ、ビルドする前に通る

## 却下した選択肢

- `vp run` のタスクに `dependsOn` を書き、テストの前にビルドする: `vp -C packages/elements test` のように直接動かすと、古い出力を読む
- ソースを独自の条件名（`devExports: "source"`）で出す: Node.js、Vite、型検査のそれぞれに、条件を渡す設定が要る

## 影響

- リポジトリの中のテストは、npm に出す包みの中身を確かめなくなる。包みは、公開のワークフローが、公開する前に空のプロジェクトへ入れて確かめる
- `packages/vite` で `npm publish` を直接実行すると、包みに入っていない `src/index.ts` を指すパッケージが出る。これまでどおり、包むのは `vp pm pack` で行う（ADR-0038）
