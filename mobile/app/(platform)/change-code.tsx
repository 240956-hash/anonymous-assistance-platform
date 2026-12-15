import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/button';
import { CodeSetup } from '../../components/code-setup';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

// Inside the platform group, so only reachable after unlocking.
export default function ChangeCodeScreen() {
  const [changed, setChanged] = useState(false);

  if (!changed) {
    return <CodeSetup change scheme="light" onDone={() => setChanged(true)} />;
  }

  // Said on this screen, not in a system dialog (AAP-67): a dialog is a
  // window of its own, so screenshots show it and it covers the quick exit
  // button.
  return (
    <View style={styles.screen}>
      <View style={styles.message} accessibilityLiveRegion="polite">
        <Text style={styles.title} accessibilityRole="header">
          Код изменён
        </Text>
        <Text style={styles.text}>Теперь входите с новым кодом.</Text>
      </View>
      <Button title="OK" onPress={() => router.back()} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    gap: 32,
    padding: 24,
    backgroundColor: colors.background,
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
});
