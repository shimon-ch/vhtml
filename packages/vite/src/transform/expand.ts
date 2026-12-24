import { assetOf, resolveAssetUrls } from "./assets.ts";
import { unmarkBraces } from "./braces.ts";
import {
  childrenOf,
  cloneFragment,
  isElement,
  isTemplate,
  mergeAttr,
  setAttr,
  type ChildNode,
  type DocumentFragment,
  type Element,
  type ParentNode,
} from "./dom.ts";
import { replaceWith } from "./head.ts";
import { errorAt } from "./origin.ts";
import { referencedNames, render } from "./render.ts";
import { distribute } from "./slots.ts";
import { parseTemplate } from "./source.ts";
import type { TemplateSource, TransformOptions } from "./types.ts";

/** 参照のたびに複製して使う、解析済みのテンプレート。 */
export interface Component {
  fragment: DocumentFragment;
  /** 式が使う引数の名前。同名の引数は、根要素へ透過しない */
  usedNames: ReadonlySet<string>;
}

/** テンプレートのソースから、参照のたびに変わらない部分を用意する。 */
export async function prepareComponent(
  { path, source }: TemplateSource,
  resolveAsset: TransformOptions["resolveAsset"],
): Promise<Component> {
  const fragment = parseTemplate(source, path);
  await resolveAssetUrls(fragment, path, resolveAsset);
  return { fragment, usedNames: referencedNames(fragment) };
}

/** 参照名からコンポーネントを探す関数。 */
type FindComponent = (name: string) => Promise<Component | undefined>;

const PREFIX = "vhtml-";

/**
 * `root` の中の `vhtml-*` の参照を、コンポーネントの中身に置き換える（ADR-0010）。
 * `ancestors` は展開中のコンポーネントの名前。同じ名前の要素は Custom Element とみなして残し、循環も止める（ADR-0023）。
 */
export async function expandReferences(
  root: ParentNode,
  find: FindComponent,
  ancestors: readonly string[] = [],
): Promise<void> {
  for (const el of childrenOf(root)) {
    if (!isElement(el) || isTemplate(el)) continue;
    await expandReferences(el, find, ancestors);
    const name = el.tagName.startsWith(PREFIX) ? el.tagName.slice(PREFIX.length) : "";
    if (name === "" || ancestors.includes(name)) continue;
    replaceWith(el, await expandOne(el, name, find, ancestors));
  }
}

/** 参照 `el` と置き換えるノードを作る。`el` の子は `<slot>` へ移す。 */
async function expandOne(
  el: Element,
  name: string,
  find: FindComponent,
  ancestors: readonly string[],
): Promise<ChildNode[]> {
  const component = await find(name);
  if (component === undefined) {
    throw errorAt(el, `<vhtml-${name}> のテンプレートが見つからない`);
  }
  const fragment = cloneFragment(component.fragment);
  render(fragment, new Map(el.attrs.map((attr) => [attr.name, unmarkBraces(attr.value)])));
  await expandReferences(fragment, find, [...ancestors, name]);
  distribute(fragment, childrenOf(el));

  const passed = el.attrs.filter((attr) => !component.usedNames.has(attr.name));
  for (const root of fragment.childNodes.filter(isElement)) {
    // 資産は根要素とみなさず（ADR-0023）、差し込み先を決める `slot` だけを渡す（ADR-0033）
    const isAsset = assetOf(root) !== undefined;
    for (const attr of passed) if (!isAsset || attr.name === "slot") mergeAttr(root, attr);
    if (!isAsset) setAttr(root, "data-vhtml", name);
  }
  return childrenOf(fragment);
}
