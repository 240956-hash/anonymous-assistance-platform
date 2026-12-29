import { lazy, Suspense, useEffect, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/button';
import { EmergencyCalls } from '../../components/emergency-calls';
import { HelpPointCard } from '../../components/help-point-card';
import {
  type HelpPoint,
  type ListedPoint,
  listPoints,
  placesOf,
  refreshHelpPoints,
  useHelpPoints,
} from '../../lib/help-points';
import { findPosition, type Position } from '../../lib/location';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

// Loaded with the first opening of the map: its native module is missing in
// Expo Go, where the list must still work. Not import(), which Jest cannot run.
const HelpPointsMap = lazy(async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const map: typeof import('../../components/help-points-map') = require('../../components/help-points-map');
  return { default: map.HelpPointsMap };
});

// The yellow SOS level (AAP-69, AAP-70): the help points, the nearest first.
// The list works without internet. The map opens only on request, so without
// it nobody learns which area the user looks at.
export default function HelpPointsScreen() {
  const points = useHelpPoints();
  const [loading, setLoading] = useState(true);
  // Null while the phone is asked.
  const [position, setPosition] = useState<Position | null>(null);

  function load() {
    setLoading(true);
    void refreshHelpPoints().finally(() => setLoading(false));
  }

  useEffect(() => {
    void refreshHelpPoints().finally(() => setLoading(false));
    void findPosition().then(setPosition);
  }, []);

  if (points && points.length > 0) {
    return <Points points={points} position={position} />;
  }
  // The phone is read in a moment; the numbers would only flash.
  if (points === undefined) {
    return <View style={styles.screen} />;
  }
  // On a bad network the download takes up to 15 s, so the numbers are here
  // from the start.
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.text} accessibilityLiveRegion="polite">
        {loading
          ? 'Загружаем пункты помощи. Позвонить можно уже сейчас:'
          : points
            ? 'Сейчас в списке нет пунктов помощи. Можно позвонить по этим номерам:'
            : 'Не удалось загрузить пункты помощи: нет связи, а на телефоне списка ещё нет. Когда появится интернет, попробуйте ещё раз. Позвонить можно и без интернета:'}
      </Text>
      <EmergencyCalls />
      <Button title="Загрузить ещё раз" secondary busy={loading} onPress={load} />
    </ScrollView>
  );
}

function Points({ points, position }: { points: HelpPoint[]; position: Position | null }) {
  const [mapOpen, setMapOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const found = position?.status === 'found' ? position : null;
  const listed = listPoints(points, found);
  const places = placesOf(points);

  function card({ point, metres }: ListedPoint) {
    return (
      <HelpPointCard
        key={point.id}
        point={point}
        metres={metres}
        approximate={found?.approximate ?? false}
      />
    );
  }

  if (mapOpen && places.length > 0) {
    const selected = places.find(({ id }) => id === selectedId)?.points;
    return (
      <View style={styles.screen}>
        <View style={styles.bar}>
          <Button title="Показать списком" secondary onPress={() => setMapOpen(false)} />
        </View>
        <Suspense fallback={<View style={styles.map} />}>
          <View style={styles.map}>
            <HelpPointsMap places={places} selectedId={selectedId} onSelect={setSelectedId} />
          </View>
        </Suspense>
        {selected ? (
          <ScrollView key={selectedId} style={styles.panel} contentContainerStyle={styles.content}>
            {listed.filter(({ point }) => selected.includes(point)).map(card)}
          </ScrollView>
        ) : (
          <Text style={[styles.note, styles.bar]}>
            Нажмите на метку, чтобы увидеть телефон. Пункты, которые не публикуют адрес, есть
            только в списке.
          </Text>
        )}
      </View>
    );
  }

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={listed}
      keyExtractor={({ point }) => point.id}
      renderItem={({ item }) => card(item)}
      ListHeaderComponent={
        <View style={styles.header}>
          {places.length > 0 && (
            <Button title="Показать на карте" secondary onPress={() => setMapOpen(true)} />
          )}
          <Text style={styles.note} accessibilityLiveRegion="polite">
            {noteFor(position)}
          </Text>
        </View>
      }
    />
  );
}

function noteFor(position: Position | null): string {
  switch (position?.status) {
    case undefined:
      return 'Определяем расстояние…';
    case 'found':
      return 'Сначала ближайшие. Расстояние считается на телефоне, ваше местоположение никуда не отправляется.';
    case 'denied':
      return 'Список не отсортирован по расстоянию: нет доступа к местоположению. Доступ можно дать в настройках телефона. Местоположение нужно только для расчёта на телефоне и никуда не отправляется.';
    case 'unavailable':
      return 'Список не отсортирован по расстоянию: телефон не смог определить местоположение. Возможно, оно выключено в настройках телефона.';
  }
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
  header: {
    gap: 12,
  },
  bar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  map: {
    flex: 1,
  },
  panel: {
    flexGrow: 0,
    maxHeight: '50%',
  },
  text: {
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
  },
  note: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.muted,
  },
});
