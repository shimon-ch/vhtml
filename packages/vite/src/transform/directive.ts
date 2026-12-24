import {
  findAllOutsideInertTemplates,
  getAttr,
  isTemplate,
  lineOf,
  sourcePathOf,
  type ParentNode,
  type Template,
} from "./dom.ts";
import { TemplateError } from "./types.ts";

const EACH = /^\s*([A-Za-z_$][A-Za-z0-9_$]*)\s+of\s+([\s\S]+)$/;

/** `each` の値を、導入する変数名と対象の式に分ける。形が違えば `TemplateError` にする。 */
export function splitEach(
  el: Template,
  source: string,
  path: string | undefined,
): { name: string; listSource: string } {
  const [, name, listSource] = EACH.exec(source) ?? [];
  if (name === undefined || listSource === undefined) {
    throw new TemplateError(
      `each は「item of items」の形で書く: ${source}`,
      sourcePathOf(el, path),
      lineOf(el),
    );
  }
  return { name, listSource };
}

/**
 * `<template>` の指示の書き方を確かめ、`html` の値に置き換わって捨てられる中身を、先に空にする（ADR-0041）。
 * どちらも解析の直後に済ませ、後の処理が確かめ直したり、捨てられる中身を拾ったりしないようにする。
 */
export function settleDirectives(root: ParentNode, path: string | undefined): void {
  for (const el of findAllOutsideInertTemplates(root, isTemplate)) {
    if (!isTemplate(el)) continue;
    const each = getAttr(el, "each");
    const html = getAttr(el, "html");
    if (each !== undefined && html !== undefined) {
      throw new TemplateError(
        "each と html は、同じ <template> に書けない",
        sourcePathOf(el, path),
        lineOf(el),
      );
    }
    if (each !== undefined) splitEach(el, each, path);
    if (html !== undefined) el.content.childNodes = [];
  }
}
