import { Redirect, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { isUnlocked } from '../../lib/lock';

export default function PlatformLayout() {
  // Opened without the code, for example by the link simplecalc://home:
  // show the calculator instead.
  if (!isUnlocked()) {
    return <Redirect href="/" />;
  }

  return (
    <>
      {/* The platform screens are light for now, whatever the system theme. */}
      <StatusBar style="dark" />
      <Stack>
        <Stack.Screen name="home" options={{ title: 'Главная' }} />
        <Stack.Screen name="change-code" options={{ title: 'Код входа' }} />
      </Stack>
    </>
  );
}
