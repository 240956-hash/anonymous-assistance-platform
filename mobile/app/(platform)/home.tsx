import { Link, router } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/button';
import { ConnectionError } from '../../components/connection-error';
import { SosButton } from '../../components/sos-button';
import { checkAccount, useAccountStatus } from '../../lib/account-status';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

// Placeholders: each section gets its own screen in a later task.
const SECTIONS = ['Пункты помощи'];

export default function HomeScreen() {
  const status = useAccountStatus();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      {/* Always here: SOS works without internet, also while the rest is not
          available (AAP-69). */}
      <SosButton onPress={() => router.push('/sos')} />
      {/* Built into the app, so also open without internet (AAP-71). */}
      <Button title="Инструкции" secondary onPress={() => router.push('/guides')} />
      {/* Kept on the phone after the first download (AAP-75). */}
      <Button title="Материалы" secondary onPress={() => router.push('/resources')} />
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
      <Button title="AI-юрист" secondary onPress={() => router.push('/lawyer')} />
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
