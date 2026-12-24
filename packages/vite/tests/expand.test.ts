import { expect, test } from "vite-plus/test";
import { TemplateError, transform } from "../src/index.ts";
import { expand, templates } from "./helpers.ts";

test("参照はテンプレートの中身に置き換わる。テンプレートの中の別の参照も置き換わる", async () => {
  const html = await expand("<vhtml-card></vhtml-card>", {
    card: "<article><vhtml-badge></vhtml-badge></article>",
    badge: "<span>new</span>",
  });
  expect(html).toBe('<article data-vhtml="card"><span data-vhtml="badge">new</span></article>');
});

test("テンプレートの中の同じ名前の要素は、Custom Element とみなして残す", async () => {
  const html = await expand("<vhtml-tabs></vhtml-tabs>", {
    tabs: "<vhtml-tabs><div>inner</div></vhtml-tabs>",
  });
  expect(html).toBe('<vhtml-tabs data-vhtml="tabs"><div>inner</div></vhtml-tabs>');
});

test("互いに参照し合うテンプレートは、同じ名前に戻ったところで止まる", async () => {
  const html = await expand("<vhtml-a></vhtml-a>", {
    a: "<i><vhtml-b></vhtml-b></i>",
    b: "<b><vhtml-a></vhtml-a></b>",
  });
  expect(html).toBe('<i data-vhtml="a"><b data-vhtml="b"><vhtml-a></vhtml-a></b></i>');
});

test("素の <template> の中の参照は、置き換えずに残す", async () => {
  const html = "<template><vhtml-a></vhtml-a></template>";
  expect(await expand(html, { a: "<i></i>" })).toBe(html);
});

test("同じ参照を何度書いても、それぞれの引数で展開される", async () => {
  const html = await expand('<vhtml-x a="1"></vhtml-x><vhtml-x a="2"></vhtml-x>', {
    x: '<p title="{{ a }}"><template if="a"><b>{{ a }}</b></template></p>',
  });
  expect(html).toBe(
    '<p title="1" data-vhtml="x"><b>1</b></p><p title="2" data-vhtml="x"><b>2</b></p>',
  );
});

test("式が使わない引数は、すべての根要素へ透過する。class はつなぎ、ほかの属性は置き換える", async () => {
  const html = await expand(
    '<vhtml-pair id="x" class="extra" label="{{ greeting }}"></vhtml-pair>',
    { pair: '<p id="p" class="a">{{ label }}</p><p>2</p>' },
    { greeting: "hello" },
  );
  expect(html).toBe(
    '<p id="x" class="a extra" data-vhtml="pair">hello</p>' +
      '<p id="x" class="extra" data-vhtml="pair">2</p>',
  );
});

test.for<[where: string, template: string, output: string]>([
  ["テキスト", "<p>{{ a }}</p>", '<p id="i" data-vhtml="x">A</p>'],
  ["属性", '<p title="{{ a }}"></p>', '<p title="A" id="i" data-vhtml="x"></p>'],
  ["評価されない || の右", "<p>{{ 'x' || a }}</p>", '<p id="i" data-vhtml="x">x</p>'],
  ["評価されない && の右", "<p>{{ b && a }}</p>", '<p id="i" data-vhtml="x"></p>'],
  ["if の条件", '<p><template if="a">x</template></p>', '<p id="i" data-vhtml="x">x</p>'],
  ["偽の if の中", '<p><template if="b">{{ a }}</template></p>', '<p id="i" data-vhtml="x"></p>'],
  [
    "空の each の中",
    '<p><template each="i of b">{{ a }}</template></p>',
    '<p id="i" data-vhtml="x"></p>',
  ],
  ["html の値", '<p><template html="a"></template></p>', '<p id="i" data-vhtml="x">A</p>'],
])("式（%s）が使う引数は、値によらず透過しない", async ([, template, output]) => {
  expect(await expand('<vhtml-x a="A" id="i"></vhtml-x>', { x: template })).toBe(output);
});

test("解析で作り直されて根要素の中に入った整形要素には、根要素の属性を付けない", async () => {
  // `</a>` が `<p>` より先に閉じるので、解析は `<p>` の中に `<a>` をもう 1 つ作る
  const html = await expand('<vhtml-x id="i"></vhtml-x>', { x: '<a href="/">a<p>b</a>c</p>' });
  expect(html).toBe(
    '<a href="/" id="i" data-vhtml="x">a</a><p id="i" data-vhtml="x"><a href="/">b</a>c</p>',
  );
});

test("解決できない参照は、書いた場所を示して失敗する", async () => {
  await expect(expand("<div>\n<vhtml-nope></vhtml-nope></div>")).rejects.toThrow(
    new TemplateError("<vhtml-nope> のテンプレートが見つからない", "page.html", 2),
  );
});

test("解決した参照の一覧には、名前とファイルが 1 回ずつ並ぶ", async () => {
  const result = await transform("<vhtml-a></vhtml-a><vhtml-a></vhtml-a><vhtml-b></vhtml-b>", {
    resolve: templates({ a: "<i></i>", b: "<b></b>" }),
  });
  expect(result.resolved).toEqual([
    { name: "a", path: "templates/a.html" },
    { name: "b", path: "templates/b.html" },
  ]);
});
