import { expect, test } from "vite-plus/test";
import { expand, headOf, layouts, lines, page } from "./helpers.ts";

test("each と html を同じ <template> に書くと、書いた場所を示して失敗する。入れ子にすれば項目ごとに HTML を差し込める", async () => {
  const data = { items: [{ body: "<b>1</b>" }, { body: "<b>2</b>" }] };
  await expect(
    expand('<ul>\n<template each="item of items" html="item.body"></template></ul>', {}, data),
  ).rejects.toThrow("page.html:2: each と html は、同じ <template> に書けない");

  const nested = '<template each="item of items"><template html="item.body"></template></template>';
  expect(await expand(nested, {}, data)).toBe("<b>1</b><b>2</b>");
});

test("each の書き方の誤りは、評価されない分岐にあっても失敗する。素の <template> の中は確かめない", async () => {
  const wrong = '<template each="items">x</template>';
  await expect(expand(`<template if="show">\n${wrong}</template>`, {})).rejects.toThrow(
    "page.html:2: each は「item of items」の形で書く: items",
  );
  expect(await expand(`<template>${wrong}</template>`, {})).toBe(`<template>${wrong}</template>`);
});

test("<template html> の中身は、差し込み先、<title>、レイアウトの指定のどれを探すときも、ないものとして扱う", async () => {
  const result = await page(
    lines(
      "<!doctype html><html><head>",
      '<template html="raw"><link rel="layout" href="other.html"><title>捨てる</title></template>',
      '<link rel="layout" href="base.html"></head><body><p>本文</p></body></html>',
    ),
    {
      data: { raw: "" },
      resolveLayout: layouts({
        "base.html":
          "<!doctype html><html><head><title>レイアウト</title></head><body>" +
          '<template html="raw"><slot></slot></template><main><slot></slot></main></body></html>',
      }),
    },
  );
  expect(result.layouts).toEqual([{ href: "base.html", path: "layouts/base.html" }]);
  expect(headOf(result.html)).toBe("<head><title>レイアウト</title></head>");
  expect(result.html).toContain("<body><main><p>本文</p></main></body>");
});

test("<template html> の値の中の参照を解決できなければ、その <template> を書いたファイルと行で報告する", async () => {
  const data = { raw: "<div>\n\n<vhtml-nope></vhtml-nope></div>" };
  const html = '<template html="raw"></template>';
  await expect(expand(`<div>\n${html}</div>`, {}, data)).rejects.toThrow(
    "page.html:2: <vhtml-nope> のテンプレートが見つからない",
  );

  const inLayout = page(
    '<!doctype html><html><head><link rel="layout" href="base.html"></head><body></body></html>',
    {
      data,
      resolveLayout: layouts({
        "base.html": lines("<!doctype html>", "<html><head></head><body>", html, "</body></html>"),
      }),
    },
  );
  await expect(inLayout).rejects.toThrow(
    "layouts/base.html:3: <vhtml-nope> のテンプレートが見つからない",
  );
});
