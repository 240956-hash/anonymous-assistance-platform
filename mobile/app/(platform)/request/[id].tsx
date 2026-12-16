import { router, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '../../../components/button';
import { ConfirmAction } from '../../../components/confirm-action';
import { ConnectionError } from '../../../components/connection-error';
import { StatusBadge } from '../../../components/status-badge';
import { TextArea } from '../../../components/text-area';
import { type Chat, LOADING, openChat } from '../../../lib/chat';
import { CATEGORY_LABELS, formatDate } from '../../../lib/labels';
import {
  confirmDelivered,
  discard,
  discardRequest,
  loadOutbox,
  type OutgoingMessage,
  retry,
  send,
  useOutbox,
} from '../../../lib/outbox';
import { type ChatMessage, deleteRequest, MAX_TEXT_LENGTH } from '../../../lib/requests';
import { PALETTES } from '../../../lib/theme';
import { useShown } from '../../../lib/use-shown';

const colors = PALETTES.light;

// The counter appears only when the limit is near.
const COUNTER_FROM = MAX_TEXT_LENGTH - 500;

type Item =
  | { kind: 'message'; key: string; message: ChatMessage }
  | { kind: 'outgoing'; key: string; message: OutgoingMessage };

// One request and its chat with the specialist (AAP-72). New messages come
// through Realtime; lib/chat.ts reconnects and loads what was missed.
export default function RequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const headerHeight = useHeaderHeight();
  const isShown = useShown();
  const [state, setState] = useState(LOADING);
  const chat = useRef<Chat | null>(null);
  const outbox = useOutbox();
  const [draft, setDraft] = useState('');
  // The same text without waiting for a render: a second tap finds it empty
  // and does not send the message twice.
  const draftNow = useRef('');
  // The question on the screen instead of the chat.
  const [asking, setAsking] = useState<'close' | 'delete' | null>(null);

  useEffect(() => {
    const opened = openChat(id, setState);
    chat.current = opened;
    void loadOutbox();
    return opened.close;
  }, [id]);

  const { request, messages } = state;
  useEffect(() => {
    void confirmDelivered(messages.map((message) => message.client_id));
  }, [messages, outbox]);

  function edit(text: string) {
    draftNow.current = text;
    setDraft(text);
  }

  // Loads after every attempt, so the message and the new status are shown
  // even if Realtime is down.
  async function sendDraft() {
    const text = draftNow.current.trim();
    if (text === '') {
      return;
    }
    edit('');
    await send(id, text);
    await chat.current?.reload();
  }

  async function sendAgain(clientId: string) {
    await retry(clientId);
    await chat.current?.reload();
  }

  if (state.phase === 'missing') {
    return (
      <View style={styles.center}>
        <Text style={styles.centerText}>Этого обращения больше нет.</Text>
        <Button title="Назад" onPress={() => router.back()} />
      </View>
    );
  }
  if (!request) {
    return (
      <View style={styles.center}>
        {state.phase === 'failed' ? (
          <ConnectionError onRetry={() => void chat.current?.reload()} />
        ) : (
          <ActivityIndicator size="large" color={colors.equals} />
        )}
      </View>
    );
  }
  if (asking === 'delete') {
    return (
      <ConfirmAction
        title="Удалить обращение?"
        text="Обращение и вся переписка будут удалены и у вас, и у специалиста. Отменить это нельзя."
        confirmTitle="Удалить обращение"
        failedTo="удалить"
        danger
        onConfirm={async () => {
          await deleteRequest(id);
          await discardRequest(id);
          if (isShown()) {
            router.back();
          }
        }}
        onCancel={() => setAsking(null)}
      />
    );
  }

  const closed = request.status === 'closed';
  // Once closed, by the user or by the specialist, the chat is back.
  if (asking === 'close' && !closed) {
    return (
      <ConfirmAction
        title="Закрыть обращение?"
        text="Ни вы, ни специалист больше не сможете писать в это обращение, и открыть его снова нельзя. Переписку можно будет читать ещё 30 дней, потом она удалится."
        confirmTitle="Закрыть обращение"
        failedTo="закрыть"
        onConfirm={async () => chat.current?.closeRequest()}
        onCancel={() => setAsking(null)}
      />
    );
  }

  const shown = new Set(messages.map((message) => message.client_id));
  // Newest first: the list is inverted, so it opens at the last message.
  const items: Item[] = [
    ...messages.map((message): Item => ({ kind: 'message', key: message.client_id, message })),
    ...outbox
      .filter((message) => message.requestId === id && !shown.has(message.clientId))
      .map((message): Item => ({ kind: 'outgoing', key: message.clientId, message })),
  ].reverse();

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
    >
      <View style={styles.top}>
        <StatusBadge status={request.status} />
        <View style={styles.topActions}>
          {!closed && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Закрыть обращение"
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 8 }}
              onPress={() => setAsking('close')}
            >
              <Text style={styles.close}>Закрыть обращение</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Удалить обращение"
            hitSlop={{ top: 12, bottom: 12, left: 8, right: 12 }}
            onPress={() => setAsking('delete')}
          >
            <Text style={styles.delete}>Удалить</Text>
          </Pressable>
        </View>
      </View>
      {!state.live && (
        <Text style={styles.offline} accessibilityLiveRegion="polite">
          Подключаемся… Новые сообщения появятся, когда связь восстановится.
        </Text>
      )}

      <FlatList
        inverted
        style={styles.list}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        data={items}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) =>
          item.kind === 'message' ? (
            <MessageBubble message={item.message} />
          ) : (
            <OutgoingBubble
              message={item.message}
              onRetry={closed ? undefined : () => void sendAgain(item.message.clientId)}
              onDiscard={() => void discard(item.message.clientId)}
            />
          )
        }
        // Above the first message.
        ListFooterComponent={
          <View style={styles.request}>
            <Text style={styles.category}>{CATEGORY_LABELS[request.category]}</Text>
            <Text style={styles.text}>{request.text}</Text>
            <Text style={styles.note}>{formatDate(request.created_at)}</Text>
          </View>
        }
      />

      <SafeAreaView edges={['bottom']} style={styles.bottom}>
        {closed ? (
          <Text style={styles.closed}>Обращение закрыто. Написать в него больше нельзя.</Text>
        ) : (
          <>
            {draft.length >= COUNTER_FROM && (
              <Text style={styles.counter}>
                {draft.length} / {MAX_TEXT_LENGTH}
              </Text>
            )}
            <View style={styles.composer}>
              <TextArea
                label="Сообщение"
                placeholder="Сообщение"
                value={draft}
                onChangeText={edit}
                style={styles.input}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Отправить"
                accessibilityState={{ disabled: draft.trim() === '' }}
                disabled={draft.trim() === ''}
                onPress={() => void sendDraft()}
                style={({ pressed }) => [
                  styles.send,
                  pressed && styles.pressed,
                  draft.trim() === '' && styles.disabled,
                ]}
              >
                <Text style={styles.sendText}>➤</Text>
              </Pressable>
            </View>
          </>
        )}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const own = message.author_role === 'user';
  return (
    <View style={[styles.bubble, own ? styles.own : styles.theirs]}>
      {!own && <Text style={styles.note}>Специалист</Text>}
      <Text style={styles.text}>{message.text}</Text>
      <Text style={[styles.note, styles.time]}>{formatDate(message.created_at)}</Text>
    </View>
  );
}

type OutgoingProps = {
  message: OutgoingMessage;
  // Not given in a closed request.
  onRetry?: () => void;
  onDiscard: () => void;
};

function OutgoingBubble({ message, onRetry, onDiscard }: OutgoingProps) {
  return (
    <View style={[styles.bubble, styles.own]}>
      <Text style={styles.text}>{message.text}</Text>
      {message.state === 'failed' ? (
        <>
          <Text style={styles.failed} accessibilityLiveRegion="polite">
            Не отправлено
          </Text>
          <View style={styles.actions}>
            {onRetry && (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={onRetry}>
                <Text style={styles.action}>Повторить</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" hitSlop={8} onPress={onDiscard}>
              <Text style={styles.action}>Убрать</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Text style={[styles.note, styles.time]}>
          {message.state === 'sending' ? 'Отправляется…' : 'Отправлено'}
        </Text>
      )}
    </View>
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
    gap: 24,
    padding: 32,
    backgroundColor: colors.background,
  },
  centerText: {
    fontSize: 17,
    textAlign: 'center',
    color: colors.muted,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // With a large font the buttons go under the status.
    flexWrap: 'wrap',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  topActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 20,
  },
  close: {
    fontSize: 15,
    color: colors.equals,
  },
  delete: {
    fontSize: 15,
    color: colors.error,
  },
  offline: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    lineHeight: 20,
    color: colors.clearText,
    backgroundColor: colors.clear,
  },
  list: {
    flex: 1,
  },
  listContent: {
    // The list is inverted, so this keeps a short chat at the top.
    flexGrow: 1,
    justifyContent: 'flex-end',
    gap: 8,
    padding: 16,
  },
  request: {
    gap: 6,
    marginBottom: 8,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  category: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.text,
  },
  bubble: {
    maxWidth: '85%',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  own: {
    alignSelf: 'flex-end',
    backgroundColor: colors.operator,
  },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: colors.digit,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  note: {
    fontSize: 13,
    color: colors.muted,
  },
  time: {
    alignSelf: 'flex-end',
  },
  failed: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.error,
  },
  actions: {
    flexDirection: 'row',
    gap: 20,
    paddingVertical: 4,
  },
  action: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.equals,
  },
  bottom: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  closed: {
    padding: 8,
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
    color: colors.muted,
  },
  counter: {
    paddingBottom: 4,
    fontSize: 13,
    textAlign: 'right',
    color: colors.muted,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 140,
    borderRadius: 24,
  },
  send: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: colors.equals,
  },
  sendText: {
    fontSize: 20,
    color: colors.equalsText,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});
