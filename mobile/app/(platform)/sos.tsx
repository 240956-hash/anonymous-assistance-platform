import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/button';
import { EMERGENCY, openLink, POLICE, smsUrl, telUrl } from '../../lib/sos';
import { PALETTES, SOS_COLORS } from '../../lib/theme';
import { loadContact, type TrustedContact } from '../../lib/trusted-contact';
import { useShown } from '../../lib/use-shown';

const colors = PALETTES.light;

type Level = keyof typeof SOS_COLORS;

// SOS with three levels (AAP-69). Needs neither internet nor a ready account,
// so it opens while the platform is still connecting.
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

  async function call(phone: string) {
    const opened = await openLink(telUrl(phone));
    setError(opened ? null : `Не удалось открыть набор номера. Наберите ${phone} сами.`);
  }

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
      <View style={styles.row}>
        <LevelButton
          level="red"
          title="Угроза жизни"
          hint={`Позвонить ${POLICE}`}
          onPress={() => call(POLICE)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Позвонить ${EMERGENCY}`}
          onPress={() => call(EMERGENCY)}
          style={({ pressed }) => [styles.emergency, pressed && styles.pressed]}
        >
          <Text style={styles.emergencyText}>{EMERGENCY}</Text>
        </Pressable>
      </View>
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
      {error && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      <Text style={styles.note}>
        Откроется набор номера или готовое SMS. Звонок и отправку вы подтверждаете сами.
      </Text>
      <Button
        title="Доверенный контакт"
        secondary
        onPress={() => router.push('/trusted-contact')}
      />
    </ScrollView>
  );
}

type LevelButtonProps = {
  level: Level;
  title: string;
  // What the tap opens.
  hint: string;
  onPress: () => void;
};

function LevelButton({ level, title, hint, onPress }: LevelButtonProps) {
  const { background, text } = SOS_COLORS[level];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.level,
        { backgroundColor: background },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.levelTitle, { color: text }]}>{title}</Text>
      <Text style={[styles.levelHint, { color: text }]}>{hint}</Text>
    </Pressable>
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
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  level: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 120,
    justifyContent: 'center',
    gap: 8,
    padding: 20,
    borderRadius: 20,
  },
  levelTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  levelHint: {
    fontSize: 16,
  },
  emergency: {
    minWidth: 96,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: SOS_COLORS.red.background,
  },
  emergencyText: {
    fontSize: 24,
    fontWeight: '700',
    color: SOS_COLORS.red.background,
  },
  pressed: {
    opacity: 0.7,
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
