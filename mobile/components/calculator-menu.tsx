import { type ReactNode, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clearHistory, useHistory } from '../lib/history';
import { type Palette, setThemeSetting, type ThemeSetting, useThemeSetting } from '../lib/theme';

type Panel = 'menu' | 'history' | 'theme' | 'help';

const ITEMS: { label: string; panel: Panel }[] = [
  { label: 'История', panel: 'history' },
  { label: 'Тема', panel: 'theme' },
  { label: 'Справка', panel: 'help' },
];

const THEMES: { label: string; value: ThemeSetting }[] = [
  { label: 'Светлая', value: 'light' },
  { label: 'Тёмная', value: 'dark' },
  { label: 'Как в системе', value: 'system' },
];

const HELP = [
  '«( )» ставит открывающую или закрывающую скобку, смотря что нужно.',
  '«%» считает процент: 50% = 0.5, 200+10% = 220, 200×10% = 20.',
  '«⌫» стирает последний символ, «AC» очищает всё.',
  'Пока вы набираете выражение, под ним серым виден результат. «=» делает его основным.',
];

type Props = {
  colors: Palette;
};

// The ⋮ button in the corner of the calculator, its menu and the panels the
// menu opens. One modal shows them all, so switching from the menu to a panel
// never stacks two modals.
export function CalculatorMenu({ colors }: Props) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const insets = useSafeAreaInsets();
  const close = () => setPanel(null);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ещё"
        onPress={() => setPanel('menu')}
        android_ripple={{ color: colors.ripple, borderless: true, radius: 24 }}
        style={styles.more}
      >
        <Text style={[styles.moreText, { color: colors.text }]}>⋮</Text>
      </Pressable>
      <Modal
        visible={panel !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={close}
      >
        {panel === 'menu' && (
          <>
            <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
            <View
              accessibilityRole="menu"
              style={[styles.menu, { top: insets.top + 8, backgroundColor: colors.surface }]}
            >
              {ITEMS.map((item) => (
                <Pressable
                  key={item.panel}
                  accessibilityRole="menuitem"
                  onPress={() => setPanel(item.panel)}
                  android_ripple={{ color: colors.ripple }}
                  style={styles.menuItem}
                >
                  <Text style={[styles.menuText, { color: colors.text }]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        {panel === 'history' && <History colors={colors} onClose={close} />}
        {panel === 'theme' && (
          <Dialog title="Выбор темы" colors={colors} onClose={close} closeLabel="Отмена">
            <ThemeOptions
              colors={colors}
              onChoose={(value) => {
                setThemeSetting(value);
                close();
              }}
            />
          </Dialog>
        )}
        {panel === 'help' && (
          <Dialog title="Справка" colors={colors} onClose={close} closeLabel="Понятно">
            {HELP.map((line) => (
              <Text key={line} style={[styles.dialogText, { color: colors.muted }]}>
                {line}
              </Text>
            ))}
          </Dialog>
        )}
      </Modal>
    </>
  );
}

function History({ colors, onClose }: { colors: Palette; onClose: () => void }) {
  const entries = useHistory();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.history,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <View style={styles.historyBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Назад"
          onPress={onClose}
          android_ripple={{ color: colors.ripple, borderless: true, radius: 24 }}
          style={styles.more}
        >
          <Text style={[styles.backText, { color: colors.text }]}>←</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.historyTitle, { color: colors.text }]}>
          История
        </Text>
        {entries.length > 0 && (
          <Pressable
            accessibilityRole="button"
            onPress={clearHistory}
            android_ripple={{ color: colors.ripple }}
            style={styles.textButton}
          >
            <Text style={[styles.dialogButtonText, { color: colors.equals }]}>Очистить</Text>
          </Pressable>
        )}
      </View>
      {entries.length === 0 ? (
        <View style={styles.historyEmpty}>
          <Text style={[styles.dialogText, { color: colors.muted }]}>История пуста</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.historyList}>
          {[...entries].reverse().map((entry) => (
            <View key={entry.id} style={styles.entry}>
              <Text style={[styles.entryExpression, { color: colors.muted }]}>
                {entry.expression}
              </Text>
              <Text style={[styles.entryResult, { color: colors.text }]}>= {entry.result}</Text>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

type ThemeOptionsProps = {
  colors: Palette;
  onChoose: (value: ThemeSetting) => void;
};

function ThemeOptions({ colors, onChoose }: ThemeOptionsProps) {
  const current = useThemeSetting();

  return (
    <View accessibilityRole="radiogroup">
      {THEMES.map((theme) => {
        const selected = theme.value === current;
        return (
          <Pressable
            key={theme.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChoose(theme.value)}
            android_ripple={{ color: colors.ripple }}
            style={styles.option}
          >
            <View style={[styles.radio, { borderColor: selected ? colors.equals : colors.muted }]}>
              {selected && <View style={[styles.radioDot, { backgroundColor: colors.equals }]} />}
            </View>
            <Text style={[styles.optionText, { color: colors.text }]}>{theme.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type DialogProps = {
  title: string;
  colors: Palette;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
};

function Dialog({ title, colors, onClose, closeLabel, children }: DialogProps) {
  return (
    <View style={[styles.scrim, { backgroundColor: colors.scrim }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
      <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
        <Text accessibilityRole="header" style={[styles.dialogTitle, { color: colors.text }]}>
          {title}
        </Text>
        {children}
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          android_ripple={{ color: colors.ripple }}
          style={styles.dialogButton}
        >
          <Text style={[styles.dialogButtonText, { color: colors.equals }]}>{closeLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  more: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: {
    fontSize: 26,
    fontWeight: '700',
  },
  menu: {
    position: 'absolute',
    right: 8,
    minWidth: 200,
    paddingVertical: 8,
    borderRadius: 8,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  menuItem: {
    height: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  menuText: {
    fontSize: 16,
  },
  history: {
    flex: 1,
  },
  historyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  backText: {
    fontSize: 24,
  },
  historyTitle: {
    flex: 1,
    fontSize: 22,
  },
  textButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 20,
    overflow: 'hidden',
  },
  historyEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyList: {
    padding: 24,
    gap: 24,
  },
  entry: {
    alignItems: 'flex-end',
    gap: 4,
  },
  entryExpression: {
    fontSize: 18,
    textAlign: 'right',
  },
  entryResult: {
    fontSize: 28,
    fontWeight: '300',
    textAlign: 'right',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minHeight: 48,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  optionText: {
    fontSize: 16,
  },
  scrim: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  dialog: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 420,
    padding: 24,
    gap: 12,
    borderRadius: 28,
  },
  dialogTitle: {
    fontSize: 24,
    marginBottom: 4,
  },
  dialogText: {
    fontSize: 16,
    lineHeight: 22,
  },
  dialogButton: {
    alignSelf: 'flex-end',
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginTop: 8,
    borderRadius: 20,
    overflow: 'hidden',
  },
  dialogButtonText: {
    fontSize: 15,
    fontWeight: '500',
  },
});
