import { StyleSheet, Text, View } from 'react-native';

import { PALETTES } from '../lib/theme';
import { Button } from './button';

const colors = PALETTES.light;

type Props = {
  onRetry: () => void;
};

// No internet or a server error. The same words for both, and no technical
// details.
export function ConnectionError({ onRetry }: Props) {
  return (
    <View style={styles.box}>
      <Text style={styles.text} accessibilityLiveRegion="polite">
        Не удалось связаться с сервером. Проверьте подключение к интернету и попробуйте ещё раз.
      </Text>
      <Button title="Повторить" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: 16,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
    color: colors.error,
  },
});
