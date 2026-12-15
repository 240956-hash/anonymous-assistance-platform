import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        {/* Without an animation the platform does not show through while the
            calculator replaces it: after quick exit, or when the app comes
            back after being locked in the background. */}
        <Stack.Screen name="index" options={{ animation: 'none' }} />
      </Stack>
      <StatusBar style="auto" />
    </>
  );
}
