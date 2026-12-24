import { expect, test } from "vite-plus/test";
import { TemplateError, transform } from "../src/index.ts";
import { expand, templates } from "./helpers.ts";

test("参照名が消えるコンポーネント: 参照タグがテンプレートの出力に置き換わる", async () => {
  const html = await expand("<vhtml-accordion></vhtml-accordion>", {
    accordion: "<details><summary>title</summary></details>",
  });
  expect(html).toBe('<details data-vhtml="accordion"><summary>title</summary></details>');
});

test("参照名が残るコンポーネント: テンプレート出力の同名タグは再展開しない", async () => {
  const html = await expand("<vhtml-tabs></vhtml-tabs>", {
    tabs: "<vhtml-tabs><div>inner</div></vhtml-tabs>",
  });
  expect(html).toBe('<vhtml-tabs data-vhtml="tabs"><div>inner</div></vhtml-tabs>');
});

test("テンプレート内の別の参照は再帰的に展開する", async () => {
  const html = await expand("<vhtml-card></vhtml-card>", {
    card: "<article><vhtml-badge></vhtml-badge></article>",
    badge: "<span>new</span>",
  });
  expect(html).toBe('<article data-vhtml="card"><span data-vhtml="badge">new</span></article>');
});

test("使われなかった引数は出力の最上位要素すべてへ透過し、class は連結する", async () => {
  const html = await expand(
    '<vhtml-pair id="x" class="extra" aria-label="pair" label="{{ greeting }}"></vhtml-pair>',
    { pair: '<p class="a">{{ label }}</p><p>2</p>' },
    { greeting: "hello" },
  );
  expect(html).toBe(
    '<p class="a extra" id="x" aria-label="pair" data-vhtml="pair">hello</p>' +
      '<p id="x" class="extra" aria-label="pair" data-vhtml="pair">2</p>',
  );
});

test("解析で作り直されて根要素の中に入った整形要素には、根要素の属性を付けない", async () => {
  // `</a>` が `<p>` より先に閉じるので、解析は `<p>` の中に `<a>` をもう 1 つ作る
  const html = await expand('<vhtml-x id="i"></vhtml-x>', {
    x: '<a href="/">a<p>b</a>c</p>',
  });
  expect(html).toBe(
    '<a href="/" id="i" data-vhtml="x">a</a><p id="i" data-vhtml="x"><a href="/">b</a>c</p>',
  );
});

test("テンプレートで使われた引数は透過しない（if / html でも同じ）", async () => {
  const html = await expand('<vhtml-x show="yes" raw="<b>r</b>" plain="p"></vhtml-x>', {
    x: '<div><template if="show">s</template><template html="raw"></template></div>',
  });
  expect(html).toBe('<div plain="p" data-vhtml="x">s<b>r</b></div>');
});

test("解決できない参照はパスと行番号つきの例外になる", async () => {
  const promise = transform("<div>\n<vhtml-missing></vhtml-missing></div>", {
    resolve: templates({}),
    path: "page.html",
  });
  await expect(promise).rejects.toBeInstanceOf(TemplateError);
  await expect(promise).rejects.toThrow(
    "page.html:2: <vhtml-missing> のテンプレートが見つからない",
  );
});

test("解決一覧には参照名とファイルパスが 1 回ずつ並ぶ", async () => {
  const result = await transform("<vhtml-a></vhtml-a><vhtml-a></vhtml-a><vhtml-b></vhtml-b>", {
    resolve: templates({ a: "<i></i>", b: "<b></b>" }),
  });
  expect(result.resolved).toEqual([
    { name: "a", path: "templates/a.html" },
    { name: "b", path: "templates/b.html" },
  ]);
});

test("素の <template> の中にある参照は不活性のまま残す", async () => {
  const html = await expand("<template><vhtml-a></vhtml-a></template>", { a: "<i></i>" });
  expect(html).toBe("<template><vhtml-a></vhtml-a></template>");
});

test("偽の <template if> の中で使う引数は透過しない。使われていない引数は透過する", async () => {
  const html = await expand('<vhtml-x title="T" id="i"></vhtml-x>', {
    x: '<div><template if="show"><h2>{{ title }}</h2></template></div>',
  });
  expect(html).toBe('<div id="i" data-vhtml="x"></div>');
});

test("空の <template each> の中で使う引数は透過しない。使われていない引数は透過する", async () => {
  const html = await expand('<vhtml-x label="L" id="i"></vhtml-x>', {
    x: '<ul><template each="item of items"><li title="{{ label }}">{{ item }}</li></template></ul>',
  });
  expect(html).toBe('<ul id="i" data-vhtml="x"></ul>');
});

test("|| の評価されなかった側の引数は透過しない。使われていない引数は透過する", async () => {
  const html = await expand('<vhtml-x a="A" b="B" id="i"></vhtml-x>', {
    x: "<p>{{ a || b }}</p>",
  });
  expect(html).toBe('<p id="i" data-vhtml="x">A</p>');
});

test("評価されない分岐の式の構文エラーも、テンプレートのパスと行で失敗する", async () => {
  const promise = expand("<vhtml-x></vhtml-x>", {
    x: '<div>\n<template if="show">\n{{ a() }}</template></div>',
  });
  await expect(promise).rejects.toBeInstanceOf(TemplateError);
  await expect(promise).rejects.toThrow(/^templates\/x\.html:3: /);
});

test("<template html> の中身は描画で捨てられるので、式として構文解析しない", async () => {
  const html = await expand('<vhtml-x h="<b>r</b>"></vhtml-x>', {
    x: '<div><template html="h">{{ a( }}</template></div>',
  });
  expect(html).toBe('<div data-vhtml="x"><b>r</b></div>');
});

test("別々の参照名が同じパスのテンプレートに解決されても、使った引数はテンプレートのソースごとに数える", async () => {
  const result = await transform('<vhtml-a title="A"></vhtml-a><vhtml-b title="B"></vhtml-b>', {
    resolve: (name) =>
      Promise.resolve(
        name === "a"
          ? { path: "templates/same.html", source: "<p>{{ title }}</p>" }
          : { path: "templates/same.html", source: "<p>b</p>" },
      ),
  });
  expect(result.html).toBe('<p data-vhtml="a">A</p><p title="B" data-vhtml="b">b</p>');
});
