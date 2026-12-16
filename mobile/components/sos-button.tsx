import { Pressable, StyleSheet, Text } from 'react-native';

import { SOS_COLORS } from '../lib/theme';

// The SOS button of the home and welcome screens (AAP-69).
export function SosButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="SOS, срочная помощь"
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Text style={styles.title}>SOS</Text>
      <Text style={styles.text}>Срочная помощь</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    padding: 20,
    borderRadius: 20,
    backgroundColor: SOS_COLORS.red.background,
  },
  pressed: {
    opacity: 0.7,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: SOS_COLORS.red.text,
  },
  text: {
    fontSize: 16,
    color: SOS_COLORS.red.text,
  },
});
