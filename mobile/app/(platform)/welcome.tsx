import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../components/button';
import { ConnectionError } from '../../components/connection-error';
import { NewAccountView } from '../../components/new-account';
import { accountReady } from '../../lib/account-status';
import { type NewAccount, registerAccount } from '../../lib/auth';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

// First run (AAP-68), opened instead of the home screen while the session
// has no account. Inside the platform group, so only reachable after
// unlocking.
export default function WelcomeScreen() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // The phrase lives only here, until «Продолжить». It is not passed to
  // another screen, so it never gets into the navigation state.
  const [account, setAccount] = useState<NewAccount | null>(null);

  async function start() {
    setBusy(true);
    setFailed(false);
    try {
      setAccount(await registerAccount());
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  if (account) {
    return (
      <NewAccountView
        account={account}
        onDone={() => {
          setAccount(null);
          // The welcome screen becomes protected and gives way to the home
          // screen.
          accountReady();
        }}
      />
    );
  }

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
          {/* Threat model P8: the download leaves traces on the phone. */}
          <View style={styles.note}>
            <Text style={styles.noteText}>
              Удалите установочный файл и страницу загрузки из истории браузера.
            </Text>
          </View>
        </View>
        <View style={styles.actions}>
          {failed ? (
            <ConnectionError onRetry={start} />
          ) : (
            <Button title="Начать" onPress={start} busy={busy} />
          )}
          <Button
            title="У меня уже есть ID"
            secondary
            disabled={busy}
            onPress={() => router.push('/recover')}
          />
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
  note: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  noteText: {
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
    color: colors.text,
  },
  actions: {
    gap: 12,
  },
});
