import { expect, test } from "vite-plus/test";
import { TemplateError } from "../src/index.ts";
import { assetResolver, doc, expand, layouts, lines, page, templates } from "./helpers.ts";

const css = (href: string): string => `<link rel="stylesheet" href="${href}">`;

/** 参照 `<vhtml-a>` だけを置いたページと、その出力。テンプレートの中身は、資産と `<i></i>` だけにする。 */
const usage = doc("<title>t</title>", '<vhtml-a v="1"></vhtml-a>');
const output = (assets: string): string =>
  doc(`<title>t</title>${assets}`, '<i v="1" data-vhtml="a"></i>');

test("テンプレートの資産は、文書順のまま <head> の末尾へ移り、同じ種類と URL のものは最初の 1 つだけ残る", async () => {
  const assets =
    `${css("/a.css")}<link rel="modulepreload" href="/a.js">` +
    '<link rel="preload" href="/f.woff2" as="font"><script type="module" src="/a.js"></script>';
  const script = '<script type="module" src="/page.js"></script>';
  const again = '<link rel="preload stylesheet" as="style" href="/a.css">';
  const result = await page(
    doc("<title>t</title>", `<vhtml-a></vhtml-a><vhtml-b></vhtml-b>${script}`),
    { resolve: templates({ a: `${assets}<i></i>`, b: `${again}<b></b>` }) },
  );
  expect(result.html).toBe(
    doc(`<title>t</title>${assets}${script}`, '<i data-vhtml="a"></i><b data-vhtml="b"></b>'),
  );
});

test.for<[name: string, html: string]>([
  ["src のない <script type=module>", doc("", '<script type="module">1</script>')],
  ["モジュールでない <script>", doc("", '<script src="/x.js"></script>')],
  ["資産でない <link>", doc("", '<link rel="stylesheet/less" href="/a.less">')],
  ["素の <template> の中の資産", doc(`<title>t</title><template>${css("/a.css")}</template>`)],
  [
    "影の木の中の資産",
    doc("", `<x-card><template shadowrootmode="open">${css("/a.css")}</template></x-card>`),
  ],
])("%s は、書いた場所に残す", async ([, html]) => {
  expect((await page(html)).html).toBe(html);
});

test("断片には <head> がないので、資産は書いた場所に残る。資産は根要素とみなさず、引数も渡さない", async () => {
  expect(await expand('<vhtml-a id="x"></vhtml-a>', { a: `${css("/a.css")}<i></i>` })).toBe(
    `${css("/a.css")}<i id="x" data-vhtml="a"></i>`,
  );
});

test("<template html> の値の中の <template if> は評価されないので、中の資産も移さない", async () => {
  const raw = `<template if="x">${css("/client.css")}</template>`;
  const result = await page(doc("", '<template html="raw"></template>'), {
    data: { raw, x: true },
  });
  expect(result.html).toBe(doc("", raw));
});

test.for<[written: string, specifier: string | undefined, url: string]>([
  ["./index.css", "./index.css", "/fs/templates/index.css"],
  ["../b.css?q=1#h", "../b.css", "/fs/b.css?q=1#h"],
  ["@scope/pkg/index.css", "@scope/pkg/index.css", "/pkg/@scope/pkg/index.css"],
  ["/root.css", undefined, "/root.css"],
  ["https://example.com/x.css", undefined, "https://example.com/x.css"],
  ["", undefined, ""],
  ["?q", undefined, "?q"],
  ["./{{ v }}.css", undefined, "./1.css"],
  ["./a.css?v={{ v }}", "./a.css", "/fs/templates/a.css?v=1"],
  ["./&#123;a&#125;.css", "./{a}.css", "/fs/templates/&#123;a&#125;.css"],
  ["./a.css#&#123;&#123;v&#125;&#125;", "./a.css", "/fs/templates/a.css#&#123;&#123;v&#125;&#125;"],
])(
  "テンプレートに書いた資産 %s は、ファイルを指す部分（%s）だけを解決し、%s になる",
  async ([written, specifier, url]) => {
    const { calls, resolveAsset } = assetResolver();
    const result = await page(usage, {
      resolve: templates({ a: `${css(written)}<i title="{{ v }}"></i>` }),
      resolveAsset,
    });
    expect(calls).toEqual(specifier === undefined ? [] : [[specifier, "templates/a.html"]]);
    expect(result.html).toBe(
      doc(`<title>t</title>${css(url)}`, '<i title="1" data-vhtml="a"></i>'),
    );
  },
);

test.for<[written: string, resolved: string, url: string]>([
  ["./a.css?q", "/a.css?v=1", "/a.css?v=1&amp;q"],
  ["./a.css", "/a.css?v=1#r", "/a.css?v=1#r"],
  ["./a.css#w", "/a.css?v=1#r", "/a.css?v=1#w"],
])(
  "%s が %s に解決されたら、? から後ろはつなぎ、# から後ろは書いた方を使う",
  async ([written, resolved, url]) => {
    const result = await page(usage, {
      resolve: templates({ a: `${css(written)}<i></i>` }),
      resolveAsset: async () => resolved,
    });
    expect(result.html).toBe(output(css(url)));
  },
);

test("レイアウトの資産は、レイアウトの位置から解決する。ページの資産は、書かれたまま残す", async () => {
  const { calls, resolveAsset } = assetResolver();
  const result = await page(doc(`<link rel="layout" href="base.html">${css("./page.css")}`), {
    resolveLayout: layouts({ "base.html": doc(css("./base.css"), "<slot></slot>") }),
    resolveAsset,
  });
  expect(calls).toEqual([["./base.css", "layouts/base.html"]]);
  expect(result.html).toBe(doc(css("/fs/layouts/base.css") + css("./page.css")));
});

test("<template> の中の資産も、指示の有無によらず、テンプレートの位置から解決する。<template html> の中身は捨てられるので、解決しない", async () => {
  const { calls, resolveAsset } = assetResolver();
  const inert = (href: string): string =>
    `<template>${css(href)}<template html="v">${css(href)}</template></template>`;
  const result = await page(usage, {
    resolve: templates({
      a: `<i>${inert("./inert.css")}<template if="v">${css("./if.css")}</template><template html="v">${css("./html.css")}</template></i>`,
    }),
    resolveAsset,
  });
  expect(calls).toEqual([
    ["./inert.css", "templates/a.html"],
    ["./if.css", "templates/a.html"],
  ]);
  expect(result.html).toBe(
    doc(
      `<title>t</title>${css("/fs/templates/if.css")}`,
      `<i data-vhtml="a">${inert("/fs/templates/inert.css")}1</i>`,
    ),
  );
});

test("解決した URL が同じなら、別々のテンプレートの資産も、ページに書いた資産も、1 つにまとまる", async () => {
  const result = await page(doc(css("/{a}.css"), "<vhtml-a></vhtml-a><vhtml-b></vhtml-b>"), {
    resolve: templates({ a: `${css("./x.css")}<i></i>`, b: `${css("pkg/y.css")}<b></b>` }),
    resolveAsset: async () => "/{a}.css",
  });
  expect(result.html).toBe(doc(css("/{a}.css"), '<i data-vhtml="a"></i><b data-vhtml="b"></b>'));
});

test("同じファイルに書いた同じ指定子は、1 回の変換の中で 1 回だけ解決する", async () => {
  const { calls, resolveAsset } = assetResolver();
  const twice = css("./a.css") + css("./a.css");
  await page(
    doc(
      '<link rel="layout" href="base.html">',
      "<vhtml-a></vhtml-a><vhtml-a></vhtml-a><vhtml-b></vhtml-b>",
    ),
    {
      resolveLayout: layouts({ "base.html": doc(css("./a.css"), `${twice}<slot></slot>`) }),
      resolve: templates({ a: twice, b: twice }),
      resolveAsset,
    },
  );
  expect(calls).toEqual([
    ["./a.css", "layouts/base.html"],
    ["./a.css", "templates/a.html"],
    ["./a.css", "templates/b.html"],
  ]);
});

test("resolveAsset を渡さなければ、資産の URL は書き換わらない", async () => {
  const result = await page(usage, { resolve: templates({ a: `${css("./a.css")}<i></i>` }) });
  expect(result.html).toBe(output(css("./a.css")));
});

test("解決できない資産は、書いたファイルと行を示して失敗する", async () => {
  const resolveAsset = async (): Promise<null> => null;
  const message = "資産 ./b.css が見つからない";
  await expect(
    page(usage, { resolve: templates({ a: lines("<i></i>", css("./b.css")) }), resolveAsset }),
  ).rejects.toThrow(new TemplateError(message, "templates/a.html", 2));
  await expect(
    page(doc('<link rel="layout" href="base.html">'), {
      resolveLayout: layouts({ "base.html": lines("<html><head>", "", css("./b.css"), "</head>") }),
      resolveAsset,
    }),
  ).rejects.toThrow(new TemplateError(message, "layouts/base.html", 3));
});

test.for<[thrown: unknown, reason: string]>([
  [new Error('Missing "./x.css" specifier'), 'Missing "./x.css" specifier'],
  [{ name: "Error", message: "別の realm の Error" }, "別の realm の Error"],
  [{ code: 1 }, '{"code":1}'],
  [undefined, "undefined"],
])(
  "resolveAsset が %o を投げたら、書いた場所と、理由「%s」を示して失敗する",
  async ([thrown, reason]) => {
    const result = page(usage, {
      resolve: templates({ a: lines("<i></i>", css("pkg/x.css")) }),
      resolveAsset: () => Promise.reject(thrown),
    });
    await expect(result).rejects.toThrow(
      new TemplateError(`資産 pkg/x.css を解決できない: ${reason}`, "templates/a.html", 2),
    );
  },
);

test("resolveAsset が投げた TemplateError は、場所を重ねずに、そのまま投げる", async () => {
  const error = new TemplateError("壊れている", "styles/x.css", 3);
  const result = page(usage, {
    resolve: templates({ a: `${css("./x.css")}<i></i>` }),
    resolveAsset: () => Promise.reject(error),
  });
  await expect(result).rejects.toBe(error);
});
