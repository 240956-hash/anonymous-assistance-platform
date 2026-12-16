import { Pressable, StyleSheet, Text } from 'react-native';

import { SOS_COLORS } from '../lib/theme';

type Props = {
  level: keyof typeof SOS_COLORS;
  title: string;
  // What the tap opens.
  hint: string;
  onPress: () => void;
};

// One SOS level (AAP-69).
export function LevelButton({ level, title, hint, onPress }: Props) {
  const { background, text } = SOS_COLORS[level];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.level,
        { backgroundColor: background },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.title, { color: text }]}>{title}</Text>
      <Text style={[styles.hint, { color: text }]}>{hint}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  level: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 120,
    justifyContent: 'center',
    gap: 8,
    padding: 20,
    borderRadius: 20,
  },
  pressed: {
    opacity: 0.7,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  hint: {
    fontSize: 16,
  },
});
