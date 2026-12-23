import { Redirect, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConnectionError } from '../../components/connection-error';
import { EmergencyCalls } from '../../components/emergency-calls';
import { QuickExit } from '../../components/quick-exit';
import { checkAccount, useAccountKnown, useAccountStatus } from '../../lib/account-status';
import { useUnlocked } from '../../lib/lock';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

export default function PlatformLayout() {
  // Quick exit and leaving the app lock the platform; then this layout
  // gives way to the calculator.
  const unlocked = useUnlocked();
  const status = useAccountStatus();
  const known = useAccountKnown();

  useEffect(() => {
    if (unlocked) {
      checkAccount();
    }
  }, [unlocked]);

  // Locked, or opened without the code, for example by the link
  // simplecalc://home: show the calculator instead. It replaces the platform
  // in the history, so Back does not return to the platform.
  if (!unlocked) {
    return <Redirect href="/" />;
  }

  // Without an account only the first-run screens open, and with one all the
  // others. While the server is asked about the account, or if there is no
  // internet, a phone that is known to have one opens home, SOS and the
  // guides (AAP-69, AAP-71); any other phone waits here.
  const firstRun = status === 'none' || status === 'unconfirmed';
  const waiting = !known && !firstRun;
  return (
    <View style={styles.screen}>
      {/* The platform screens are light for now, whatever the system theme. */}
      <StatusBar style="dark" />
      {waiting ? (
        <SafeAreaView style={styles.waiting}>
          {status === 'checking' ? (
            <ActivityIndicator size="large" color={colors.equals} />
          ) : (
            <ScrollView contentContainerStyle={styles.failed}>
              <ConnectionError onRetry={checkAccount} />
              <EmergencyCalls />
            </ScrollView>
          )}
        </SafeAreaView>
      ) : (
        <Stack>
          <Stack.Protected guard={known} redirectTo="/welcome">
            <Stack.Screen name="home" options={{ title: 'Главная' }} />
            <Stack.Screen name="sos" options={{ title: 'SOS' }} />
            <Stack.Screen name="trusted-contact" options={{ title: 'Доверенный контакт' }} />
            <Stack.Screen name="help-points" options={{ title: 'Пункты помощи' }} />
            <Stack.Screen name="guides" options={{ title: 'Инструкции' }} />
            <Stack.Screen name="guide/[situation]" options={{ title: 'Инструкция' }} />
          </Stack.Protected>
          <Stack.Protected
            guard={status === 'ready'}
            redirectTo={firstRun ? '/welcome' : '/home'}
          >
            <Stack.Screen name="new-request" options={{ title: 'Новое обращение' }} />
            <Stack.Screen name="requests" options={{ title: 'Мои обращения' }} />
            <Stack.Screen name="request/[id]" options={{ title: 'Обращение' }} />
            <Stack.Screen name="lawyer" options={{ title: 'AI-юрист' }} />
            <Stack.Screen name="change-code" options={{ title: 'Код входа' }} />
            <Stack.Screen name="delete-account" options={{ title: 'Удаление' }} />
          </Stack.Protected>
          <Stack.Protected guard={firstRun} redirectTo="/home">
            <Stack.Screen name="welcome" options={{ headerShown: false }} />
            <Stack.Screen name="recover" options={{ title: 'Вход по ID' }} />
            <Stack.Screen name="emergency" options={{ title: 'SOS' }} />
          </Stack.Protected>
        </Stack>
      )}
      {/* Over every platform screen, the spinner and the error included. */}
      <QuickExit />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  waiting: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: colors.background,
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
