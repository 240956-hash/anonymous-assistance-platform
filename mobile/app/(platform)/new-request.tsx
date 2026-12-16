import { router } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/button';
import { ConnectionError } from '../../components/connection-error';
import { TextArea } from '../../components/text-area';
import { CATEGORY_LABELS } from '../../lib/labels';
import { MAX_TEXT_LENGTH, RejectedError, type RequestCategory } from '../../lib/requests';
import { newSubmission } from '../../lib/submission';
import { PALETTES } from '../../lib/theme';
import { useShown } from '../../lib/use-shown';

const colors = PALETTES.light;

const CATEGORIES: RequestCategory[] = ['legal', 'psych'];

// A new request to a specialist (AAP-72). The text stays in this screen's
// state until the server has it.
export default function NewRequestScreen() {
  const headerHeight = useHeaderHeight();
  const isShown = useShown();
  // One per screen: a second tap or a retry never makes a second request.
  const [submission] = useState(newSubmission);
  const [category, setCategory] = useState<RequestCategory | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'rejected' | 'unanswered' | null>(null);

  // After an attempt without an answer the request may be saved already, so
  // it can only be repeated as it is.
  const fixed = busy || error === 'unanswered';

  async function submit() {
    if (category === null || text.trim() === '') {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await submission.submit(category, text.trim());
      if (isShown()) {
        // Back from the chat leads home, not to this form.
        router.replace({ pathname: '/request/[id]', params: { id } });
      }
    } catch (reason) {
      const rejected = reason instanceof RejectedError && !submission.unanswered();
      setError(rejected ? 'rejected' : 'unanswered');
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Какая помощь нужна?</Text>
        <View style={styles.categories} accessibilityRole="radiogroup">
          {CATEGORIES.map((value) => {
            const selected = value === category;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: fixed }}
                disabled={fixed}
                onPress={() => setCategory(value)}
                style={[styles.category, selected && styles.categorySelected]}
              >
                <View style={[styles.radio, selected && styles.radioSelected]}>
                  {selected && <View style={styles.dot} />}
                </View>
                <Text style={styles.categoryText}>{CATEGORY_LABELS[value]}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.warning}>
          <Text style={styles.warningText}>
            Не пишите имена, адреса и телефоны — ни свои, ни чужие.
          </Text>
        </View>

        <View style={styles.field}>
          {/* Above the field, so the keyboard does not cover the counter. */}
          <View style={styles.fieldTop}>
            <Text style={styles.label}>Текст обращения</Text>
            <Text
              style={styles.counter}
              accessibilityLabel={`Символов: ${text.length} из ${MAX_TEXT_LENGTH}`}
            >
              {text.length} / {MAX_TEXT_LENGTH}
            </Text>
          </View>
          <TextArea
            label="Текст обращения"
            placeholder="Опишите, что случилось и какая помощь нужна"
            value={text}
            onChangeText={setText}
            editable={!fixed}
            style={[styles.input, fixed && styles.inputFixed]}
          />
        </View>

        {error === 'rejected' && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            Сервер не принял обращение. Попробуйте ещё раз.
          </Text>
        )}
        {error === 'unanswered' ? (
          <>
            <ConnectionError onRetry={submit} />
            <Text style={styles.hint}>
              Повтор безопасен: второе такое же обращение не появится.
            </Text>
          </>
        ) : (
          <Button
            title="Отправить"
            onPress={submit}
            disabled={category === null || text.trim() === ''}
            busy={busy}
          />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
    padding: 24,
  },
  label: {
    fontSize: 16,
    color: colors.muted,
  },
  categories: {
    gap: 12,
  },
  category: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.muted,
  },
  categorySelected: {
    borderColor: colors.equals,
    backgroundColor: colors.operator,
  },
  radio: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.muted,
  },
  radioSelected: {
    borderColor: colors.equals,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.equals,
  },
  categoryText: {
    flexShrink: 1,
    fontSize: 17,
    color: colors.text,
  },
  warning: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.clear,
  },
  warningText: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.clearText,
  },
  field: {
    gap: 8,
  },
  fieldTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  input: {
    minHeight: 160,
    maxHeight: 220,
  },
  inputFixed: {
    color: colors.muted,
    backgroundColor: colors.surface,
  },
  counter: {
    fontSize: 14,
    color: colors.muted,
  },
  error: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.error,
  },
  hint: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    color: colors.muted,
  },
});
