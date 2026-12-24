import { globSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "vite-plus/test";

const PAGES = path.resolve(import.meta.dirname, "../pages");

/** 「使い方」の見出しの後の、最初のコード。 */
const USAGE = /<h2>使い方<\/h2>[\s\S]*?<pre><code>([\s\S]*?)<\/code><\/pre>/;

/** タグの前後の空白と、改行の位置の違いをならす。 */
function flatten(html: string): string {
  return html.replaceAll(/\s*(<[^>]*>)\s*/g, "$1").replaceAll(/\s+/g, " ");
}

// コンポーネントのページは、動く見本と、その書き方を並べて見せる。書き方は手で写したものなので、食い違いをここで見つける
test.for(globSync("*.html", { cwd: PAGES, exclude: ["css.html"] }))(
  "%s の「使い方」は、動く見本に書いたものと同じ",
  async (file) => {
    const html = await readFile(path.join(PAGES, file), "utf8");
    const [, escaped = "使い方がない"] = USAGE.exec(html) ?? [];
    const usage = escaped.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
    expect(flatten(html)).toContain(flatten(usage));
  },
);
