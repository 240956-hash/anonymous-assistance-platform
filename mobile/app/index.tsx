import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CodeSetup } from '../components/code-setup';
import {
  EMPTY,
  isOperator,
  type Key,
  OPERATOR_SYMBOLS,
  press,
  show,
  typedNumber,
} from '../lib/calculator';
import { checkCode, hasCode, isCodeFormat, setDemoCode } from '../lib/code';
import { unlock } from '../lib/lock';

const ROWS: Key[][] = [
  ['C', '/'],
  ['7', '8', '9', '*'],
  ['4', '5', '6', '-'],
  ['1', '2', '3', '+'],
  ['0', '.', '='],
];

// Keys wider than one column.
const SPANS: Partial<Record<Key, number>> = { C: 3, '0': 2 };

const LABELS: Partial<Record<Key, string>> = {
  C: 'Очистить',
  '/': 'Разделить',
  '*': 'Умножить',
  '-': 'Минус',
  '+': 'Плюс',
  '.': 'Точка',
  '=': 'Равно',
};

const PADDING = 16;
const GAP = 12;

type Stage = 'loading' | 'setup' | 'calculator';

export default function CalculatorScreen() {
  const [stage, setStage] = useState<Stage>('loading');
  const [calc, setCalc] = useState(EMPTY);
  const { width } = useWindowDimensions();
  const keySize = (width - 2 * PADDING - 3 * GAP) / 4;
  const text = show(calc);

  useEffect(() => {
    hasCode()
      // A demo build gets its code here, without the setup screen.
      .then((has) => has || setDemoCode())
      .then((has) => setStage(has ? 'calculator' : 'setup'))
      // If the store cannot be read, stay a plain calculator.
      .catch(() => setStage('calculator'));
  }, []);

  function onKey(key: Key) {
    const typed = typedNumber(calc);
    if (key === '=' && typed !== null && isCodeFormat(typed)) {
      openIfCode(typed);
    }
    setCalc(press(calc, key));
  }

  if (stage === 'loading') {
    return <View style={styles.screen} />;
  }
  if (stage === 'setup') {
    return <CodeSetup onDone={() => setStage('calculator')} />;
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.display}>
        <Text
          style={[styles.displayText, { fontSize: displayFontSize(text) }]}
          numberOfLines={3}
          adjustsFontSizeToFit
        >
          {text}
        </Text>
      </View>
      <View style={styles.keypad}>
        {ROWS.map((row) => (
          <View key={row.join('')} style={styles.row}>
            {row.map((key) => {
              const span = SPANS[key] ?? 1;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={LABELS[key] ?? key}
                  onPress={() => onKey(key)}
                  style={({ pressed }) => [
                    styles.key,
                    keyStyle(key),
                    { width: keySize * span + GAP * (span - 1), height: keySize },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.keyText,
                      key === 'C' && styles.clearText,
                      key === '=' && styles.equalsText,
                    ]}
                  >
                    {isOperator(key) ? OPERATOR_SYMBOLS[key] : key}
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

// Runs alongside the normal '=', which shows the result either way: a wrong
// code, or a store that cannot be read, looks like any other number, with no
// message and no delay.
function openIfCode(input: string) {
  checkCode(input)
    .then((ok) => {
      if (ok) {
        unlock();
        router.replace('/home');
      }
    })
    .catch(() => {});
}

// Smaller digits for longer input, so most expressions fit on one line.
function displayFontSize(text: string): number {
  if (text.length <= 7) {
    return 64;
  }
  if (text.length <= 10) {
    return 52;
  }
  if (text.length <= 14) {
    return 40;
  }
  return 32;
}

function keyStyle(key: Key) {
  if (key === '=') {
    return styles.equals;
  }
  if (key === 'C' || isOperator(key)) {
    return styles.operator;
  }
  return styles.digit;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fff',
  },
  display: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 24,
    paddingBottom: 16,
  },
  displayText: {
    color: '#111827',
    fontWeight: '300',
    textAlign: 'right',
  },
  keypad: {
    gap: GAP,
    paddingHorizontal: PADDING,
    paddingBottom: PADDING,
  },
  row: {
    flexDirection: 'row',
    gap: GAP,
  },
  key: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  digit: {
    backgroundColor: '#f3f4f6',
  },
  operator: {
    backgroundColor: '#e5e7eb',
  },
  equals: {
    backgroundColor: '#1f2937',
  },
  pressed: {
    opacity: 0.6,
  },
  keyText: {
    fontSize: 28,
    color: '#111827',
  },
  clearText: {
    color: '#b91c1c',
  },
  equalsText: {
    color: '#fff',
  },
});
