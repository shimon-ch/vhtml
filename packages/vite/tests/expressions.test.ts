import { expect, test } from "vite-plus/test";
import { TemplateError } from "../src/index.ts";
import { doc, expand, layouts, lines, page } from "./helpers.ts";

test.for<[expression: string, value: string]>([
  ["n", "3"],
  ["yes", "true"],
  ["no", "false"],
  ["obj", '{"a":{"b":1}}'],
  ["obj.a.b", "1"],
  ["obj.a.x.y", ""],
  ["obj.toString == undefined", "true"],
  ["none", ""],
  ["missing", ""],
  ["fn", ""],
  ["'a' ", "a"],
  ["\n(n)\n", "3"],
  ["!no", "true"],
  ["n == 3", "true"],
  ["n == '3'", "false"],
  ["n != '3'", "true"],
  ["none == null", "true"],
  ["missing == undefined", "true"],
  ["missing == null", "false"],
  ["no || 'x'", "x"],
  ["no && 'x'", "false"],
  ["yes && 'x' || 'y'", "x"],
  ["yes || no && no", "true"],
  ["(yes || no) && no", "false"],
  ["!no == yes", "true"],
])("{{ %s }} の値は「%s」", async ([expression, value]) => {
  const data = { n: 3, yes: true, no: false, none: null, obj: { a: { b: 1 } }, fn: () => {} };
  expect(await expand(`<textarea>{{${expression}}}</textarea>`, {}, data)).toBe(
    `<textarea>${value}</textarea>`,
  );
});

test("値は、テキストでも属性値でも HTML エスケープされる", async () => {
  // 属性値の < と > のエスケープは、2025 年の HTML 仕様の変更に合わせたもの（parse5 8.1 から）
  expect(await expand('<p title="{{ t }}">{{ t }}</p>', {}, { t: '<b>"&' })).toBe(
    '<p title="&lt;b&gt;&quot;&amp;">&lt;b&gt;"&amp;</p>',
  );
});

test.for<[written: string, output: string]>([
  ["{{ none }}", "<p>x</p>"],
  ["{{ missing }}", "<p>x</p>"],
  ["{{ no }}", '<p title="false">x</p>'],
  ["{{ empty }}", '<p title="">x</p>'],
  [" {{ none }} ", '<p title="  ">x</p>'],
  ["{{ none }}{{ missing }}", '<p title="">x</p>'],
  ["{{ none }}/a", '<p title="/a">x</p>'],
  ["{{ no && 'a' || null }}", "<p>x</p>"],
])(
  'title="%s" は、値の全体が 1 つの {{ }} で、null か undefined のときだけ、属性ごと消える',
  async ([written, output]) => {
    const data = { none: null, no: false, empty: "" };
    expect(await expand(`<p title="${written}">x</p>`, {}, data)).toBe(output);
  },
);

test("コンポーネントから見えるのは、自分の引数だけ。ページのデータは、引数で渡す。消えた属性は、渡していないのと同じになる", async () => {
  const html = await expand(
    '<vhtml-x own="{{ title }}" gone="{{ none }}"></vhtml-x>',
    { x: "<p>{{ own }}|{{ title }}|{{ gone == undefined }}</p>" },
    { title: "T", none: null },
  );
  expect(html).toBe('<p data-vhtml="x">T||true</p>');
});

test("値のない属性は空文字列の引数になる。渡したかどうかは != undefined で調べる", async () => {
  const html = await expand("<vhtml-x open></vhtml-x><vhtml-x></vhtml-x>", {
    x: "<p>{{ open == '' }}|{{ open != undefined }}</p>",
  });
  expect(html).toBe('<p data-vhtml="x">true|true</p><p data-vhtml="x">false|false</p>');
});

test("undefined はリテラルで、同じ名前のデータや引数を指さない", async () => {
  expect(await expand("<p>{{ undefined }}</p>", {}, { undefined: "u" })).toBe("<p></p>");
  expect(await expand('<vhtml-x undefined="u"></vhtml-x>', { x: "<p>{{ undefined }}</p>" })).toBe(
    '<p undefined="u" data-vhtml="x"></p>',
  );
});

test.for<[expression: string, message: string]>([
  ["", "式が空"],
  ["a +", "許可しない記号「+」"],
  ["a = 1", "許可しない記号「=」"],
  ["a[0]", "許可しない記号「[」"],
  ["f()", "式の途中に余分な記号がある"],
  ["a b", "式の途中に余分な記号がある"],
  ["a ==", "式が途中で終わっている"],
  [")", "ここに「)」は置けない"],
  ["(a", "括弧が閉じていない"],
  ["a.", "「.」の後には名前が要る"],
  ["a.1", "「.」の後には名前が要る"],
  ["'a", "文字列が閉じていない"],
  ["1.2.3", "数値として読めない「1.2.3」"],
])("式の誤り {{ %s }} は、「%s」と、書いた場所を示して失敗する", async ([expression, message]) => {
  const at = (path: string): TemplateError =>
    new TemplateError(`${message}: ${expression}`, path, 3);
  const html = `<p>\n\n{{ ${expression} }}</p>`;
  await expect(expand(html)).rejects.toThrow(at("page.html"));
  // テンプレートでは、評価されない分岐の誤りも示す
  const x = `<p><template if="no">\n\n{{ ${expression} }}</template></p>`;
  await expect(expand("<vhtml-x></vhtml-x>", { x })).rejects.toThrow(at("templates/x.html"));
});

test("中身を解析しない要素の中は、展開せずに残す。属性は展開する", async () => {
  for (const tag of ["style", "script", "xmp", "iframe", "noembed", "noframes", "noscript"]) {
    expect(await expand(`<${tag} id="{{ x }}">{{ x }}</${tag}>`, {}, { x: "X" })).toBe(
      `<${tag} id="X">{{ x }}</${tag}>`,
    );
  }
  expect(await expand("<plaintext>{{ x }}", {}, { x: "X" })).toBe("<plaintext>{{ x }}</plaintext>");
});

test("<title>、<textarea>、SVG の <style> の中は解析されるので、展開する", async () => {
  const html = (x: string): string =>
    `<title>${x}</title><textarea>${x}</textarea><svg><style>${x}</style></svg>`;
  expect(await expand(html("{{ x }}"), {}, { x: "<X>" })).toBe(html("&lt;X&gt;"));
});

test("{{ を含むインラインスクリプトは、式とみなさない。テンプレートでも、引数の数に入れない", async () => {
  const script = "<script>function f(){{let a=1}}</script>";
  expect(await expand('<vhtml-x a="1"></vhtml-x>', { x: `<div>${script}</div>` })).toBe(
    `<div a="1" data-vhtml="x">${script}</div>`,
  );
});

test("文字参照で書いた波括弧は {{ }} の区切りにならず、文字参照のまま出る。そのまま書いた {{ }} は、並べても展開される", async () => {
  const html = (a: string): string =>
    `<p title="${a} &#123;&#123; a &#125;&#125;">${a} &#123;&#123; a &#125;&#125;</p>` +
    '<script>"&lbrace;&#123;"</script>';
  const output = html("A");
  expect(await expand(html("{{ a }}"), {}, { a: "A" })).toBe(output);
  expect(await expand('<vhtml-x a="A"></vhtml-x>', { x: `<div>${html("{{ a }}")}</div>` })).toBe(
    `<div data-vhtml="x">${output}</div>`,
  );
  const result = await page(doc('<link rel="layout" href="base.html">'), {
    data: { a: "A" },
    resolveLayout: layouts({ "base.html": doc("", html("{{ a }}")) }),
  });
  expect(result.html).toBe(doc("", output));
});

test("10 進、16 進、名前のどの文字参照も、末尾の ; を省いた数値参照も、区切りにならない", async () => {
  expect(
    await expand("<p>&#x7b;&#X7B; a &#0125;&rcub; &lbrace;&lcub; b &#x7D&#125 &#1234;</p>"),
  ).toBe("<p>&#123;&#123; a &#125;&#125; &#123;&#123; b &#125;&#125; \u04d2</p>");
});

test("<script>、<style>、コメントの中の文字参照は、書かれたまま残る", async () => {
  const html =
    '<script>const s = "&#123;&#123; t &#125;&#125; &lbrace;&#x7d";</script>' +
    '<style>p::before{content:"&lcub;"}</style><!-- &#123;&#123; t &#125;&#125; &rbrace; -->';
  expect(await expand(html, {}, { t: "T" })).toBe(html);
});

test("引数と式の中では、文字参照の波括弧は { と } として扱う", async () => {
  const html = await expand('<vhtml-x open="&#123;"></vhtml-x>', {
    x: "<p>{{ open == '&#123;' }}<template if=\"open == '{'\">|{{ '&#125;' == '}' }}</template></p>",
  });
  expect(html).toBe('<p data-vhtml="x">true|true</p>');
});

test("ソースに非文字 U+FDD0 か U+FDD1 があれば、書いた場所を示して失敗する", async () => {
  const source = (mark: string): string => lines("<!doctype html>\r", `<html><body>${mark}</body>`);
  const at = (code: string, path: string): TemplateError =>
    new TemplateError(`非文字 ${code} は vhtml が内部で使うので書けない`, path, 2);

  await expect(page(source("\uFDD0"))).rejects.toThrow(at("U+FDD0", "page.html"));
  await expect(
    page(doc('<link rel="layout" href="base.html">'), {
      resolveLayout: layouts({ "base.html": source("\uFDD1") }),
    }),
  ).rejects.toThrow(at("U+FDD1", "layouts/base.html"));
  await expect(expand("<vhtml-x></vhtml-x>", { x: "<p></p>\n\uFDD0" })).rejects.toThrow(
    at("U+FDD0", "templates/x.html"),
  );
});
