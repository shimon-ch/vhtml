import { expect, test } from "vite-plus/test";
import { doc, expand, page, templates } from "./helpers.ts";

const card = '<article><h2><slot name="title">untitled</slot></h2><slot>empty</slot></article>';
const cardOf = (title: string, body: string): string =>
  `<article data-vhtml="card"><h2>${title}</h2>${body}</article>`;

test.for<[name: string, children: string, title: string, body: string]>([
  [
    "名前のあるものとないものへ移り、slot 属性は消える",
    '<b slot="title">T</b><p>c</p>',
    "<b>T</b>",
    "<p>c</p>",
  ],
  [
    "同じ名前のものは、書いた順に並ぶ",
    '<b slot="title">1</b>c<b slot="title">2</b>',
    "<b>1</b><b>2</b>",
    "c",
  ],
  ["差し込みがなければ、既定の中身が残る", "", "untitled", "empty"],
  ["空白だけなら、差し込みがないとみなす", '\n  <b slot="title">T</b>\n', "<b>T</b>", "empty"],
  ["差し込み先のない名前のものは、捨てられる", '<i slot="nope">x</i>c', "untitled", "c"],
])("子要素を <slot> へ差し込む: %s", async ([, children, title, body]) => {
  expect(await expand(`<vhtml-card>${children}</vhtml-card>`, { card })).toBe(cardOf(title, body));
});

test("差し込む子要素の中の参照は、書いた側の文脈で展開される", async () => {
  const html = await expand(
    '<vhtml-card name="card"><vhtml-badge label="{{ name }}"></vhtml-badge></vhtml-card>',
    { card: '<article title="{{ name }}"><slot></slot></article>', badge: "<i>{{ label }}</i>" },
    { name: "page" },
  );
  expect(html).toBe(
    '<article title="card" data-vhtml="card"><i data-vhtml="badge">page</i></article>',
  );
});

test("slot 属性を持つ参照は、根要素も資産も、その名前の <slot> に入る。ページでは、資産は <head> へ移る", async () => {
  const table = { card, badge: '<link rel="stylesheet" href="/badge.css"><i>b</i>' };
  const html = '<vhtml-card><vhtml-badge slot="title" id="b"></vhtml-badge></vhtml-card>';
  const css = '<link rel="stylesheet" href="/badge.css">';
  const badge = '<i id="b" data-vhtml="badge">b</i>';
  expect(await expand(html, table)).toBe(cardOf(css + badge, "empty"));

  const result = await page(doc("<title>t</title>", html), { resolve: templates(table) });
  expect(result.html).toBe(doc(`<title>t</title>${css}`, cardOf(badge, "empty")));
});

test("同じ名前の <slot> が続くときは、最初の 1 つだけが受け取る", async () => {
  const html = await expand("<vhtml-x>c</vhtml-x>", {
    x: "<p><slot>1</slot></p><p><slot>2</slot></p>",
  });
  expect(html).toBe('<p data-vhtml="x">c</p><p data-vhtml="x">2</p>');
});

test("テンプレートの素の <template> の中の <slot> には差し込まない", async () => {
  const shadow = '<template shadowrootmode="open"><slot></slot></template>';
  expect(
    await expand("<vhtml-x>c</vhtml-x>", { x: `<x-card>${shadow}<slot></slot></x-card>` }),
  ).toBe(`<x-card data-vhtml="x">${shadow}c</x-card>`);
});
