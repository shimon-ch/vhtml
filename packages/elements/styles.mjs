// 一時的な確認: 背景の遷移の書き方を 3 通り作る。配るときと同じ層に入れる
import { readFileSync } from "node:fs";
const read = (name) => readFileSync(`../css/src/${name}.css`, "utf8");
const after = read("base");
const start = after.indexOf("dialog::backdrop {");
const end = after.indexOf('[role="tab"][aria-selected="true"]');
const block = after.slice(start, end);
if (start < 0 || !block.includes("opacity 0.2s ease") || !block.includes("@starting-style")) throw new Error("背景の規則が見つからない");
const color = "background: light-dark(rgb(0 0 0 / 0.4), rgb(0 0 0 / 0.6));";
/** 開き始めの不透明度を変える */
const from = (value) => {
  const at = block.lastIndexOf("opacity: 0;");
  if (at < block.indexOf("@starting-style")) throw new Error("開き始めの不透明度が見つからない");
  return after.replace(block, `${block.slice(0, at)}opacity: ${value};${block.slice(at + "opacity: 0;".length)}`);
};
const bases = {
  after,
  low12: from(0.12),
  low20: from(0.2),
  before: after.replace(block, `dialog::backdrop { ${color} transition: background 0.2s ease, overlay 0.2s allow-discrete, display 0.2s allow-discrete; }
@starting-style { dialog[open]::backdrop { background: rgb(0 0 0 / 0); } }
`),
  plain: after.replace(block, `dialog::backdrop { ${color} }\n`),
};
export const styles = Object.fromEntries(Object.entries(bases).map(([name, base]) => {
  const css = read("vhtml").replace(/@import url\("\.\/(\w+)\.css"\) layer\(([\w.-]+)\);/g, (_, file, layer) => `@layer ${layer} {\n${file === "base" ? base : read(file)}\n}`);
  if (css.includes("@import")) throw new Error("取り込みが残っている");
  return [name, css];
}));
