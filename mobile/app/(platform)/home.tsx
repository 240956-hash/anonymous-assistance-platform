import { Link } from 'expo-router';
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
      <Link href="/change-code" style={styles.link}>
        Сменить код входа
      </Link>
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
  link: {
    marginTop: 'auto',
    alignSelf: 'center',
    padding: 12,
    fontSize: 15,
    color: '#6b7280',
  },
});
