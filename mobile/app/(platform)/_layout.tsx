import { Redirect, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { QuickExit } from '../../components/quick-exit';
import { checkAccount, useAccountKnown, useAccountStatus } from '../../lib/account-status';
import { useUnlocked } from '../../lib/lock';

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
  // internet, a phone that is known to have one opens home, SOS (AAP-69) and
  // the kept materials (AAP-75); any other phone waits. The guides need no
  // account and open in every state (AAP-71).
  const firstRun = status === 'none' || status === 'unconfirmed';
  const waiting = !known && !firstRun;
  // Where a screen that is closed now leads.
  const fallback = firstRun ? '/welcome' : known ? '/home' : '/waiting';
  return (
    <View style={styles.screen}>
      {/* The platform screens are light for now, whatever the system theme. */}
      <StatusBar style="dark" />
      <Stack>
        <Stack.Protected guard={known} redirectTo={fallback}>
          <Stack.Screen name="home" options={{ title: 'Главная' }} />
          <Stack.Screen name="sos" options={{ title: 'SOS' }} />
          <Stack.Screen name="trusted-contact" options={{ title: 'Доверенный контакт' }} />
          <Stack.Screen name="help-points" options={{ title: 'Пункты помощи' }} />
          <Stack.Screen name="resources" options={{ title: 'Материалы' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'ready'} redirectTo={fallback}>
          <Stack.Screen name="new-request" options={{ title: 'Новое обращение' }} />
          <Stack.Screen name="requests" options={{ title: 'Мои обращения' }} />
          <Stack.Screen name="request/[id]" options={{ title: 'Обращение' }} />
          <Stack.Screen name="lawyer" options={{ title: 'AI-юрист' }} />
          <Stack.Screen name="change-code" options={{ title: 'Код входа' }} />
          <Stack.Screen name="delete-account" options={{ title: 'Удаление' }} />
        </Stack.Protected>
        <Stack.Protected guard={firstRun} redirectTo={fallback}>
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="recover" options={{ title: 'Вход по ID' }} />
          <Stack.Screen name="emergency" options={{ title: 'SOS' }} />
        </Stack.Protected>
        <Stack.Protected guard={waiting} redirectTo={fallback}>
          <Stack.Screen name="waiting" options={{ headerShown: false, animation: 'none' }} />
        </Stack.Protected>
        {/* Built into the app and link nowhere else, so open without an
            account and without internet. */}
        <Stack.Screen name="guides" options={{ title: 'Инструкции' }} />
        <Stack.Screen name="guide/[situation]" options={{ title: 'Инструкция' }} />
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
