import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { supabase } from '../../lib/supabase';

// Placeholders: each section gets its own screen in a later task.
const SECTIONS = [
  'SOS',
  'AI-юрист',
  'Специалисты',
  'Пункты помощи',
  'Инструкции',
  'Материалы',
];

// TODO(AAP-65): remove after the connection check.
// getSession() reads the stored session through the encrypted storage; the
// auth health request checks the project URL and key and reads no data.
function useSupabaseStatus() {
  const [status, setStatus] = useState('Supabase: проверка…');

  useEffect(() => {
    let active = true;

    async function check() {
      try {
        const { error } = await supabase.auth.getSession();
        if (error) {
          throw error;
        }
        const response = await fetch(
          `${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/health`,
          { headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '' } },
        );
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        if (active) {
          setStatus('Supabase: подключено');
        }
      } catch (error) {
        if (active) {
          setStatus(`Supabase: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }

    check();
    return () => {
      active = false;
    };
  }, []);

  return status;
}

export default function HomeScreen() {
  const supabaseStatus = useSupabaseStatus();

  return (
    <View style={styles.container}>
      {SECTIONS.map((title) => (
        <View key={title} style={styles.item}>
          <Text style={styles.itemText}>{title}</Text>
        </View>
      ))}
      {/* TODO(AAP-65): remove after the connection check. */}
      <Text style={styles.status}>{supabaseStatus}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    gap: 12,
    backgroundColor: '#fff',
  },
  item: {
    padding: 16,
    borderRadius: 8,
    backgroundColor: '#f3f4f6',
  },
  itemText: {
    fontSize: 18,
  },
  status: {
    marginTop: 8,
    color: '#6b7280',
  },
});
