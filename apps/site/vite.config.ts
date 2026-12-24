import { globSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vhtml } from "@shimon-ch/vhtml-vite";
import { defineConfig } from "vite-plus";

/** 配信先のパス。このリポジトリの Pages は `/vhtml/` の下に出る（ADR-0028、名前は ADR-0036）。CI は `SITE_BASE` で渡す */
const base = process.env.SITE_BASE ?? "/";

/** `@shimon-ch/vhtml-elements` のテンプレート置き場。消費者が npm で使うときと同じ経路（パッケージ名の解決）で求める */
const elementsRoot = path.join(
  path.dirname(fileURLToPath(import.meta.resolve("@shimon-ch/vhtml-elements/package.json"))),
  "src",
);

export default defineConfig({
  base,
  plugins: [
    vhtml({
      // 探索先は先頭優先。サイト固有のコンポーネントが elements と同名なら、サイト側が勝つ
      roots: ["src/components", elementsRoot],
      data: { base },
    }),
  ],
  input: globSync(["*.html", "pages/**/*.html"], { cwd: import.meta.dirname }),
  // 既定の spa は、存在しない URL にもトップページを返す。リンクの誤りに開発中に気づけるよう、404 を返させる
  appType: "mpa",
  build: {
    // 書いた CSS と JS をそのまま届ける。既定の target は light-dark() を変数に書き換え、
    // スクリプトや style 属性で変えた color-scheme に色が追従しなくなる（packages/css/README.md の「対応ブラウザ」）
    target: "esnext",
    // modulepreload は 2023 年 9 月に主要なブラウザが揃って対応した。補助のコードは要らない
    modulePreload: { polyfill: false },
    // 配信パスと同じ形で dist に出す（`/` なら dist/、`/vhtml/` なら dist/vhtml/）。
    // Lighthouse CI の静的サーバーが Pages と同じ URL で開けるようにするため
    outDir: path.join("dist", base),
  },
  lint: {},
  fmt: {},
});
