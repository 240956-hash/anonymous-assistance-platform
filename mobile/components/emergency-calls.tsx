import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { EMERGENCY, FAMILY_CENTRE, HELPLINE, openLink, POLICE, telUrl } from '../lib/sos';
import { PALETTES, SOS_COLORS } from '../lib/theme';
import { LevelButton } from './level-button';

const colors = PALETTES.light;

// The red SOS level (AAP-69): 102 at once, the other numbers next to it. Needs
// neither an account nor internet, and shows nothing about the user.
export function EmergencyCalls() {
  const [failedPhone, setFailedPhone] = useState<string | null>(null);

  async function call(phone: string) {
    setFailedPhone((await openLink(telUrl(phone))) ? null : phone);
  }

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <LevelButton
          level="red"
          title="Угроза жизни"
          hint={`Позвонить ${POLICE}`}
          onPress={() => call(POLICE)}
        />
        <PhoneButton phone={EMERGENCY} onPress={call} />
      </View>
      <View style={styles.row}>
        <PhoneButton phone={FAMILY_CENTRE} name="Семья, женщины, дети" wide onPress={call} />
        <PhoneButton phone={HELPLINE} name="Телефон доверия" wide onPress={call} />
      </View>
      {failedPhone && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          Не удалось открыть набор номера. Наберите {failedPhone} сами.
        </Text>
      )}
    </View>
  );
}

type PhoneButtonProps = {
  phone: string;
  name?: string;
  // Shares the row equally with the other wide buttons.
  wide?: boolean;
  onPress: (phone: string) => void;
};

function PhoneButton({ phone, name, wide = false, onPress }: PhoneButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Позвонить ${phone}`}
      accessibilityHint={name}
      onPress={() => onPress(phone)}
      style={({ pressed }) => [styles.phone, wide && styles.wide, pressed && styles.pressed]}
    >
      <Text style={styles.phoneText}>{phone}</Text>
      {name && <Text style={styles.phoneName}>{name}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  phone: {
    minWidth: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    padding: 12,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: SOS_COLORS.red.background,
  },
  wide: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
  phoneText: {
    fontSize: 24,
    fontWeight: '700',
    color: SOS_COLORS.red.background,
  },
  phoneName: {
    fontSize: 14,
    textAlign: 'center',
    color: colors.text,
  },
  error: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.error,
  },
});
