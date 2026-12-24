import {
  parse,
  parseFragment,
  serialize,
  type DefaultTreeAdapterMap,
  type ParserOptions,
} from "parse5";
import { markReferences, rejectMarkers, restoreReferences } from "./braces.ts";
import { directiveOf, hasDirective } from "./directive.ts";
import {
  elementsIn,
  isElement,
  isTemplate,
  type Document,
  type DocumentFragment,
  type Element,
  type ParentNode,
  type Template,
} from "./dom.ts";
import { indentOf } from "./head.ts";
import { recordOrigin } from "./origin.ts";
import { TemplateError } from "./types.ts";

type Options = ParserOptions<DefaultTreeAdapterMap>;

/** 文書として解析した、ページかレイアウト。 */
export interface Page {
  path: string | undefined;
  document: Document;
  html: Element;
  head: Element;
  /** 書かれたときの `<head>` の字下げ */
  headIndent: string | undefined;
}

/**
 * `<template>` の指示の書き方を確かめ、`html` の値に置き換わって捨てられる中身を、先に空にする（ADR-0041）。
 * どちらも解析の直後に済ませ、後の処理が確かめ直したり、捨てられる中身を拾ったりしないようにする。
 */
function settleDirectives(root: ParentNode): void {
  for (const el of elementsIn(root, hasDirective)) {
    if (isTemplate(el) && directiveOf(el)?.kind === "html") el.content.childNodes = [];
  }
}

function parseSource<T extends Document | DocumentFragment>(
  source: string,
  path: string | undefined,
  parseHtml: (html: string, options: Options) => T,
): T {
  rejectMarkers(source, path);
  const options: Options = {
    sourceCodeLocationInfo: true,
    treeAdapter: recordOrigin((location) => ({ ...location, path })),
  };
  const written = parseHtml(source, options);
  const marked = markReferences(source, written);
  const root = marked === source ? written : parseHtml(marked, options);
  settleDirectives(root);
  return root;
}

/** `parent` の直下にある `tagName` の要素。`<html>` と `<head>` は、書かれていなくても parse5 が作る。 */
export function partOf(parent: ParentNode, tagName: string, path: string | undefined): Element {
  const part = parent.childNodes.filter(isElement).find((el) => el.tagName === tagName);
  if (part === undefined) throw new TemplateError("完全な HTML 文書でない", path);
  return part;
}

/** ページかレイアウトのソースを、文書として解析する。 */
export function parsePage(source: string, path: string | undefined): Page {
  const document = parseSource(source, path, parse);
  const html = partOf(document, "html", path);
  const head = partOf(html, "head", path);
  return { path, document, html, head, headIndent: indentOf(head) };
}

/** テンプレートか、ページでない入力のソースを、断片として解析する。 */
export function parseTemplate(source: string, path: string | undefined): DocumentFragment {
  return parseSource(source, path, (html, options) => parseFragment(html, options));
}

/**
 * `<template html>` の値を解析する。値から生まれたノードの出どころは、その `<template>` とする（ADR-0041）。
 * `<table>` の中の `<tr>` のように、親によって解析の結果が変わるので、親を文脈として渡す。
 */
export function parseValue(value: string, template: Template): DocumentFragment {
  const { parentNode, sourceCodeLocation } = template;
  const context = parentNode !== null && isElement(parentNode) ? parentNode : null;
  return parseFragment(context, value, {
    sourceCodeLocationInfo: true,
    treeAdapter: recordOrigin(() => sourceCodeLocation),
  });
}

/** 木を、出力する HTML にする。 */
export function serializeOutput(root: Document | DocumentFragment): string {
  return restoreReferences(serialize(root));
}
