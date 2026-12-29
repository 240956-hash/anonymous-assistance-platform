import { StyleSheet, Text, View } from 'react-native';

import { LANGUAGE_LABELS, type Resource, RESOURCE_TYPE_LABELS, siteOf } from '../lib/resources';
import { PALETTES } from '../lib/theme';
import { Button } from './button';

const colors = PALETTES.light;

type Props = {
  resource: Resource;
  // Asks before the link is opened; the card itself opens nothing.
  onOpen: () => void;
};

// One podcast, book or article (AAP-75).
export function ResourceCard({ resource, onOpen }: Props) {
  return (
    <View style={styles.card}>
      <Text style={styles.type}>
        {`${RESOURCE_TYPE_LABELS[resource.type]} ${LANGUAGE_LABELS[resource.language]}`}
      </Text>
      <Text style={styles.title} accessibilityRole="header">
        {resource.title}
      </Text>
      <Text style={styles.text}>{resource.description}</Text>
      <Button title={`Открыть сайт ${siteOf(resource.url)}`} secondary onPress={onOpen} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  type: {
    fontSize: 14,
    color: colors.muted,
  },
  title: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: colors.text,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
});
