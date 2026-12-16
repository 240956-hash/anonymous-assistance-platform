import { router } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';

import { Button } from '../../components/button';
import { ConfirmAction } from '../../components/confirm-action';
import { TextArea } from '../../components/text-area';
import { PALETTES } from '../../lib/theme';
import {
  DEFAULT_SMS_TEXT,
  deleteContact,
  loadContact,
  MAX_NAME_LENGTH,
  MAX_SMS_LENGTH,
  normalizePhone,
  saveContact,
} from '../../lib/trusted-contact';
import { useShown } from '../../lib/use-shown';

const colors = PALETTES.light;

type Message = 'phone' | 'failed';

const MESSAGES: Record<Message, string> = {
  phone: 'Проверьте номер: нужен полный, например +7 701 000 00 00.',
  failed: 'Не удалось сохранить. Попробуйте ещё раз.',
};

// Autofill does not save the contact, and the keyboard does not learn it
// (threat model P9). Some keyboards ignore this.
const PRIVATE_INPUT: TextInputProps = {
  autoCorrect: false,
  spellCheck: false,
  autoComplete: 'off',
  importantForAutofill: 'no',
};

// The trusted contact of the orange SOS level (AAP-69). Works without
// internet: everything stays on the phone.
export default function TrustedContactScreen() {
  const headerHeight = useHeaderHeight();
  const isShown = useShown();
  // saved: whether there is a contact on the phone; null until it is read.
  const [saved, setSaved] = useState<boolean | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [text, setText] = useState(DEFAULT_SMS_TEXT);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let current = true;
    loadContact().then((contact) => {
      if (!current) {
        return;
      }
      if (contact) {
        setName(contact.name);
        setPhone(contact.phone);
        setText(contact.text);
      }
      setSaved(contact !== null);
    });
    return () => {
      current = false;
    };
  }, []);

  const complete = name.trim() !== '' && phone.trim() !== '' && text.trim() !== '';

  function edit(setValue: (value: string) => void) {
    return (value: string) => {
      setValue(value);
      setMessage(null);
    };
  }

  function close() {
    if (isShown()) {
      router.back();
    }
  }

  async function save() {
    const fullPhone = normalizePhone(phone);
    if (fullPhone === null) {
      setMessage('phone');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await saveContact({ name: name.trim(), phone: fullPhone, text: text.trim() });
      close();
    } catch {
      setMessage('failed');
      setBusy(false);
    }
  }

  if (saved === null) {
    return <View style={styles.screen} />;
  }
  if (deleting) {
    return (
      <ConfirmAction
        title="Удалить контакт?"
        text="Имя, телефон и текст SMS будут удалены с этого телефона. Отправленные SMS останутся в приложении «Сообщения»."
        confirmTitle="Удалить контакт"
        failedTo="удалить"
        danger
        local
        onConfirm={async () => {
          await deleteContact();
          close();
        }}
        onCancel={() => setDeleting(false)}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.text}>
          Человек, которому вы доверяете. Кнопка «Насилие или угроза нападения» откроет готовое SMS
          для него. Контакт хранится только на этом телефоне.
        </Text>

        <View style={styles.field}>
          <Text style={styles.label}>Имя</Text>
          <TextInput
            {...PRIVATE_INPUT}
            // Gboard learns words in any other text field.
            keyboardType="visible-password"
            autoCapitalize="words"
            accessibilityLabel="Имя"
            maxLength={MAX_NAME_LENGTH}
            value={name}
            onChangeText={edit(setName)}
            editable={!busy}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Телефон</Text>
          <TextInput
            {...PRIVATE_INPUT}
            keyboardType="phone-pad"
            accessibilityLabel="Телефон"
            placeholder="+7 701 000 00 00"
            placeholderTextColor={colors.muted}
            maxLength={30}
            value={phone}
            onChangeText={edit(setPhone)}
            editable={!busy}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Текст SMS</Text>
          <TextArea
            label="Текст SMS"
            placeholder="Что написать этому человеку"
            maxLength={MAX_SMS_LENGTH}
            value={text}
            onChangeText={edit(setText)}
            editable={!busy}
            style={styles.smsInput}
          />
        </View>

        {message && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {MESSAGES[message]}
          </Text>
        )}
        <Button title="Сохранить" onPress={save} disabled={!complete} busy={busy} />
        {saved && (
          <Button
            title="Удалить контакт"
            secondary
            disabled={busy}
            onPress={() => setDeleting(true)}
          />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 20,
    padding: 24,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.muted,
  },
  field: {
    gap: 8,
  },
  label: {
    fontSize: 14,
    color: colors.muted,
  },
  input: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.muted,
    fontSize: 18,
    color: colors.text,
    backgroundColor: '#FFFFFF',
  },
  smsInput: {
    minHeight: 100,
    maxHeight: 180,
  },
  error: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.error,
  },
});
