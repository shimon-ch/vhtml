import {
  descendantsOf,
  hasRawText,
  isComment,
  isElement,
  isText,
  type ChildNode,
  type ParentNode,
} from "./dom.ts";
import { TemplateError } from "./types.ts";

/**
 * 文字参照で書いた `{` と `}` を、解析から直列化までの間だけ表す印（ADR-0035）。
 * `{{ }}` の区切りと見分けるために使う。Unicode の非文字なので、交換するテキストには現れない。
 */
const OPEN = "\uFDD0";
const CLOSE = "\uFDD1";

/**
 * `{` か `}` を表す文字参照。`{` のものは 1 番目の組に入る。
 * parse5 が `{` か `}` に戻す形だけを含む。数値参照は末尾の `;` を省いても戻るが、名前参照は戻らない。
 */
const BRACE_REFERENCE =
  /(&(?:#0*123(?![0-9])|#[xX]0*7[bB](?![0-9a-fA-F]));?|&(?:lbrace|lcub);)|&(?:#0*125(?![0-9])|#[xX]0*7[dD](?![0-9a-fA-F]));?|&(?:rbrace|rcub);/g;

/** 解析で文字参照が戻らないノードか。コメントと、生テキスト要素の中身が当たる。 */
function keepsReferences(node: ChildNode): boolean {
  const { parentNode } = node;
  return (
    isComment(node) ||
    (isText(node) && parentNode !== null && isElement(parentNode) && hasRawText(parentNode))
  );
}

/**
 * ソースの中の、波括弧を表す文字参照を印に置き換える。
 * 文字参照が戻らない場所は、`source` をそのまま解析した木 `root` から求める。
 */
export function markReferences(source: string, root: ParentNode): string {
  const kept = descendantsOf(root, () => true)
    .filter(keepsReferences)
    .flatMap(({ sourceCodeLocation }) => sourceCodeLocation ?? []);
  return source.replace(
    BRACE_REFERENCE,
    (reference: string, open: string | undefined, offset: number) => {
      const isKept = kept.some((at) => at.startOffset <= offset && offset < at.endOffset);
      if (isKept) return reference;
      return open === undefined ? CLOSE : OPEN;
    },
  );
}

/** ソースに印と同じ文字が書かれていれば、その行を示す例外を投げる。 */
export function rejectMarkers(source: string, path: string | undefined): void {
  const index = source.search(/[\uFDD0\uFDD1]/);
  if (index === -1) return;
  const code = source.charCodeAt(index).toString(16).toUpperCase();
  // parse5 と同じく、`\r\n`、`\r`、`\n` をそれぞれ 1 つの改行と数える
  const line = source.slice(0, index).split(/\r\n|\r|\n/).length;
  throw new TemplateError(`非文字 U+${code} は vhtml が内部で使うので書けない`, path, line);
}

/** 印を文字参照に戻す。出力する HTML に使う。 */
export function restoreReferences(html: string): string {
  return html.replaceAll(OPEN, "&#123;").replaceAll(CLOSE, "&#125;");
}

/** 印を `{` と `}` に戻す。木の中の文字列を、式、引数、指定子などの値として使うときに通す。 */
export function unmarkBraces(value: string): string {
  return value.replaceAll(OPEN, "{").replaceAll(CLOSE, "}");
}

/** `{` と `}` を印にする。ほかから来た値を木へ書き込むときに通し、`{{ }}` の区切りにしない。 */
export function markBraces(value: string): string {
  return value.replaceAll("{", OPEN).replaceAll("}", CLOSE);
}
