import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { TemplateSource } from "./transform/index.ts";

/** ファイルがないことを表すエラーか。権限がないなどの誤りは、見つからないことにせず投げ直す。 */
const isMissing = (error: unknown): boolean =>
  error instanceof Error &&
  "code" in error &&
  (error.code === "ENOENT" || error.code === "ENOTDIR");

async function readIfExists(file: string): Promise<TemplateSource | null> {
  try {
    return { path: file, source: await readFile(file, "utf8") };
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

async function isFile(file: string): Promise<boolean> {
  try {
    return (await stat(file)).isFile();
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

/** 探索先の先頭から順に、`<名前>.html`、`<名前>/index.html` の順でテンプレートを探す。 */
export async function resolveTemplate(
  roots: readonly string[],
  name: string,
): Promise<TemplateSource | null> {
  for (const root of roots) {
    const found =
      (await readIfExists(path.join(root, `${name}.html`))) ??
      (await readIfExists(path.join(root, name, "index.html")));
    if (found) return found;
  }
  return null;
}

/** `<link rel="layout">` の `href` を解決する。`/` で始まれば Vite の root、それ以外は書いたファイルの位置を基準にする。 */
export function resolveLayoutFile(
  root: string,
  fromPath: string,
  href: string,
): Promise<TemplateSource | null> {
  return readIfExists(
    href.startsWith("/") ? path.join(root, href) : path.resolve(path.dirname(fromPath), href),
  );
}

/** ファイルの位置 `importer` から、パッケージ名などの指定子を解決する関数。Vite の解決器を渡す。 */
export type ResolvePackage = (id: string, importer: string) => Promise<string | undefined>;

/**
 * 資産の指定子を、それを書いたファイルの位置から解決し、実在するファイルの絶対パスを返す（ADR-0034）。
 * `./` と `../` で始まるものはファイルシステムで、パッケージ名、`#` で始まるサブパス、Vite の別名は `resolvePackage` で探す。
 */
export async function resolveAssetFile(
  fromPath: string,
  specifier: string,
  resolvePackage: ResolvePackage,
): Promise<string | null> {
  const file = /^\.\.?\//.test(specifier)
    ? path.resolve(path.dirname(fromPath), specifier)
    : await resolvePackage(specifier, fromPath);
  return file !== undefined && path.isAbsolute(file) && (await isFile(file)) ? file : null;
}
