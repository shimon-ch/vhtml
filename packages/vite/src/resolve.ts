import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { TemplateSource } from "./transform/index.ts";

/** ファイルがないことを表すエラーか。権限がないなどの誤りは、見つからないことにせず投げ直す。 */
const isMissing = (error: unknown): boolean =>
  error instanceof Error &&
  "code" in error &&
  (error.code === "ENOENT" || error.code === "ENOTDIR");

export async function readIfExists(file: string): Promise<TemplateSource | null> {
  try {
    return { path: file, source: await readFile(file, "utf8") };
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export async function isFile(file: string): Promise<boolean> {
  try {
    return (await stat(file)).isFile();
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

/** ファイルの位置 `importer` から、パッケージ名などの指定子を解決する関数。Vite の解決器を渡す。 */
export type ResolvePackage = (id: string, importer: string) => Promise<string | undefined>;

/**
 * 資産の指定子が、それを書いたファイルの位置から見て指す、ファイルの絶対パス（ADR-0034）。あるかは確かめない。
 * `./` と `../` で始まるものはファイルの位置から、パッケージ名、`#` で始まるサブパス、Vite の別名は `resolvePackage` で求める。
 */
export async function assetFileOf(
  specifier: string,
  fromPath: string,
  resolvePackage: ResolvePackage,
): Promise<string | null> {
  if (/^\.\.?\//.test(specifier)) return path.resolve(path.dirname(fromPath), specifier);
  const file = await resolvePackage(specifier, fromPath);
  return file !== undefined && path.isAbsolute(file) ? file : null;
}
