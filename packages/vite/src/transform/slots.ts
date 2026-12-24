import { hasDirective } from "./directive.ts";
import {
  childrenOf,
  elementsIn,
  getAttr,
  isBlankText,
  isElement,
  removeAttr,
  type ChildNode,
  type ParentNode,
} from "./dom.ts";
import { replaceWith } from "./head.ts";

const slotOf = (node: ChildNode): string => (isElement(node) && getAttr(node, "slot")) || "";

/**
 * 消費側のノード `nodes` を、`root` の中の `<slot>` の位置へ移す（ADR-0011 / ADR-0023）。
 * 差し込みのない `<slot>` は既定の中身に置き換わり、差し込み先のないノードは捨てられる。
 * `<template if/each>` の中の `<slot>` も探す。レイアウトへの差し込みは、式の評価より前に行うため。
 */
export function distribute(root: ParentNode, nodes: readonly ChildNode[]): void {
  const groups = Map.groupBy(nodes, slotOf);
  // 整形のための空白だけなら、差し込みがないとみなす
  if (groups.get("")?.every(isBlankText)) groups.delete("");
  for (const slot of elementsIn(root, hasDirective)) {
    if (slot.tagName !== "slot") continue;
    const name = getAttr(slot, "name") ?? "";
    const assigned = groups.get(name);
    // 同じ名前の `<slot>` が続いても、受け取るのは最初の 1 つだけにする
    groups.delete(name);
    for (const node of assigned ?? []) if (isElement(node)) removeAttr(node, "slot");
    replaceWith(slot, assigned ?? childrenOf(slot));
  }
}
