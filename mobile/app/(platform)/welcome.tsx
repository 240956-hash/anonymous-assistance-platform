import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

// First run (AAP-68), opened instead of the home screen while the session
// has no account. Inside the platform group, so only reachable after
// unlocking.
export default function WelcomeScreen() {
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <Text style={styles.title} accessibilityRole="header">
            Добро пожаловать
          </Text>
          <Text style={styles.text}>
            Для входа не нужны имя, телефон или почта. Вы получите ID и секретную фразу из 6 слов:
            по ним можно войти с другого телефона.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: 32,
    padding: 24,
  },
  top: {
    flex: 1,
    justifyContent: 'center',
    gap: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: '600',
    textAlign: 'center',
    color: colors.text,
  },
  text: {
    fontSize: 17,
    lineHeight: 24,
    textAlign: 'center',
    color: colors.muted,
  },
});
