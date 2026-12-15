import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { NewAccount } from '../lib/auth';
import { PALETTES } from '../lib/theme';
import { Button } from './button';

const colors = PALETTES.light;

type Props = {
  account: NewAccount;
  onDone: () => void;
};

// The ID and the phrase of a new account (AAP-68), shown until the user
// confirms writing them down (AAP-67). The phrase comes only through props:
// this screen does not store, copy or log it. The text cannot be selected,
// so it cannot be copied either.
export function NewAccountView({ account, onDone }: Props) {
  const [saved, setSaved] = useState(false);
  const words = account.phrase.split(' ');

  // Only the confirmation leaves this screen, so «Назад» does nothing.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, []);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title} accessibilityRole="header">
          Ваш ID и фраза
        </Text>
        <Text style={styles.text}>
          С ними можно войти с другого телефона. После «Продолжить» фразу больше нельзя будет
          посмотреть.
        </Text>

        <View style={styles.card}>
          <Text style={styles.label}>ID</Text>
          <Text style={styles.id}>{account.publicId}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Фраза</Text>
          {words.map((word, i) => (
            <View key={i} style={styles.wordRow}>
              <Text style={styles.number}>{i + 1}.</Text>
              <Text style={styles.word}>{word}</Text>
            </View>
          ))}
        </View>

        <View style={styles.warning}>
          <Text style={styles.warningText}>
            Фразу нельзя восстановить. Запишите её и ID на бумаге. Не фотографируйте их и не
            делайте снимок экрана.
          </Text>
        </View>

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: saved }}
          onPress={() => setSaved(!saved)}
          style={styles.check}
        >
          <View style={[styles.box, saved && styles.boxChecked]}>
            {saved && <Text style={styles.tick}>✓</Text>}
          </View>
          <Text style={styles.checkText}>Я записал(а) ID и фразу</Text>
        </Pressable>

        <Button title="Продолжить" disabled={!saved} onPress={onDone} />
      </ScrollView>
    </SafeAreaView>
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
  title: {
    fontSize: 26,
    fontWeight: '600',
    color: colors.text,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.muted,
  },
  card: {
    gap: 8,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  label: {
    fontSize: 14,
    color: colors.muted,
  },
  id: {
    fontSize: 28,
    fontWeight: '600',
    fontFamily: 'monospace',
    color: colors.text,
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 12,
  },
  number: {
    minWidth: 28,
    fontSize: 18,
    textAlign: 'right',
    color: colors.muted,
  },
  word: {
    flexShrink: 1,
    fontSize: 26,
    fontWeight: '600',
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
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  box: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.muted,
  },
  boxChecked: {
    borderColor: colors.equals,
    backgroundColor: colors.equals,
  },
  tick: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.equalsText,
  },
  checkText: {
    flexShrink: 1,
    fontSize: 17,
    color: colors.text,
  },
});
