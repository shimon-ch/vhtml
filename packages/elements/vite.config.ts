import { webdriverio } from "@vitest/browser-webdriverio";
import { defineConfig } from "vite-plus";
import { expand } from "./tests/expand.ts";

// 一時的な確認: 出荷されている Safari を WebDriver で動かす。手元では Chrome で予行する
const safari = process.platform === "darwin";
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    testTimeout: 30_000,
    browser: {
      enabled: true,
      headless: !safari,
      provider: webdriverio(
        safari
          ? { capabilities: { "wdio:enforceWebDriverClassic": true } }
          : {
              capabilities: {
                "wdio:enforceWebDriverClassic": true,
                "goog:chromeOptions": {
                  binary: "/tmp/pwb3/chromium-1260/chrome-linux64/chrome",
                  args: ["no-sandbox"],
                },
                "wdio:chromedriverOptions": {
                  binary: "/tmp/safari/cd/chromedriver-linux64/chromedriver",
                },
              },
            },
      ),
      instances: [{ browser: safari ? "safari" : "chrome" }],
      commands: {
        expand: (_context, html: string) => expand(html),
        wheel: () => {
          throw new Error("使わない");
        },
      },
    },
  },
});
