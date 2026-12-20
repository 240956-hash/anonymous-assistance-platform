import { router } from 'expo-router';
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

import { Button } from '../../components/button';
import { EmergencyCalls } from '../../components/emergency-calls';
import { TextArea } from '../../components/text-area';
import {
  type Article,
  canRetry,
  errorText,
  type LawyerAnswer,
  MAX_QUESTION_LENGTH,
  wakeUp,
} from '../../lib/ai-lawyer';
import { ask, type LawyerTurn, retry, useLawyerChat } from '../../lib/lawyer-chat';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

// Around the messages.
const LIST_PADDING = 16;

// The chat with the AI lawyer (AAP-73). The questions and answers live in
// lib/lawyer-chat.ts, in memory only, until the platform locks.
export default function LawyerScreen() {
  const headerHeight = useHeaderHeight();
  const turns = useLawyerChat();
  const [draft, setDraft] = useState('');
  const waiting = turns.some((turn) => turn.state === 'waiting');
  const empty = draft.trim() === '';
  const list = useRef<FlatList<LawyerTurn>>(null);
  const listHeight = useRef(0);
  // The last turn whose start has been shown.
  const shownTurn = useRef<number | null>(null);

  // A new answer is read from its start, and the emergency numbers above it
  // are seen first: the inverted list would show the end of a long answer.
  function showStart(turn: LawyerTurn, height: number) {
    if (turn.state === 'waiting' || turn.id === shownTurn.current) {
      return;
    }
    shownTurn.current = turn.id;
    // Inverted: the offset counts from the bottom, where the newest turn is.
    const offset = height + LIST_PADDING - listHeight.current;
    if (offset > 0) {
      list.current?.scrollToOffset({ offset, animated: true });
    }
  }

  // The free service sleeps; it starts while the user types.
  useEffect(() => {
    wakeUp();
  }, []);

  function send() {
    if (empty || waiting) {
      return;
    }
    const question = draft;
    setDraft('');
    void ask(question);
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
    >
      <FlatList
        ref={list}
        inverted
        style={styles.list}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        // Newest first: the list is inverted, so it opens at the last answer.
        data={[...turns].reverse()}
        keyExtractor={(turn) => String(turn.id)}
        onLayout={(event) => {
          listHeight.current = event.nativeEvent.layout.height;
        }}
        renderItem={({ item, index }) => (
          <View
            onLayout={
              index === 0 ? (event) => showStart(item, event.nativeEvent.layout.height) : undefined
            }
          >
            <Turn turn={item} />
          </View>
        )}
        // Above the first question.
        ListFooterComponent={
          <View style={styles.intro}>
            <Text style={styles.text}>
              Задайте вопрос о законах Казахстана. AI-юрист ответит со ссылками на статьи.
            </Text>
            <Text style={styles.note}>
              Не пишите имена, адреса и телефоны. Вопросы и ответы не сохраняются: они исчезнут
              после выхода.
            </Text>
          </View>
        }
      />

      <SafeAreaView edges={['bottom']} style={styles.bottom}>
        <Text
          style={styles.counter}
          accessibilityLabel={`Символов: ${draft.length} из ${MAX_QUESTION_LENGTH}`}
        >
          {draft.length} / {MAX_QUESTION_LENGTH}
        </Text>
        <View style={styles.composer}>
          <TextArea
            label="Вопрос"
            placeholder="Ваш вопрос"
            value={draft}
            onChangeText={setDraft}
            maxLength={MAX_QUESTION_LENGTH}
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Спросить"
            accessibilityState={{ disabled: empty || waiting }}
            disabled={empty || waiting}
            onPress={send}
            style={({ pressed }) => [
              styles.send,
              pressed && styles.pressed,
              (empty || waiting) && styles.disabled,
            ]}
          >
            <Text style={styles.sendText}>➤</Text>
          </Pressable>
        </View>
        {/* The free Gemini terms do not allow users under 18. */}
        <Text style={styles.age}>AI-юрист для пользователей старше 18 лет</Text>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function Turn({ turn }: { turn: LawyerTurn }) {
  const sos = turn.answer?.sos === true || turn.error?.sos === true;
  return (
    <View style={styles.turn}>
      <View style={[styles.bubble, styles.question]}>
        <Text style={styles.text}>{turn.question}</Text>
      </View>
      {/* Above the answer: the first thing the user sees. */}
      {sos && <SosBlock />}
      {turn.state === 'waiting' && (
        <View style={[styles.bubble, styles.reply, styles.waiting]}>
          <ActivityIndicator color={colors.equals} />
          <Text style={styles.note} accessibilityLiveRegion="polite">
            {turn.slow ? 'AI-юрист запускается, это может занять до минуты.' : 'AI-юрист отвечает…'}
          </Text>
        </View>
      )}
      {turn.answer && <Answer answer={turn.answer} />}
      {turn.error && (
        <View style={[styles.bubble, styles.reply]}>
          <Text style={styles.failed} accessibilityLiveRegion="polite">
            {errorText(turn.error)}
          </Text>
          {canRetry(turn.error) && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Повторить"
              hitSlop={8}
              onPress={() => void retry(turn.id)}
              style={styles.retry}
            >
              <Text style={styles.action}>Повторить</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

function Answer({ answer }: { answer: LawyerAnswer }) {
  return (
    <View style={[styles.bubble, styles.reply]} accessibilityLiveRegion="polite">
      <Text style={styles.text}>{answer.answer}</Text>
      {answer.articles.length > 0 && (
        <View style={styles.articles}>
          <Text style={styles.articlesTitle}>Статьи</Text>
          {answer.articles.map((article) => (
            <ArticleLine key={`${article.lawName}\n${article.article}`} article={article} />
          ))}
        </View>
      )}
      <Text style={styles.disclaimer}>{answer.disclaimer}</Text>
    </View>
  );
}

// Plain text, not a link: a browser would keep the law page in its history.
function ArticleLine({ article }: { article: Article }) {
  return (
    <Text style={styles.article}>{`${article.lawName}, ст. ${article.article}`}</Text>
  );
}

// A threat to life in the question: the emergency numbers come first.
function SosBlock() {
  return (
    <View style={styles.sos}>
      <Text style={styles.sosTitle}>Если вам угрожает опасность, позвоните сейчас</Text>
      <EmergencyCalls />
      <Button title="Открыть SOS" secondary onPress={() => router.push('/sos')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  list: {
    flex: 1,
  },
  listContent: {
    // The list is inverted, so this keeps a short chat at the top.
    flexGrow: 1,
    justifyContent: 'flex-end',
    gap: 16,
    padding: LIST_PADDING,
  },
  intro: {
    gap: 8,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  turn: {
    gap: 8,
  },
  bubble: {
    maxWidth: '90%',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  question: {
    alignSelf: 'flex-end',
    backgroundColor: colors.operator,
  },
  reply: {
    alignSelf: 'flex-start',
    backgroundColor: colors.digit,
  },
  waiting: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  note: {
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  articles: {
    gap: 2,
  },
  articlesTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  article: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  disclaimer: {
    fontSize: 13,
    fontStyle: 'italic',
    color: colors.muted,
  },
  failed: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.error,
  },
  retry: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  action: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.equals,
  },
  sos: {
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.error,
    backgroundColor: '#FFFFFF',
  },
  sosTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.error,
  },
  bottom: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  counter: {
    paddingBottom: 4,
    fontSize: 13,
    textAlign: 'right',
    color: colors.muted,
  },
  age: {
    paddingTop: 6,
    fontSize: 13,
    textAlign: 'center',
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
