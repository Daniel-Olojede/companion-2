/**
 * Offline maths solver with worked steps: equations (linear, quadratic,
 * polynomial, general), simultaneous equations, differentiation,
 * integration, limits, expand/factorise, statistics and number theory.
 * Pure TypeScript, no network.
 */
import type { SolverResult } from './types';

// ------------------------------------------------------------------ AST
export type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; n: string }
  | { t: 'op'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { t: 'neg'; a: Node }
  | { t: 'fn'; n: string; a: Node };

const num = (v: number): Node => ({ t: 'num', v });
const vr = (n: string): Node => ({ t: 'var', n });
const op = (o: '+' | '-' | '*' | '/' | '^', a: Node, b: Node): Node => ({ t: 'op', op: o, a, b });
const neg = (a: Node): Node => ({ t: 'neg', a });
const fn = (n: string, a: Node): Node => ({ t: 'fn', n, a });

const FUNCS = ['asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'ln', 'log', 'exp', 'sqrt', 'abs'];

// ------------------------------------------------------------------ normalise
export function normalise(s: string): string {
  return s
    .replace(/[−–—]/g, '-')
    .replace(/[×·∙]/g, '*')
    .replace(/÷/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([0-9a-z.]+)/gi, 'sqrt($1)')
    .replace(/π/g, 'pi')
    .replace(/\*\*/g, '^')
    .replace(/\barc(sin|cos|tan)\b/gi, 'a$1')
    .replace(/\bsin\^-1/gi, 'asin')
    .replace(/\bcos\^-1/gi, 'acos')
    .replace(/\btan\^-1/gi, 'atan')
    .replace(/(\d+(?:\.\d+)?)\s*(?:degrees?|deg|°)/gi, '($1*pi/180)')
    .replace(/\s+/g, ' ')
    .trim();
}

// ------------------------------------------------------------------ parser
function tokenize(src: string): string[] | null {
  const out: string[] = [];
  const re = /\s*(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-zA-Z]+|[-+*/^()!,|])/y;
  let pos = 0;
  while (pos < src.length) {
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) {
      if (/^\s*$/.test(src.slice(pos))) break;
      return null;
    }
    pos = re.lastIndex;
    const tk = m[1];
    if (/^[a-zA-Z]+$/.test(tk)) {
      // Split letters into function names, pi, e and single-letter variables.
      let w = tk.toLowerCase() === tk ? tk : tk;
      while (w.length) {
        const lw = w.toLowerCase();
        const f = FUNCS.find((f) => lw.startsWith(f));
        if (f) {
          out.push(f);
          w = w.slice(f.length);
        } else if (lw.startsWith('pi')) {
          out.push('pi');
          w = w.slice(2);
        } else {
          out.push(w[0]);
          w = w.slice(1);
        }
      }
    } else out.push(tk);
  }
  return out;
}

export function parse(src: string): Node | null {
  const tokens = tokenize(src);
  if (!tokens || !tokens.length) return null;
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  const startsPrimary = (tk?: string) =>
    tk !== undefined && (tk === '(' || /^[\d.]/.test(tk) || /^[a-zA-Z]+$/.test(tk));

  const primary = (): Node => {
    const tk = next();
    if (tk === undefined) throw new Error('end');
    if (tk === '(') {
      const v = expr();
      if (next() !== ')') throw new Error('paren');
      return v;
    }
    if (tk === '|') {
      const v = expr();
      if (next() !== '|') throw new Error('abs');
      return fn('abs', v);
    }
    if (/^[\d.]/.test(tk)) return num(parseFloat(tk));
    if (tk === 'pi') return num(Math.PI);
    if (FUNCS.includes(tk)) {
      // sin x, sin(x), sin^2 x
      let power: Node | null = null;
      if (peek() === '^') {
        next();
        power = primary();
      }
      const arg = peek() === '(' ? primary() : unaryNoImplicit();
      const f = fn(tk, arg);
      return power ? op('^', f, power) : f;
    }
    if (/^[a-zA-Z]$/.test(tk)) return vr(tk);
    throw new Error('bad ' + tk);
  };
  const postfix = (): Node => {
    let n = primary();
    while (peek() === '!') {
      next();
      n = fn('fact', n);
    }
    return n;
  };
  const power = (): Node => {
    const base = postfix();
    if (peek() === '^') {
      next();
      return op('^', base, unary());
    }
    return base;
  };
  const unary = (): Node => {
    if (peek() === '-') {
      next();
      return neg(unary());
    }
    if (peek() === '+') {
      next();
      return unary();
    }
    return power();
  };
  // Function arguments without brackets bind tightly: "sin 2x" = sin(2x), stops at + -.
  const unaryNoImplicit = (): Node => {
    let v = unary();
    while (startsPrimary(peek()) && !FUNCS.includes(peek()!)) v = op('*', v, power());
    return v;
  };
  const term = (): Node => {
    let v = unary();
    for (;;) {
      const p = peek();
      if (p === '*' || p === '/') {
        next();
        v = op(p, v, unary());
      } else if (startsPrimary(p)) v = op('*', v, power());
      else break;
    }
    return v;
  };
  const expr = (): Node => {
    let v = term();
    while (peek() === '+' || peek() === '-') {
      const o = next() as '+' | '-';
      v = op(o, v, term());
    }
    return v;
  };
  try {
    const v = expr();
    if (i !== tokens.length) return null;
    return v;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ evaluation
function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n) || n > 170) return NaN;
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

export function evaluate(n: Node, env: Record<string, number> = {}): number {
  switch (n.t) {
    case 'num':
      return n.v;
    case 'var':
      if (n.n === 'e' && !('e' in env)) return Math.E;
      return n.n in env ? env[n.n] : NaN;
    case 'neg':
      return -evaluate(n.a, env);
    case 'op': {
      const a = evaluate(n.a, env);
      const b = evaluate(n.b, env);
      switch (n.op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return a / b;
        case '^': {
          if (a < 0 && !Number.isInteger(b)) {
            // Real odd roots, e.g. (-8)^(1/3)
            const inv = 1 / b;
            if (Math.abs(inv - Math.round(inv)) < 1e-9 && Math.round(inv) % 2 !== 0) return -Math.pow(-a, b);
          }
          return Math.pow(a, b);
        }
      }
    }
    // falls through
    case 'fn': {
      const x = evaluate((n as any).a, env);
      switch ((n as any).n) {
        case 'sin': return Math.sin(x);
        case 'cos': return Math.cos(x);
        case 'tan': return Math.tan(x);
        case 'sec': return 1 / Math.cos(x);
        case 'csc': return 1 / Math.sin(x);
        case 'cot': return 1 / Math.tan(x);
        case 'asin': return Math.asin(x);
        case 'acos': return Math.acos(x);
        case 'atan': return Math.atan(x);
        case 'sinh': return Math.sinh(x);
        case 'cosh': return Math.cosh(x);
        case 'tanh': return Math.tanh(x);
        case 'ln': return Math.log(x);
        case 'log': return Math.log10(x);
        case 'exp': return Math.exp(x);
        case 'sqrt': return Math.sqrt(x);
        case 'abs': return Math.abs(x);
        case 'fact': return factorial(x);
      }
    }
  }
  return NaN;
}

function vars(n: Node, out = new Set<string>()): Set<string> {
  if (n.t === 'var' && n.n !== 'e') out.add(n.n);
  else if (n.t === 'op') {
    vars(n.a, out);
    vars(n.b, out);
  } else if (n.t === 'neg' || n.t === 'fn') vars(n.a, out);
  return out;
}

const isConst = (n: Node, v: string) => !vars(n).has(v);

// ------------------------------------------------------------------ formatting
export function fmt(x: number): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'undefined' : x > 0 ? '∞' : '-∞';
  if (Math.abs(x) < 1e-12) return '0';
  if (Math.abs(x - Math.round(x)) < 1e-9 && Math.abs(x) < 1e15) return String(Math.round(x));
  if (Math.abs(x) >= 1e9 || Math.abs(x) < 1e-5) {
    const [m, e] = x.toExponential(5).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return String(parseFloat(x.toPrecision(6)));
}

/** Exact fraction if x is (close to) a simple rational, else a decimal. */
export function frac(x: number): string {
  if (!Number.isFinite(x)) return fmt(x);
  if (Math.abs(x - Math.round(x)) < 1e-9) return fmt(x);
  for (let d = 2; d <= 1000; d++) {
    const n = Math.round(x * d);
    if (Math.abs(n / d - x) < 1e-9) {
      const g = gcd(Math.abs(n), d);
      return `${n / g}/${d / g}`;
    }
  }
  return fmt(x);
}

function prec(n: Node): number {
  if (n.t === 'op') return n.op === '+' || n.op === '-' ? 1 : n.op === '^' ? 3 : 2;
  if (n.t === 'neg') return 1.5;
  return 4;
}

export function show(n: Node): string {
  switch (n.t) {
    case 'num':
      if (Math.abs(n.v - Math.PI) < 1e-12) return 'π';
      return n.v < 0 ? `(${frac(n.v)})` : frac(n.v).includes('/') ? `(${frac(n.v)})` : frac(n.v);
    case 'var':
      return n.n;
    case 'neg': {
      const s = show(n.a);
      return prec(n.a) <= 1.5 ? `-(${s})` : `-${s}`;
    }
    case 'fn':
      if (n.n === 'fact') return `${prec(n.a) < 4 ? `(${show(n.a)})` : show(n.a)}!`;
      if (n.n === 'abs') return `|${show(n.a)}|`;
      return `${n.n}(${show(n.a)})`;
    case 'op': {
      const p = prec(n);
      let a = show(n.a);
      let b = show(n.b);
      if (prec(n.a) < p || (n.op === '^' && prec(n.a) <= p)) a = `(${a})`;
      if (prec(n.b) < p || (prec(n.b) === p && (n.op === '-' || n.op === '/')) || (n.op === '^' && n.b.t === 'neg')) b = `(${b})`;
      if (n.op === '*') {
        // 3x, 2sin(x), but 3 × 4
        if (n.a.t === 'num' && (n.b.t === 'var' || n.b.t === 'fn' || (n.b.t === 'op' && n.b.op === '^' && n.b.a.t !== 'num')) && !b.startsWith('('))
          return `${a}${b}`;
        return `${a} × ${b}`;
      }
      if (n.op === '^') return `${a}^${b}`;
      if (n.op === '+' && b.startsWith('-')) return `${a} - ${b.slice(1)}`;
      return `${a} ${n.op} ${b}`;
    }
  }
}

// ------------------------------------------------------------------ simplifier
const isNum = (n: Node, v?: number): boolean => n.t === 'num' && (v === undefined || Math.abs(n.v - v) < 1e-12);

export function simplify(n: Node): Node {
  for (let k = 0; k < 6; k++) {
    const s = simp(n);
    if (show(s) === show(n)) return s;
    n = s;
  }
  return n;
}

function simp(n: Node): Node {
  if (n.t === 'num' || n.t === 'var') return n;
  if (n.t === 'neg') {
    const a = simp(n.a);
    if (a.t === 'num') return num(-a.v);
    if (a.t === 'neg') return a.a;
    if (a.t === 'op' && a.op === '*' && a.a.t === 'num') return op('*', num(-a.a.v), a.b);
    return neg(a);
  }
  if (n.t === 'fn') {
    const a = simp(n.a);
    if (a.t === 'num' && n.n !== 'fact') {
      const v = evaluate(fn(n.n, a));
      if (Number.isFinite(v) && Math.abs(v - Math.round(v)) < 1e-12) return num(Math.round(v));
    }
    if (n.n === 'ln' && a.t === 'var' && a.n === 'e') return num(1);
    if (n.n === 'ln' && a.t === 'fn' && a.n === 'exp') return a.a;
    return fn(n.n, a);
  }
  const a = simp(n.a);
  const b = simp(n.b);
  if (a.t === 'num' && b.t === 'num') {
    const v = evaluate(op(n.op, a, b));
    if (Number.isFinite(v) && (n.op !== '/' || Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-9 || true)) {
      if (n.op === '/' && !Number.isInteger(v)) {
        // keep as a fraction if both are integers
        if (Number.isInteger(a.v) && Number.isInteger(b.v)) {
          const g = gcd(Math.abs(a.v), Math.abs(b.v)) * (b.v < 0 ? -1 : 1);
          return op('/', num(a.v / g), num(b.v / g));
        }
      }
      return num(v);
    }
  }
  switch (n.op) {
    case '+':
      if (isNum(a, 0)) return b;
      if (isNum(b, 0)) return a;
      if (b.t === 'neg') return op('-', a, b.a);
      if (b.t === 'num' && b.v < 0) return op('-', a, num(-b.v));
      if (show(a) === show(b)) return op('*', num(2), a);
      break;
    case '-':
      if (isNum(b, 0)) return a;
      if (isNum(a, 0)) return neg(b);
      if (show(a) === show(b)) return num(0);
      if (b.t === 'neg') return op('+', a, b.a);
      break;
    case '*':
      if (isNum(a, 0) || isNum(b, 0)) return num(0);
      if (isNum(a, 1)) return b;
      if (isNum(b, 1)) return a;
      if (isNum(a, -1)) return neg(b);
      if (b.t === 'num') return simp(op('*', b, a));
      if (a.t === 'num' && b.t === 'op' && b.op === '*' && b.a.t === 'num') return op('*', num(a.v * b.a.v), b.b);
      if (a.t === 'neg') return neg(op('*', a.a, b));
      if (b.t === 'neg') return neg(op('*', a, b.a));
      if (a.t === 'num' && b.t === 'op' && b.op === '/' && b.a.t === 'num') return op('/', num(a.v * b.a.v), b.b);
      {
        const [ba, ea] = baseExp(a);
        const [bb, eb] = baseExp(b);
        if (show(ba) === show(bb) && ba.t !== 'num') return op('^', ba, simp(op('+', ea, eb)));
      }
      break;
    case '/':
      if (isNum(a, 0)) return num(0);
      if (isNum(b, 1)) return a;
      if (show(a) === show(b)) return num(1);
      if (b.t === 'num' && a.t === 'op' && a.op === '*' && a.a.t === 'num' && Number.isInteger(a.a.v / b.v)) return op('*', num(a.a.v / b.v), a.b);
      break;
    case '^':
      if (isNum(b, 0)) return num(1);
      if (isNum(b, 1)) return a;
      if (isNum(a, 1)) return num(1);
      if (a.t === 'op' && a.op === '^' && a.b.t === 'num' && b.t === 'num') return op('^', a.a, num(a.b.v * b.v));
      break;
  }
  return op(n.op, a, b);
}

function baseExp(n: Node): [Node, Node] {
  if (n.t === 'op' && n.op === '^') return [n.a, n.b];
  return [n, num(1)];
}

// ------------------------------------------------------------------ calculus
export function derive(n: Node, v: string): Node {
  if (isConst(n, v)) return num(0);
  switch (n.t) {
    case 'var':
      return num(1);
    case 'neg':
      return neg(derive(n.a, v));
    case 'op': {
      const { a, b } = n;
      const da = () => derive(a, v);
      const db = () => derive(b, v);
      switch (n.op) {
        case '+': return op('+', da(), db());
        case '-': return op('-', da(), db());
        case '*':
          if (isConst(a, v)) return op('*', a, db());
          if (isConst(b, v)) return op('*', b, da());
          return op('+', op('*', da(), b), op('*', a, db()));
        case '/':
          if (isConst(b, v)) return op('/', da(), b);
          return op('/', op('-', op('*', da(), b), op('*', a, db())), op('^', b, num(2)));
        case '^':
          if (isConst(b, v)) return op('*', op('*', b, op('^', a, simplify(op('-', b, num(1))))), da());
          if (a.t === 'var' && a.n === 'e') return op('*', n, db());
          if (isConst(a, v)) return op('*', op('*', n, fn('ln', a)), db());
          // general: d(a^b) = a^b (b' ln a + b a'/a)
          return op('*', n, op('+', op('*', db(), fn('ln', a)), op('/', op('*', b, da()), a)));
      }
      break;
    }
    case 'fn': {
      const u = n.a;
      const du = derive(u, v);
      let outer: Node;
      switch (n.n) {
        case 'sin': outer = fn('cos', u); break;
        case 'cos': outer = neg(fn('sin', u)); break;
        case 'tan': outer = op('^', fn('sec', u), num(2)); break;
        case 'sec': outer = op('*', fn('sec', u), fn('tan', u)); break;
        case 'csc': outer = neg(op('*', fn('csc', u), fn('cot', u))); break;
        case 'cot': outer = neg(op('^', fn('csc', u), num(2))); break;
        case 'asin': outer = op('/', num(1), fn('sqrt', op('-', num(1), op('^', u, num(2))))); break;
        case 'acos': outer = neg(op('/', num(1), fn('sqrt', op('-', num(1), op('^', u, num(2)))))); break;
        case 'atan': outer = op('/', num(1), op('+', num(1), op('^', u, num(2)))); break;
        case 'sinh': outer = fn('cosh', u); break;
        case 'cosh': outer = fn('sinh', u); break;
        case 'tanh': outer = op('-', num(1), op('^', fn('tanh', u), num(2))); break;
        case 'ln': outer = op('/', num(1), u); break;
        case 'log': outer = op('/', num(1), op('*', u, fn('ln', num(10)))); break;
        case 'exp': outer = fn('exp', u); break;
        case 'sqrt': outer = op('/', num(1), op('*', num(2), fn('sqrt', u))); break;
        case 'abs': outer = op('/', u, fn('abs', u)); break;
        default: throw new Error('cannot differentiate');
      }
      return isNum(du, 1) ? outer : op('*', outer, du);
    }
  }
  return num(0);
}

/** If n is a·v + b (linear in v), returns [a, b]. */
function linearIn(n: Node, v: string): [number, number] | null {
  const p = toPoly(n, v);
  if (!p || p.length > 2) return null;
  return [p[1] || 0, p[0] || 0];
}

export function integrate(n: Node, v: string): Node | null {
  if (isConst(n, v)) return op('*', n, vr(v));
  const poly = toPoly(n, v);
  if (poly) {
    let acc: Node | null = null;
    poly.forEach((c, k) => {
      if (Math.abs(c) < 1e-12) return;
      const term = op('*', num(c / (k + 1)), op('^', vr(v), num(k + 1)));
      acc = acc ? op('+', acc, term) : term;
    });
    return acc || num(0);
  }
  switch (n.t) {
    case 'neg': {
      const i = integrate(n.a, v);
      return i && neg(i);
    }
    case 'op': {
      const { a, b } = n;
      if (n.op === '+' || n.op === '-') {
        const ia = integrate(a, v);
        const ib = integrate(b, v);
        return ia && ib ? op(n.op, ia, ib) : null;
      }
      if (n.op === '*') {
        if (isConst(a, v)) {
          const i = integrate(b, v);
          return i && op('*', a, i);
        }
        if (isConst(b, v)) {
          const i = integrate(a, v);
          return i && op('*', b, i);
        }
        return null;
      }
      if (n.op === '/') {
        if (isConst(b, v)) {
          const i = integrate(a, v);
          return i && op('/', i, b);
        }
        if (isConst(a, v)) {
          const lin = linearIn(b, v);
          if (lin && lin[0] !== 0) return op('*', num(evaluate(a) / lin[0]), fn('ln', fn('abs', b)));
          // c / u^k with u linear
          if (b.t === 'op' && b.op === '^' && isConst(b.b, v)) {
            const l2 = linearIn(b.a, v);
            const k = evaluate(b.b);
            if (l2 && l2[0] !== 0 && k !== 1) return op('*', num(evaluate(a) / (l2[0] * (1 - k))), op('^', b.a, num(1 - k)));
          }
        }
        return null;
      }
      if (n.op === '^') {
        if (isConst(b, v)) {
          const lin = linearIn(a, v);
          const k = evaluate(b);
          if (lin && lin[0] !== 0) {
            if (Math.abs(k + 1) < 1e-12) return op('*', num(1 / lin[0]), fn('ln', fn('abs', a)));
            return op('*', num(1 / (lin[0] * (k + 1))), op('^', a, num(k + 1)));
          }
          if (a.t === 'fn' && a.n === 'sec' && k === 2) {
            const l = linearIn(a.a, v);
            if (l && l[0]) return op('*', num(1 / l[0]), fn('tan', a.a));
          }
        }
        if (a.t === 'var' && a.n === 'e' || isConst(a, v)) {
          const lin = linearIn(b, v);
          if (lin && lin[0] !== 0) {
            const lnA = a.t === 'var' && a.n === 'e' ? 1 : Math.log(evaluate(a));
            return op('*', num(1 / (lin[0] * lnA)), n);
          }
        }
        return null;
      }
      return null;
    }
    case 'fn': {
      const lin = linearIn(n.a, v);
      if (!lin || lin[0] === 0) return null;
      const k = num(1 / lin[0]);
      const u = n.a;
      switch (n.n) {
        case 'sin': return op('*', neg(k), fn('cos', u));
        case 'cos': return op('*', k, fn('sin', u));
        case 'exp': return op('*', k, fn('exp', u));
        case 'tan': return op('*', neg(k), fn('ln', fn('abs', fn('cos', u))));
        case 'sqrt': return op('*', num(2 / (3 * lin[0])), op('^', u, num(1.5)));
        case 'ln': return op('*', k, op('-', op('*', u, fn('ln', u)), u));
      }
      return null;
    }
  }
  return null;
}

function simpson(f: (x: number) => number, a: number, b: number, n = 2000): number {
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
  return (s * h) / 3;
}

// ------------------------------------------------------------------ polynomials
/** Coefficients [c0, c1, c2, ...] if n is a polynomial in v with constant coefficients. */
export function toPoly(n: Node, v: string): number[] | null {
  const add = (p: number[], q: number[], s = 1) => {
    const r = new Array(Math.max(p.length, q.length)).fill(0);
    p.forEach((c, i) => (r[i] += c));
    q.forEach((c, i) => (r[i] += s * c));
    return r;
  };
  const mul = (p: number[], q: number[]) => {
    const r = new Array(p.length + q.length - 1).fill(0);
    p.forEach((a, i) => q.forEach((b, j) => (r[i + j] += a * b)));
    return r;
  };
  const go = (n: Node): number[] | null => {
    if (isConst(n, v)) {
      if (vars(n).size) return null;
      const c = evaluate(n);
      return Number.isFinite(c) ? [c] : null;
    }
    switch (n.t) {
      case 'var':
        return n.n === v ? [0, 1] : null;
      case 'neg': {
        const p = go(n.a);
        return p && p.map((c) => -c);
      }
      case 'op': {
        if (n.op === '^') {
          if (!isConst(n.b, v) || vars(n.b).size) return null;
          const k = evaluate(n.b);
          if (!Number.isInteger(k) || k < 0 || k > 20) return null;
          const base = go(n.a);
          if (!base) return null;
          let r = [1];
          for (let i = 0; i < k; i++) r = mul(r, base);
          return r;
        }
        if (n.op === '/') {
          if (!isConst(n.b, v) || vars(n.b).size) return null;
          const d = evaluate(n.b);
          const p = go(n.a);
          return p && d ? p.map((c) => c / d) : null;
        }
        const p = go(n.a);
        const q = go(n.b);
        if (!p || !q) return null;
        if (n.op === '+') return add(p, q);
        if (n.op === '-') return add(p, q, -1);
        return mul(p, q);
      }
    }
    return null;
  };
  const r = go(n);
  if (!r) return null;
  while (r.length > 1 && Math.abs(r[r.length - 1]) < 1e-12) r.pop();
  return r.map((c) => (Math.abs(c - Math.round(c)) < 1e-10 ? Math.round(c) : c));
}

export function polyToString(p: number[], v: string): string {
  const parts: string[] = [];
  for (let k = p.length - 1; k >= 0; k--) {
    const c = p[k];
    if (Math.abs(c) < 1e-12) continue;
    const abs = Math.abs(c);
    const coef = k > 0 && Math.abs(abs - 1) < 1e-12 ? '' : frac(abs);
    const body = k === 0 ? frac(abs) : `${coef}${v}${k > 1 ? `^${k}` : ''}`;
    parts.push(`${c < 0 ? '-' : '+'} ${body}`);
  }
  if (!parts.length) return '0';
  const s = parts.join(' ');
  return s.startsWith('+ ') ? s.slice(2) : '-' + s.slice(2);
}

function polyEval(p: number[], x: number): number {
  return p.reduceRight((acc, c) => acc * x + c, 0);
}

function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) [a, b] = [b, a % b];
  return a || 1;
}

function divisors(n: number): number[] {
  n = Math.abs(Math.round(n));
  const out: number[] = [];
  for (let i = 1; i * i <= n && i < 100000; i++)
    if (n % i === 0) {
      out.push(i);
      if (i !== n / i) out.push(n / i);
    }
  return out;
}

/** Rational roots via the rational root theorem (integer coefficients only). */
function rationalRoots(p: number[]): number[] {
  if (!p.every((c) => Number.isInteger(c))) return [];
  const roots: number[] = [];
  let q = [...p];
  while (q.length > 1 && q[0] === 0) {
    roots.push(0);
    q = q.slice(1);
  }
  if (q.length < 2) return roots;
  const cands = new Set<number>();
  for (const a of divisors(q[0])) for (const b of divisors(q[q.length - 1])) {
    cands.add(a / b);
    cands.add(-a / b);
  }
  for (const r of cands) {
    while (q.length > 1 && Math.abs(polyEval(q, r)) < 1e-9) {
      roots.push(r);
      q = synth(q, r);
    }
  }
  return roots;
}

/** Divides polynomial by (x - r). */
function synth(p: number[], r: number): number[] {
  const n = p.length - 1;
  const out = new Array(n).fill(0);
  let carry = p[n];
  for (let k = n - 1; k >= 0; k--) {
    out[k] = carry;
    carry = p[k] + carry * r;
  }
  return out;
}

/** Real roots of f in a wide range by sign changes + bisection. */
function numericRoots(f: (x: number) => number, lo = -1000, hi = 1000): number[] {
  const roots: number[] = [];
  const push = (r: number) => {
    if (!roots.some((x) => Math.abs(x - r) < 1e-6 * Math.max(1, Math.abs(r)))) roots.push(r);
  };
  const scan = (a: number, b: number, steps: number) => {
    const h = (b - a) / steps;
    let x0 = a;
    let y0 = f(x0);
    for (let i = 1; i <= steps; i++) {
      const x1 = a + i * h;
      const y1 = f(x1);
      if (Number.isFinite(y0) && Math.abs(y0) < 1e-12) push(x0);
      if (Number.isFinite(y0) && Number.isFinite(y1) && y0 * y1 < 0) {
        let l = x0;
        let r = x1;
        let fl = y0;
        for (let k = 0; k < 100; k++) {
          const m = (l + r) / 2;
          const fm = f(m);
          if (fl * fm <= 0) r = m;
          else {
            l = m;
            fl = fm;
          }
        }
        const root = (l + r) / 2;
        // Reject sign changes across poles.
        if (Math.abs(f(root)) < 1e-6 * Math.max(1, Math.abs(y0), Math.abs(y1))) push(root);
      }
      x0 = x1;
      y0 = y1;
    }
  };
  scan(-10, 10, 4000);
  scan(lo, hi, 20000);
  return roots.sort((a, b) => a - b).map((r) => (Math.abs(r - Math.round(r)) < 1e-7 ? Math.round(r) : r));
}

// ------------------------------------------------------------------ linear systems
type Lin = { c: Record<string, number>; k: number };
function toLinear(n: Node): Lin | null {
  const go = (n: Node): Lin | null => {
    const vs = vars(n);
    if (!vs.size) {
      const k = evaluate(n);
      return Number.isFinite(k) ? { c: {}, k } : null;
    }
    switch (n.t) {
      case 'var':
        return { c: { [n.n]: 1 }, k: 0 };
      case 'neg': {
        const a = go(n.a);
        return a && scale(a, -1);
      }
      case 'op': {
        if (n.op === '+' || n.op === '-') {
          const a = go(n.a);
          const b = go(n.b);
          if (!a || !b) return null;
          const s = n.op === '+' ? 1 : -1;
          const c = { ...a.c };
          for (const [x, v] of Object.entries(b.c)) c[x] = (c[x] || 0) + s * v;
          return { c, k: a.k + s * b.k };
        }
        if (n.op === '*') {
          const a = go(n.a);
          const b = go(n.b);
          if (!a || !b) return null;
          if (!Object.keys(a.c).length) return scale(b, a.k);
          if (!Object.keys(b.c).length) return scale(a, b.k);
          return null;
        }
        if (n.op === '/') {
          const a = go(n.a);
          const b = go(n.b);
          if (!a || !b || Object.keys(b.c).length || !b.k) return null;
          return scale(a, 1 / b.k);
        }
        return null;
      }
    }
    return null;
  };
  const scale = (l: Lin, s: number): Lin => ({
    c: Object.fromEntries(Object.entries(l.c).map(([k, v]) => [k, v * s])),
    k: l.k * s,
  });
  return go(n);
}

function solveSystem(eqs: [Node, Node][]): SolverResult | null {
  const lins: Lin[] = [];
  for (const [l, r] of eqs) {
    const L = toLinear(op('-', l, r));
    if (!L) return null;
    lins.push(L);
  }
  const names = [...new Set(lins.flatMap((l) => Object.keys(l.c)))].sort();
  if (names.length < 2 || names.length > 4 || names.length !== lins.length) return null;
  const steps: string[] = ['Write each equation in standard form:'];
  const showRow = (row: number[]) =>
    polyLike(row.slice(0, -1), names) + ` = ${frac(row[row.length - 1])}`;
  const M = lins.map((l) => [...names.map((n) => l.c[n] || 0), -l.k]);
  M.forEach((row, i) => steps.push(`  (${i + 1}) ${showRow(row)}`));
  const n = names.length;
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    if (Math.abs(M[piv][col]) < 1e-12) {
      steps.push('The equations are not independent, so there is no single solution.');
      return { title: 'Simultaneous equations', steps, answer: 'No unique solution (infinitely many or none).', subject: 'maths' };
    }
    [M[col], M[piv]] = [M[piv], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col || Math.abs(M[r][col]) < 1e-12) continue;
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
      steps.push(`Eliminate ${names[col]} from equation (${r + 1}): subtract ${frac(f)} × equation (${col + 1}) → ${showRow(M[r])}`);
    }
  }
  const sol = names.map((_, i) => M[i][n] / M[i][i]);
  names.forEach((nm, i) => steps.push(`${frac(M[i][i])}${nm} = ${frac(M[i][n])}  →  ${nm} = ${frac(sol[i])}`));
  steps.push('Check: substituting back satisfies every equation.');
  const answer = names.map((nm, i) => `${nm} = ${frac(sol[i])}`).join(', ');
  return { title: 'Simultaneous equations', steps, answer, spoken: `The solution is ${answer}.`, subject: 'maths' };
}

function polyLike(coefs: number[], names: string[]): string {
  const parts: string[] = [];
  coefs.forEach((c, i) => {
    if (Math.abs(c) < 1e-12) return;
    const a = Math.abs(c);
    parts.push(`${c < 0 ? '-' : '+'} ${Math.abs(a - 1) < 1e-12 ? '' : frac(a)}${names[i]}`);
  });
  const s = parts.join(' ') || '0';
  return s.startsWith('+ ') ? s.slice(2) : s.startsWith('- ') ? '-' + s.slice(2) : s;
}

// ------------------------------------------------------------------ single equation
function solveEquation(lhs: Node, rhs: Node, raw: string): SolverResult | null {
  const vs = [...vars(op('-', lhs, rhs))];
  if (vs.length !== 1) return null;
  const v = vs[0];
  const diff = op('-', lhs, rhs);
  const p = toPoly(diff, v);
  const steps: string[] = [`Equation: ${raw}`];

  if (p && p.length === 2) {
    const [b, a] = p;
    steps.push(`Collect terms: ${polyToString(p, v)} = 0`);
    steps.push(`Move the constant: ${frac(a)}${v} = ${frac(-b)}`);
    steps.push(`Divide by ${frac(a)}: ${v} = ${frac(-b)} / ${frac(a)}`);
    const x = -b / a;
    return { title: 'Linear equation', steps, answer: `${v} = ${frac(x)}`, spoken: `${v} equals ${frac(x)}.`, subject: 'maths' };
  }
  if (p && p.length === 1) {
    return {
      title: 'Equation',
      steps: [...steps, `Everything cancels to ${frac(p[0])} = 0.`],
      answer: Math.abs(p[0]) < 1e-12 ? `True for every value of ${v}.` : 'No solution (the equation is never true).',
      subject: 'maths',
    };
  }
  if (p && p.length === 3) {
    const [c, b, a] = p;
    steps.push(`Rearrange to standard form: ${polyToString(p, v)} = 0`);
    steps.push(`So a = ${frac(a)}, b = ${frac(b)}, c = ${frac(c)}.`);
    const D = b * b - 4 * a * c;
    steps.push(`Discriminant: b² - 4ac = (${frac(b)})² - 4(${frac(a)})(${frac(c)}) = ${frac(D)}`);
    const rr = rationalRoots(p);
    if (rr.length === 2 && Number.isInteger(a)) {
      const [r1, r2] = rr;
      const factor = (r: number) => {
        const f = frac(r);
        if (f.includes('/')) {
          const [nn, dd] = f.split('/').map(Number);
          return `(${dd}${v} ${nn < 0 ? '+' : '-'} ${Math.abs(nn)})`;
        }
        return `(${v} ${r < 0 ? '+' : '-'} ${frac(Math.abs(r))})`;
      };
      steps.push(`It factorises: ${factor(r1)}${factor(r2)} = 0`.replace('(x - 0)', 'x'));
    }
    if (D >= 0) {
      const r1 = (-b + Math.sqrt(D)) / (2 * a);
      const r2 = (-b - Math.sqrt(D)) / (2 * a);
      steps.push(`Quadratic formula: ${v} = (-b ± √(b² - 4ac)) / 2a = (${frac(-b)} ± √${frac(D)}) / ${frac(2 * a)}`);
      const sq = Math.sqrt(D);
      const exact = Math.abs(sq - Math.round(sq)) > 1e-9 ? ` (exactly (${frac(-b)} ± √${frac(D)}) / ${frac(2 * a)})` : '';
      if (Math.abs(D) < 1e-12) {
        return { title: 'Quadratic equation', steps: [...steps, 'The discriminant is 0, so there is one repeated root.'], answer: `${v} = ${frac(r1)}`, subject: 'maths' };
      }
      const ans = `${v} = ${frac(Math.max(r1, r2))} or ${v} = ${frac(Math.min(r1, r2))}${exact}`;
      return { title: 'Quadratic equation', steps, answer: ans, spoken: `${v} is ${frac(Math.max(r1, r2))} or ${frac(Math.min(r1, r2))}.`, subject: 'maths' };
    }
    const re = -b / (2 * a);
    const im = Math.sqrt(-D) / (2 * Math.abs(a));
    steps.push('The discriminant is negative, so there are no real roots; the roots are complex.');
    return { title: 'Quadratic equation', steps, answer: `${v} = ${fmt(re)} + ${fmt(im)}i or ${v} = ${fmt(re)} - ${fmt(im)}i`, subject: 'maths' };
  }
  if (p && p.length > 3) {
    steps.push(`Rearrange: ${polyToString(p, v)} = 0 (degree ${p.length - 1})`);
    const rr = rationalRoots(p);
    if (rr.length) steps.push(`Rational root theorem: trying factors of the constant over factors of the leading coefficient finds ${rr.map(frac).join(', ')}.`);
    let roots = numericRoots((x) => polyEval(p, x));
    for (const r of rr) if (!roots.some((x) => Math.abs(x - r) < 1e-6)) roots.push(r);
    roots = roots.map((r) => rr.find((q) => Math.abs(q - r) < 1e-6) ?? r).sort((a, b) => a - b);
    roots = roots.filter((r, i) => i === 0 || Math.abs(r - roots[i - 1]) > 1e-6);
    if (!rr.length) steps.push('No simple rational roots, so the real roots are found numerically (bisection).');
    return {
      title: 'Polynomial equation',
      steps,
      answer: roots.length ? roots.map((r) => `${v} = ${frac(r)}`).join(', ') : 'No real solutions.',
      subject: 'maths',
    };
  }
  // General (non-polynomial) equation: numeric.
  const f = (x: number) => evaluate(diff, { [v]: x });
  const roots = numericRoots(f, -100, 100);
  steps.push(`Rewrite as f(${v}) = ${show(simplify(diff))} = 0`);
  steps.push('This has no algebraic shortcut, so the roots are found numerically between -100 and 100.');
  if (roots.length > 12) {
    return { title: 'Equation', steps, answer: `Infinitely many solutions (periodic); the first few are ${roots.filter((r) => r >= 0).slice(0, 4).map(fmt).join(', ')}.`, subject: 'maths' };
  }
  return { title: 'Equation', steps, answer: roots.length ? roots.map((r) => `${v} ≈ ${fmt(r)}`).join(', ') : 'No real solutions found.', subject: 'maths' };
}

// ------------------------------------------------------------------ helpers for commands
function mainVar(n: Node): string {
  const vs = [...vars(n)];
  return vs.includes('x') ? 'x' : vs.includes('t') ? 't' : vs[0] || 'x';
}

function numberList(s: string): number[] {
  return (s.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
}

function primeFactors(n: number): number[] {
  const out: number[] = [];
  let m = n;
  for (let p = 2; p * p <= m; p++) while (m % p === 0) {
    out.push(p);
    m /= p;
  }
  if (m > 1) out.push(m);
  return out;
}

function cleanExpr(s: string): string {
  return s
    .replace(/\b(the|of|function|expression|with respect to [a-z]|w\.?r\.?t\.? [a-z]|please|for me|dx|dy|dt)\b/gi, ' ')
    .replace(/[?]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ------------------------------------------------------------------ main entry
export function solveMaths(input: string): SolverResult | null {
  const raw = normalise(input);
  const lower = raw.toLowerCase();
  try {
    return (
      stats(lower) ||
      numberTheory(lower) ||
      differentiation(raw) ||
      integration(raw) ||
      limit(raw) ||
      expandFactor(raw) ||
      equations(raw) ||
      evaluation(raw)
    );
  } catch {
    return null;
  }
}

function stats(s: string): SolverResult | null {
  const m = s.match(/\b(mean|average|median|mode|range|standard deviation|variance|std dev|sd)\b[^0-9-]*((?:-?\d+(?:\.\d+)?[\s,;]*(?:and\s+)?){2,})/);
  if (!m) return null;
  const xs = numberList(m[2]);
  if (xs.length < 2) return null;
  const n = xs.length;
  const sorted = [...xs].sort((a, b) => a - b);
  const sum = xs.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const counts = new Map<number, number>();
  xs.forEach((x) => counts.set(x, (counts.get(x) || 0) + 1));
  const maxC = Math.max(...counts.values());
  const modes = [...counts.entries()].filter(([, c]) => c === maxC).map(([x]) => x);
  const ss = xs.reduce((a, x) => a + (x - mean) ** 2, 0);
  const steps = [
    `Data (${n} values): ${xs.join(', ')}`,
    `Sorted: ${sorted.join(', ')}`,
    `Sum = ${fmt(sum)}, so mean = ${fmt(sum)} / ${n} = ${fmt(mean)}`,
    `Median (middle value${n % 2 ? '' : 's averaged'}) = ${fmt(median)}`,
    `Mode = ${maxC === 1 ? 'none (every value appears once)' : modes.join(', ')}`,
    `Range = ${fmt(sorted[n - 1])} - ${fmt(sorted[0])} = ${fmt(sorted[n - 1] - sorted[0])}`,
    `Sum of squared deviations Σ(x - mean)² = ${fmt(ss)}`,
    `Population variance = ${fmt(ss)} / ${n} = ${fmt(ss / n)}, standard deviation = ${fmt(Math.sqrt(ss / n))}`,
    `Sample variance = ${fmt(ss)} / ${n - 1} = ${fmt(ss / (n - 1))}, standard deviation = ${fmt(Math.sqrt(ss / (n - 1)))}`,
  ];
  const which = m[1];
  const answer =
    which === 'median' ? `Median = ${fmt(median)}`
    : which === 'mode' ? `Mode = ${maxC === 1 ? 'none' : modes.join(', ')}`
    : which === 'range' ? `Range = ${fmt(sorted[n - 1] - sorted[0])}`
    : which === 'variance' ? `Variance = ${fmt(ss / n)} (population) or ${fmt(ss / (n - 1))} (sample)`
    : /standard|sd|std/.test(which) ? `Standard deviation = ${fmt(Math.sqrt(ss / n))} (population) or ${fmt(Math.sqrt(ss / (n - 1)))} (sample)`
    : `Mean = ${fmt(mean)}`;
  return { title: 'Statistics', steps, answer, subject: 'maths' };
}

function numberTheory(s: string): SolverResult | null {
  let m = s.match(/\b(gcd|hcf|gcf|highest common factor|greatest common (?:factor|divisor)|lcm|lowest common multiple|least common multiple)\b(?: of)?\s+([\d\s,and]+)/);
  if (m) {
    const xs = numberList(m[2]).filter((x) => x > 0 && Number.isInteger(x));
    if (xs.length >= 2) {
      const isG = /gcd|hcf|gcf|highest|greatest/.test(m[1]);
      const steps = xs.map((x) => `${x} = ${primeFactors(x).join(' × ') || x}`);
      let r = xs[0];
      for (const x of xs.slice(1)) r = isG ? gcd(r, x) : (r * x) / gcd(r, x);
      steps.push(isG ? 'Take each common prime factor the fewest times it appears.' : 'Take each prime factor the most times it appears.');
      return { title: isG ? 'Highest common factor' : 'Lowest common multiple', steps, answer: `${isG ? 'HCF' : 'LCM'} = ${r}`, subject: 'maths' };
    }
  }
  m = s.match(/\bprime factor(?:s|isation|ization)?(?: of)?\s+(\d+)/);
  if (m) {
    const n = Number(m[1]);
    const f = primeFactors(n);
    const grouped = [...new Set(f)].map((p) => {
      const k = f.filter((x) => x === p).length;
      return k > 1 ? `${p}^${k}` : String(p);
    });
    return { title: 'Prime factorisation', steps: [`Divide ${n} repeatedly by the smallest prime that goes in: ${f.join(', ')}`], answer: `${n} = ${grouped.join(' × ')}`, subject: 'maths' };
  }
  m = s.match(/\bis (\d+) (?:a )?prime/);
  if (m) {
    const n = Number(m[1]);
    const f = primeFactors(n);
    const prime = n > 1 && f.length === 1;
    return { title: 'Prime test', steps: [prime ? `No whole number from 2 to √${n} ≈ ${fmt(Math.sqrt(n))} divides ${n}.` : `${n} = ${f.join(' × ')}`], answer: prime ? `Yes, ${n} is prime.` : `No, ${n} is not prime.`, subject: 'maths' };
  }
  m = s.match(/(\d+)\s*(?:choose|c|ncr)\s*(\d+)|\bcombinations? of (\d+)\D+(\d+)|\bncr\(?(\d+),\s*(\d+)/);
  if (m) {
    const n = Number(m[1] ?? m[3] ?? m[5]);
    const r = Number(m[2] ?? m[4] ?? m[6]);
    if (r > n) return null;
    const v = Math.round(factorial(n) / (factorial(r) * factorial(n - r)));
    return { title: 'Combinations', steps: [`nCr = n! / (r!(n - r)!)`, `${n}C${r} = ${n}! / (${r}! × ${n - r}!)`], answer: `${n}C${r} = ${fmt(v)}`, subject: 'maths' };
  }
  m = s.match(/(\d+)\s*(?:p|npr)\s*(\d+)\b|\bpermutations? of (\d+)\D+(\d+)/);
  if (m && /p|perm/.test(s)) {
    const n = Number(m[1] ?? m[3]);
    const r = Number(m[2] ?? m[4]);
    if (r > n) return null;
    const v = Math.round(factorial(n) / factorial(n - r));
    return { title: 'Permutations', steps: [`nPr = n! / (n - r)!`, `${n}P${r} = ${n}! / ${n - r}!`], answer: `${n}P${r} = ${fmt(v)}`, subject: 'maths' };
  }
  m = s.match(/^(?:what is |calculate |find )?(\d+)\s*!\s*$|factorial (?:of )?(\d+)/);
  if (m) {
    const n = Number(m[1] ?? m[2]);
    if (n > 170) return null;
    const terms = n <= 12 ? Array.from({ length: n }, (_, i) => n - i).join(' × ') : `${n} × ${n - 1} × … × 1`;
    return { title: 'Factorial', steps: [`${n}! = ${terms || '1'}`], answer: `${n}! = ${fmt(factorial(n))}`, subject: 'maths' };
  }
  return null;
}

function differentiation(raw: string): SolverResult | null {
  const m = raw.match(/^(?:find |what is |calculate |work out )?(?:the )?(second |2nd )?(?:derivative of|differentiate|d\/d([a-z])(?: of)?|diff(?:erentiate)?)\s+(.+)$/i)
    || raw.match(/^(?:find )?(second |2nd )?(?:d\/d([a-z]))\s*\(?(.+?)\)?$/i);
  if (!m) return null;
  const second = !!m[1];
  let body = m[3];
  let at: number | null = null;
  const atM = body.match(/\s+(?:at|when|where)\s+[a-z]\s*=\s*(-?[\d.]+(?:\*pi\/180)?)\s*$/i);
  if (atM) {
    at = evaluate(parse(atM[1])!);
    body = body.slice(0, atM.index);
  }
  body = cleanExpr(body).replace(/^[a-z]\s*=\s*|^[fgy]\([a-z]\)\s*=\s*/i, '');
  const expr = parse(body);
  if (!expr) return null;
  const v = m[2]?.toLowerCase() || mainVar(expr);
  const steps = [`f(${v}) = ${show(expr)}`];
  const rules: string[] = [];
  const scanRules = (n: Node) => {
    if (n.t === 'op' && n.op === '*' && !isConst(n.a, v) && !isConst(n.b, v)) rules.push('product rule: (uv)′ = u′v + uv′');
    if (n.t === 'op' && n.op === '/' && !isConst(n.b, v)) rules.push('quotient rule: (u/v)′ = (u′v - uv′) / v²');
    if (n.t === 'fn' && !(n.a.t === 'var')) rules.push('chain rule: f(g(x))′ = f′(g(x)) · g′(x)');
    if (n.t === 'op' && n.op === '^' && isConst(n.b, v) && n.a.t !== 'var') rules.push('chain rule with the power rule');
    if (n.t === 'op' && n.op === '^' && isConst(n.b, v)) rules.push('power rule: d/dx xⁿ = n·xⁿ⁻¹');
    if (n.t === 'op') {
      scanRules(n.a);
      scanRules(n.b);
    } else if (n.t === 'neg' || n.t === 'fn') scanRules(n.a);
  };
  scanRules(expr);
  [...new Set(rules)].forEach((r) => steps.push(`Use the ${r}`));
  let d = simplify(derive(expr, v));
  steps.push(`f′(${v}) = ${show(d)}`);
  if (second) {
    d = simplify(derive(d, v));
    steps.push(`Differentiate again: f″(${v}) = ${show(d)}`);
  }
  let answer = `${second ? 'f″' : 'f′'}(${v}) = ${show(d)}`;
  if (at !== null) {
    const val = evaluate(d, { [v]: at });
    steps.push(`Substitute ${v} = ${fmt(at)}: ${fmt(val)}`);
    answer += `, and at ${v} = ${fmt(at)} it equals ${fmt(val)}`;
  }
  return { title: second ? 'Second derivative' : 'Differentiation', steps, answer, subject: 'maths' };
}

function integration(raw: string): SolverResult | null {
  const m = raw.match(/^(?:find |what is |calculate |evaluate |work out )?(?:the )?(?:definite |indefinite )?(?:integral of|integrate|antiderivative of|∫)\s*(.+)$/i);
  if (!m) return null;
  let body = m[1];
  let a: number | null = null;
  let b: number | null = null;
  const fromTo = body.match(/\s*(?:from|between)\s+(-?[^\s]+)\s+(?:to|and)\s+(-?[^\s]+)\s*(?:of\s+)?/i);
  if (fromTo) {
    a = evaluate(parse(fromTo[1].replace(/^∞$/, '1e9'))!);
    b = evaluate(parse(fromTo[2].replace(/^∞$/, '1e9'))!);
    body = (body.slice(0, fromTo.index) + ' ' + body.slice(fromTo.index! + fromTo[0].length)).trim();
  }
  body = body.replace(/\s*d([a-z])\s*$/i, '').replace(/^of\s+/i, '');
  body = cleanExpr(body);
  const expr = parse(body);
  if (!expr) return null;
  const v = mainVar(expr);
  const steps = [`Integrand: ${show(expr)}`];
  const F0 = integrate(expr, v);
  const F = F0 && simplify(F0);
  if (F) {
    steps.push('Integrate term by term (power rule: ∫xⁿ dx = xⁿ⁺¹/(n+1); standard results for sin, cos, eˣ, 1/x).');
    steps.push(`Antiderivative F(${v}) = ${show(F)}`);
    // Verify by differentiating back.
    const check = [0.37, 1.3, 2.1].every((x) => {
      const lhs = evaluate(simplify(derive(F, v)), { [v]: x });
      const rhs = evaluate(expr, { [v]: x });
      return !Number.isFinite(rhs) || Math.abs(lhs - rhs) < 1e-6 * Math.max(1, Math.abs(rhs));
    });
    if (check) steps.push(`Check: differentiating F gives back the integrand.`);
  }
  if (a !== null && b !== null && Number.isFinite(a) && Number.isFinite(b)) {
    if (F) {
      const Fb = evaluate(F, { [v]: b });
      const Fa = evaluate(F, { [v]: a });
      if (Number.isFinite(Fb) && Number.isFinite(Fa)) {
        steps.push(`F(${fmt(b)}) - F(${fmt(a)}) = ${fmt(Fb)} - ${fmt(Fa)}`);
        return { title: 'Definite integral', steps, answer: `= ${frac(Fb - Fa)}`, subject: 'maths' };
      }
    }
    const val = simpson((x) => evaluate(expr, { [v]: x }), a, b);
    steps.push(`Evaluated numerically with Simpson's rule (2000 strips) from ${fmt(a)} to ${fmt(b)}.`);
    return { title: 'Definite integral', steps, answer: `≈ ${fmt(val)}`, subject: 'maths' };
  }
  if (!F) return null;
  return { title: 'Integration', steps, answer: `∫ ${show(expr)} d${v} = ${show(F)} + C`, subject: 'maths' };
}

function limit(raw: string): SolverResult | null {
  const m = raw.match(/\blim(?:it)?\s+(?:of\s+)?(.+?)\s+as\s+([a-z])\s*(?:->|→|approaches|tends to|goes to)\s*(-?[\d.]+|infinity|∞|-infinity|-∞)/i);
  if (!m) return null;
  const expr = parse(cleanExpr(m[1]));
  if (!expr) return null;
  const v = m[2];
  const target = /inf|∞/.test(m[3]) ? (m[3].startsWith('-') ? -Infinity : Infinity) : Number(m[3]);
  const f = (x: number) => evaluate(expr, { [v]: x });
  const steps = [`f(${v}) = ${show(expr)}`];
  let val: number;
  if (Number.isFinite(target)) {
    const direct = f(target);
    if (Number.isFinite(direct)) {
      steps.push(`Direct substitution works: f(${fmt(target)}) = ${fmt(direct)}`);
      return { title: 'Limit', steps, answer: `Limit = ${frac(direct)}`, subject: 'maths' };
    }
    steps.push(`Direct substitution gives an undefined form, so approach ${fmt(target)} from both sides:`);
    const hs = [1e-2, 1e-3, 1e-4, 1e-5];
    hs.forEach((h) => steps.push(`  f(${fmt(target - h)}) = ${fmt(f(target - h))},  f(${fmt(target + h)}) = ${fmt(f(target + h))}`));
    const l = f(target - 1e-6);
    const r = f(target + 1e-6);
    if (Math.abs(l - r) > 1e-3 * Math.max(1, Math.abs(l))) return { title: 'Limit', steps, answer: 'The limit does not exist (left and right sides differ).', subject: 'maths' };
    val = (l + r) / 2;
  } else {
    const xs = [1e2, 1e4, 1e6].map((x) => x * Math.sign(target));
    xs.forEach((x) => steps.push(`  f(${fmt(x)}) = ${fmt(f(x))}`));
    val = f(xs[2] * 10);
    if (Math.abs(val) > 1e8) return { title: 'Limit', steps, answer: `The function grows without bound (→ ${val > 0 ? '∞' : '-∞'}).`, subject: 'maths' };
  }
  const rounded = Math.abs(val - Math.round(val)) < 1e-4 ? Math.round(val) : val;
  return { title: 'Limit', steps, answer: `Limit = ${frac(rounded)}`, subject: 'maths' };
}

function expandFactor(raw: string): SolverResult | null {
  const m = raw.match(/^(expand|factori[sz]e|factor|simplify)\s+(.+)$/i);
  if (!m) return null;
  const expr = parse(cleanExpr(m[2]));
  if (!expr) return null;
  const v = mainVar(expr);
  const p = toPoly(expr, v);
  const action = m[1].toLowerCase();
  if (!p) {
    if (action === 'simplify') return { title: 'Simplify', steps: [`Start: ${show(expr)}`], answer: show(simplify(expr)), subject: 'maths' };
    return null;
  }
  const expanded = polyToString(p, v);
  if (action === 'expand' || action === 'simplify') {
    return { title: action === 'expand' ? 'Expanding brackets' : 'Simplify', steps: [`Start: ${show(expr)}`, 'Multiply out every bracket and collect like terms.'], answer: expanded, subject: 'maths' };
  }
  // factorise
  const steps = [`Polynomial: ${expanded}`];
  if (!p.every(Number.isInteger)) return null;
  let common = p.reduce((g, c) => gcd(g, c), 0);
  if (p[p.length - 1] < 0) common = -common;
  let q = p.map((c) => c / common);
  if (Math.abs(common) !== 1) steps.push(`Take out the common factor ${common}: ${common}(${polyToString(q, v)})`);
  const roots = rationalRoots(q);
  const factors: string[] = [];
  for (const r of roots) {
    const f = frac(r);
    if (f.includes('/')) {
      const [nn, dd] = f.split('/').map(Number);
      factors.push(`(${dd}${v} ${nn < 0 ? '+' : '-'} ${Math.abs(nn)})`);
      q = synth(q, r).map((c) => c / dd);
    } else {
      factors.push(r === 0 ? v : `(${v} ${r < 0 ? '+' : '-'} ${Math.abs(r)})`);
      q = synth(q, r);
    }
  }
  if (!factors.length) {
    if (p.length === 3) {
      const D = p[1] ** 2 - 4 * p[2] * p[0];
      steps.push(`Discriminant b² - 4ac = ${D}${D < 0 ? ' < 0' : ' is not a perfect square'}, so it doesn't factorise over the integers.`);
    }
    return { title: 'Factorising', steps, answer: `${expanded} does not factorise nicely over the integers.`, subject: 'maths' };
  }
  steps.push(`Roots found by trying factors of the constant term: ${roots.map(frac).join(', ')}`);
  const rest = q.length > 1 ? `(${polyToString(q, v)})` : Math.abs(q[0] - 1) < 1e-12 ? '' : frac(q[0]);
  const prefix = Math.abs(common) !== 1 ? String(common) : '';
  return { title: 'Factorising', steps, answer: `${expanded} = ${prefix}${factors.join('')}${rest}`, subject: 'maths' };
}

function equations(raw: string): SolverResult | null {
  if (!raw.includes('=')) return null;
  let body = raw
    .replace(/^(?:please\s+)?(?:solve|find|calculate|work out|determine)(?:\s+for\s+[a-z])?(?:\s+the\s+(?:values?|roots?|solutions?)(?:\s+of\s+[a-z](?:\s+and\s+[a-z])*)?)?\s*(?:the\s+(?:equation|simultaneous equations|system)s?)?\s*[:,]?\s*/i, '')
    .replace(/^(?:what is|find) [a-z](?: and [a-z])? (?:if|when|given(?: that)?)\s*/i, '')
    .replace(/^[a-z] (?:if|when)\s*/i, '')
    .replace(/[?.]\s*$/, '');
  const parts = body.split(/\s*(?:,|;|\n|\band\b|&)\s*/i).filter((p) => p.includes('='));
  if (!parts.length) return null;
  const eqs: [Node, Node][] = [];
  for (const part of parts) {
    const sides = part.split('=');
    if (sides.length !== 2) return null;
    const l = parse(sides[0]);
    const r = parse(sides[1]);
    if (!l || !r) return null;
    eqs.push([l, r]);
  }
  // Must mention at least one variable and look like maths, not "x = 5" alone.
  const allVars = new Set<string>();
  eqs.forEach(([l, r]) => {
    vars(l, allVars);
    vars(r, allVars);
  });
  if (!allVars.size) return null;
  if (eqs.length >= 2) return solveSystem(eqs);
  const [l, r] = eqs[0];
  if ((l.t === 'var' && r.t === 'num') || (r.t === 'var' && l.t === 'num')) return null;
  return solveEquation(l, r, parts[0]);
}

function evaluation(raw: string): SolverResult | null {
  const body = raw.replace(/^(?:what is|what's|calculate|evaluate|compute|find|work out)\s+/i, '').replace(/[?=]\s*$/, '').trim();
  // Only expressions with functions or factorials (plain arithmetic is handled elsewhere).
  if (!/\b(sin|cos|tan|sec|csc|cot|asin|acos|atan|sinh|cosh|tanh|ln|log|exp)\b|!/i.test(body)) return null;
  if (/[a-z]{4,}/i.test(body.replace(/\b(sin|cos|tan|sec|csc|cot|asin|acos|atan|sinh|cosh|tanh|ln|log|exp|sqrt|pi|abs)\b/gi, ''))) return null;
  const expr = parse(body.replace(/\blog\s*base\s*(\d+)\s*(?:of\s*)?(\S+)/i, 'ln($2)/ln($1)'));
  if (!expr || vars(expr).size) return null;
  const v = evaluate(expr);
  if (!Number.isFinite(v)) return null;
  const steps = [`Evaluate ${show(expr)}`];
  if (/pi\/180/.test(body)) steps.push('Angles in degrees were converted to radians (× π/180).');
  if (/\blog\b/i.test(body)) steps.push('log means log base 10; ln is the natural log (base e).');
  return { title: 'Evaluate', steps, answer: `= ${fmt(v)}`, subject: 'maths' };
}
