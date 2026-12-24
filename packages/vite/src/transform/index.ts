import { aggregate } from "./assets.ts";
import { expandReferences, prepareComponent } from "./expand.ts";
import { applyLayouts } from "./layout.ts";
import { render } from "./render.ts";
import { parsePage, parseTemplate, serializeOutput } from "./source.ts";
import type { TransformOptions, TransformResult } from "./types.ts";

export { TemplateError } from "./types.ts";
export type { TemplateSource, TransformOptions, TransformResult } from "./types.ts";

/** `fn` を、同じ引数では 1 回だけ呼ぶようにする。結果の控えは、返した関数と一緒に捨てられる。 */
function once<A extends string[], R>(fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  const results = new Map<string, Promise<R>>();
  return (...args) => {
    const key = JSON.stringify(args);
    const result = results.get(key) ?? fn(...args);
    results.set(key, result);
    return result;
  };
}

/**
 * HTML の `vhtml-*` の参照を展開し、資産を `<head>` へ集約する。Vite には依存しない（ADR-0020）。
 * `<html>` を書いた入力はページとみなし、レイアウトとも合流させる。書いていない入力は断片とみなし、展開だけを行う（ADR-0019）。
 */
export async function transform(html: string, options: TransformOptions): Promise<TransformResult> {
  const resolveAsset = options.resolveAsset && once(options.resolveAsset);
  const resolved: TransformResult["resolved"] = [];
  const find = once(async (name: string) => {
    const source = await options.resolve(name);
    if (!source) return undefined;
    resolved.push({ name, path: source.path });
    return prepareComponent(source, resolveAsset);
  });
  const data = new Map(Object.entries(options.data ?? {}));

  const input = parsePage(html, options.path);
  // `<html>` は書かれていなくても作られるが、位置を持つのは書かれたときだけ
  if (!input.html.sourceCodeLocation) {
    const fragment = parseTemplate(html, options.path);
    render(fragment, data);
    await expandReferences(fragment, find);
    return { html: serializeOutput(fragment), resolved, layouts: [] };
  }
  const { page, layouts } = await applyLayouts(input, { ...options, resolveAsset });
  render(page.document, data);
  await expandReferences(page.document, find);
  aggregate(page);
  return { html: serializeOutput(page.document), resolved, layouts };
}
