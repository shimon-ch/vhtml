import {
  append,
  createText,
  detach,
  insertBefore,
  isBlankText,
  isElement,
  isText,
  type ChildNode,
  type Element,
  type ParentNode,
} from "./dom.ts";

// `<head>` で要素を出し入れするときは、整形のための空白を一緒に動かし、空行を残さない（ADR-0030）。
// `<head>` の外の空白は見た目に影響しうるので、触らない。

const isHead = (node: ParentNode): boolean => isElement(node) && node.tagName === "head";

/** `node` を親から外す。親が `<head>` なら、直前にある空白だけのテキストも外す。 */
export function detachWithIndent(node: ChildNode): void {
  const { parentNode } = node;
  if (parentNode !== null && isHead(parentNode)) {
    const before = parentNode.childNodes[parentNode.childNodes.indexOf(node) - 1];
    if (before !== undefined && isBlankText(before)) detach(before);
  }
  detach(node);
}

/**
 * `target` を `nodes` に置き換える。親を持たなければ、DOM の `replaceWith` と同じく何もしない。
 * `<head>` の中で空白しか残らないなら、`target` を外すだけにする。
 */
export function replaceWith(target: ChildNode, nodes: readonly ChildNode[]): void {
  const { parentNode } = target;
  if (parentNode === null) return;
  if (nodes.length === 0 || (isHead(parentNode) && nodes.every(isBlankText))) {
    detachWithIndent(target);
    return;
  }
  for (const node of nodes) insertBefore(parentNode, node, target);
  detach(target);
}

/**
 * `<head>` の字下げ。最初の子が改行を含む空白でなければ `undefined` で、詰めて書いた `<head>` とみなす。
 * 要素を出し入れすると最初の子が変わるので、その前に求める。
 */
export function indentOf(head: Element): string | undefined {
  const first = head.childNodes[0];
  if (first === undefined || !isText(first) || !isBlankText(first)) return undefined;
  const newline = first.value.lastIndexOf("\n");
  return newline === -1 ? undefined : first.value.slice(newline + 1);
}

/** `node` を、`<head>` の末尾へ移す。`</head>` の前の改行と字下げは、末尾に残す。 */
export function appendToHead(head: Element, node: ChildNode, indent: string | undefined): void {
  detachWithIndent(node);
  const last = head.childNodes.at(-1);
  if (indent !== undefined) append(head, createText(`\n${indent}`));
  append(head, node);
  if (last !== undefined && isBlankText(last)) append(head, last);
}
