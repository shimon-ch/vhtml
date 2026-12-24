import { expect, test } from "vite-plus/test";
import { TemplateError } from "../src/index.ts";
import { doc, layouts, lines, page, templates } from "./helpers.ts";

const link = '<link rel="layout" href="base.html">';

test("本文は <slot> へ、<head> の子はレイアウトの <head> へ移り、<html> と <body> の属性は合流する", async () => {
  const result = await page(
    `<!DOCTYPE html><html lang="ja" class="page"><head>${link}<title>P</title><meta name="description" content="d"></head>` +
      '<body class="article"><h1>h</h1><p slot="footer">f</p></body></html>',
    {
      resolveLayout: layouts({
        "base.html":
          '<!DOCTYPE html><html lang="en" class="base"><head><title>L</title><link rel="stylesheet" href="/base.css"></head>' +
          '<body class="layout" data-theme="light"><vhtml-nav></vhtml-nav><main><slot></slot></main>' +
          '<footer><slot name="footer">default</slot></footer></body></html>',
      }),
      resolve: templates({ nav: "<nav>n</nav>" }),
    },
  );
  expect(result).toEqual({
    html:
      '<!DOCTYPE html><html lang="ja" class="base page"><head><title>P</title><meta name="description" content="d">' +
      '<link rel="stylesheet" href="/base.css"></head><body class="layout article" data-theme="light">' +
      '<nav data-vhtml="nav">n</nav><main><h1>h</h1></main><footer><p>f</p></footer></body></html>',
    layouts: [{ href: "base.html", path: "layouts/base.html" }],
    resolved: [{ name: "nav", path: "templates/nav.html" }],
  });
});

const scheme = '<meta name="color-scheme" content="light dark">';
const ifX = (title: string): string => `<template if="x"><title>${title}</title></template>`;

/** `<head>` の中身の合流。`x` は、式から見えるデータ `x` が真のときの結果。偽のときに違えば `notX` に書く。 */
interface HeadCase {
  name: string;
  page: string;
  layout: string;
  x: string;
  notX?: string;
}

test.for<HeadCase>([
  {
    name: "ページになければ、レイアウトのものが残る",
    page: "",
    layout: `<meta charset="utf-8"><meta name="viewport" content="l"><title>L</title>${scheme}`,
    x: `<meta charset="utf-8"><meta name="viewport" content="l"><title>L</title>${scheme}`,
  },
  {
    name: "どちらにもあれば、ページのものが、レイアウトのものの位置に入る",
    page: '<title>P</title><meta name="viewport" content="p"><meta charset="UTF-8">',
    layout: `<meta charset="utf-8"><meta name="viewport" content="l"><title>L</title>${scheme}`,
    x: `<meta charset="UTF-8"><meta name="viewport" content="p"><title>P</title>${scheme}`,
  },
  {
    name: "レイアウトになければ、末尾に入る",
    page: "<title>P</title>",
    layout: scheme,
    x: `${scheme}<title>P</title>`,
  },
  {
    name: "素の <template> の中のものは数えない（ページ）",
    page: "<template><title>T</title></template>",
    layout: "<title>L</title>",
    x: "<title>L</title><template><title>T</title></template>",
  },
  {
    name: "素の <template> の中のものは数えない（レイアウト）",
    page: "<title>P</title>",
    layout: "<template><title>T</title></template><title>L</title>",
    x: "<template><title>T</title></template><title>P</title>",
  },
  {
    name: "<template if> の中のものも数える（レイアウト）",
    page: "<title>P</title>",
    layout: `${ifX("A")}<title>L</title>${scheme}`,
    x: `<title>P</title>${scheme}`,
  },
  {
    name: "<template if> の中のものより、<head> の直下のものを残す（ページ）",
    page: `${ifX("A")}<title>P</title>`,
    layout: "<title>L</title>",
    x: "<title>P</title>",
  },
  {
    name: "レイアウトの <template if> の中にしかなければ、その位置には入れず、末尾に入れる",
    page: "<title>P</title>",
    layout: `${ifX("L")}${scheme}`,
    x: `${scheme}<title>P</title>`,
  },
  {
    name: "ページの値を式で切り替えれば、いつもレイアウトのものの位置に入る",
    page: "<title>{{ x && 'P' || '既定' }}</title>",
    layout: `<title>L</title>${scheme}`,
    x: `<title>P</title>${scheme}`,
    notX: `<title>既定</title>${scheme}`,
  },
  {
    name: "既知の制約: ページの <template if> の中にしかなければ、偽のときレイアウトのものも残らない",
    page: ifX("P"),
    layout: `<title>L</title>${scheme}`,
    x: `${scheme}<title>P</title>`,
    notX: scheme,
  },
  {
    name: "既知の制約: レイアウトが <template if> の真と偽に分けて書くと、前のものだけが残る",
    page: "",
    layout: `${ifX("X")}<template if="!x"><title>N</title></template>${scheme}`,
    x: `<title>X</title>${scheme}`,
    notX: scheme,
  },
  {
    name: "既知の制約: <template html> の値にあるものは、合流のときまだないので、両方が出る",
    page: "<title>P</title>",
    layout: "<template html=\"'<title>H</title>'\"></template>",
    x: "<title>H</title><title>P</title>",
  },
  {
    name: "ページのもので消えるレイアウトのものは、式の誤りがあっても評価されない",
    page: "<title>P</title>",
    layout: "<title>{{ a( }}</title>",
    x: "<title>P</title>",
  },
])(
  "<title>、charset、viewport は 1 つだけ残る: $name",
  async ({ page: head, layout, x, notX = x }) => {
    for (const [value, merged] of [
      [true, x],
      [false, notX],
    ] as const) {
      const result = await page(doc(link + head), {
        data: { x: value },
        resolveLayout: layouts({ "base.html": doc(layout, "<slot></slot>") }),
      });
      expect(result.html).toBe(doc(merged));
    }
  },
);

test("レイアウトの <template if> の中の参照に差し込む <title> も、ページに <title> があれば消える", async () => {
  const result = await page(doc(`${link}<title>P</title>`), {
    resolveLayout: layouts({
      "base.html": doc(
        '<template if="true"><vhtml-seo><title>L</title></vhtml-seo></template>',
        "<slot></slot>",
      ),
    }),
    resolve: templates({ seo: '<meta name="description" content="d">' }),
  });
  expect(result.html).toBe(
    doc('<meta name="description" content="d" data-vhtml="seo"><title>P</title>'),
  );
});

test("レイアウトは多段にできる。外側の <slot> へ順に入り、<title> はページ、内側、外側の順に優先する", async () => {
  const resolveLayout = layouts({
    "inner.html": doc(
      '<link rel="layout" href="outer.html"><title>I</title>',
      "<i><slot></slot></i>",
    ),
    "outer.html": doc(`<title>O</title>${scheme}`, "<b><slot></slot></b>"),
  });
  for (const [title, kept] of [
    ["", "I"],
    ["<title>P</title>", "P"],
  ] as const) {
    const result = await page(doc(`<link rel="layout" href="inner.html">${title}`, "c"), {
      resolveLayout,
    });
    expect(result.html).toBe(doc(`<title>${kept}</title>${scheme}`, "<b><i>c</i></b>"));
    expect(result.layouts.map(({ href }) => href)).toEqual(["inner.html", "outer.html"]);
  }
});

test("レイアウトの <template if> の中の <slot> には差し込む。素の <template> の中の <slot> には差し込まない", async () => {
  const shadow = '<template shadowrootmode="open"><slot></slot></template>';
  const resolveLayout = layouts({
    "base.html": doc(
      "",
      `<x-shell>${shadow}<template if="x"><main><slot></slot></main></template></x-shell>`,
    ),
  });
  for (const [x, main] of [
    [true, "<main>c</main>"],
    [false, ""],
  ] as const) {
    const result = await page(doc(link, "c"), { data: { x }, resolveLayout });
    expect(result.html).toBe(doc("", `<x-shell>${shadow}${main}</x-shell>`));
  }
});

test('素の <template> の中の <link rel="layout"> は、レイアウトの指定とみなさない', async () => {
  const html = doc(`<title>t</title><template>${link}</template>`, "c");
  const result = await page(html, {
    resolveLayout: layouts({ "base.html": doc("", "<main><slot></slot></main>") }),
  });
  expect(result).toEqual({ html, layouts: [], resolved: [] });
});

test('<link rel="layout"> の href に文字参照で書いた波括弧は、{ と } として解決に渡る', async () => {
  const result = await page(doc('<link rel="layout" href="&#123;base&#125;.html">'), {
    resolveLayout: layouts({ "{base}.html": doc("", "<slot></slot>") }),
  });
  expect(result.layouts).toEqual([{ href: "{base}.html", path: "layouts/{base}.html" }]);
});

test("レイアウトの指定の誤りは、書いた場所を示して失敗する", async () => {
  const using = (href: string): string =>
    doc(`\n<link rel="layout" href="${href}">`, "<slot></slot>");
  const at = (message: string, path = "page.html"): TemplateError =>
    new TemplateError(message, path, 2);

  await expect(page(using("a.html"))).rejects.toThrow(
    at("レイアウトを解決する resolveLayout が渡されていない"),
  );
  const resolveLayout = layouts({ "a.html": using("b.html"), "b.html": using("a.html") });
  await expect(page(using("x.html"), { resolveLayout })).rejects.toThrow(
    at("レイアウト x.html が見つからない"),
  );
  await expect(page(using(""), { resolveLayout })).rejects.toThrow(
    at('<link rel="layout"> に href がない'),
  );
  await expect(page(using("a.html"), { resolveLayout })).rejects.toThrow(
    at("レイアウト a.html が循環している", "layouts/b.html"),
  );
});

test.for<[written: string, message: string]>([
  ["<p>{{ a + b }}</p>", "許可しない記号「+」: a + b"],
  ['<p title="{{ a + b }}"></p>', "許可しない記号「+」: a + b"],
  ['<template if="a + b"></template>', "許可しない記号「+」: a + b"],
  ['<template each="i of a + b"></template>', "許可しない記号「+」: a + b"],
  ['<template html="a + b"></template>', "許可しない記号「+」: a + b"],
  ['<template each="i of list"><p>{{ i + 1 }}</p></template>', "許可しない記号「+」: i + 1"],
  ['<template each="list"></template>', "each は「item of items」の形で書く: list"],
  ['<template each="i of title"></template>', "each の対象が配列でない: title"],
  ["<vhtml-nope></vhtml-nope>", "<vhtml-nope> のテンプレートが見つからない"],
])("%s の誤りは、どのファイルに書いても、そのファイルと行を示す", async ([written, message]) => {
  /** 3 行目に `body` を書いた文書 */
  const source = (head: string, body: string): string =>
    lines(
      "<!doctype html>",
      `<html><head>${head}</head><body>`,
      body,
      "<slot></slot></body></html>",
    );
  const run = (html: string, table: Record<string, string>): Promise<unknown> =>
    page(html, {
      data: { list: [1], title: "t" },
      resolveLayout: layouts(table),
      resolve: templates({ x: lines("<div>", "", written, "</div>") }),
    });
  const at = (path: string): TemplateError => new TemplateError(message, path, 3);
  const outer = doc("", "<slot></slot>");
  const toOuter = '<link rel="layout" href="outer.html">';

  await expect(run(source(link, written), { "base.html": outer })).rejects.toThrow(at("page.html"));
  await expect(run(doc(link), { "base.html": source("", written) })).rejects.toThrow(
    at("layouts/base.html"),
  );
  await expect(
    run(doc(link), { "base.html": source(toOuter, written), "outer.html": outer }),
  ).rejects.toThrow(at("layouts/base.html"));
  await expect(
    run(doc(link), { "base.html": doc("", '<vhtml-x title="t"></vhtml-x><slot></slot>') }),
  ).rejects.toThrow(at("templates/x.html"));
});
