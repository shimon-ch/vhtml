/**
 * 式の構文木（ADR-0012）。
 * `true`、`false`、`null`、`undefined` はリテラルで、同名の引数があっても引数を指さない（ADR-0033）。
 */
export type Expr =
  | { kind: "literal"; value: string | number | boolean | null | undefined }
  | { kind: "path"; variable: string; properties: readonly string[] }
  | { kind: "not"; operand: Expr }
  | { kind: "binary"; operator: BinaryOperator; left: Expr; right: Expr };

type BinaryOperator = "==" | "!=" | "&&" | "||";

/** 式から見える変数。 */
export type Scope = ReadonlyMap<string, unknown>;

/** 名前、数値、文字列、記号。前の空白も含めて、式の先頭から隙間なく切り出す。 */
const TOKEN = /\s*(?:[A-Za-z_$][\w$]*|\d[\d.]*|"[^"]*"|'[^']*'|==|!=|&&|\|\||[!.()])/gy;

const isName = (token: string): boolean => /^[A-Za-z_$]/.test(token);

const KEYWORDS = new Map<string, boolean | null | undefined>([
  ["true", true],
  ["false", false],
  ["null", null],
  ["undefined", undefined],
]);

/** 構文の誤りを、式を書いた場所を添えた例外にする関数。 */
type Fail = (message: string) => Error;

function tokenize(source: string, fail: Fail): string[] {
  const tokens = source.match(TOKEN) ?? [];
  const [rest] = source.slice(tokens.join("").length).trim();
  if (rest === '"' || rest === "'") throw fail("文字列が閉じていない");
  if (rest !== undefined) throw fail(`許可しない記号「${rest}」`);
  return tokens.map((token) => token.trim());
}

/** 式を構文木にする。構文の誤りは、`fail` が作る例外にする。 */
export function parseExpression(source: string, fail: Fail): Expr {
  const tokens = tokenize(source, fail);
  if (tokens.length === 0) throw fail("式が空");
  let position = 0;

  /** 次が `symbol` なら読み進める。 */
  const take = (symbol: string): boolean => {
    if (tokens[position] !== symbol) return false;
    position += 1;
    return true;
  };

  const path = (variable: string): Expr => {
    const properties: string[] = [];
    while (take(".")) {
      const name = tokens[position];
      if (name === undefined || !isName(name)) throw fail("「.」の後には名前が要る");
      position += 1;
      properties.push(name);
    }
    return { kind: "path", variable, properties };
  };

  const primary = (): Expr => {
    const token = tokens[position];
    if (token === undefined) throw fail("式が途中で終わっている");
    position += 1;
    if (KEYWORDS.has(token)) return { kind: "literal", value: KEYWORDS.get(token) };
    if (isName(token)) return path(token);
    if (/^["']/.test(token)) return { kind: "literal", value: token.slice(1, -1) };
    if (/^\d/.test(token)) {
      const value = Number(token);
      if (Number.isNaN(value)) throw fail(`数値として読めない「${token}」`);
      return { kind: "literal", value };
    }
    if (token !== "(") throw fail(`ここに「${token}」は置けない`);
    const inner = or();
    if (!take(")")) throw fail("括弧が閉じていない");
    return inner;
  };

  const unary = (): Expr => (take("!") ? { kind: "not", operand: unary() } : primary());

  /** 左から順に結び付く演算子の段。`operand` は、より強く結び付く段を読む。 */
  const binary = (operators: readonly BinaryOperator[], operand: () => Expr) => (): Expr => {
    let left = operand();
    for (;;) {
      const operator = operators.find(take);
      if (operator === undefined) return left;
      left = { kind: "binary", operator, left, right: operand() };
    }
  };

  const equality = binary(["==", "!="], unary);
  const and = binary(["&&"], equality);
  const or = binary(["||"], and);

  const expr = or();
  if (position < tokens.length) throw fail("式の途中に余分な記号がある");
  return expr;
}

/** 式が参照する変数の名前。評価されない側も数える。 */
export function variablesIn(expr: Expr): string[] {
  switch (expr.kind) {
    case "literal":
      return [];
    case "path":
      return [expr.variable];
    case "not":
      return variablesIn(expr.operand);
    case "binary":
      return [...variablesIn(expr.left), ...variablesIn(expr.right)];
  }
}

/** `target` 自身が持つプロパティの値。`toString` のように受け継いだものは見せない。 */
function propertyOf(target: unknown, name: string): unknown {
  const isObject = (typeof target === "object" && target !== null) || typeof target === "function";
  return isObject && Object.hasOwn(target, name) ? Reflect.get(target, name) : undefined;
}

/** 構文木を評価する。`==` と `!=` は型も比べ、`&&` と `||` は被演算子を返す（ADR-0023）。 */
export function evaluate(expr: Expr, scope: Scope): unknown {
  switch (expr.kind) {
    case "literal":
      return expr.value;
    case "path":
      return expr.properties.reduce(propertyOf, scope.get(expr.variable));
    case "not":
      return !evaluate(expr.operand, scope);
    case "binary": {
      const left = evaluate(expr.left, scope);
      switch (expr.operator) {
        case "&&":
          return left && evaluate(expr.right, scope);
        case "||":
          return left || evaluate(expr.right, scope);
        case "==":
          return left === evaluate(expr.right, scope);
        case "!=":
          return left !== evaluate(expr.right, scope);
      }
    }
  }
}

/** 値の JSON。`undefined` や関数のように、JSON で表せない値なら `undefined`。 */
const toJson = (value: unknown): string | undefined => JSON.stringify(value);

/** 値を、出力する文字列にする。`null` と `undefined` は空文字、オブジェクトは JSON になる。 */
export function stringify(value: unknown): string {
  switch (typeof value) {
    case "string":
      return value;
    case "number":
    case "bigint":
    case "boolean":
      return String(value);
    default:
      return value === null ? "" : (toJson(value) ?? "");
  }
}
