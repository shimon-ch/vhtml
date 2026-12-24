import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { transform, type CustomAtRules, type StyleSheet, type Visitor } from "lightningcss";
import { expect, test } from "vite-plus/test";

const SRC = path.resolve(import.meta.dirname, "../src");

const read = (file: string, visitor: Visitor<CustomAtRules> = {}) =>
  transform({
    filename: file,
    code: readFileSync(path.join(SRC, file)),
    visitor,
    // CSS Modules として読むと、使ったクラスと id の名前が exports に並ぶ
    cssModules: true,
  });

test.for(globSync("*", { cwd: SRC }))(
  "%s は、クラスと id を使わず（ADR-0005）、明暗を prefers-color-scheme で分けない（ADR-0014）",
  (file) => {
    const { code, exports } = read(file);
    expect(exports).toEqual({});
    expect(code.toString()).not.toContain("prefers-color-scheme");
  },
);

test("vhtml.css は、冒頭で層の順序を宣言する（ADR-0024）", () => {
  const sheets: StyleSheet[] = [];
  read("vhtml.css", { StyleSheet: (sheet) => void sheets.push(sheet) });
  expect(sheets[0]?.rules[0]).toMatchObject({
    type: "layer-statement",
    value: { names: [["reset"], ["base"], ["components"], ["site"]] },
  });
});

test("トークンは 10 個前後に収め（ADR-0014）、base.css が使うものと過不足なく揃える", () => {
  const defined = new Set<string>();
  const used = new Set<string>();
  read("tokens.css", { Declaration: { custom: ({ name }) => void defined.add(name) } });
  read("base.css", { Variable: ({ name }) => void used.add(name.ident) });
  expect(used).toEqual(defined);
  expect(defined.size).toBeLessThanOrEqual(14);
});
