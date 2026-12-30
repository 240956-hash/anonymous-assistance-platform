import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/button';
import { ConfirmAction } from '../../components/confirm-action';
import { ResourceCard } from '../../components/resource-card';
import {
  filterResources,
  refreshResources,
  type Resource,
  type ResourceFilter,
  siteOf,
  useResources,
} from '../../lib/resources';
import { openLink } from '../../lib/sos';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

const FILTERS: { value: ResourceFilter; title: string }[] = [
  { value: 'all', title: 'Все' },
  { value: 'podcast', title: 'Подкасты' },
  { value: 'book', title: 'Книги' },
  { value: 'article', title: 'Статьи' },
];

// Podcasts, books and articles (AAP-75). The list works without internet. A
// link opens in the browser of the phone, never inside the app, and only
// after a warning: the page stays in the browser history (threat model P8).
export default function ResourcesScreen() {
  const resources = useResources();
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    void refreshResources().finally(() => setLoading(false));
  }

  useEffect(() => {
    void refreshResources().finally(() => setLoading(false));
  }, []);

  if (resources && resources.length > 0) {
    return <Resources resources={resources} />;
  }
  // The phone is read in a moment; the text would only flash.
  if (resources === undefined) {
    return <View style={styles.screen} />;
  }
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.text} accessibilityLiveRegion="polite">
        {loading
          ? 'Загружаем материалы.'
          : resources
            ? 'Сейчас в списке нет материалов.'
            : 'Не удалось загрузить материалы, а на телефоне их ещё нет. Проверьте подключение к интернету и попробуйте ещё раз.'}
      </Text>
      <Button title="Загрузить ещё раз" secondary busy={loading} onPress={load} />
    </ScrollView>
  );
}

function Resources({ resources }: { resources: Resource[] }) {
  const [filter, setFilter] = useState<ResourceFilter>('all');
  // The material whose link waits for a confirmation.
  const [asked, setAsked] = useState<Resource | null>(null);

  async function open({ url }: Resource) {
    if (!(await openLink(url))) {
      throw new Error('The link was not opened');
    }
    setAsked(null);
  }

  return (
    <View style={styles.screen}>
      {/* Stays under the warning, so «Отмена» returns to the same place. */}
      <View
        style={styles.screen}
        importantForAccessibility={asked ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={asked !== null}
      >
        <View style={styles.filters} accessibilityRole="radiogroup">
          {FILTERS.map(({ value, title }) => {
            const selected = value === filter;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={title}
                accessibilityState={{ checked: selected }}
                onPress={() => setFilter(value)}
                style={[styles.filter, selected && styles.filterSelected]}
              >
                <Text style={styles.filterText}>{title}</Text>
              </Pressable>
            );
          })}
        </View>
        <FlatList
          // Another filter starts from the top.
          key={filter}
          contentContainerStyle={styles.content}
          data={filterResources(resources, filter)}
          keyExtractor={({ id }) => id}
          renderItem={({ item }) => <ResourceCard resource={item} onOpen={() => setAsked(item)} />}
          ListEmptyComponent={
            <Text style={styles.text}>В этом разделе пока нет материалов.</Text>
          }
        />
      </View>
      {asked && (
        <View style={styles.warning}>
          <ConfirmAction
            title="Открыть в браузере?"
            text={`Страница сайта ${siteOf(asked.url)} откроется в браузере и останется в его истории: её может увидеть тот, кто возьмёт ваш телефон.\n\nПлатформа при этом закроется. Чтобы вернуться, снова введите код в калькуляторе.`}
            confirmTitle="Открыть в браузере"
            failedTo="открыть ссылку"
            local
            onConfirm={() => open(asked)}
            onCancel={() => setAsked(null)}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 12,
    padding: 16,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  filter: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.muted,
  },
  filterSelected: {
    borderColor: colors.equals,
    backgroundColor: colors.operator,
  },
  filterText: {
    fontSize: 16,
    color: colors.text,
  },
  warning: {
    ...StyleSheet.absoluteFill,
  },
  text: {
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
  },
});
