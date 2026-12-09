// The expressions a scene may use for its params: `"latency": "20 + traffic * 0.4"`. A scene is
// data someone wrote, so this is a small parser of its own, never `eval` or `Function`: numbers,
// texts in quotes, names (params and values), + - * / %, comparisons, and/or/not, `a ? b : c`,
// parentheses, and a fixed list of functions. Nothing can reach an object, a property or the page.
//
//   compile("round(traffic * (1 - hit))")  → an Expr, or throws ExprError with the position
//   run(expr, { traffic: 800, hit: 0.9 })  → 80
//   names(expr)                            → ["traffic", "hit"]

export type Scalar = number | string | boolean;

export class ExprError extends Error {
  readonly at: number;
  constructor(message: string, at: number) {
    super(message);
    this.at = at;
  }
}

type Node =
  | { k: "lit"; v: Scalar }
  | { k: "name"; name: string }
  | { k: "un"; op: "-" | "not"; a: Node }
  | { k: "bin"; op: string; a: Node; b: Node }
  | { k: "if"; c: Node; a: Node; b: Node }
  | { k: "call"; fn: string; args: Node[] };

export interface Expr {
  source: string;
  root: Node;
}

const num = (v: Scalar) => (typeof v === "number" ? v : typeof v === "boolean" ? Number(v) : Number.isFinite(Number(v)) && v.trim() !== "" ? Number(v) : NaN);
const truthy = (v: Scalar) => (typeof v === "string" ? v !== "" : typeof v === "number" ? v !== 0 && !Number.isNaN(v) : v);

/** The functions an expression may call, with how many arguments each takes. */
export const FUNCTIONS: Record<string, { args: [number, number]; run: (a: Scalar[]) => Scalar }> = {
  round: { args: [1, 1], run: ([x]) => Math.round(num(x!)) },
  floor: { args: [1, 1], run: ([x]) => Math.floor(num(x!)) },
  ceil: { args: [1, 1], run: ([x]) => Math.ceil(num(x!)) },
  abs: { args: [1, 1], run: ([x]) => Math.abs(num(x!)) },
  min: { args: [1, 8], run: (a) => Math.min(...a.map(num)) },
  max: { args: [1, 8], run: (a) => Math.max(...a.map(num)) },
  clamp: { args: [3, 3], run: ([x, lo, hi]) => Math.min(num(hi!), Math.max(num(lo!), num(x!))) },
  // a number as text with `d` decimals: fixed(0.1234, 2) → "0.12"
  fixed: { args: [2, 2], run: ([x, d]) => num(x!).toFixed(Math.min(6, Math.max(0, Math.round(num(d!))))) },
};

const KEYWORDS: Record<string, Scalar> = { true: true, false: false };
// own keys only: `constructor` or `toString` must never reach Object.prototype
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const MAX_LENGTH = 500;
const MAX_DEPTH = 40;

export function compile(source: string): Expr {
  if (typeof source !== "string") throw new ExprError("an expression is text", 0);
  if (source.length > MAX_LENGTH) throw new ExprError(`longer than ${MAX_LENGTH} characters`, MAX_LENGTH);
  const tokens = lex(source);
  let i = 0;
  let depth = 0;
  const peek = () => tokens[i]!;
  const take = (v?: string) => {
    const t = tokens[i]!;
    if (v !== undefined && t.v !== v) throw new ExprError(t.k === "end" ? `"${v}" expected at the end` : `"${v}" expected, found "${t.v}"`, t.at);
    i++;
    return t;
  };
  const deeper = (at: number) => {
    if (++depth > MAX_DEPTH) throw new ExprError("nested too deep", at);
  };

  // lowest to highest: ?:  or  and  == !=  < <= > >=  + -  * / %  unary
  const ternary = (): Node => {
    const c = or();
    if (peek().v !== "?") return c;
    deeper(take().at);
    const a = ternary();
    take(":");
    const b = ternary();
    depth--;
    return { k: "if", c, a, b };
  };
  const binary = (next: () => Node, ops: string[]) => (): Node => {
    let a = next();
    while (peek().k === "op" && ops.includes(peek().v)) {
      const op = take().v;
      a = { k: "bin", op, a, b: next() };
    }
    return a;
  };
  const unary = (): Node => {
    const t = peek();
    if (t.v === "-" || t.v === "not") {
      take();
      deeper(t.at);
      const a = unary();
      depth--;
      return { k: "un", op: t.v as "-" | "not", a };
    }
    return atom();
  };
  const mul = binary(unary, ["*", "/", "%"]);
  const add = binary(mul, ["+", "-"]);
  const cmp = binary(add, ["<", "<=", ">", ">="]);
  const eq = binary(cmp, ["==", "!="]);
  const and = binary(eq, ["and"]);
  const or = binary(and, ["or"]);

  const atom = (): Node => {
    const t = take();
    if (t.k === "num") return { k: "lit", v: Number(t.v) };
    if (t.k === "str") return { k: "lit", v: t.v };
    if (t.v === "(") {
      deeper(t.at);
      const inner = ternary();
      take(")");
      depth--;
      return inner;
    }
    if (t.k === "name") {
      if (own(KEYWORDS, t.v)) return { k: "lit", v: KEYWORDS[t.v]! };
      if (peek().v !== "(") return { k: "name", name: t.v };
      const fn = own(FUNCTIONS, t.v) ? FUNCTIONS[t.v] : undefined;
      if (!fn) throw new ExprError(`unknown function "${t.v}"; known: ${Object.keys(FUNCTIONS).join(", ")}`, t.at);
      take("(");
      deeper(t.at);
      const args: Node[] = [];
      if (peek().v !== ")")
        for (;;) {
          args.push(ternary());
          if (peek().v !== ",") break;
          take(",");
        }
      take(")");
      depth--;
      if (args.length < fn.args[0] || args.length > fn.args[1])
        throw new ExprError(`${t.v}() takes ${fn.args[0] === fn.args[1] ? fn.args[0] : `${fn.args[0]} to ${fn.args[1]}`} values`, t.at);
      return { k: "call", fn: t.v, args };
    }
    throw new ExprError(t.k === "end" ? "the expression ends too soon" : `unexpected "${t.v}"`, t.at);
  };

  const root = ternary();
  if (peek().k !== "end") throw new ExprError(`unexpected "${peek().v}"`, peek().at);
  return { source, root };
}

/** Every name the expression reads. */
export function names(expr: Expr): string[] {
  const out = new Set<string>();
  const walk = (n: Node) => {
    if (n.k === "name") out.add(n.name);
    else if (n.k === "un") walk(n.a);
    else if (n.k === "bin") (walk(n.a), walk(n.b));
    else if (n.k === "if") (walk(n.c), walk(n.a), walk(n.b));
    else if (n.k === "call") n.args.forEach(walk);
  };
  walk(expr.root);
  return [...out];
}

/** Runs an expression. A name that is not in `scope` is 0; a result that is not finite is 0. */
export function run(expr: Expr, scope: Record<string, Scalar>): Scalar {
  const v = evalNode(expr.root, scope);
  return typeof v === "number" && !Number.isFinite(v) ? 0 : v;
}

function evalNode(n: Node, scope: Record<string, Scalar>): Scalar {
  switch (n.k) {
    case "lit":
      return n.v;
    case "name":
      return Object.prototype.hasOwnProperty.call(scope, n.name) ? scope[n.name]! : 0;
    case "un": {
      const a = evalNode(n.a, scope);
      return n.op === "not" ? !truthy(a) : -num(a);
    }
    case "if":
      return truthy(evalNode(n.c, scope)) ? evalNode(n.a, scope) : evalNode(n.b, scope);
    case "call":
      return FUNCTIONS[n.fn]!.run(n.args.map((a) => evalNode(a, scope)));
    case "bin": {
      if (n.op === "and") return truthy(evalNode(n.a, scope)) && truthy(evalNode(n.b, scope));
      if (n.op === "or") return truthy(evalNode(n.a, scope)) || truthy(evalNode(n.b, scope));
      const a = evalNode(n.a, scope);
      const b = evalNode(n.b, scope);
      switch (n.op) {
        // + joins text when either side is text: "latency " + 80 + " ms"
        case "+":
          return typeof a === "string" || typeof b === "string" ? `${show(a)}${show(b)}` : num(a) + num(b);
        case "-":
          return num(a) - num(b);
        case "*":
          return num(a) * num(b);
        case "/":
          return num(b) === 0 ? 0 : num(a) / num(b);
        case "%":
          return num(b) === 0 ? 0 : num(a) % num(b);
        case "==":
          return a === b;
        case "!=":
          return a !== b;
        case "<":
          return num(a) < num(b);
        case "<=":
          return num(a) <= num(b);
        case ">":
          return num(a) > num(b);
        case ">=":
          return num(a) >= num(b);
      }
      throw new ExprError(`unknown operator ${n.op}`, 0);
    }
  }
}

// numbers joined to text lose float noise: 0.1 + 0.2 shows as 0.3
const show = (v: Scalar) => (typeof v === "number" ? String(Math.round(v * 1e6) / 1e6) : String(v));

type Token = { k: "num" | "str" | "name" | "op" | "end"; v: string; at: number };

function lex(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const at = i;
    const rest = src.slice(i);
    const number = /^(\d+(\.\d+)?|\.\d+)/.exec(rest);
    if (number) {
      out.push({ k: "num", v: number[0], at });
      i += number[0].length;
      continue;
    }
    if (c === "'" || c === '"') {
      const end = src.indexOf(c, i + 1);
      if (end < 0) throw new ExprError("text without its closing quote", at);
      out.push({ k: "str", v: src.slice(i + 1, end), at });
      i = end + 1;
      continue;
    }
    const word = /^[A-Za-z_][\w]*/.exec(rest);
    if (word) {
      const w = word[0];
      out.push({ k: w === "and" || w === "or" || w === "not" ? "op" : "name", v: w, at });
      i += w.length;
      continue;
    }
    const op = /^(<=|>=|==|!=|[-+*/%<>?:(),])/.exec(rest);
    if (op) {
      out.push({ k: "op", v: op[0], at });
      i += op[0].length;
      continue;
    }
    throw new ExprError(`"${c}" is not allowed`, at);
  }
  out.push({ k: "end", v: "", at: src.length });
  return out;
}
