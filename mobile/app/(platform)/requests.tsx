import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '../../components/button';
import { ConnectionError } from '../../components/connection-error';
import { StatusBadge } from '../../components/status-badge';
import { CATEGORY_LABELS, formatDate } from '../../lib/labels';
import { keepRequests } from '../../lib/outbox';
import { type AssistanceRequest, listRequests } from '../../lib/requests';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

// The user's requests with their statuses, newest first (AAP-72). Loaded
// again every time the screen is shown, also after Back from a chat.
export default function RequestsScreen() {
  // Null until the first load.
  const [requests, setRequests] = useState<AssistanceRequest[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // Grows with every load and when the screen is left: an older answer is
  // not used.
  const current = useRef(0);

  const load = useCallback(async () => {
    current.current += 1;
    const started = current.current;
    setFailed(false);
    try {
      const loaded = await listRequests();
      if (started === current.current) {
        setRequests(loaded);
        void keepRequests(loaded.map((request) => request.id));
      }
    } catch {
      if (started === current.current) {
        setFailed(true);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        current.current += 1;
      };
    }, [load]),
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (requests === null) {
    return (
      <View style={styles.center}>
        {failed ? (
          <ConnectionError onRetry={load} />
        ) : (
          <ActivityIndicator size="large" color={colors.equals} />
        )}
      </View>
    );
  }

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={requests}
      keyExtractor={(request) => request.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      ListHeaderComponent={
        failed ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            Не удалось обновить список. Потяните его вниз, чтобы попробовать ещё раз.
          </Text>
        ) : undefined
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.emptyText}>У вас пока нет обращений.</Text>
          <Button title="Новое обращение" onPress={() => router.replace('/new-request')} />
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/request/[id]', params: { id: item.id } })}
          style={({ pressed }) => [styles.item, pressed && styles.pressed]}
        >
          <View style={styles.row}>
            <Text style={styles.category}>{CATEGORY_LABELS[item.category]}</Text>
            <StatusBadge status={item.status} />
          </View>
          <Text style={styles.text} numberOfLines={2}>
            {item.text}
          </Text>
          <Text style={styles.date}>{formatDate(item.created_at)}</Text>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    padding: 32,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    gap: 12,
    padding: 16,
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    gap: 24,
    padding: 16,
  },
  emptyText: {
    fontSize: 17,
    textAlign: 'center',
    color: colors.muted,
  },
  item: {
    gap: 8,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.7,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  category: {
    flexShrink: 1,
    fontSize: 17,
    fontWeight: '600',
    color: colors.text,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  date: {
    fontSize: 14,
    color: colors.muted,
  },
  error: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.error,
  },
});
