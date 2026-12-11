import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CalculatorMenu } from '../components/calculator-menu';
import { CodeSetup } from '../components/code-setup';
import {
  completed,
  EMPTY,
  isOperator,
  type Key,
  OPERATOR_SYMBOLS,
  press,
  preview,
  show,
  typedNumber,
} from '../lib/calculator';
import { checkCode, hasCode, isCodeFormat, setDemoCode } from '../lib/code';
import { addEntry } from '../lib/history';
import { unlock } from '../lib/lock';
import { type Palette, PALETTES, useScheme } from '../lib/theme';

const ROWS: Key[][] = [
  ['AC', '()', '%', '/'],
  ['7', '8', '9', '*'],
  ['4', '5', '6', '-'],
  ['1', '2', '3', '+'],
  ['0', '.', 'back', '='],
];

const TEXTS: Partial<Record<Key, string>> = {
  '()': '( )',
  back: '⌫',
  ...OPERATOR_SYMBOLS,
};

const LABELS: Partial<Record<Key, string>> = {
  AC: 'Очистить',
  '()': 'Скобки',
  '%': 'Процент',
  back: 'Стереть',
  '/': 'Разделить',
  '*': 'Умножить',
  '-': 'Минус',
  '+': 'Плюс',
  '.': 'Точка',
  '=': 'Равно',
};

const PADDING = 16;
const GAP = 12;
const DISPLAY_PADDING = 24;
const PREVIEW_SIZE = 40;
// Digits in the system font are about 0.56 of the font size wide.
const CHAR_WIDTH = 0.6;

type Stage = 'loading' | 'setup' | 'calculator';

export default function CalculatorScreen() {
  const [stage, setStage] = useState<Stage>('loading');
  const [calc, setCalc] = useState(EMPTY);
  const scheme = useScheme();
  const colors = PALETTES[scheme];
  const { width, height, fontScale } = useWindowDimensions();
  // Round keys as large as fit: four across, five rows in 60% of the height.
  const keySize = Math.min((width - 2 * PADDING - 3 * GAP) / 4, (height * 0.6 - 4 * GAP) / 5);
  const text = show(calc);
  const hint = preview(calc);
  const textWidth = (width - 2 * DISPLAY_PADDING) / fontScale;
  const main = fit(text, textWidth, 64, 32, 3);
  // Never larger than the expression above it.
  const sub = fit(hint, textWidth, Math.min(PREVIEW_SIZE, main.fontSize), 24, 1);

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
    // The preview is empty for a bare number, so the code never gets into the
    // history.
    if (key === '=' && hint !== '') {
      addEntry(completed(calc), hint);
    }
    setCalc(press(calc, key));
  }

  // The root layout's status bar follows the system; this one follows the
  // theme chosen in the menu.
  const statusBar = <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;

  if (stage === 'loading') {
    return <View style={[styles.screen, { backgroundColor: colors.background }]}>{statusBar}</View>;
  }
  if (stage === 'setup') {
    return (
      <>
        {statusBar}
        <CodeSetup onDone={() => setStage('calculator')} />
      </>
    );
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      {statusBar}
      <View style={styles.topBar}>
        <CalculatorMenu colors={colors} />
      </View>
      <View style={styles.display}>
        <Text
          style={[styles.expression, { color: colors.text, fontSize: main.fontSize }]}
          numberOfLines={main.lines}
          adjustsFontSizeToFit
        >
          {text}
        </Text>
        {/* Keeps its height when empty, so the expression does not jump. */}
        <View style={[styles.previewLine, { height: Math.ceil(PREVIEW_SIZE * 1.3 * fontScale) }]}>
          <Text
            style={[styles.preview, { color: colors.muted, fontSize: sub.fontSize }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {hint}
          </Text>
        </View>
      </View>
      <View style={styles.keypad}>
        {ROWS.map((row) => (
          <View key={row.join('')} style={styles.row}>
            {row.map((key) => {
              const tone = keyTone(key, colors);
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={LABELS[key] ?? key}
                  onPress={() => onKey(key)}
                  android_ripple={{ color: colors.ripple }}
                  style={({ pressed }) => [
                    styles.key,
                    {
                      width: keySize,
                      height: keySize,
                      borderRadius: keySize / 2,
                      backgroundColor: tone.background,
                    },
                    pressed && Platform.OS === 'ios' && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.keyText,
                      (key === 'AC' || key === '()') && styles.smallText,
                      { color: tone.text },
                    ]}
                  >
                    {TEXTS[key] ?? key}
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

// Font size and lines for text in the given width: one line as large as max
// allows, smaller down to min, then wrapped onto up to maxLines lines, and only
// then smaller than min. Long input shrinks and is never cut.
function fit(text: string, width: number, max: number, min: number, maxLines: number) {
  // The width of the text at font size 1.
  const unit = Math.max(1, text.length) * CHAR_WIDTH;
  const oneLine = width / unit;
  if (oneLine >= min) {
    return { fontSize: Math.floor(Math.min(max, oneLine)), lines: 1 };
  }
  const lines = Math.min(maxLines, Math.ceil((unit * min) / width));
  return { fontSize: Math.floor(Math.min(min, (lines * width) / unit)), lines };
}

function keyTone(key: Key, colors: Palette) {
  if (key === '=') {
    return { background: colors.equals, text: colors.equalsText };
  }
  if (key === 'AC') {
    return { background: colors.clear, text: colors.clearText };
  }
  if (key === '()' || key === '%' || isOperator(key)) {
    return { background: colors.operator, text: colors.operatorText };
  }
  return { background: colors.digit, text: colors.text };
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  display: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: DISPLAY_PADDING,
    paddingBottom: 8,
  },
  expression: {
    fontWeight: '300',
    textAlign: 'right',
  },
  previewLine: {
    justifyContent: 'center',
  },
  preview: {
    fontWeight: '300',
    textAlign: 'right',
  },
  keypad: {
    alignSelf: 'center',
    gap: GAP,
    paddingBottom: PADDING,
  },
  row: {
    flexDirection: 'row',
    gap: GAP,
  },
  key: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.6,
  },
  keyText: {
    fontSize: 30,
  },
  smallText: {
    fontSize: 24,
  },
});
