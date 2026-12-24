import path from "node:path";
import type { Plugin, ResolvedConfig } from "vite";
import { assetUrl, pageFileOf } from "./paths.ts";
import {
  resolveAssetFile,
  resolveLayoutFile,
  resolveTemplate,
  type ResolvePackage,
} from "./resolve.ts";
import { transform, type TemplateSource } from "./transform/index.ts";

export { TemplateError, transform } from "./transform/index.ts";
export type { TemplateSource, TransformOptions, TransformResult } from "./transform/index.ts";

/** `vhtml` プラグインの設定。 */
export interface VhtmlOptions {
  /** テンプレートの探索先。先頭優先。相対パスは Vite の root 基準 */
  roots: string[];
  /** ページに渡すデータ */
  data?: Record<string, unknown>;
}

/** vhtml の Vite プラグイン。純粋な関数 `transform` に、ファイルと Vite の設定をつなぐ（ADR-0020）。 */
export function vhtml(options: VhtmlOptions): Plugin {
  let config: ResolvedConfig;
  let resolvePackage: ResolvePackage;
  /** 開発サーバーで読んだテンプレートとレイアウト。資産は、Vite の HMR が差し替えるので加えない */
  const watched = new Set<string>();
  /** 表示した一覧。開発サーバーは同じページを何度も変換するので、同じ一覧は 1 回だけ出す */
  const logged = new Set<string>();

  return {
    name: "vhtml",
    configResolved(resolved) {
      config = resolved;
      // 代わりとされる `createIdResolver` は、ビルドの `transformIndexHtml` から得られない環境を引数に求める（ADR-0034）
      // oxlint-disable-next-line typescript/no-deprecated
      resolvePackage = resolved.createResolver();
    },
    hotUpdate({ file }) {
      const { environment } = this;
      if (environment.name === "client" && watched.has(path.normalize(file))) {
        environment.hot.send({ type: "full-reload" });
      }
    },
    transformIndexHtml: {
      order: "pre",
      async handler(source, { filename, server }) {
        const { root } = config;
        const roots = options.roots.map((dir) => path.resolve(root, dir));
        const page = pageFileOf(filename, root);
        // 読んだ時点で見張る。変換に失敗したときも、直せばページが読み込み直される
        const watch = (found: TemplateSource | null): TemplateSource | null => {
          if (server && found && !watched.has(found.path)) {
            watched.add(found.path);
            server.watcher.add(found.path);
          }
          return found;
        };

        const { html, layouts, resolved } = await transform(source, {
          path: page,
          data: options.data,
          resolve: async (name) => watch(await resolveTemplate(roots, name)),
          resolveLayout: async (href, fromPath = page) =>
            watch(await resolveLayoutFile(root, fromPath, href)),
          resolveAsset: async (specifier, fromPath) => {
            const file = await resolveAssetFile(fromPath, specifier, resolvePackage);
            return file === null ? null : assetUrl(file, page, config);
          },
        });

        const list = [
          ...layouts.map(({ href, path: file }) => `layout ${href} → ${path.relative(root, file)}`),
          ...resolved.map(({ name, path: file }) => `vhtml-${name} → ${path.relative(root, file)}`),
        ];
        const message = [`[vhtml] ${path.relative(root, page)}`, ...list].join("\n  ");
        if (list.length > 0 && !logged.has(message)) config.logger.info(message);
        logged.add(message);
        return html;
      },
    },
  };
}
