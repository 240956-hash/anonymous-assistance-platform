import { StyleSheet, Text, View } from 'react-native';

import { STATUS_LABELS } from '../lib/labels';
import type { RequestStatus } from '../lib/requests';
import { PALETTES } from '../lib/theme';

const colors = PALETTES.light;

const TONES: Record<RequestStatus, { background: string; text: string }> = {
  new: { background: colors.digit, text: colors.text },
  in_progress: { background: colors.operator, text: colors.operatorText },
  answered: { background: colors.equals, text: colors.equalsText },
  closed: { background: colors.digit, text: colors.muted },
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  const tone = TONES[status];
  return (
    <View style={[styles.badge, { backgroundColor: tone.background }]}>
      <Text style={[styles.text, { color: tone.text }]}>{STATUS_LABELS[status]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  text: {
    fontSize: 14,
    fontWeight: '500',
  },
});
