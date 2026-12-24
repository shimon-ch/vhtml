import { expect, test } from "vite-plus/test";
import { doc, headOf, layouts, lines, page, templates } from "./helpers.ts";

// `<head>` の中の字下げと改行の扱い（ADR-0030）

const css = (href: string): string => `<link rel="stylesheet" href="${href}">`;
const meta = '<meta name="description" content="d">';

/** `<head>` の中を 1 行に 1 つずつ `indent` で字下げした文書。 */
const formatted = (head: readonly string[], body = "", indent = "    "): string =>
  lines(
    "<!doctype html>",
    "<html>",
    "  <head>",
    ...head.map((line) => indent + line),
    "  </head>",
    `  <body>${body}</body>`,
    "</html>",
  );

/** `<head>` の中の行。要素が消えたり、移ったり、合流したりした後も、1 行に 1 つずつ並ぶ。 */
interface HeadCase {
  name: string;
  page: string[];
  body?: string;
  layout?: string[];
  head: string[];
}

test.for<HeadCase>([
  {
    name: "偽の <template if>、空の <template each>、空の <template html> は、空行を残さない",
    page: [
      "<title>t</title>",
      `<template if="no">${meta}</template>`,
      '<template each="i of none"><meta name="{{ i }}"></template>',
      '<template html="empty"></template>',
      '<template if="yes"></template>',
    ],
    head: ["<title>t</title>"],
  },
  {
    name: "<template if> の中の参照が空白だけを出しても、空行を残さない",
    page: ["<title>t</title>", '<template if="yes"><vhtml-blank></vhtml-blank></template>'],
    head: ["<title>t</title>"],
  },
  {
    name: "重複した資産を除いても、空行を残さない",
    page: [css("/a.css"), "<title>t</title>", css("/a.css")],
    head: ["<title>t</title>", css("/a.css")],
  },
  {
    name: "本文から集約した資産は、<head> の字下げで入る",
    page: ["<title>t</title>"],
    body: "<vhtml-a></vhtml-a>",
    head: ["<title>t</title>", css("/a.css")],
  },
  {
    name: "<head> がコメントで始まっても、集約した資産は <head> の字下げで入る",
    page: ["<!-- c --><title>t</title>"],
    body: "<vhtml-a></vhtml-a>",
    head: ["<!-- c --><title>t</title>", css("/a.css")],
  },
  {
    name: "<head> の子がすべて消えても、集約した資産は元の字下げで入る",
    page: [`<template if="no">${meta}</template>`],
    body: "<vhtml-a></vhtml-a>",
    head: [css("/a.css")],
  },
  {
    name: "ページの要素とコメントは、レイアウトの要素の後に 1 行ずつ並ぶ",
    page: ['<link rel="layout" href="base.html">', "<title>P</title>", "<!-- c -->", meta],
    layout: ['<meta charset="utf-8">', "<title>L</title>", css("/site.css")],
    head: ['<meta charset="utf-8">', "<title>P</title>", "<!-- c -->", meta, css("/site.css")],
  },
  {
    name: "レイアウトの <head> の子が資産だけでも、字下げは保たれる",
    page: ['<link rel="layout" href="base.html">'],
    body: "<vhtml-a></vhtml-a>",
    layout: [css("/site.css")],
    head: [css("/site.css"), css("/a.css")],
  },
])("$name", async ({ page: written, body, layout = [], head }) => {
  const result = await page(formatted(written, body), {
    data: { no: false, yes: true, none: [], empty: "" },
    resolveLayout: layouts({ "base.html": formatted(layout, "<slot></slot>") }),
    resolve: templates({
      a: `${css("/a.css")}<div>a</div>`,
      blank: '<template if="no"><meta name="x"></template>\n',
    }),
  });
  expect(headOf(result.html)).toBe(
    lines("<head>", ...head.map((line) => `    ${line}`), "  </head>"),
  );
});

test("字下げの違うページとレイアウトが合流すると、最も外側のレイアウトの字下げに揃う", async () => {
  const result = await page(
    formatted(['<link rel="layout" href="inner.html">', "<title>P</title>", meta], "", "  "),
    {
      resolveLayout: layouts({
        "inner.html": formatted(
          ['<link rel="layout" href="outer.html">', css("/inner.css")],
          "<slot></slot>",
          "      ",
        ),
        "outer.html": formatted(["<title>O</title>"], "<slot></slot>", "\t"),
      }),
    },
  );
  expect(headOf(result.html)).toBe(
    lines("<head>", "\t<title>P</title>", `\t${meta}`, `\t${css("/inner.css")}`, "  </head>"),
  );
});

test("1 行で書いた <head> には、改行も字下げも足さない", async () => {
  const result = await page(doc(" <title>t</title>", "<vhtml-a></vhtml-a>"), {
    resolve: templates({ a: `${css("/a.css")}<div>a</div>` }),
  });
  expect(result.html).toBe(doc(` <title>t</title>${css("/a.css")}`, '<div data-vhtml="a">a</div>'));
});

test("<head> の外の空白は、資産を集約しても、参照が空白だけを出しても、そのまま残す", async () => {
  const body = (script: string, a: string, blank: string): string =>
    lines("", "  <p>x</p>", `  ${script}`, `  ${a}`, `  ${blank}`, "");
  const result = await page(
    doc(
      "",
      body(
        '<script type="module" src="/x.js"></script>',
        "<vhtml-a></vhtml-a>",
        "<vhtml-blank></vhtml-blank>",
      ),
    ),
    {
      resolve: templates({
        a: `${css("/a.css")}<div>a</div>`,
        blank: '<template if="no"><i></i></template>\n',
      }),
    },
  );
  expect(result.html).toBe(
    doc(
      `<script type="module" src="/x.js"></script>${css("/a.css")}`,
      body("", '<div data-vhtml="a">a</div>', "\n"),
    ),
  );
});
