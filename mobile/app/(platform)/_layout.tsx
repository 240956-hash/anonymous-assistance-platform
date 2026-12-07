import { Stack } from 'expo-router';

export default function PlatformLayout() {
  return (
    <Stack>
      <Stack.Screen name="home" options={{ title: 'Главная' }} />
    </Stack>
  );
}
