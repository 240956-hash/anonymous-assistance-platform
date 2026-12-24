import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  formatDay,
  formatDistance,
  type HelpPoint,
  phoneNumbers,
  TYPE_LABELS,
} from '../lib/help-points';
import { openLink, telUrl } from '../lib/sos';
import { PALETTES } from '../lib/theme';
import { Button } from './button';

const colors = PALETTES.light;

type Props = {
  point: HelpPoint;
  // Null when the distance is not known.
  metres: number | null;
  // The phone gives only an approximate position.
  approximate: boolean;
};

// One help point (AAP-70), in the list and under the map. The calls open the
// dialer right from here. The address and the source are plain text: no maps
// app and no browser opens, so nothing stays in their history.
export function HelpPointCard({ point, metres, approximate }: Props) {
  const [failedPhone, setFailedPhone] = useState<string | null>(null);

  async function call(text: string, dial: string) {
    setFailedPhone((await openLink(telUrl(dial))) ? null : text);
  }

  return (
    <View style={styles.card}>
      <Text style={styles.type}>{TYPE_LABELS[point.type]}</Text>
      <Text style={styles.name} accessibilityRole="header">
        {point.name}
      </Text>
      {metres !== null && (
        <Text style={styles.distance}>
          {`${approximate ? 'Примерно ' : ''}${formatDistance(metres)} от вас по прямой`}
        </Text>
      )}
      <Text style={styles.text}>
        {point.address ?? 'Адрес не публикуется ради безопасности. Уточните его по телефону.'}
      </Text>
      <Text style={styles.text}>{point.hours}</Text>
      {phoneNumbers(point.phone).map(({ text, dial }) => (
        <Button key={dial} title={`Позвонить ${text}`} onPress={() => call(text, dial)} />
      ))}
      {failedPhone && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {`Не удалось открыть набор номера. Наберите ${failedPhone} сами.`}
        </Text>
      )}
      <Text style={styles.source}>{`Источник: ${point.source}`}</Text>
      <Text style={styles.source}>{`Проверено: ${formatDay(point.verified_at)}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  type: {
    fontSize: 14,
    color: colors.muted,
  },
  name: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: colors.text,
  },
  distance: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.equals,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  error: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.error,
  },
  source: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
});
