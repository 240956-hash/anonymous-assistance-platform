import { useEffect, useRef } from 'react';
import {
  type StyleProp,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  type TextStyle,
} from 'react-native';

import { insertNewLine } from '../lib/new-line';
import { MAX_TEXT_LENGTH } from '../lib/requests';
import { PALETTES } from '../lib/theme';

const colors = PALETTES.light;

type Props = {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  editable?: boolean;
  maxLength?: number;
  style?: StyleProp<TextStyle>;
};

// A field for the text of a request, a message or an SMS. The keyboard gets no
// suggestions and does not learn the text, and autofill does not save it
// (threat model P9). Some keyboards ignore this.
export function TextArea({
  label,
  placeholder,
  value,
  onChangeText,
  editable,
  maxLength = MAX_TEXT_LENGTH,
  style,
}: Props) {
  const input = useRef<TextInputInstance>(null);
  const selection = useRef<{ start: number; end: number } | null>(null);
  // Where the cursor goes once the added line break is in the field: Android
  // leaves it before the break.
  const cursor = useRef<number | null>(null);

  useEffect(() => {
    if (cursor.current !== null) {
      input.current?.setSelection(cursor.current, cursor.current);
      cursor.current = null;
    }
  }, [value]);

  function addNewLine(text: string) {
    const next = insertNewLine(text, selection.current, maxLength);
    if (next !== text) {
      cursor.current = (selection.current?.start ?? text.length) + 1;
      onChangeText(next);
    }
  }

  return (
    <TextInput
      ref={input}
      autoCorrect={false}
      spellCheck={false}
      autoComplete="off"
      importantForAutofill="no"
      // Gboard suggests and learns words in any other field, whatever
      // autoCorrect says. But here its Enter key is «Done» and only closes the
      // keyboard, so the line break is added below.
      keyboardType="visible-password"
      submitBehavior="submit"
      onSubmitEditing={({ nativeEvent }) => addNewLine(nativeEvent.text)}
      onSelectionChange={({ nativeEvent }) => {
        selection.current = nativeEvent.selection;
      }}
      multiline
      maxLength={maxLength}
      textAlignVertical="top"
      accessibilityLabel={label}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      value={value}
      onChangeText={onChangeText}
      editable={editable}
      style={[styles.input, style]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.muted,
    fontSize: 17,
    color: colors.text,
    backgroundColor: '#FFFFFF',
  },
});
