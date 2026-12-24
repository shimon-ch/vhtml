import { expect, test } from "vite-plus/test";
import { assetUrl, layoutFileOf, pageFileOf, templateFilesOf } from "../src/paths.ts";

test.for([
  ["/app", "/app/index.html"],
  ["/app/", "/app/index.html"],
  ["/app/pages/x/", "/app/pages/x/index.html"],
  ["/app/pages/x.html", "/app/pages/x.html"],
  ["/app/about", "/app/about"],
] as const)(
  "root が /app で、ctx.filename が %s なら、ページのファイルは %s",
  ([filename, page]) => {
    expect(pageFileOf(filename, "/app")).toBe(page);
  },
);

test("テンプレートは、探索先ごとに <名前>.html、<名前>/index.html の順で探す", () => {
  expect(templateFilesOf(["/app/a", "/lib"], "x")).toEqual([
    "/app/a/x.html",
    "/app/a/x/index.html",
    "/lib/x.html",
    "/lib/x/index.html",
  ]);
});

test.for([
  ["/layouts/base.html", "/app/layouts/base.html"],
  ["base.html", "/app/pages/base.html"],
  ["../../base.html", "/base.html"],
] as const)(
  "root が /app で、/app/pages/x.html に書いた layout の href が %s なら、レイアウトは %s",
  ([href, file]) => {
    expect(layoutFileOf(href, "/app/pages/x.html", "/app")).toBe(file);
  },
);

test.for([
  ["/app/components/a.css", "serve", "/components/a.css"],
  ["/app/components/a.css", "build", "/components/a.css"],
  ["/app/..a.css", "build", "/..a.css"],
  ["/lib/a.css", "serve", "/@fs/lib/a.css"],
  ["/lib/a.css", "build", "../../lib/a.css"],
] as const)(
  "root が /app で、ページが /app/pages/x.html のとき、%s は %s では %s になる",
  ([file, command, url]) => {
    expect(assetUrl(file, "/app/pages/x.html", { root: "/app", command })).toBe(url);
  },
);
