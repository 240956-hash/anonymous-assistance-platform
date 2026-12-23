import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '../../components/button';
import { EmergencyCalls } from '../../components/emergency-calls';
import { LevelButton } from '../../components/level-button';
import { openLink, smsUrl } from '../../lib/sos';
import { PALETTES } from '../../lib/theme';
import { loadContact, type TrustedContact } from '../../lib/trusted-contact';
import { useShown } from '../../lib/use-shown';

const colors = PALETTES.light;

// SOS with three levels (AAP-69). Needs no internet, so on a phone with an
// account it opens while the platform is still connecting.
export default function SosScreen() {
  const isShown = useShown();
  // undefined until it is read.
  const [contact, setContact] = useState<TrustedContact | null>();
  const [error, setError] = useState<string | null>(null);

  // Read again after its setup screen.
  useFocusEffect(
    useCallback(() => {
      let current = true;
      loadContact().then((loaded) => {
        if (current) {
          setContact(loaded);
        }
      });
      return () => {
        current = false;
      };
    }, []),
  );

  async function writeToContact() {
    // A tap may come before the contact is read.
    const to = contact ?? (await loadContact());
    if (!isShown()) {
      return;
    }
    if (!to) {
      router.push('/trusted-contact');
      return;
    }
    const opened = await openLink(smsUrl(to.phone, to.text));
    setError(opened ? null : `Не удалось открыть SMS. Напишите сами: ${to.name}, ${to.phone}.`);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <EmergencyCalls />
      <LevelButton
        level="orange"
        title="Насилие или угроза нападения"
        hint={
          contact === null
            ? 'Сначала укажите доверенный контакт'
            : contact
              ? `Написать SMS: ${contact.name}`
              : 'Написать SMS доверенному контакту'
        }
        onPress={writeToContact}
      />
      <LevelButton
        level="yellow"
        title="Опасно, но угрозы жизни сейчас нет"
        hint="Пункты помощи"
        onPress={() => router.push('/help-points')}
      />
      {/* Also part of the yellow level, and also without internet (AAP-71). */}
      <Button
        title="Инструкции: что делать"
        secondary
        onPress={() => router.push('/guides')}
      />
      {error && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      <Text style={styles.note}>
        Откроется набор номера или готовое SMS. Звонок и отправку вы подтверждаете сами.
      </Text>
      <Text style={styles.note}>
        Звонок и SMS останутся в истории телефона, а неотправленное SMS может сохраниться черновиком.
      </Text>
      <Button
        title="Доверенный контакт"
        secondary
        onPress={() => router.push('/trusted-contact')}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
    padding: 16,
  },
  error: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.error,
  },
  note: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    color: colors.muted,
  },
});
