// The text with a line break at the cursor, or instead of the selected part.
// Unchanged if it would become longer than the field allows.
export function insertNewLine(
  text: string,
  selection: { start: number; end: number } | null,
  maxLength: number,
): string {
  const { start, end } = selection ?? { start: text.length, end: text.length };
  const next = `${text.slice(0, start)}\n${text.slice(end)}`;
  return next.length > maxLength ? text : next;
}
