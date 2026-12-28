// Safe math evaluator (no eval): + - * / % ^ ( ), unary minus, constants, common functions.
const FN: Record<string, (...a: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, min: Math.min, max: Math.max, pow: Math.pow, sign: Math.sign, fact: n => { if (n < 0 || n > 170 || !Number.isInteger(n)) throw new Error('fact needs integer 0..170'); let r = 1; for (let i = 2; i <= n; i++) r *= i; return r }
}
const CONST: Record<string, number> = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 }
export function calculate(expr: string): number {
  if (/[\d.]\s+[\d.]/.test(expr)) throw new Error('Missing operator between numbers')
  const src = expr.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi')
  let i = 0
  const peek = () => src[i]
  function number(): number { const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i)); if (!m) throw new Error(`Unexpected "${src[i] ?? 'end'}" at ${i}`); i += m[0].length; return parseFloat(m[0]) }
  function primary(): number {
    const c = peek()
    if (c === '(') { i++; const v = add(); if (peek() !== ')') throw new Error('Missing )'); i++; return v }
    if (c === '-') { i++; return -power() }
    if (c === '+') { i++; return power() }
    if (/[a-z]/i.test(c || '')) {
      const m = /^[a-z_][a-z0-9_]*/i.exec(src.slice(i))![0].toLowerCase(); i += m.length
      if (peek() === '(') { i++; const args: number[] = []; if (peek() !== ')') { do { if (peek() === ',') i++; args.push(add()) } while (peek() === ',') } if (peek() !== ')') throw new Error('Missing )'); i++; const f = FN[m]; if (!f) throw new Error('Unknown function ' + m); return f(...args) }
      if (m in CONST) return CONST[m]; throw new Error('Unknown name ' + m)
    }
    return number()
  }
  function postfix(): number { let v = primary(); while (peek() === '!') { i++; v = FN.fact(v) } while (peek() === '%' && !/[0-9(a-z.]/i.test(src[i + 1] || '')) { i++; v /= 100 } return v }
  function power(): number { const b = postfix(); if (peek() === '^' || (peek() === '*' && src[i + 1] === '*')) { i += peek() === '^' ? 1 : 2; return Math.pow(b, powerRhs()) } return b }
  function powerRhs(): number { if (peek() === '-') { i++; return -powerRhs() } return power() }
  function mul(): number { let v = power(); for (;;) { const c = peek(); if (c === '*' && src[i + 1] !== '*') { i++; v *= power() } else if (c === '/') { i++; v /= power() } else if (c === '%') { i++; v %= power() } else return v } }
  function add(): number { let v = mul(); for (;;) { const c = peek(); if (c === '+') { i++; v += mul() } else if (c === '-') { i++; v -= mul() } else return v } }
  const r = add(); if (i < src.length) throw new Error(`Unexpected "${src[i]}" at ${i}`)
  if (!Number.isFinite(r)) throw new Error('Result is not a finite number'); return r
}
