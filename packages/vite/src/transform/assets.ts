import { markBraces, unmarkBraces } from "./braces.ts";
import { elementsIn, getAttr, hasToken, setAttr, type Element, type ParentNode } from "./dom.ts";
import { appendToHead, detachWithIndent } from "./head.ts";
import { errorAt } from "./origin.ts";
import type { Page } from "./source.ts";
import { TemplateError, type TransformOptions } from "./types.ts";

type ResolveAsset = NonNullable<TransformOptions["resolveAsset"]>;

/** `<head>` へ集約する資産（ADR-0013）。`url` は、属性 `attr` に書かれたままの URL。 */
interface Asset {
  kind: string;
  attr: "href" | "src";
  url: string;
}

const LINK_RELS = ["stylesheet", "modulepreload", "preload"];

/** 要素が資産なら、その種類と URL を返す。 */
export function assetOf(el: Element): Asset | undefined {
  if (el.tagName === "link") {
    const kind = LINK_RELS.find((rel) => hasToken(el, "rel", rel));
    const url = getAttr(el, "href");
    return kind === undefined || url === undefined ? undefined : { kind, attr: "href", url };
  }
  if (el.tagName === "script" && getAttr(el, "type") === "module") {
    const url = getAttr(el, "src");
    return url === undefined ? undefined : { kind: "module", attr: "src", url };
  }
  return undefined;
}

/** URL を、ファイルを指す部分、`?` から後ろ、`#` から後ろに分けたもの。つなげると元に戻る。 */
interface Specifier {
  path: string;
  query: string;
  hash: string;
}

/** 先頭の `#` は区切りとみなさず、`path` に入れる。Node.js のサブパス import が `#` で始まるため（ADR-0034）。 */
function parseSpecifier(url: string): Specifier {
  const [, path = "", query = "", hash = ""] = /^(#?[^?#]*)(\?[^#]*)?(#[\s\S]*)?$/.exec(url) ?? [];
  return { path, query, hash };
}

/** 解決した URL に、書かれた `?` と `#` から後ろを付け直す（ADR-0034）。 */
function withSuffix(url: string, written: Specifier): string {
  const { path, query, hash } = parseSpecifier(url);
  const joined =
    query !== "" && written.query !== ""
      ? `${query}&${written.query.slice(1)}`
      : query + written.query;
  return path + joined + (written.hash || hash);
}

/**
 * ファイルの位置を基準に解決する指定子か。
 * `/` で始まる URL とスキームを持つ URL は、書かれたまま Vite に渡す。`{{ }}` を含む URL は、式を評価するまで決まらない。
 */
const isFileSpecifier = (path: string): boolean =>
  path !== "" && !/^(?:\/|[a-z][a-z\d+\-.]*:)/i.test(path) && !path.includes("{{");

/** `resolveAsset` が投げた値から、解決できない理由を読む。別の realm の `Error` も `message` で読む。 */
function reasonOf(thrown: unknown): string {
  if (typeof thrown === "object" && thrown !== null && "message" in thrown) {
    if (typeof thrown.message === "string") return thrown.message;
  }
  try {
    // JSON で表せない値では、型定義と違って `undefined` が返る
    return JSON.stringify(thrown) || String(thrown);
  } catch {
    return String(thrown);
  }
}

/** `el` に書かれた指定子を URL に直す。直せなければ、書いた場所と理由を示す例外にする（ADR-0034）。 */
async function resolveSpecifier(
  el: Element,
  specifier: string,
  fromPath: string,
  resolveAsset: ResolveAsset,
): Promise<string> {
  try {
    const url = await resolveAsset(specifier, fromPath);
    if (url !== null) return url;
  } catch (error) {
    if (error instanceof TemplateError) throw error;
    throw errorAt(el, `資産 ${specifier} を解決できない: ${reasonOf(error)}`);
  }
  throw errorAt(el, `資産 ${specifier} が見つからない`);
}

/** `root` の中の資産の URL を、`fromPath` の位置を基準に解決した URL に書き換える（ADR-0024）。 */
export async function resolveAssetUrls(
  root: ParentNode,
  fromPath: string,
  resolveAsset: ResolveAsset | undefined,
): Promise<void> {
  if (resolveAsset === undefined) return;
  for (const el of elementsIn(root, () => true)) {
    const asset = assetOf(el);
    if (asset === undefined) continue;
    const written = parseSpecifier(asset.url);
    if (!isFileSpecifier(written.path)) continue;
    const url = await resolveSpecifier(el, unmarkBraces(written.path), fromPath, resolveAsset);
    setAttr(el, asset.attr, withSuffix(markBraces(url), written));
  }
}

/**
 * 資産を文書順のまま `<head>` の末尾へ移し、種類と URL が同じものは最初の 1 つだけを残す（ADR-0013）。
 * 式を評価した後に呼ぶ。このとき残っている `<template>` の中身は、不活性な中身か影の木なので探さない。
 */
export function aggregate({ document, head, headIndent }: Page): void {
  const seen = new Set<string>();
  for (const el of elementsIn(document, () => false)) {
    const asset = assetOf(el);
    if (asset === undefined) continue;
    const key = `${asset.kind} ${unmarkBraces(asset.url)}`;
    if (seen.has(key)) detachWithIndent(el);
    else appendToHead(head, el, headIndent);
    seen.add(key);
  }
}
