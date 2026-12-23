import { router } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../components/button';
import { ConnectionError } from '../../components/connection-error';
import { EmergencyCalls } from '../../components/emergency-calls';
import { checkAccount, useAccountStatus } from '../../lib/account-status';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

// Opened while it is not known whether this phone has an account: the
// server is being asked, or there is no internet (AAP-68, AAP-69). Without
// internet it offers the emergency calls and the guides, which need no
// account (AAP-71).
export default function WaitingScreen() {
  const status = useAccountStatus();

  return (
    <SafeAreaView style={styles.screen}>
      {status === 'checking' ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.equals} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.failed}>
          <ConnectionError onRetry={checkAccount} />
          <EmergencyCalls />
          <Button title="Инструкции" secondary onPress={() => router.push('/guides')} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
  },
  failed: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: 32,
    padding: 16,
    // Clear of the quick exit button.
    paddingTop: 64,
  },
});
