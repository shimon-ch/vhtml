import path from "node:path";
import type { Plugin, ResolvedConfig } from "vite";
import { assetUrl, layoutFileOf, pageFileOf, templateFilesOf } from "./paths.ts";
import { assetFileOf, isFile, readIfExists, type ResolvePackage } from "./resolve.ts";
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
  let roots: string[];
  let resolvePackage: ResolvePackage;
  /**
   * 変わったら、ページを変換し直すファイル。
   * 探したテンプレートとレイアウトを、なかったものも含めて入れる。後から作られると、変換の結果が変わるため。
   * 資産は、なかったものだけを入れる。あるものは Vite が見張る。
   */
  const watched = new Set<string>();
  /** 表示した一覧。開発サーバーは同じページを何度も変換するので、同じ一覧は 1 回だけ出す */
  const logged = new Set<string>();

  return {
    name: "vhtml",
    configResolved(resolved) {
      config = resolved;
      roots = options.roots.map((dir) => path.resolve(resolved.root, dir));
      // 代わりとされる `createIdResolver` は、ビルドの `transformIndexHtml` から得られない環境を引数に求める（ADR-0034）
      // oxlint-disable-next-line typescript/no-deprecated
      resolvePackage = resolved.createResolver();
    },
    configureServer({ watcher }) {
      // Vite は root の中しか見張らない。外の探索先に作られたテンプレートにも気づけるようにする
      watcher.add(roots);
    },
    hotUpdate({ file }) {
      const { environment } = this;
      // 知らせたら外す。読み込み直したページを変換するときに、また入る
      if (environment.name === "client" && watched.delete(path.normalize(file))) {
        environment.hot.send({ type: "full-reload" });
      }
    },
    buildEnd() {
      // `vite build --watch` が見張るのは、モジュールだけ。テンプレートも見張らせる
      if (config.command === "build") for (const file of watched) this.addWatchFile(file);
    },
    transformIndexHtml: {
      order: "pre",
      async handler(source, { filename, server }) {
        const { root } = config;
        const page = pageFileOf(filename, root);
        /** `files` のうち、最初にあるファイルを読む。 */
        const readFirst = async (files: readonly string[]): Promise<TemplateSource | null> => {
          for (const file of files) {
            watched.add(file);
            const found = await readIfExists(file);
            if (found === null) continue;
            // レイアウトは、探索先と root の外にも置ける
            server?.watcher.add(file);
            return found;
          }
          return null;
        };

        const { html, layouts, resolved } = await transform(source, {
          path: page,
          data: options.data,
          resolve: (name) => readFirst(templateFilesOf(roots, name)),
          resolveLayout: (href, fromPath = page) => readFirst([layoutFileOf(href, fromPath, root)]),
          resolveAsset: async (specifier, fromPath) => {
            const file = await assetFileOf(specifier, fromPath, resolvePackage);
            if (file === null) return null;
            if (await isFile(file)) return assetUrl(file, page, config);
            watched.add(file);
            return null;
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
