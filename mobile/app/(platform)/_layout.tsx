import { Redirect, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { QuickExit } from '../../components/quick-exit';
import { checkAccount, useAccountStatus } from '../../lib/account-status';
import { useUnlocked } from '../../lib/lock';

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

  // Without an account the first-run screens open instead of the home screen,
  // and the other way round. While the account is checked, or if there is no
  // internet, the home screen shows that itself, next to the SOS button.
  const firstRun = status === 'none' || status === 'unconfirmed';
  return (
    <View style={styles.screen}>
      {/* The platform screens are light for now, whatever the system theme. */}
      <StatusBar style="dark" />
      <Stack>
        <Stack.Protected guard={!firstRun} redirectTo="/welcome">
          <Stack.Screen name="home" options={{ title: 'Главная' }} />
        </Stack.Protected>
        {/* SOS does not need the account or internet (AAP-69). */}
        <Stack.Screen name="sos" options={{ title: 'SOS' }} />
        <Stack.Screen name="trusted-contact" options={{ title: 'Доверенный контакт' }} />
        <Stack.Screen name="help-points" options={{ title: 'Пункты помощи' }} />
        <Stack.Protected guard={status === 'ready'} redirectTo="/home">
          <Stack.Screen name="new-request" options={{ title: 'Новое обращение' }} />
          <Stack.Screen name="requests" options={{ title: 'Мои обращения' }} />
          <Stack.Screen name="request/[id]" options={{ title: 'Обращение' }} />
          <Stack.Screen name="change-code" options={{ title: 'Код входа' }} />
          <Stack.Screen name="delete-account" options={{ title: 'Удаление' }} />
        </Stack.Protected>
        <Stack.Protected guard={firstRun} redirectTo="/home">
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="recover" options={{ title: 'Вход по ID' }} />
        </Stack.Protected>
      </Stack>
      {/* Over every platform screen, the spinner and the error included. */}
      <QuickExit />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
