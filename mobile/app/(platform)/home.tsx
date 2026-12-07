import { StyleSheet, Text, View } from 'react-native';

// Placeholders: each section gets its own screen in a later task.
const SECTIONS = [
  'SOS',
  'AI-юрист',
  'Специалисты',
  'Пункты помощи',
  'Инструкции',
  'Материалы',
];

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      {SECTIONS.map((title) => (
        <View key={title} style={styles.item}>
          <Text style={styles.itemText}>{title}</Text>
        </View>
      ))}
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
});
