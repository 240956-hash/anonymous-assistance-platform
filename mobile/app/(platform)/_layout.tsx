import { Redirect, Stack } from 'expo-router';

import { isUnlocked } from '../../lib/lock';

export default function PlatformLayout() {
  // Opened without the code, for example by the link simplecalc://home:
  // show the calculator instead.
  if (!isUnlocked()) {
    return <Redirect href="/" />;
  }

  return (
    <Stack>
      <Stack.Screen name="home" options={{ title: 'Главная' }} />
    </Stack>
  );
}
