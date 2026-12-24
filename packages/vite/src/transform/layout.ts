import { resolveAssetUrls } from "./assets.ts";
import { unmarkBraces } from "./braces.ts";
import { hasDirective } from "./directive.ts";
import {
  childrenOf,
  elementsIn,
  getAttr,
  hasToken,
  isBlankText,
  mergeAttr,
  type Element,
} from "./dom.ts";
import { appendToHead, detachWithIndent, replaceWith } from "./head.ts";
import { errorAt } from "./origin.ts";
import { distribute } from "./slots.ts";
import { parsePage, partOf, type Page } from "./source.ts";
import type { TransformOptions, TransformResult } from "./types.ts";

const isLayoutLink = (el: Element): boolean =>
  el.tagName === "link" && hasToken(el, "rel", "layout");

/** 文書に 1 つだけ残す要素（ADR-0023）。 */
const UNIQUE: ReadonlyArray<(el: Element) => boolean> = [
  (el) => el.tagName === "title",
  (el) => el.tagName === "meta" && getAttr(el, "charset") !== undefined,
  (el) => el.tagName === "meta" && getAttr(el, "name") === "viewport",
];

/**
 * ページとレイアウトの `<head>` にある `match` の要素を、ページのものを優先して 1 つだけ残す（ADR-0032）。
 * 指示を持つ `<template>` の中のものは式の評価で消えうるので、`<head>` の直下のものを先に選ぶ。
 * どちらの直下にもあれば、ページのものをレイアウトのものの位置へ移す。
 */
function keepOne(page: Element, layout: Element, match: (el: Element) => boolean): void {
  const fromPage = elementsIn(page, hasDirective).filter(match);
  const fromLayout = elementsIn(layout, hasDirective).filter(match);
  const topOfPage = fromPage.find((el) => el.parentNode === page);
  const topOfLayout = fromLayout.find((el) => el.parentNode === layout);
  const kept = topOfPage ?? fromPage[0] ?? topOfLayout ?? fromLayout[0];
  if (topOfPage !== undefined && topOfLayout !== undefined) {
    detachWithIndent(topOfPage);
    replaceWith(topOfLayout, [topOfPage]);
  }
  for (const el of [...fromPage, ...fromLayout]) if (el !== kept) detachWithIndent(el);
}

/** ページをレイアウトへ合流させ、書き換えたレイアウトを返す（ADR-0019）。 */
function merge(page: Page, layout: Page): Page {
  const pageBody = partOf(page.html, "body", page.path);
  const layoutBody = partOf(layout.html, "body", layout.path);
  for (const attr of page.html.attrs) mergeAttr(layout.html, attr);
  for (const attr of pageBody.attrs) mergeAttr(layoutBody, attr);
  for (const match of UNIQUE) keepOne(page.head, layout.head, match);
  for (const node of childrenOf(page.head)) {
    if (!isBlankText(node)) appendToHead(layout.head, node, layout.headIndent);
  }
  distribute(layoutBody, childrenOf(pageBody));
  return layout;
}

/** ページと、それに適用したレイアウト。 */
export interface LaidOut {
  page: Page;
  layouts: TransformResult["layouts"];
}

/**
 * `<link rel="layout">` をたどり、ページをレイアウトへ合流させる。レイアウトがさらにレイアウトを指せば、続けて合流させる。
 * `applied` は、これまでに適用したレイアウト。
 */
export async function applyLayouts(
  page: Page,
  options: Pick<TransformOptions, "resolveLayout" | "resolveAsset">,
  applied: TransformResult["layouts"] = [],
): Promise<LaidOut> {
  const link = elementsIn(page.head, hasDirective).find(isLayoutLink);
  if (link === undefined) return { page, layouts: applied };
  const href = unmarkBraces(getAttr(link, "href") ?? "");
  if (href === "") throw errorAt(link, '<link rel="layout"> に href がない');
  if (!options.resolveLayout) {
    throw errorAt(link, "レイアウトを解決する resolveLayout が渡されていない");
  }
  const source = await options.resolveLayout(href, page.path);
  if (!source) throw errorAt(link, `レイアウト ${href} が見つからない`);
  if (applied.some(({ path }) => path === source.path)) {
    throw errorAt(link, `レイアウト ${href} が循環している`);
  }
  detachWithIndent(link);
  const layout = parsePage(source.source, source.path);
  await resolveAssetUrls(layout.document, source.path, options.resolveAsset);
  return applyLayouts(merge(page, layout), options, [...applied, { href, path: source.path }]);
}
