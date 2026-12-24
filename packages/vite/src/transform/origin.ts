import { defaultTreeAdapter, type Token } from "parse5";
import type { Node } from "./dom.ts";
import { TemplateError } from "./types.ts";

/** ノードを書いた場所。parse5 の位置に、ファイルのパスを足したもの。 */
export interface Origin extends Token.ElementLocation {
  path?: string | undefined;
}

/**
 * 解析するときに、作ったノードの出どころを `toOrigin` で決めて木に残す parse5 のアダプター。
 * 出どころはノードと一緒に動くので、合流、差し込み、複製の後でも、書いた場所が分かる（ADR-0035）。
 */
export function recordOrigin(
  toOrigin: (location: Token.ElementLocation) => Origin | null | undefined,
): typeof defaultTreeAdapter {
  return {
    ...defaultTreeAdapter,
    setNodeSourceCodeLocation(node, location) {
      node.sourceCodeLocation = location && toOrigin(location);
    },
  };
}

/** `node` を書いたファイルと行を示す例外を作る。行は、`node` の開始行の `lineOffset` 行後ろとする。 */
export function errorAt(node: Node, message: string, lineOffset = 0): TemplateError {
  const origin: Origin | null | undefined = node.sourceCodeLocation;
  return new TemplateError(
    message,
    origin?.path,
    origin ? origin.startLine + lineOffset : undefined,
  );
}
