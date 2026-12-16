import { Link, router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/button';
import { ConnectionError } from '../../components/connection-error';
import { checkAccount, useAccountStatus } from '../../lib/account-status';
import { PALETTES, SOS_COLORS } from '../../lib/theme';

const colors = PALETTES.light;

// Placeholders: each section gets its own screen in a later task.
const SECTIONS = [
  'AI-юрист',
  'Пункты помощи',
  'Инструкции',
  'Материалы',
];

export default function HomeScreen() {
  const status = useAccountStatus();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      {/* Always here: SOS works without internet and without the account,
          also while the rest is not available (AAP-69). */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="SOS, срочная помощь"
        onPress={() => router.push('/sos')}
        style={({ pressed }) => [styles.sos, pressed && styles.pressed]}
      >
        <Text style={styles.sosTitle}>SOS</Text>
        <Text style={styles.sosText}>Срочная помощь</Text>
      </Pressable>
      {status === 'ready' ? (
        <Sections />
      ) : (
        <View style={styles.center}>
          {status === 'failed' ? (
            <ConnectionError onRetry={checkAccount} />
          ) : (
            <ActivityIndicator size="large" color={colors.equals} />
          )}
        </View>
      )}
    </ScrollView>
  );
}

function Sections() {
  return (
    <>
      <Button title="Новое обращение" onPress={() => router.push('/new-request')} />
      <Button title="Мои обращения" secondary onPress={() => router.push('/requests')} />
      {SECTIONS.map((title) => (
        <View key={title} style={styles.item}>
          <Text style={styles.itemText}>{title}</Text>
        </View>
      ))}
      <View style={styles.links}>
        <Link href="/change-code" style={styles.link}>
          Сменить код входа
        </Link>
        <Link href="/delete-account" style={styles.link}>
          Удалить аккаунт
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fff',
  },
  container: {
    flexGrow: 1,
    padding: 16,
    gap: 12,
  },
  sos: {
    alignItems: 'center',
    padding: 20,
    borderRadius: 20,
    backgroundColor: SOS_COLORS.red.background,
  },
  pressed: {
    opacity: 0.7,
  },
  sosTitle: {
    fontSize: 32,
    fontWeight: '700',
    color: SOS_COLORS.red.text,
  },
  sosText: {
    fontSize: 16,
    color: SOS_COLORS.red.text,
  },
  center: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 16,
  },
  item: {
    padding: 16,
    borderRadius: 8,
    backgroundColor: '#f3f4f6',
  },
  itemText: {
    fontSize: 18,
  },
  links: {
    marginTop: 'auto',
    alignItems: 'center',
  },
  link: {
    padding: 12,
    fontSize: 15,
    color: '#6b7280',
  },
});
