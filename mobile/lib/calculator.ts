// Calculator logic, kept apart from the screen. The expression is a list of
// tokens: numbers at even positions and operators at odd ones. A number keeps
// the digits exactly as they were pressed, leading zeros included.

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
  | '='
  | 'C';

export type Calc = {
  tokens: string[];
  // tokens[0] holds the result of '=': the next digit starts a new expression.
  result: boolean;
  error: boolean;
};

export const EMPTY: Calc = { tokens: [], result: false, error: false };

export const OPERATOR_SYMBOLS: Record<Operator, string> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

// Keys that would make the display longer than this are ignored.
const MAX_LENGTH = 40;

export function isOperator(key: string): key is Operator {
  return key === '+' || key === '-' || key === '*' || key === '/';
}

export function press(calc: Calc, key: Key): Calc {
  const next = apply(calc, key);
  return show(next).length > MAX_LENGTH ? calc : next;
}

function apply(calc: Calc, key: Key): Calc {
  if (key === 'C') {
    return EMPTY;
  }
  if (key === '=') {
    return equals(calc);
  }
  if (calc.error || calc.result) {
    // A digit or the point starts over; an operator continues from the result.
    if (!isOperator(key)) {
      return apply(EMPTY, key);
    }
    return calc.error ? calc : { tokens: [...calc.tokens, key], result: false, error: false };
  }

  const tokens = [...calc.tokens];
  const last = tokens.length - 1;
  const typingNumber = tokens.length % 2 === 1;

  if (isOperator(key)) {
    if (tokens.length === 0) {
      // A minus first makes the first number negative.
      return key === '-' ? { ...calc, tokens: ['-'] } : calc;
    }
    if (last === 0 && tokens[0] === '-') {
      return calc;
    }
    if (typingNumber) {
      tokens.push(key);
    } else {
      tokens[last] = key;
    }
    return { ...calc, tokens };
  }

  if (!typingNumber) {
    tokens.push(key === '.' ? '0.' : key);
  } else if (key === '.') {
    if (tokens[last].includes('.')) {
      return calc;
    }
    tokens[last] = tokens[last] === '-' ? '-0.' : `${tokens[last]}.`;
  } else {
    tokens[last] += key;
  }
  return { ...calc, tokens };
}

function equals(calc: Calc): Calc {
  if (calc.error || calc.result) {
    return calc;
  }
  // A trailing operator is ignored: "5+" gives 5.
  const tokens = calc.tokens.length % 2 === 0 ? calc.tokens.slice(0, -1) : calc.tokens;
  if (tokens.length === 0 || tokens[0] === '-') {
    return calc;
  }
  const value = evaluate(tokens);
  if (!Number.isFinite(value)) {
    return { tokens: [], result: false, error: true };
  }
  return { tokens: [formatNumber(value)], result: true, error: false };
}

// Multiplication and division first, then addition and subtraction, each from
// left to right. Division by zero gives NaN, shown as "Error".
export function evaluate(tokens: readonly string[]): number {
  const terms = [Number(tokens[0])];
  for (let i = 1; i < tokens.length; i += 2) {
    const value = Number(tokens[i + 1]);
    const last = terms.length - 1;
    switch (tokens[i]) {
      case '*':
        terms[last] *= value;
        break;
      case '/':
        if (value === 0) {
          return NaN;
        }
        terms[last] /= value;
        break;
      case '-':
        terms.push(-value);
        break;
      default:
        terms.push(value);
    }
  }
  return terms.reduce((sum, term) => sum + term, 0);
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

export function show(calc: Calc): string {
  if (calc.error) {
    return 'Error';
  }
  if (calc.tokens.length === 0) {
    return '0';
  }
  return calc.tokens
    .map((token, i) => (i % 2 === 1 ? OPERATOR_SYMBOLS[token as Operator] : token.replace(/^-/, '−')))
    .join('');
}

// The number typed since the start, 'C' or the last result, if the expression
// has nothing else. The screen checks it against the code on '='.
export function typedNumber(calc: Calc): string | null {
  return !calc.result && !calc.error && calc.tokens.length === 1 ? calc.tokens[0] : null;
}
