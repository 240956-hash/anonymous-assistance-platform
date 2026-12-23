import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../components/button';
import { ConnectionError } from '../../components/connection-error';
import { NewAccountView } from '../../components/new-account';
import { SosButton } from '../../components/sos-button';
import { confirmNewAccount, createAccount, getNewAccount } from '../../lib/account-status';
import type { NewAccount } from '../../lib/auth';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

// First run (AAP-68), opened instead of the home screen while the session
// has no account, or its ID and phrase are not yet confirmed (AAP-67).
// Inside the platform group, so only reachable after unlocking.
export default function WelcomeScreen() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // The ID and the phrase stay on screen until «Продолжить». Until then
  // account-status also keeps them in SecureStore, so quick exit or leaving
  // the app does not lose them: the next visit opens them here again. They
  // are not passed to another screen, so they never get into the navigation
  // state.
  const [account, setAccount] = useState<NewAccount | null>(getNewAccount);

  async function start() {
    setBusy(true);
    setFailed(false);
    try {
      setAccount(await createAccount());
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  if (account) {
    // After the confirmation the welcome screen becomes protected and gives
    // way to the home screen.
    return <NewAccountView account={account} onDone={confirmNewAccount} />;
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Only the calls: they need no account (AAP-69). */}
        <SosButton onPress={() => router.push('/emergency')} />
        {/* Built into the app: no account and no internet needed (AAP-71). */}
        <Button title="Инструкции" secondary onPress={() => router.push('/guides')} />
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
    // The SOS button stays clear of the quick exit button.
    paddingTop: 64,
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
