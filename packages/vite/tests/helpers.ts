import { posix } from "node:path";
import { transform, type TransformOptions, type TransformResult } from "../src/index.ts";

/** ページかレイアウトの HTML。出力と同じ形で書くので、期待値にも使える。 */
export const doc = (head: string, body = ""): string =>
  `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;

/** 行を改行でつなぐ。整形した HTML と、誤りの行を確かめる HTML を書くのに使う。 */
export const lines = (...rows: string[]): string => rows.join("\n");

/** 出力の `<head>` から `</head>` までを、空白も書かれたまま取り出す。 */
export function headOf(html: string): string {
  const match = /<head>.*<\/head>/s.exec(html);
  if (!match) throw new Error("<head> がない");
  return match[0];
}

/** 名前 → HTML の表からテンプレートを探す。 */
export function templates(table: Record<string, string>): TransformOptions["resolve"] {
  return async (name) => {
    const source = table[name];
    return source === undefined ? null : { path: `templates/${name}.html`, source };
  };
}

/** href → HTML の表からレイアウトを探す。 */
export function layouts(
  table: Record<string, string>,
): NonNullable<TransformOptions["resolveLayout"]> {
  return async (href) => {
    const source = table[href];
    return source === undefined ? null : { path: `layouts/${href}`, source };
  };
}

/** 資産の解決を記録する `resolveAsset`。相対パスは `/fs/` の下、それ以外は `/pkg/` の下の URL にする。 */
export function assetResolver(): {
  calls: Array<[specifier: string, fromPath: string]>;
  resolveAsset: NonNullable<TransformOptions["resolveAsset"]>;
} {
  const calls: Array<[specifier: string, fromPath: string]> = [];
  return {
    calls,
    async resolveAsset(specifier, fromPath) {
      calls.push([specifier, fromPath]);
      return specifier.startsWith(".")
        ? `/fs/${posix.join(posix.dirname(fromPath), specifier)}`
        : `/pkg/${specifier}`;
    },
  };
}

/** 断片を変換し、HTML を返す。 */
export async function expand(
  html: string,
  table: Record<string, string> = {},
  data?: Record<string, unknown>,
): Promise<string> {
  const result = await transform(html, { resolve: templates(table), data, path: "page.html" });
  return result.html;
}

/** ページを変換する。 */
export function page(
  html: string,
  options: Partial<TransformOptions> = {},
): Promise<TransformResult> {
  return transform(html, { resolve: templates({}), path: "page.html", ...options });
}
