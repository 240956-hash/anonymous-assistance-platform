// Calculator logic, kept apart from the screen. The expression is kept as
// typed, with * and / for × and ÷. Numbers keep the digits exactly as they
// were pressed, leading zeros included.

export type Operator = '+' | '-' | '*' | '/';

export type Key =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '.'
  | Operator
  | '()'
  | '%'
  | 'back'
  | 'AC'
  | '=';

export type Calc = {
  expr: string;
  // expr holds the result of '=': a digit starts a new expression.
  result: boolean;
  error: boolean;
};

export const EMPTY: Calc = { expr: '', result: false, error: false };

export const OPERATOR_SYMBOLS: Record<Operator, string> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

// Keys that would make the expression longer than this are ignored.
const MAX_LENGTH = 60;

// A number with an exponent can only come from a result. It is kept whole:
// digits cannot be added to it, and backspace removes all of it.
const EXPONENT_AT_END = /\d+(?:\.\d*)?e[+-]?\d+$/;

export function isOperator(key: string): key is Operator {
  return key === '+' || key === '-' || key === '*' || key === '/';
}

export function press(calc: Calc, key: Key): Calc {
  const next = apply(calc, key);
  return next.expr.length > MAX_LENGTH ? calc : next;
}

function apply(calc: Calc, key: Key): Calc {
  if (key === 'AC') {
    return EMPTY;
  }
  if (key === '=') {
    return equals(calc);
  }
  if (key === 'back') {
    return calc.result || calc.error ? EMPTY : { ...calc, expr: backspace(calc.expr) };
  }
  if (calc.result) {
    // An operator or % continues from the result; any other key starts over.
    const start = isOperator(key) || key === '%' ? calc.expr : '';
    return { ...EMPTY, expr: edit(start, key) };
  }
  if (calc.error) {
    return { ...EMPTY, expr: edit('', key) };
  }
  return { ...calc, expr: edit(calc.expr, key) };
}

function edit(s: string, key: Exclude<Key, 'AC' | '=' | 'back'>): string {
  const last = s.slice(-1);
  // s ends with a number, a closing bracket or %.
  const afterValue = /[\d.)%]$/.test(s);

  if (key === '()') {
    if (!afterValue) {
      return `${s}(`;
    }
    return s + (count(s, '(') > count(s, ')') ? ')' : '*(');
  }
  if (key === '%') {
    return afterValue ? `${s}%` : s;
  }
  if (isOperator(key)) {
    // A minus after × or ÷ makes the next number negative.
    if (key === '-' && (last === '*' || last === '/')) {
      return `${s}-`;
    }
    // A new operator replaces the previous one. At the start or after an
    // opening bracket only a minus is allowed.
    const body = s.replace(/[-+*/]+$/, '');
    if (body === '' || body.endsWith('(')) {
      return key === '-' ? `${body}-` : body;
    }
    return body + key;
  }

  // A digit or the point.
  if (EXPONENT_AT_END.test(s)) {
    return s;
  }
  const times = last === ')' || last === '%' ? '*' : '';
  if (key === '.') {
    const number = /[\d.]*$/.exec(s)?.[0] ?? '';
    if (number.includes('.')) {
      return s;
    }
    return s + times + (number === '' ? '0.' : '.');
  }
  return s + times + key;
}

function backspace(s: string): string {
  const exponent = EXPONENT_AT_END.exec(s);
  return exponent ? s.slice(0, -exponent[0].length) : s.slice(0, -1);
}

function count(s: string, char: string): number {
  return s.split(char).length - 1;
}

function equals(calc: Calc): Calc {
  if (calc.result || calc.error) {
    return calc;
  }
  const parsed = parse(calc.expr);
  if (!parsed) {
    return calc;
  }
  if (!Number.isFinite(parsed.value)) {
    return { expr: '', result: false, error: true };
  }
  return { expr: formatNumber(parsed.value), result: true, error: false };
}

type Parsed = {
  value: number;
  // Binary operators and % applied; 0 for a bare number.
  operations: number;
};

// The expression as '=' reads it: a trailing operator or opening bracket is
// dropped and missing closing brackets are added.
function complete(expr: string): string {
  const s = expr.replace(/[-+*/(]+$/, '');
  return s + ')'.repeat(Math.max(0, count(s, '(') - count(s, ')')));
}

// Reads the completed expression. Returns null if nothing is left or it does
// not parse. Division by zero gives NaN, shown as "Error". % is a percent:
// a+b% and a−b% add or take away b percent of a (200+10% = 220); anywhere else
// it divides the value before it by 100 (200×10% = 20, 50% = 0.5).
function parse(expr: string): Parsed | null {
  const s = complete(expr);
  if (s === '') {
    return null;
  }
  const tokens = s.match(/\d+(?:\.\d*)?(?:e[+-]?\d+)?|[-+*/()%]/g) ?? [];
  if (tokens.join('') !== s) {
    return null;
  }

  let pos = 0;
  let operations = 0;
  let divisionByZero = false;

  function sum(): number {
    let value = product().value;
    while (tokens[pos] === '+' || tokens[pos] === '-') {
      const op = tokens[pos++];
      const right = product();
      // b% right after + or − is b percent of everything before it.
      const amount = right.percent ? value * right.value : right.value;
      value = op === '+' ? value + amount : value - amount;
      operations++;
    }
    return value;
  }

  // percent: the term is one factor ending with %, such as 10% or (5+5)%.
  function product(): { value: number; percent: boolean } {
    let value = factor();
    let percent = tokens[pos - 1] === '%';
    while (tokens[pos] === '*' || tokens[pos] === '/') {
      percent = false;
      const op = tokens[pos++];
      const right = factor();
      if (op === '/' && right === 0) {
        divisionByZero = true;
      }
      value = op === '*' ? value * right : value / right;
      operations++;
    }
    return { value, percent };
  }

  function factor(): number {
    if (tokens[pos] === '-') {
      pos++;
      return -factor();
    }
    let value = primary();
    while (tokens[pos] === '%') {
      pos++;
      value /= 100;
      operations++;
    }
    return value;
  }

  function primary(): number {
    const token = tokens[pos++];
    if (token === '(') {
      const value = sum();
      if (tokens[pos++] !== ')') {
        throw new SyntaxError('Unclosed bracket');
      }
      return value;
    }
    if (token !== undefined && /^\d/.test(token)) {
      return Number(token);
    }
    throw new SyntaxError('Number expected');
  }

  try {
    const value = sum();
    if (pos !== tokens.length) {
      return null;
    }
    return { value: divisionByZero ? NaN : value, operations };
  } catch {
    return null;
  }
}

// Up to 15 significant digits, which hides floating point noise such as
// 0.1 + 0.2 = 0.30000000000000004. Larger numbers use the e notation.
export function formatNumber(value: number): string {
  if (Number.isSafeInteger(value)) {
    return String(value);
  }
  const rounded = Number(value.toPrecision(15));
  return Math.abs(rounded) >= 1e15 ? rounded.toExponential() : String(rounded);
}

// The expression with × ÷ − for display; the sign of an exponent stays as is.
export function display(expr: string): string {
  return expr.replace(/e[+-]|[-*/]/g, (match) =>
    match.length > 1 ? match : OPERATOR_SYMBOLS[match as Operator],
  );
}

export function show(calc: Calc): string {
  if (calc.error) {
    return 'Error';
  }
  return calc.expr === '' ? '0' : display(calc.expr);
}

// The expression as '=' reads it, for the history: 2×(3+1 becomes 2×(3+1).
export function completed(calc: Calc): string {
  return display(complete(calc.expr));
}

// The value shown under the expression while typing. Empty for a bare number,
// an unfinished expression, division by zero and after '='.
export function preview(calc: Calc): string {
  if (calc.result || calc.error) {
    return '';
  }
  const parsed = parse(calc.expr);
  if (!parsed || parsed.operations === 0 || !Number.isFinite(parsed.value)) {
    return '';
  }
  return display(formatNumber(parsed.value));
}

// The expression if it is a bare number typed since AC or the last result,
// with no operator, bracket or %. The screen checks it against the code on '='.
export function typedNumber(calc: Calc): string | null {
  return !calc.result && !calc.error && /^[\d.]+$/.test(calc.expr) ? calc.expr : null;
}
