import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    cache: true,
  },
  lint: {
    options: {
      typeAware: true,
      typeCheck: true,
      denyWarnings: true,
      reportUnusedDisableDirectives: "error",
    },
    categories: {
      correctness: "error",
      suspicious: "error",
    },
    plugins: ["import", "oxc", "typescript", "unicorn"],
    rules: {
      "import/no-cycle": "error",
      // CSS は、読み込むことそのものが目的になる
      "import/no-unassigned-import": ["error", { allow: ["**/*.css"] }],
      "typescript/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "typescript/no-deprecated": "error",
      "typescript/no-explicit-any": "error",
      "typescript/no-non-null-assertion": "error",
      "typescript/no-unnecessary-condition": "error",
      // 取りうる値をすべて挙げるか、残りをまとめて扱うと `default` に書くかの、どちらかを求める
      "typescript/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: true },
      ],
      // その場でだけ使う小さな関数は、使う場所のすぐ近くに置く
      "unicorn/consistent-function-scoping": "off",
      // 値を返さない経路は型検査が見つける。すべての場合を挙げた switch の後にも return を求めるので使わない
      "typescript/consistent-return": "off",
    },
  },
  fmt: {
    ignorePatterns: ["docs/**", "**/*.md"],
  },
});
