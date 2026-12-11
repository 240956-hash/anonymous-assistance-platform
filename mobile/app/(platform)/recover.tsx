import { router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
} from 'react-native';

import { Button } from '../../components/button';
import { ConnectionError } from '../../components/connection-error';
import { accountReady } from '../../lib/account-status';
import { recoverAccount } from '../../lib/auth';
import { isValidPhrase } from '../../lib/phrase';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

type Message = 'format' | 'invalid' | 'locked' | 'failed';

const MESSAGES: Record<Exclude<Message, 'failed'>, string> = {
  format: 'Фраза — это 6 английских слов через пробел. Проверьте, нет ли опечатки.',
  // The same for an unknown ID and a wrong phrase.
  invalid: 'Неверный ID или фраза',
  locked: 'Слишком много попыток, попробуйте через 15 минут',
};

// The keyboard gets no suggestions and does not learn the ID or the phrase,
// and autofill does not save them (threat model P9). Some keyboards ignore
// this.
const PRIVATE_INPUT: TextInputProps = {
  autoCorrect: false,
  spellCheck: false,
  autoComplete: 'off',
  importantForAutofill: 'no',
  keyboardType: 'visible-password',
};

// Sign in on a new phone with the ID and the phrase (AAP-68). Reachable from
// the welcome screen, before the session has an account.
export default function RecoverScreen() {
  const [publicId, setPublicId] = useState('');
  const [phrase, setPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const phraseInput = useRef<TextInputInstance>(null);

  const canSubmit = !busy && publicId.trim() !== '' && phrase.trim() !== '';

  async function submit() {
    if (!canSubmit) {
      return;
    }
    if (!isValidPhrase(phrase)) {
      setMessage('format');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await recoverAccount(publicId.trim(), phrase);
      if (result === 'ok') {
        setPhrase('');
        // Back to the welcome screen, which then gives way to the home
        // screen, so nothing of the first run stays under it.
        router.dismissAll();
        accountReady();
        return;
      }
      setMessage(result);
    } catch {
      setMessage('failed');
    }
    setBusy(false);
  }

  function edit(setValue: (value: string) => void) {
    return (value: string) => {
      setValue(value);
      setMessage(null);
    };
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.text}>Введите ID и фразу из 6 слов, которые вы записали.</Text>

        <View style={styles.field}>
          <Text style={styles.label}>ID</Text>
          <TextInput
            {...PRIVATE_INPUT}
            accessibilityLabel="ID"
            value={publicId}
            onChangeText={edit(setPublicId)}
            editable={!busy}
            autoCapitalize="characters"
            placeholder="XXXX-XXXX-XXXX"
            placeholderTextColor={colors.muted}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => phraseInput.current?.focus()}
            style={[styles.input, styles.idInput]}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Фраза</Text>
          <TextInput
            {...PRIVATE_INPUT}
            ref={phraseInput}
            accessibilityLabel="Фраза"
            value={phrase}
            onChangeText={edit(setPhrase)}
            editable={!busy}
            autoCapitalize="none"
            placeholder="6 слов латиницей через пробел"
            placeholderTextColor={colors.muted}
            returnKeyType="go"
            onSubmitEditing={submit}
            style={styles.input}
          />
        </View>

        {message && message !== 'failed' && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {MESSAGES[message]}
          </Text>
        )}

        {message === 'failed' ? (
          <ConnectionError onRetry={submit} />
        ) : (
          <Button title="Войти" onPress={submit} disabled={!canSubmit} busy={busy} />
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
    gap: 20,
    padding: 24,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.muted,
  },
  field: {
    gap: 8,
  },
  label: {
    fontSize: 14,
    color: colors.muted,
  },
  input: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.muted,
    fontSize: 18,
    color: colors.text,
    backgroundColor: '#FFFFFF',
  },
  idInput: {
    fontFamily: 'monospace',
  },
  error: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.error,
  },
});
