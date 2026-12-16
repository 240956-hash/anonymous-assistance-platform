import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/button';
import { EMERGENCY, FAMILY_CENTRE, HELPLINE, openLink, POLICE, telUrl } from '../../lib/sos';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

const PHONES = [
  { phone: POLICE, name: 'Полиция' },
  { phone: EMERGENCY, name: 'Единая служба спасения' },
  {
    phone: FAMILY_CENTRE,
    name: 'Контакт-центр по вопросам семьи, женщин и детей. Круглосуточно.',
  },
  {
    phone: HELPLINE,
    name: 'Национальный телефон доверия для людей, подвергшихся насилию. Круглосуточно.',
  },
];

// Placeholder of the yellow SOS level (AAP-69): the list of help points comes
// in AAP-70.
export default function HelpPointsScreen() {
  const [failedPhone, setFailedPhone] = useState<string | null>(null);

  async function call(phone: string) {
    setFailedPhone((await openLink(telUrl(phone))) ? null : phone);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.text}>
        Список пунктов помощи появится позже. Сейчас можно позвонить по этим номерам:
      </Text>
      {PHONES.map(({ phone, name }) => (
        <View key={phone} style={styles.item}>
          <Text style={styles.name}>{name}</Text>
          <Button title={`Позвонить ${phone}`} onPress={() => call(phone)} />
        </View>
      ))}
      {failedPhone && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          Не удалось открыть набор номера. Наберите {failedPhone} сами.
        </Text>
      )}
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
    padding: 24,
  },
  text: {
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
  },
  item: {
    gap: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  name: {
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
  },
  error: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.error,
  },
});
