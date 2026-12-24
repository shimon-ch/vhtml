import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    dts: {
      generator: "tsrs",
    },
    exports: { devExports: true },
  },
  lint: {},
  fmt: {},
  test: {
    include: ["tests/**/*.test.ts"],
  },
});
