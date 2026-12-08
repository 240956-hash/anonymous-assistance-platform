import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CODE_MAX_LENGTH, CODE_MIN_LENGTH, isCodeFormat, saveCode } from '../lib/code';

type Props = {
  onDone: () => void;
};

type Message = 'mismatch' | 'failed';

const MESSAGES: Record<Message, string> = {
  mismatch: 'Коды не совпадают. Придумайте код заново.',
  failed: 'Не удалось сохранить код. Попробуйте ещё раз.',
};

const PAD = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['delete', '0', 'next'],
];

// First run: the user chooses the calculator code and types it twice. Its own
// keypad keeps the code away from the system keyboard. The digits stay only
// in this screen's state until the hash is saved.
export function CodeSetup({ onDone }: Props) {
  const [first, setFirst] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [saving, setSaving] = useState(false);

  const confirming = first !== null;
  const canContinue = !saving && isCodeFormat(input);

  function startOver(reason: Message) {
    setFirst(null);
    setInput('');
    setMessage(reason);
  }

  async function next() {
    if (!canContinue) {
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
    setSaving(true);
    try {
      await saveCode(input);
      onDone();
    } catch {
      setSaving(false);
      startOver('failed');
    }
  }

  function onKey(key: string) {
    if (key === 'next') {
      next();
    } else if (key === 'delete') {
      setInput(input.slice(0, -1));
    } else if (!saving && input.length < CODE_MAX_LENGTH) {
      setInput(input + key);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <Text style={styles.title}>{confirming ? 'Повторите код' : 'Придумайте код'}</Text>
        {confirming ? (
          <Text style={styles.text}>Наберите тот же код ещё раз.</Text>
        ) : (
          <>
            <Text style={styles.text}>
              {`От ${CODE_MIN_LENGTH} до ${CODE_MAX_LENGTH} цифр. Чтобы войти, наберите код на калькуляторе и нажмите «=».`}
            </Text>
            <Text style={styles.text}>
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
            <View key={i} style={[styles.dot, i < input.length && styles.dotFilled]} />
          ))}
        </View>
        {message && <Text style={styles.error}>{MESSAGES[message]}</Text>}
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
                    pressed && styles.pressed,
                    disabled && styles.disabled,
                  ]}
                >
                  <Text style={[styles.keyText, key === 'next' && styles.nextText]}>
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
    backgroundColor: '#fff',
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
    color: '#111827',
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    color: '#4b5563',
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
    borderColor: '#9ca3af',
  },
  dotFilled: {
    backgroundColor: '#1f2937',
    borderColor: '#1f2937',
  },
  error: {
    fontSize: 15,
    color: '#b91c1c',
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
    backgroundColor: '#f3f4f6',
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.4,
  },
  keyText: {
    fontSize: 26,
    color: '#111827',
  },
  nextText: {
    fontSize: 18,
  },
});
