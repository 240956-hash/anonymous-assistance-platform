import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { checkCode, CODE_MAX_LENGTH, CODE_MIN_LENGTH, isCodeFormat, saveCode } from '../lib/code';
import { useBlockCapture } from '../lib/lock';
import { PALETTES, type Scheme, useScheme } from '../lib/theme';

type Props = {
  onDone: () => void;
  // Changing the code: the current one is asked for first.
  change?: boolean;
  // Colours of this theme instead of the calculator's.
  scheme?: Scheme;
};

type Message = 'mismatch' | 'failed' | 'wrong' | 'unchecked';

const MESSAGES: Record<Message, string> = {
  mismatch: 'Коды не совпадают. Придумайте код заново.',
  failed: 'Не удалось сохранить код. Попробуйте ещё раз.',
  wrong: 'Неверный код.',
  unchecked: 'Не удалось проверить код. Попробуйте ещё раз.',
};

const PAD = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['delete', '0', 'next'],
];

// The user chooses the calculator code and types it twice: on first run, or
// to change it after unlocking, after typing the current one. Its own keypad
// keeps the code away from the system keyboard. The digits stay only in this
// screen's state until the hash is saved. Screenshots, screen recording and
// the recent apps preview are blocked while it is shown (AAP-67), on first
// run too, outside the platform.
export function CodeSetup({ onDone, change = false, scheme }: Props) {
  useBlockCapture();
  const [verified, setVerified] = useState(!change);
  const [first, setFirst] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const calculatorScheme = useScheme();
  const colors = PALETTES[scheme ?? calculatorScheme];

  const confirming = first !== null;
  const canContinue = !busy && isCodeFormat(input);
  const title = !verified
    ? 'Введите текущий код'
    : confirming
      ? 'Повторите код'
      : change
        ? 'Придумайте новый код'
        : 'Придумайте код';

  function startOver(reason: Message) {
    setFirst(null);
    setInput('');
    setMessage(reason);
  }

  async function next() {
    if (!canContinue) {
      return;
    }
    if (!verified) {
      setInput('');
      setBusy(true);
      try {
        const ok = await checkCode(input);
        setVerified(ok);
        setMessage(ok ? null : 'wrong');
      } catch {
        setMessage('unchecked');
      }
      setBusy(false);
      return;
    }
    if (!confirming) {
      setFirst(input);
      setInput('');
      setMessage(null);
      return;
    }
    if (input !== first) {
      startOver('mismatch');
      return;
    }
    setBusy(true);
    try {
      await saveCode(input);
      onDone();
    } catch {
      setBusy(false);
      startOver('failed');
    }
  }

  function onKey(key: string) {
    if (key === 'next') {
      next();
    } else if (key === 'delete') {
      setInput(input.slice(0, -1));
    } else if (!busy && input.length < CODE_MAX_LENGTH) {
      setInput(input + key);
    }
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.top}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        {!verified ? (
          <Text style={[styles.text, { color: colors.muted }]}>
            Тот, что вы набираете на калькуляторе.
          </Text>
        ) : confirming ? (
          <Text style={[styles.text, { color: colors.muted }]}>Наберите тот же код ещё раз.</Text>
        ) : (
          <>
            <Text style={[styles.text, { color: colors.muted }]}>
              {`От ${CODE_MIN_LENGTH} до ${CODE_MAX_LENGTH} цифр. Чтобы войти, наберите код на калькуляторе и нажмите «=».`}
            </Text>
            <Text style={[styles.text, { color: colors.muted }]}>
              Не используйте дату рождения и простые комбинации вроде 1234 или 1111.
            </Text>
          </>
        )}
        <View
          style={styles.dots}
          accessible
          accessibilityLabel={`Введено цифр: ${input.length}`}
        >
          {Array.from({ length: Math.max(CODE_MIN_LENGTH, input.length) }, (_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                { borderColor: colors.muted },
                i < input.length && { backgroundColor: colors.text, borderColor: colors.text },
              ]}
            />
          ))}
        </View>
        {message && <Text style={[styles.error, { color: colors.error }]}>{MESSAGES[message]}</Text>}
      </View>
      <View style={styles.keypad}>
        {PAD.map((row) => (
          <View key={row.join('')} style={styles.row}>
            {row.map((key) => {
              const disabled = key === 'next' && !canContinue;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={key === 'delete' ? 'Стереть' : undefined}
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={() => onKey(key)}
                  style={({ pressed }) => [
                    styles.key,
                    { backgroundColor: colors.digit },
                    pressed && styles.pressed,
                    disabled && styles.disabled,
                  ]}
                >
                  <Text style={[styles.keyText, { color: colors.text }, key === 'next' && styles.nextText]}>
                    {key === 'delete' ? '⌫' : key === 'next' ? (confirming ? 'Готово' : 'Далее') : key}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  top: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 32,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 8,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
  },
  error: {
    fontSize: 15,
    textAlign: 'center',
  },
  keypad: {
    gap: 12,
    padding: 16,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  key: {
    flex: 1,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.4,
  },
  keyText: {
    fontSize: 26,
  },
  nextText: {
    fontSize: 18,
  },
});
