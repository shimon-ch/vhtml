import { getAttr, isTemplate, type Node, type Template } from "./dom.ts";
import { errorAt } from "./origin.ts";

/** `<template>` の `if`、`each`、`html` の指示（ADR-0012）。`if` は、ほかの 2 つと一緒に書ける。 */
export type Directive = { template: Template } & (
  | { kind: "if"; condition: string }
  | { kind: "each"; condition: string | undefined; variable: string; expression: string }
  | { kind: "html"; condition: string | undefined; expression: string }
);

const EACH = /^\s*([A-Za-z_$][\w$]*)\s+of\s+([\s\S]+)$/;

/** `node` が指示を持つ `<template>` なら、その指示を読む。書き方の誤りは例外にする。 */
export function directiveOf(node: Node): Directive | undefined {
  if (!isTemplate(node)) return undefined;
  const condition = getAttr(node, "if");
  const each = getAttr(node, "each");
  const html = getAttr(node, "html");
  if (each !== undefined && html !== undefined) {
    throw errorAt(node, "each と html は、同じ <template> に書けない");
  }
  if (html !== undefined) return { template: node, kind: "html", condition, expression: html };
  if (each !== undefined) {
    const [, variable, expression] = EACH.exec(each) ?? [];
    if (variable === undefined || expression === undefined) {
      throw errorAt(node, `each は「item of items」の形で書く: ${each}`);
    }
    return { template: node, kind: "each", condition, variable, expression };
  }
  return condition === undefined ? undefined : { template: node, kind: "if", condition };
}

/** 指示を持つ `<template>` か。素の `<template>` の中身は不活性で、式も参照も差し込み先も探さない（ADR-0023）。 */
export const hasDirective = (template: Template): boolean => directiveOf(template) !== undefined;
