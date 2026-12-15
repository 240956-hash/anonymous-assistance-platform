import { Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { lock } from '../lib/lock';
import { PALETTES } from '../lib/theme';

const colors = PALETTES.light;

// Height of the Android header of the platform screens.
const HEADER_HEIGHT = 56;
const HEIGHT = 36;

// Quick exit (AAP-67). One tap locks the platform, and the calculator
// replaces it. The platform layout puts it over every screen, in the corner
// of the header, so it is always in the same place. A plain grey button with
// a common word: easy to find for the user, nothing that draws attention.
export function QuickExit() {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Выход"
      accessibilityHint="Открывает калькулятор"
      onPress={lock}
      hitSlop={6}
      style={({ pressed }) => [
        styles.button,
        { top: insets.top + (HEADER_HEIGHT - HEIGHT) / 2 },
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.text}>Выход</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: 16,
    height: HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: HEIGHT / 2,
    backgroundColor: colors.digit,
  },
  pressed: {
    opacity: 0.6,
  },
  text: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.text,
  },
});
