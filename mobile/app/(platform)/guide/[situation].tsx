import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../../components/button';
import { isSituation, SITUATION_TITLES, useGuides } from '../../../lib/guides';
import { PALETTES } from '../../../lib/theme';

const colors = PALETTES.light;

// One guide: its steps and source (AAP-71). The source is plain text: the app
// opens no links in the browser.
export default function GuideScreen() {
  const { situation } = useLocalSearchParams<{ situation: string }>();
  const guides = useGuides();

  if (!isSituation(situation)) {
    return (
      <View style={[styles.screen, styles.content]}>
        <Text style={styles.text}>Такой инструкции нет.</Text>
        <Button title="Все инструкции" secondary onPress={() => router.back()} />
      </View>
    );
  }

  const { steps, source } = guides[situation];
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        {SITUATION_TITLES[situation]}
      </Text>
      {steps.map((step, index) => (
        <View
          key={index}
          style={styles.step}
          accessible
          accessibilityLabel={`Шаг ${index + 1} из ${steps.length}. ${step}`}
        >
          <View style={styles.number}>
            <Text style={styles.numberText}>{index + 1}</Text>
          </View>
          <Text style={styles.stepText}>{step}</Text>
        </View>
      ))}
      <Text style={styles.source}>Источник: {source}</Text>
    </ScrollView>
  );
}

const NUMBER_SIZE = 32;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 12,
    padding: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  text: {
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
  },
  step: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  number: {
    width: NUMBER_SIZE,
    height: NUMBER_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: NUMBER_SIZE / 2,
    backgroundColor: colors.operator,
  },
  numberText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.operatorText,
  },
  stepText: {
    flex: 1,
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
  },
  source: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
});
