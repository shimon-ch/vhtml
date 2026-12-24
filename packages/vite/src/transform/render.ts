import { unmarkBraces } from "./braces.ts";
import { directiveOf, type Directive } from "./directive.ts";
import {
  childrenOf,
  cloneFragment,
  hasRawText,
  isElement,
  isTemplate,
  isText,
  type Attribute,
  type ChildNode,
  type Element,
  type Node,
  type ParentNode,
} from "./dom.ts";
import {
  evaluate,
  parseExpression,
  stringify,
  variablesIn,
  type Expr,
  type Scope,
} from "./expression.ts";
import { replaceWith } from "./head.ts";
import { errorAt } from "./origin.ts";
import { parseValue } from "./source.ts";

/** テキストか属性値を、`{{ }}` の外の文字と、中の式に分けたもの。 */
type Segment =
  | { kind: "text"; text: string }
  | { kind: "expression"; expression: string; lineOffset: number };

function segmentsOf(text: string): Segment[] {
  const segments: Segment[] = [];
  let lineOffset = 0;
  // 括弧で捕まえた式は、分けた結果の奇数番目に入る
  for (const [index, part] of text.split(/\{\{([\s\S]*?)\}\}/).entries()) {
    if (index % 2 === 1) segments.push({ kind: "expression", expression: part, lineOffset });
    else if (part !== "") segments.push({ kind: "text", text: part });
    lineOffset += part.split("\n").length - 1;
  }
  return segments;
}

/** `node` に書かれた式を構文木にする。 */
function parseAt(node: Node, expression: string, lineOffset = 0): Expr {
  const source = unmarkBraces(expression);
  return parseExpression(source, (message) =>
    errorAt(node, `${message}: ${source.trim()}`, lineOffset),
  );
}

/** `text` の `{{ }}` に書かれた式。 */
function expressionsInText(node: Node, text: string): Expr[] {
  return segmentsOf(text).flatMap((segment) =>
    segment.kind === "text" ? [] : parseAt(node, segment.expression, segment.lineOffset),
  );
}

/** `text` の `{{ }}` を評価し、外の文字と評価した値を、書かれた順に並べる。 */
function valuesIn(node: Node, text: string, scope: Scope): unknown[] {
  return segmentsOf(text).map((segment) =>
    segment.kind === "text"
      ? segment.text
      : evaluate(parseAt(node, segment.expression, segment.lineOffset), scope),
  );
}

/** 値の全体が 1 つの `{{ }}` で、結果が `null` か `undefined` なら、属性ごと取り除く（ADR-0029）。 */
function renderAttribute(el: Element, attr: Attribute, scope: Scope): Attribute[] {
  const values = valuesIn(el, attr.value, scope);
  if (values.length === 1 && (values[0] === null || values[0] === undefined)) return [];
  return [{ ...attr, value: values.map(stringify).join("") }];
}

/** 指示を持つ `<template>` と置き換えるノード。 */
function renderDirective(directive: Directive, scope: Scope): ChildNode[] {
  const { template, condition } = directive;
  const evaluateHere = (expression: string): unknown =>
    evaluate(parseAt(template, expression), scope);
  if (condition !== undefined && !evaluateHere(condition)) return [];
  switch (directive.kind) {
    case "if":
      render(template.content, scope);
      return childrenOf(template.content);
    case "each": {
      const items = evaluateHere(directive.expression) ?? [];
      if (!Array.isArray(items)) {
        throw errorAt(template, `each の対象が配列でない: ${directive.expression}`);
      }
      return items.flatMap((item: unknown) => {
        const content = cloneFragment(template.content);
        render(content, new Map(scope).set(directive.variable, item));
        return childrenOf(content);
      });
    }
    case "html":
      return childrenOf(parseValue(stringify(evaluateHere(directive.expression)), template));
  }
}

/** 子の中の式を評価する要素か。素の `<template>`（ADR-0023）と生テキスト要素（ADR-0033）は外れる。 */
const rendersChildren = (el: Element): boolean => !isTemplate(el) && !hasRawText(el);

/** `root` の中の `{{ }}` と `<template if/each/html>` を評価し、その結果に木を書き換える。 */
export function render(root: ParentNode, scope: Scope): void {
  for (const node of childrenOf(root)) {
    const directive = directiveOf(node);
    if (directive !== undefined) {
      replaceWith(node, renderDirective(directive, scope));
    } else if (isText(node)) {
      node.value = valuesIn(node, node.value, scope).map(stringify).join("");
    } else if (isElement(node)) {
      node.attrs = node.attrs.flatMap((attr) => renderAttribute(node, attr, scope));
      if (rendersChildren(node)) render(node, scope);
    }
  }
}

/** `render` が評価しうる式。偽の `if` の中など、評価されない分岐のものも含む。 */
function expressionsIn(root: ParentNode): Expr[] {
  return root.childNodes.flatMap((node) => {
    const directive = directiveOf(node);
    if (directive !== undefined) {
      const { template, condition } = directive;
      return [
        ...(condition === undefined ? [] : [parseAt(template, condition)]),
        ...(directive.kind === "if" ? [] : [parseAt(template, directive.expression)]),
        ...expressionsIn(template.content),
      ];
    }
    if (isText(node)) return expressionsInText(node, node.value);
    if (!isElement(node)) return [];
    return [
      ...node.attrs.flatMap((attr) => expressionsInText(node, attr.value)),
      ...(rendersChildren(node) ? expressionsIn(node) : []),
    ];
  });
}

/**
 * `root` の式が参照する変数の名前（ADR-0033）。
 * 評価した式でなく、書かれた式のすべてから集める。引数の値によって結果が変わらないようにするため。
 */
export function referencedNames(root: ParentNode): ReadonlySet<string> {
  return new Set(expressionsIn(root).flatMap(variablesIn));
}
