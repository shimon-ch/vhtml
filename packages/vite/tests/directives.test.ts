import { expect, test } from "vite-plus/test";
import { TemplateError } from "../src/index.ts";
import { doc, expand, layouts, lines, page } from "./helpers.ts";

const items = [
  { name: "a", ok: true, tags: ["x", "y"], html: "<b>1</b>" },
  { name: "b", ok: false, tags: [], html: "<b>2</b>" },
  { name: "c", ok: true, tags: ["z"], html: "" },
];

test.for<[name: string, html: string, output: string]>([
  ["真の if は、中身を残す", '<template if="yes">c</template>', "c"],
  ["偽の if は、中身ごと消える", '<template if="no">c</template>', ""],
  [
    "each は、項目ごとに中身を繰り返す",
    '<template each="i of items">{{ i.name }}</template>',
    "abc",
  ],
  [
    "each の対象が null か undefined なら、空とみなす",
    '<template each="i of none">c</template>',
    "",
  ],
  ["html は、値を HTML として差し込む", '<template html="raw"></template>', "<i>r</i>"],
  ["if と each は一緒に書ける（真）", '<template if="yes" each="i of items">c</template>', "ccc"],
  ["if と each は一緒に書ける（偽）", '<template if="no" each="i of items">c</template>', ""],
  ["if と html は一緒に書ける（偽）", '<template if="no" html="raw"></template>', ""],
  [
    "each の中の if は、項目ごとに評価される",
    '<template each="i of items"><template if="i.ok">{{ i.name }}</template></template>',
    "ac",
  ],
  [
    "each の中の each は、項目ごとに評価される",
    '<template each="i of items"><template each="t of i.tags">{{ i.name }}{{ t }}</template></template>',
    "axaycz",
  ],
  [
    "each の中の html は、項目ごとに評価される",
    '<template each="i of items"><template html="i.html"></template></template>',
    "<b>1</b><b>2</b>",
  ],
  [
    "表の中の html は、表の中身として解析される",
    '<table><template html="row"></template></table>',
    "<table><tbody><tr><td>1</td></tr></tbody></table>",
  ],
  [
    "どれも持たない <template> の中は、評価せずに残す",
    '<template><i>{{ x }}</i><template each="wrong"></template></template>',
    '<template><i>{{ x }}</i><template each="wrong"></template></template>',
  ],
])("<template> の指示: %s", async ([, html, output]) => {
  const data = { yes: true, no: false, items, raw: "<i>r</i>", row: "<tr><td>1</td></tr>" };
  expect(await expand(html, {}, data)).toBe(output);
});

test.for<[written: string, message: string]>([
  ['<template each="items">x</template>', "each は「item of items」の形で書く: items"],
  [
    '<template each="i of items" html="i"></template>',
    "each と html は、同じ <template> に書けない",
  ],
])("%s の誤りは、評価されない分岐にあっても失敗する", async ([written, message]) => {
  await expect(expand(`<template if="no">\n${written}</template>`)).rejects.toThrow(
    new TemplateError(message, "page.html", 2),
  );
});

test.for<[written: string, message: string]>([
  ['if=""', "式が空: "],
  ['each="i of f()"', "式の途中に余分な記号がある: f()"],
  ['html="a["', "許可しない記号「[」: a["],
])("<template %s> の式の誤りは、書いた場所を示して失敗する", async ([written, message]) => {
  await expect(expand(`<p>\n<template ${written}></template></p>`)).rejects.toThrow(
    new TemplateError(message, "page.html", 2),
  );
});

test("<template html> の中身は、差し込み先、<title>、レイアウトの指定、式のどれを探すときも、ないものとして扱う", async () => {
  const result = await page(
    doc(
      '<template html="raw"><link rel="layout" href="other.html"><title>{{ a( }}</title></template>' +
        '<link rel="layout" href="base.html">',
      "c",
    ),
    {
      data: { raw: "" },
      resolveLayout: layouts({
        "base.html": doc(
          "<title>L</title>",
          '<template html="raw"><slot></slot></template><main><slot></slot></main>',
        ),
      }),
    },
  );
  expect(result.html).toBe(doc("<title>L</title>", "<main>c</main>"));
  expect(result.layouts).toEqual([{ href: "base.html", path: "layouts/base.html" }]);
});

test("<template html> の値の中の誤りは、その <template> を書いた場所を示す", async () => {
  const data = { raw: "<div>\n\n<vhtml-nope></vhtml-nope></div>" };
  const html = lines(
    "<!doctype html>",
    "<html><head></head><body>",
    '<template html="raw"></template>',
  );
  const message = "<vhtml-nope> のテンプレートが見つからない";
  await expect(page(html, { data })).rejects.toThrow(new TemplateError(message, "page.html", 3));
  await expect(
    page(doc('<link rel="layout" href="base.html">'), {
      data,
      resolveLayout: layouts({ "base.html": html }),
    }),
  ).rejects.toThrow(new TemplateError(message, "layouts/base.html", 3));
});
