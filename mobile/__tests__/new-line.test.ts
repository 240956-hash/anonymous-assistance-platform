import { expect, test } from '@jest/globals';

import { insertNewLine } from '../lib/new-line';

test.each([
  ['at the end', 'abc', { start: 3, end: 3 }, 'abc\n'],
  ['in the middle', 'abc', { start: 1, end: 1 }, 'a\nbc'],
  ['instead of the selected text', 'abcd', { start: 1, end: 3 }, 'a\nd'],
  ['in an empty field', '', { start: 0, end: 0 }, '\n'],
  ['at the end, if the cursor is not known yet', 'abc', null, 'abc\n'],
])('%s', (_name, text, selection, expected) => {
  expect(insertNewLine(text, selection, 10)).toBe(expected);
});

test('not over the limit', () => {
  expect(insertNewLine('abc', { start: 3, end: 3 }, 3)).toBe('abc');
  expect(insertNewLine('abc', { start: 1, end: 2 }, 3)).toBe('a\nc');
});
