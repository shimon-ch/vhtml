/** 解決したテンプレートかレイアウトの、ファイルのパスと中身。 */
export interface TemplateSource {
  path: string;
  source: string;
}

/** `transform` に渡す解決関数とデータ。 */
export interface TransformOptions {
  /** 参照名（`vhtml-` を除いた名前）からテンプレートを探す。どの探索先を優先するかは、呼び出し側が決める */
  resolve(name: string): Promise<TemplateSource | null>;
  /** `<link rel="layout" href>` の `href` を、それを書いたファイル `fromPath` からの相対パスとして解決する。渡さなければ、レイアウトは使えない */
  resolveLayout?(href: string, fromPath?: string): Promise<TemplateSource | null>;
  /**
   * テンプレートとレイアウトに書かれた資産の指定子を、URL に直す（ADR-0034）。渡さなければ、URL は書かれたまま残る。
   *
   * - `specifier` は、最初の `?` か `#` より前の、ファイルを指す部分。`#` で始まる指定子では、先頭の `#` で切らない
   * - `fromPath` は、その資産を書いたファイルのパス
   * - 返した URL には、`?` か `#` から後ろが付け直される
   * - 見つからなければ null を返す。資産を書いたファイルと行を示す `TemplateError` になる
   * - 解決できない理由を伝えるには、理由を `message` に持つ `Error` を投げる。`TemplateError` は、そのまま投げ直される
   * - 同じ引数では、1 回の `transform` の中で 1 回だけ呼ばれる
   */
  resolveAsset?: (specifier: string, fromPath: string) => Promise<string | null>;
  /** ページに渡すデータ。ページとレイアウトからだけ見える */
  data?: Record<string, unknown>;
  /** 入力した HTML のファイルのパス。エラーの表示と、レイアウトの相対パスの解決に使う */
  path?: string;
}

/** `transform` の結果。 */
export interface TransformResult {
  html: string;
  /** どの参照名がどのファイルに解決されたか（ADR-0019） */
  resolved: Array<{ name: string; path: string }>;
  /** どの `<link rel="layout" href>` がどのファイルに解決されたか */
  layouts: Array<{ href: string; path: string }>;
}

/** テンプレートの誤りを、書いたファイルのパスと行番号を添えて表す例外。 */
export class TemplateError extends Error {
  readonly path: string | undefined;
  readonly line: number | undefined;

  constructor(message: string, path?: string, line?: number) {
    const where = path === undefined ? "" : line === undefined ? `${path}: ` : `${path}:${line}: `;
    super(`${where}${message}`);
    this.name = "TemplateError";
    this.path = path;
    this.line = line;
  }
}
