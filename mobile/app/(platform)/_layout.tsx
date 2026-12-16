import { Redirect, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConnectionError } from '../../components/connection-error';
import { QuickExit } from '../../components/quick-exit';
import { checkAccount, useAccountStatus } from '../../lib/account-status';
import { useUnlocked } from '../../lib/lock';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

export default function PlatformLayout() {
  // Quick exit and leaving the app lock the platform; then this layout
  // gives way to the calculator.
  const unlocked = useUnlocked();
  const status = useAccountStatus();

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

  // Without a ready account the first-run screens open instead of the home
  // screen, and the other way round.
  const ready = status === 'ready';
  return (
    <View style={styles.screen}>
      {/* The platform screens are light for now, whatever the system theme. */}
      <StatusBar style="dark" />
      {status === 'checking' || status === 'failed' ? (
        <SafeAreaView style={styles.center}>
          {status === 'checking' ? (
            <ActivityIndicator size="large" color={colors.equals} />
          ) : (
            <ConnectionError onRetry={checkAccount} />
          )}
        </SafeAreaView>
      ) : (
        <Stack>
          <Stack.Protected guard={ready} redirectTo="/welcome">
            <Stack.Screen name="home" options={{ title: 'Главная' }} />
            <Stack.Screen name="new-request" options={{ title: 'Новое обращение' }} />
            <Stack.Screen name="requests" options={{ title: 'Мои обращения' }} />
            <Stack.Screen name="request/[id]" options={{ title: 'Обращение' }} />
            <Stack.Screen name="change-code" options={{ title: 'Код входа' }} />
            <Stack.Screen name="delete-account" options={{ title: 'Удаление' }} />
          </Stack.Protected>
          <Stack.Protected guard={!ready} redirectTo="/home">
            <Stack.Screen name="welcome" options={{ headerShown: false }} />
            <Stack.Screen name="recover" options={{ title: 'Вход по ID' }} />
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
  center: {
    flex: 1,
    justifyContent: 'center',
    padding: 32,
    backgroundColor: colors.background,
  },
});
