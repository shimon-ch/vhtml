import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    dts: { generator: "oxc" },
    exports: { devExports: true },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    // どのテストも、ほかのファイルと状態を共有しない
    isolate: false,
  },
});
