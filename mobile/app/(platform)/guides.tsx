import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { refreshGuides, SITUATION_TITLES, SITUATIONS } from '../../lib/guides';
import { PALETTES } from '../../lib/theme';

const colors = PALETTES.light;

// Guides for five situations (AAP-71). Opens without internet, like SOS: the
// guides are built into the app and kept on the phone. With internet the
// published ones are downloaded in the background; nothing is shown while
// that runs or if it fails.
export default function GuidesScreen() {
  useEffect(() => {
    void refreshGuides();
  }, []);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.text}>Выберите, что происходит, и вы увидите, что можно сделать.</Text>
      {SITUATIONS.map((situation) => (
        <Pressable
          key={situation}
          accessibilityRole="button"
          accessibilityLabel={SITUATION_TITLES[situation]}
          onPress={() => router.push({ pathname: '/guide/[situation]', params: { situation } })}
          style={({ pressed }) => [styles.item, pressed && styles.pressed]}
        >
          <Text style={styles.itemText}>{SITUATION_TITLES[situation]}</Text>
        </Pressable>
      ))}
    </ScrollView>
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
  text: {
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
  },
  item: {
    minHeight: 64,
    justifyContent: 'center',
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.7,
  },
  itemText: {
    fontSize: 18,
    fontWeight: '500',
    color: colors.text,
  },
});
