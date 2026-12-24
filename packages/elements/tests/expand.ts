import { readFile } from "node:fs/promises";
import path from "node:path";
import { transform } from "@shimon-ch/vhtml-vite";

export const SRC = path.resolve(import.meta.dirname, "../src");

/** `html` の中の `vhtml-<名前>` を、`src/<名前>/index.html` で展開する。 */
export async function expand(html: string): Promise<string> {
  const result = await transform(html, {
    path: "test.html",
    resolve: async (name) => {
      const file = path.join(SRC, name, "index.html");
      return { path: file, source: await readFile(file, "utf8") };
    },
  });
  return result.html;
}
