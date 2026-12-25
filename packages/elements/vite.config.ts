import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";
import { expand } from "./tests/expand.ts";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "browser",
          include: ["src/**/*.test.ts"],
          browser: {
            enabled: true,
            headless: true,
            // スクロールバーが場所を取る環境で確かめる（ADR-0045）。既定では隠れる
            provider: playwright({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } }),
            // 3 つのブラウザで動かす（ADR-0044）
            instances: [{ browser: "chromium" }, { browser: "firefox" }, { browser: "webkit" }],
            commands: {
              expand: (_context, html: string) => expand(html),
              wheel: ({ page }, deltaY: number) => page.mouse.wheel(0, deltaY),
            },
          },
        },
      },
      { test: { name: "node", include: ["tests/**/*.test.ts"] } },
    ],
  },
});
