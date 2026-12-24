import { mkdir, mkdtempDisposable, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  build,
  createLogger,
  createServer,
  resolveConfig,
  type MinimalPluginContextWithoutEnvironment,
} from "vite";
import { expect, onTestFinished, test, vi } from "vite-plus/test";
import { TemplateError, vhtml, type VhtmlOptions } from "../src/index.ts";

/** `files`（パス → 中身）を書いた一時ディレクトリを作る。`await using` で受けると、テストの終わりに消える。 */
async function project(files: Record<string, string>): ReturnType<typeof mkdtempDisposable> {
  const dir = await mkdtempDisposable(path.join(await realpath(tmpdir()), "vhtml-"));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir.path, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
  return dir;
}

/** ページの HTML。 */
const doc = (body: string, head = ""): string =>
  `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;

/** フックの `this`。プラグインは使わない。 */
const pluginContext: MinimalPluginContextWithoutEnvironment = {
  meta: { rollupVersion: "", rolldownVersion: "", viteVersion: "", watchMode: false },
  debug() {},
  info() {},
  warn() {},
  error(error) {
    throw typeof error === "string" ? new Error(error) : error;
  },
};

interface Run extends Partial<VhtmlOptions> {
  command?: "build" | "serve";
  alias?: Record<string, string>;
  log?: (message: string) => void;
}

/** `root/index.html` に書いた `html` を、Vite がページに使うのと同じフックで変換する。 */
async function transformPage(
  root: string,
  html: string,
  { roots = ["components"], data, command = "build", alias = {}, log = () => {} }: Run = {},
): Promise<string> {
  const plugin = vhtml({ roots, data });
  await resolveConfig(
    {
      root,
      configFile: false,
      plugins: [plugin],
      resolve: { alias },
      customLogger: { ...createLogger("silent"), info: log },
    },
    command,
  );
  const hook = plugin.transformIndexHtml;
  if (typeof hook !== "object") throw new Error("transformIndexHtml が { order, handler } でない");
  const context = { path: "/index.html", filename: path.join(root, "index.html") };
  const result = await hook.handler.call(pluginContext, html, context);
  if (typeof result !== "string") throw new Error("変換の結果が文字列でない");
  return result;
}

test("テンプレートを探索先の先頭から探し、どのファイルを使ったかを一覧で出す", async () => {
  await using dir = await project({
    "base.html": doc("<slot></slot>"),
    "components/badge/index.html": "<span>site</span>",
    "lib/badge.html": "<span>lib</span>",
    "lib/card.html": "<article><slot></slot></article>",
  });
  const log = vi.fn<(message: string) => void>();
  const html = await transformPage(
    dir.path,
    doc(
      "<vhtml-card><vhtml-badge></vhtml-badge></vhtml-card>",
      '<link rel="layout" href="base.html"><title>{{ title }}</title>',
    ),
    { roots: ["components", "lib"], data: { title: "T" }, log },
  );
  expect(html).toBe(
    doc(
      '<article data-vhtml="card"><span data-vhtml="badge">site</span></article>',
      "<title>T</title>",
    ),
  );
  expect(log.mock.calls).toEqual([
    [
      [
        "[vhtml] index.html",
        "layout base.html → base.html",
        "vhtml-badge → components/badge/index.html",
        "vhtml-card → lib/card.html",
      ].join("\n  "),
    ],
  ]);
});

test.for(["serve", "build"] as const)(
  "%s では、ページに / で始まる URL で書いた資産と、テンプレートが相対パスで指す同じ資産が 1 つにまとまる",
  async (command) => {
    await using dir = await project({
      "components/x/index.html": '<link rel="stylesheet" href="./a.css"><div>x</div>',
      "components/x/a.css": "",
    });
    const head = '<link rel="stylesheet" href="/components/x/a.css">';
    const html = await transformPage(dir.path, doc("<vhtml-x></vhtml-x>", head), { command });
    expect(html).toBe(doc('<div data-vhtml="x">x</div>', head));
  },
);

/** テンプレート `components/x` の 2 行目に、資産を `specifier` で書いたプロジェクト。 */
const withSpecifier = (specifier: string): ReturnType<typeof project> =>
  project({
    "package.json": JSON.stringify({ type: "module", imports: { "#styles/*": "./styles/*" } }),
    "node_modules/esm-only/package.json": JSON.stringify({
      name: "esm-only",
      exports: { "./style.css": { import: "./dist/style.css" } },
    }),
    "node_modules/esm-only/dist/style.css": "",
    "components/x/index.html": `<div>x</div>\n<link rel="preload" href="${specifier}">`,
    "components/x/a.css": "",
    "components/x/{{x}}.css": "",
    "lib/theme.css": "",
    "styles/theme.css": "",
  });

const aliased = (root: string): Run => ({ alias: { "@lib": path.join(root, "lib") } });

test.for([
  ["隣のファイル", "./a.css", "/components/x/a.css"],
  ["隣のファイルと ?", "./a.css?inline", "/components/x/a.css?inline"],
  [
    "文字参照で書いた波括弧",
    "./&#123;&#123;x&#125;&#125;.css",
    "/components/x/&#123;&#123;x&#125;&#125;.css",
  ],
  [
    "exports に import 条件しかないパッケージ",
    "esm-only/style.css",
    "/node_modules/esm-only/dist/style.css",
  ],
  ["パッケージと #", "esm-only/style.css#x", "/node_modules/esm-only/dist/style.css#x"],
  ["package.json の imports", "#styles/theme.css", "/styles/theme.css"],
  ["package.json の imports と ?", "#styles/theme.css?v=1", "/styles/theme.css?v=1"],
  ["Vite の別名", "@lib/theme.css", "/lib/theme.css"],
] as const)("資産の指定子（%s）を解決する: %s → %s", async ([, specifier, url]) => {
  await using dir = await withSpecifier(specifier);
  expect(await transformPage(dir.path, doc("<vhtml-x></vhtml-x>"), aliased(dir.path))).toContain(
    `<head><link rel="preload" href="${url}"></head>`,
  );
});

test.for([
  ["ない隣のファイル", "./b.css", "資産 ./b.css が見つからない"],
  ["ないパッケージ", "@vhtml-test/no/a.css", "資産 @vhtml-test/no/a.css が見つからない"],
  ["別名の先にないファイル", "@lib/b.css", "資産 @lib/b.css が見つからない"],
  ["ディレクトリ", "../x", "資産 ../x が見つからない"],
  [
    "exports にないサブパス",
    "esm-only/dist/style.css",
    '資産 esm-only/dist/style.css を解決できない: "./dist/style.css" is not exported',
  ],
  ["調べられないファイル", "./loop.css", "資産 ./loop.css を解決できない: ELOOP"],
] as const)(
  "解決できない資産の指定子（%s）は、書いた場所と理由を示して失敗する",
  async ([, specifier, message]) => {
    await using dir = await withSpecifier(specifier);
    const loop = path.join(dir.path, "components/x/loop.css");
    await symlink(loop, loop);
    const result = transformPage(dir.path, doc("<vhtml-x></vhtml-x>"), aliased(dir.path));
    await expect(result).rejects.toBeInstanceOf(TemplateError);
    await expect(result).rejects.toThrow(
      `${path.join(dir.path, "components/x/index.html")}:2: ${message}`,
    );
  },
);

/** 集約する資産 5 種を持つコンポーネントのファイル。資産の中身には、`name` で始まる目印を入れる。 */
const assetComponent = (dir: string, name: string): Record<string, string> => ({
  [`${dir}/index.html`]: `
    <link rel="stylesheet" href="./style.css">
    <link rel="stylesheet" href="./print.css" media="print">
    <link rel="preload" href="./font.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="modulepreload" href="./preload.js">
    <script type="module" src="./main.js"></script>
    <div>${name}</div>`,
  [`${dir}/style.css`]: `.${name}-style { color: red }`,
  [`${dir}/print.css`]: `.${name}-print { color: black }`,
  [`${dir}/font.woff2`]: `${name}-font`,
  [`${dir}/preload.js`]: `export const preload = "${name}-preload";`,
  [`${dir}/main.js`]: `console.log("${name}-main");`,
});

test("ビルドでは、root の中と外のテンプレートの資産 5 種が、どれもハッシュ付きの資産として出力の HTML から指される", async () => {
  await using dir = await project({
    "site/index.html": doc("<vhtml-inner></vhtml-inner><vhtml-outer></vhtml-outer>"),
    ...assetComponent("site/components/inner", "inner"),
    ...assetComponent("lib/outer", "outer"),
  });
  const outDir = path.join(dir.path, "dist");
  await build({
    root: path.join(dir.path, "site"),
    configFile: false,
    logLevel: "silent",
    plugins: [vhtml({ roots: ["components", "../lib"] })],
    // 小さい media 付きの stylesheet は data: URL に埋め込まれるので、ファイルとして出させる
    build: { outDir, assetsInlineLimit: 0 },
  });

  const html = await readFile(path.join(outDir, "index.html"), "utf8");
  expect(html).not.toContain(dir.path);
  const contents = await Promise.all(
    Array.from(html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g), ([, url = ""]) =>
      readFile(path.join(outDir, url), "utf8"),
    ),
  );
  for (const name of ["inner", "outer"]) {
    for (const kind of ["style", "print", "font", "preload", "main"]) {
      expect(contents.join("\n")).toContain(`${name}-${kind}`);
    }
  }
});

test("vite build --watch は、テンプレートが変わるとビルドし直す", async () => {
  await using dir = await project({
    "index.html": doc("<vhtml-x></vhtml-x>"),
    "components/x.html": "<i>1</i>",
  });
  const watcher = await build({
    root: dir.path,
    configFile: false,
    logLevel: "silent",
    plugins: [vhtml({ roots: ["components"] })],
    build: { watch: {} },
  });
  if (!("close" in watcher)) throw new Error("見張りが始まっていない");
  onTestFinished(() => watcher.close());
  const written = (): Promise<string> => readFile(path.join(dir.path, "dist/index.html"), "utf8");
  await vi.waitFor(async () => {
    expect(await written()).toContain("1</i>");
  });
  await writeFile(path.join(dir.path, "components/x.html"), "<i>2</i>");
  await vi.waitFor(async () => {
    expect(await written()).toContain("2</i>");
  });
});

test.for([
  ["書いたものを直す", "lib/x.html", "<i>{{ }}</i>", "<i>ok</i>", "式が空"],
  [
    "後から作る",
    "lib/x/index.html",
    undefined,
    "<i>ok</i>",
    "<vhtml-x> のテンプレートが見つからない",
  ],
  [
    "root の中に、後から作る",
    "site/components/x.html",
    undefined,
    "<i>ok</i>",
    "<vhtml-x> のテンプレートが見つからない",
  ],
  ["資産を後から作る", "lib/x.css", undefined, "", "資産 ../x.css が見つからない"],
] as const)(
  "開発サーバーは、変換の誤りが直ると、ページを読み込み直させる（%s）",
  async ([name, file, before, after, message]) => {
    const files = {
      "site/index.html": "",
      "lib/y.html": "",
      ...(name === "資産を後から作る" && {
        "lib/x/index.html": '<link rel="stylesheet" href="../x.css"><i>ok</i>',
      }),
      ...(before !== undefined && { [file]: before }),
    };
    await using dir = await project(files);
    const server = await createServer({
      root: path.join(dir.path, "site"),
      configFile: false,
      logLevel: "silent",
      server: { middlewareMode: true, ws: false },
      plugins: [vhtml({ roots: ["components", "../lib"] })],
    });
    onTestFinished(() => server.close());
    const send = vi.spyOn(server.environments.client.hot, "send");
    const html = "<vhtml-x></vhtml-x>";

    await expect(server.transformIndexHtml("/", html)).rejects.toThrow(message);
    await mkdir(path.dirname(path.join(dir.path, file)), { recursive: true });
    await vi.waitFor(async () => {
      await writeFile(path.join(dir.path, file), after);
      expect(send).toHaveBeenCalledWith({ type: "full-reload" });
    });
    expect(await server.transformIndexHtml("/", html)).toContain('<i data-vhtml="x">ok</i>');
  },
);
