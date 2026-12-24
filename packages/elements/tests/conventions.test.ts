import { globSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { transform as transformCss } from "lightningcss";
import { minify } from "vite";
import { describe, expect, test } from "vite-plus/test";
import { expand, SRC } from "./expand.ts";

// どのコンポーネントも守る約束。コンポーネントを足すと、ここの検査がそのまま当たる（ADR-0042）。

/**
 * 固有の CSS と JS の、縮小後のバイト数の上限（ADR-0021）。
 * ここに書いていないコンポーネントは、固有の CSS と JS を持てない。
 */
const LIMITS = new Map([["color-scheme", { "index.css": 512, "index.js": 1024 }]]);

/** `spec.md` の、書いたものと、すぐ後の「展開後」の組。 */
const EXAMPLE = /```html\n([^`]*)```\n\n展開後:\n\n```html\n([^`]*)```/g;

/** ページの `<body>` に書いて展開した結果。`open` と `open=""` のような書き方の違いと、タグの前後の空白はならす。 */
async function bodyOf(html: string): Promise<string | undefined> {
  const page = await expand(`<!doctype html><html><head></head><body>${html}</body></html>`);
  const [, body] = /<body>([\s\S]*)<\/body>/.exec(page) ?? [];
  return body?.replaceAll(/\s*(<[^>]*>)\s*/g, "$1");
}

/** 対象のブラウザは渡さない。渡すと、利用者のビルドが足す分まで数えることになる。 */
async function minifiedBytes(file: string): Promise<number> {
  const code = await readFile(file);
  if (file.endsWith(".css")) {
    return transformCss({ filename: file, code, minify: true }).code.byteLength;
  }
  return Buffer.byteLength((await minify(file, code.toString())).code);
}

describe.for(globSync("*", { cwd: SRC }))("%s", (name) => {
  const directory = path.join(SRC, name);
  const readSpec = (): Promise<string> => readFile(path.join(directory, "spec.md"), "utf8");
  const limits = Object.entries(LIMITS.get(name) ?? {});

  test("テンプレート、仕様、テストを持ち、ほかには上限を決めた CSS と JS だけを持つ", () => {
    expect(new Set(globSync("*", { cwd: directory }))).toEqual(
      new Set(["index.html", "spec.md", `${name}.test.ts`, ...limits.map(([file]) => file)]),
    );
  });

  test("spec.md は、仕様 4 項を決まった順に書く（ADR-0004）", async () => {
    const [, section = ""] = /^## 仕様 4 項[^\n]*\n([\s\S]*?)^## /m.exec(await readSpec()) ?? [];
    expect(section.match(/(?<=^### ).*/gm)).toEqual([
      "目的",
      "JS なしで到達できる状態",
      "JS が足す強化",
      "出力の根要素",
    ]);
  });

  test("spec.md の例は、書かれたとおりに展開される", async () => {
    const examples = [...(await readSpec()).matchAll(EXAMPLE)];
    expect(examples).not.toEqual([]);
    for (const [, written = "", output = ""] of examples) {
      expect(await bodyOf(written)).toBe(await bodyOf(output));
    }
  });

  test.for(limits)("%s は、縮小すると %i バイト以内に収まる", async ([file, limit]) => {
    expect(await minifiedBytes(path.join(directory, file))).toBeLessThanOrEqual(limit);
  });

  test.for(limits.filter(([file]) => file.endsWith(".css")))(
    "%s は、冒頭で層の順序を宣言し、components 層だけに書く（ADR-0024）。クラスと id は使わない（ADR-0005）",
    async ([file]) => {
      const sheets: unknown[] = [];
      const { exports } = transformCss({
        filename: file,
        code: await readFile(path.join(directory, file)),
        visitor: { StyleSheet: (sheet) => void sheets.push(sheet) },
        // CSS Modules として読むと、使ったクラスと id の名前が exports に並ぶ
        cssModules: true,
      });
      expect(sheets).toMatchObject([
        {
          rules: [
            {
              type: "layer-statement",
              value: { names: [["reset"], ["base"], ["components"], ["site"]] },
            },
            { type: "layer-block", value: { name: ["components"] } },
          ],
        },
      ]);
      expect(exports).toEqual({});
    },
  );
});
