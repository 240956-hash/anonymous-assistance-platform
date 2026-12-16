import { ScrollView, StyleSheet, Text } from 'react-native';

import { EmergencyCalls } from '../../components/emergency-calls';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

// SOS without an account (AAP-69), opened from the welcome screen: only the
// red level. The trusted contact and the rest of the platform need an account.
export default function EmergencyScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <EmergencyCalls />
      <Text style={styles.note}>Откроется набор номера. Звонок вы подтверждаете сами.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
    padding: 16,
  },
  note: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    color: colors.muted,
  },
});
