import { router } from 'expo-router';
import { Alert } from 'react-native';

import { CodeSetup } from '../../components/code-setup';

// Inside the platform group, so only reachable after unlocking.
export default function ChangeCodeScreen() {
  return (
    <CodeSetup
      change
      scheme="light"
      onDone={() => {
        Alert.alert('Код изменён', 'Теперь входите с новым кодом.');
        router.back();
      }}
    />
  );
}
