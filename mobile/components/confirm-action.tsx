import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PALETTES } from '../lib/theme';
import { Button } from './button';

const colors = PALETTES.light;

type Props = {
  title: string;
  text: string;
  confirmTitle: string;
  // What could not be done, for the error: «Не удалось …».
  failedTo: string;
  // For an action that deletes something.
  danger?: boolean;
  // For an action on the phone itself: its error does not mention internet.
  local?: boolean;
  // Does it and leaves this screen, or throws.
  onConfirm: () => Promise<void>;
  onCancel: () => void;
};

// Asks before an action that cannot be undone, on the screen itself and not in a system dialog
// (AAP-67): a dialog is a window of its own, so screenshots show it and it
// covers the quick exit button.
export function ConfirmAction({
  title,
  text,
  confirmTitle,
  failedTo,
  danger = false,
  local = false,
  onConfirm,
  onCancel,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirm() {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.message}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.text}>{text}</Text>
        {failed && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            Не удалось {failedTo}.{' '}
            {local
              ? 'Попробуйте ещё раз.'
              : 'Проверьте подключение к интернету и попробуйте ещё раз.'}
          </Text>
        )}
      </View>
      <View style={styles.actions}>
        <Button title={confirmTitle} danger={danger} busy={busy} onPress={confirm} />
        <Button title="Отмена" secondary disabled={busy} onPress={onCancel} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: 32,
    padding: 24,
  },
  message: {
    gap: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    textAlign: 'center',
    color: colors.text,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
    color: colors.muted,
  },
  error: {
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
    color: colors.error,
  },
  actions: {
    gap: 12,
  },
});
