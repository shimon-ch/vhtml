import { defaultTreeAdapter, html, type DefaultTreeAdapterTypes as T } from "parse5";

export type Node = T.Node;
export type ChildNode = T.ChildNode;
export type ParentNode = T.ParentNode;
export type Element = T.Element;
export type Template = T.Template;
export type Document = T.Document;
export type DocumentFragment = T.DocumentFragment;
export type Attribute = Element["attrs"][number];

export const isElement = (node: Node): node is Element => defaultTreeAdapter.isElementNode(node);
export const isText = (node: Node): node is T.TextNode => defaultTreeAdapter.isTextNode(node);
export const isComment = (node: Node): node is T.CommentNode =>
  defaultTreeAdapter.isCommentNode(node);
/** SVG の中の `<template>` は中身を持たないので、当たらない。 */
export const isTemplate = (node: Node): node is Template =>
  isElement(node) && node.tagName === "template" && "content" in node;

export const isBlankText = (node: ChildNode): boolean => isText(node) && node.value.trim() === "";

/**
 * 直列化で中身がエスケープされない要素（`<script>`、`<style>` など）か（ADR-0033）。
 * parse5 の `serialize` と同じ判定を使い、その既定に合わせてスクリプトは有効とみなす。
 */
export const hasRawText = (el: Element): boolean =>
  el.namespaceURI === html.NS.HTML && html.hasUnescapedText(el.tagName, true);

// 属性を変えるときは、配列を書き換えずに差し替える。複製したノードと、解析で作り直された整形要素（`<a>` など）は、
// 元の要素と配列を共有している。

export function getAttr(el: Element, name: string): string | undefined {
  return el.attrs.find((attr) => attr.name === name)?.value;
}

export function setAttr(el: Element, name: string, value: string): void {
  const exists = el.attrs.some((attr) => attr.name === name);
  el.attrs = exists
    ? el.attrs.map((attr) => (attr.name === name ? { ...attr, value } : attr))
    : [...el.attrs, { name, value }];
}

export function removeAttr(el: Element, name: string): void {
  el.attrs = el.attrs.filter((attr) => attr.name !== name);
}

/** 別の要素に書かれた属性を `el` へ移す。`class` は元の値の後ろへつなぎ、それ以外は置き換える。 */
export function mergeAttr(el: Element, { name, value }: Attribute): void {
  const existing = name === "class" ? getAttr(el, name) : undefined;
  setAttr(el, name, existing ? `${existing} ${value}` : value);
}

/** 空白で区切って並べた属性値が、`token` を含むか。 */
export function hasToken(el: Element, name: string, token: string): boolean {
  return (getAttr(el, name) ?? "").split(/\s+/).includes(token);
}

/** 子ノードの写し。木を書き換えながらたどるときに使う。 */
export function childrenOf(parent: ParentNode): ChildNode[] {
  return [...parent.childNodes];
}

export const createText = (value: string): ChildNode => defaultTreeAdapter.createTextNode(value);

export function detach(node: ChildNode): void {
  defaultTreeAdapter.detachNode(node);
}

/** `node` を元の親から外し、`parent` の末尾へ移す。 */
export function append(parent: ParentNode, node: ChildNode): void {
  detach(node);
  defaultTreeAdapter.appendChild(parent, node);
}

/** `node` を元の親から外し、`next` の直前へ移す。 */
export function insertBefore(parent: ParentNode, node: ChildNode, next: ChildNode): void {
  detach(node);
  defaultTreeAdapter.insertBefore(parent, node, next);
}

/**
 * `root` の子孫を文書順に返す。
 * `<template>` の中身には、`enters` が真を返すものだけに入る。中身を探すかは、探すものによって違うため。
 */
export function descendantsOf(
  root: ParentNode,
  enters: (template: Template) => boolean,
): ChildNode[] {
  const found: ChildNode[] = [];
  const visit = (parent: ParentNode): void => {
    for (const node of parent.childNodes) {
      found.push(node);
      if (isElement(node)) visit(node);
      if (isTemplate(node) && enters(node)) visit(node.content);
    }
  };
  visit(root);
  return found;
}

/** `descendantsOf` のうち、要素だけを返す。 */
export function elementsIn(root: ParentNode, enters: (template: Template) => boolean): Element[] {
  return descendantsOf(root, enters).filter(isElement);
}

function cloneNode(node: ChildNode): ChildNode {
  if (!isElement(node)) return { ...node, parentNode: null };
  const clone: Element = { ...node, childNodes: [], parentNode: null };
  for (const child of node.childNodes) append(clone, cloneNode(child));
  if (isTemplate(clone)) clone.content = cloneFragment(clone.content);
  return clone;
}

/** 断片を、`<template>` の中身まで複製する。属性の配列と位置の情報は、元のノードと共有する。 */
export function cloneFragment(fragment: DocumentFragment): DocumentFragment {
  const clone = defaultTreeAdapter.createDocumentFragment();
  for (const node of fragment.childNodes) append(clone, cloneNode(node));
  return clone;
}
