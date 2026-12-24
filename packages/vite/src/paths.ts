import path from "node:path";
import type { ResolvedConfig } from "vite";

/** ファイルのパスの区切りを、URL の区切りにする。 */
const toUrlPath = (file: string): string => file.replaceAll(path.sep, "/");

/**
 * `transformIndexHtml` の `ctx.filename` から、ページのファイルのパスを求める（ADR-0034）。
 * ディレクトリが渡されたら、その中の `index.html` とみなす。
 * 開発サーバーは要求の URL を root につなげて渡すので、`/` では root そのもの、`/pages/x/` では末尾が `/` のパスになる。
 */
export function pageFileOf(filename: string, root: string): string {
  const isDirectory =
    filename.endsWith("/") ||
    filename.endsWith(path.sep) ||
    path.resolve(filename) === path.resolve(root);
  return isDirectory ? path.join(filename, "index.html") : filename;
}

/** テンプレートを探すファイルを、探す順に並べる。探索先は先頭優先で、その中では `<名前>.html`、`<名前>/index.html` の順。 */
export const templateFilesOf = (roots: readonly string[], name: string): string[] =>
  roots.flatMap((root) => [path.join(root, `${name}.html`), path.join(root, name, "index.html")]);

/** `<link rel="layout">` の `href` が指すファイル。`/` で始まれば Vite の root、それ以外は書いたファイルの位置を基準にする。 */
export const layoutFileOf = (href: string, fromPath: string, root: string): string =>
  href.startsWith("/") ? path.join(root, href) : path.resolve(path.dirname(fromPath), href);

/**
 * 資産のファイルを、ページに書く URL にする（ADR-0034）。`base` は Vite が付ける。
 *
 * - root の中なら、root からの `/` で始まるパスにする。ページの URL によらず、同じファイルを指す
 * - root の外なら、ビルドではページからの相対パスにする。Vite はこれをハッシュ付きの資産に変える
 * - どちらにもできなければ、開発サーバーが root の外を配信する `/@fs/` の URL にする
 */
export function assetUrl(
  file: string,
  page: string,
  { root, command }: Pick<ResolvedConfig, "root" | "command">,
): string {
  const fromRoot = path.relative(root, file);
  // ドライブが違うと、`path.relative` は絶対パスを返す
  const isOutside = fromRoot.startsWith(`..${path.sep}`) || path.isAbsolute(fromRoot);
  if (!isOutside) return `/${toUrlPath(fromRoot)}`;

  const fromPage = path.relative(path.dirname(page), file);
  if (command === "build" && !path.isAbsolute(fromPage)) {
    const url = toUrlPath(fromPage);
    return url.startsWith("../") ? url : `./${url}`;
  }
  return `/@fs/${toUrlPath(file).replace(/^\//, "")}`;
}
