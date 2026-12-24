import { expect, test } from "vite-plus/test";
import { assetUrl, pageFileOf } from "../src/paths.ts";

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
