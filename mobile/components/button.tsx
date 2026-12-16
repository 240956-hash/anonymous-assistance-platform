import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { PALETTES } from '../lib/theme';

const colors = PALETTES.light;

type Props = {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  // For an action that deletes something.
  danger?: boolean;
  disabled?: boolean;
  // Shows a spinner instead of the title and ignores taps.
  busy?: boolean;
};

// A full-width button of the platform screens, which are light for now.
export function Button({
  title,
  onPress,
  secondary = false,
  danger = false,
  disabled = false,
  busy = false,
}: Props) {
  const textColor = secondary ? colors.operatorText : colors.equalsText;
  const background = secondary ? colors.operator : danger ? colors.error : colors.equals;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text style={[styles.title, { color: textColor }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
});
