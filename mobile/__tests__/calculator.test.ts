import { describe, expect, test } from '@jest/globals';

import {
  EMPTY,
  completed,
  formatNumber,
  preview,
  press,
  show,
  typedNumber,
  type Calc,
  type Key,
} from '../lib/calculator';

// Presses the keys one by one, starting from an empty calculator.
function run(keys: Key[], from: Calc = EMPTY): Calc {
  return keys.reduce(press, from);
}

// Splits a string like '200+10%=' into keys; 'B' is backspace, 'C' is AC and
// '(' or ')' is the bracket key.
function keys(input: string): Key[] {
  return [...input].map((ch) => {
    if (ch === 'B') return 'back';
    if (ch === 'C') return 'AC';
    if (ch === '(' || ch === ')') return '()';
    return ch as Key;
  });
}

const enter = (input: string, from?: Calc) => run(keys(input), from);
const result = (input: string) => show(enter(input));

describe('arithmetic', () => {
  test.each([
    ['2+3=', '5'],
    ['2+3*4=', '14'],
    ['10-4-3=', '3'],
    ['8/2/2=', '2'],
    ['7/2=', '3.5'],
    ['(2+3)*4=', '20'],
    ['0.1+0.2=', '0.3'],
    ['1/3=', '0.333333333333333'],
  ])('%s gives %s', (input, expected) => {
    expect(result(input)).toBe(expected);
  });

  test('= closes open brackets and drops a trailing operator', () => {
    expect(result('2*(3+1=')).toBe('8');
    expect(result('5+=')).toBe('5');
    expect(completed(enter('2*(3+1'))).toBe('2×(3+1)');
  });

  test('the bracket key after a number multiplies', () => {
    expect(enter('2(3+1').expr).toBe('2*(3+1');
    expect(result('2(3+1)5=')).toBe('40');
  });

  test('a new operator replaces the previous one', () => {
    expect(enter('5+*').expr).toBe('5*');
    expect(enter('+').expr).toBe('');
  });

  test('a minus after × or ÷ makes the next number negative', () => {
    expect(result('6*-2=')).toBe('−12');
    expect(result('-3+5=')).toBe('2');
  });

  test('the point starts a number with 0 and appears once', () => {
    expect(enter('.5').expr).toBe('0.5');
    expect(enter('1.2.3').expr).toBe('1.23');
  });

  test('display uses × ÷ −', () => {
    expect(show(enter('6-2*3/1'))).toBe('6−2×3÷1');
    expect(show(EMPTY)).toBe('0');
  });
});

describe('percent, as in the Google calculator', () => {
  test.each([
    ['200+10%=', '220'],
    ['200-10%=', '180'],
    ['200*10%=', '20'],
    ['200/10%=', '2000'],
    ['50%=', '0.5'],
    ['100+(5+5)%=', '110'],
    ['(5+5)%=', '0.1'],
  ])('%s gives %s', (input, expected) => {
    expect(result(input)).toBe(expected);
  });

  test('% needs a value before it', () => {
    expect(enter('%').expr).toBe('');
    expect(enter('5+%').expr).toBe('5+');
  });

  test('% continues from a result', () => {
    expect(result('200=%=')).toBe('2');
  });

  test('a digit after % multiplies', () => {
    expect(enter('10%5').expr).toBe('10%*5');
  });
});

describe('division by zero', () => {
  test.each(['5/0=', '0/0=', '5/(2-2)='])('%s shows Error', (input) => {
    const calc = enter(input);
    expect(calc.error).toBe(true);
    expect(show(calc)).toBe('Error');
  });

  test('the preview stays empty', () => {
    expect(preview(enter('5/0'))).toBe('');
  });

  test('a digit after Error starts a new expression', () => {
    expect(enter('5/0=7').expr).toBe('7');
    expect(show(enter('5/0=7+1='))).toBe('8');
  });

  test('backspace or = after Error', () => {
    expect(enter('5/0=B')).toEqual(EMPTY);
    expect(enter('5/0==').error).toBe(true);
  });
});

describe('long numbers', () => {
  test('a key that makes the expression longer than 60 characters is ignored', () => {
    const calc = enter('1'.repeat(70));
    expect(calc.expr).toBe('1'.repeat(60));
    expect(enter('+', calc).expr).toBe('1'.repeat(60));
  });

  test('a large result uses the e notation', () => {
    expect(result('99999999*99999999=')).toBe('9.9999998e+15');
    expect(result('123456789*1000=')).toBe('123456789000');
  });

  test('formatNumber keeps 15 significant digits', () => {
    expect(formatNumber(9007199254740991)).toBe('9007199254740991');
    expect(formatNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatNumber(2 ** 60)).toBe('1.15292150460685e+18');
    expect(formatNumber(1 / 3e7)).toBe('3.33333333333333e-8');
  });

  test('a result in the e notation can be used further', () => {
    const big = enter('99999999*99999999=');
    expect(show(enter('*2=', big))).toBe('1.99999996e+16');
  });

  test('digits cannot be added to a number in the e notation', () => {
    const big = enter('99999999*99999999=*B');
    expect(big.expr).toBe('9.9999998e+15');
    expect(enter('5', big).expr).toBe('9.9999998e+15');
    expect(enter('.', big).expr).toBe('9.9999998e+15');
  });

  test('backspace removes a number in the e notation whole', () => {
    expect(enter('99999999*99999999=*BB').expr).toBe('');
  });
});

describe('editing', () => {
  test('backspace removes one character', () => {
    expect(enter('123B').expr).toBe('12');
    expect(enter('B').expr).toBe('');
  });

  test('AC clears everything', () => {
    expect(enter('12+3C')).toEqual(EMPTY);
  });

  test('a digit after a result starts over; an operator continues', () => {
    expect(enter('2+3=7').expr).toBe('7');
    expect(show(enter('2+3=*2='))).toBe('10');
    expect(enter('2+3=B')).toEqual(EMPTY);
  });

  test('= on a bare number or an empty screen', () => {
    expect(enter('=')).toEqual(EMPTY);
    expect(enter('42=')).toEqual({ expr: '42', result: true, error: false });
  });
});

describe('preview', () => {
  test('shows the value of an unfinished expression', () => {
    expect(preview(enter('2+3'))).toBe('5');
    expect(preview(enter('6*-2'))).toBe('−12');
    expect(preview(enter('200+10%'))).toBe('220');
  });

  test('is empty for a bare number and after =', () => {
    expect(preview(enter('42'))).toBe('');
    expect(preview(enter('2+3='))).toBe('');
  });
});

describe('typedNumber, which the screen checks against the code', () => {
  test('keeps the digits as typed, leading zeros included', () => {
    expect(typedNumber(enter('0734'))).toBe('0734');
  });

  test('is null for an expression or a result', () => {
    expect(typedNumber(enter('07+34'))).toBeNull();
    expect(typedNumber(enter('0734%'))).toBeNull();
    expect(typedNumber(enter('0734='))).toBeNull();
    expect(typedNumber(enter('5/0='))).toBeNull();
  });
});
