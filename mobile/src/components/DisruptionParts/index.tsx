import {useTranslation} from 'react-i18next';
import {ActivityIndicator, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {PreviewDay} from '../../api';
import {formatDate} from '../../lib/date';
import {colors, radius} from '../../lib/theme';

// Pieces shared by the two disruption screens (AI-009).

export function Disclaimer() {
  const {t} = useTranslation();
  return <Text style={styles.disclaimer}>{t('disruption.unverified')}</Text>;
}

export function Button({
  label,
  onPress,
  disabled,
  busy,
  outline,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  outline?: boolean;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled: !!disabled}}
      disabled={disabled}
      style={[styles.button, outline && styles.outline, disabled && styles.disabled]}
      onPress={onPress}>
      {busy && <ActivityIndicator size="small" color={outline ? colors.primary : '#fff'} />}
      <Text style={[styles.buttonText, outline && styles.outlineText]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function TextList({title, items}: {title: string; items: string[]}) {
  if (items.length === 0) {
    return null;
  }
  return (
    <View style={styles.list}>
      <Text style={styles.listTitle}>{title}</Text>
      {items.map((item, i) => (
        <Text key={i} style={styles.listItem}>
          • {item}
        </Text>
      ))}
    </View>
  );
}

// the days that change: how they are and how they would be
export function DaysDiff({days}: {days: PreviewDay[]}) {
  const {t, i18n} = useTranslation();
  return (
    <View>
      {days.map(day => (
        <View key={day.dayId} style={styles.day}>
          <Text style={styles.listTitle}>
            {t('disruption.dayOption', {number: day.number, date: day.date ? formatDate(day.date, i18n.language) : '-'})}
          </Text>
          <Text style={styles.side}>{t('disruption.options.before')}</Text>
          {day.before.map((item, i) => (
            <Text key={item.id} style={styles.listItem}>
              {i + 1}. {item.name}
            </Text>
          ))}
          <Text style={styles.side}>{t('disruption.options.after')}</Text>
          {day.after.length === 0 && <Text style={styles.listItem}>{t('disruption.options.emptyDay')}</Text>}
          {day.after.map((item, i) => (
            <Text key={item.id} style={styles.listItem}>
              {i + 1}. {item.name}
              {item.change &&
                ` (${t(item.change === 'moved_in' ? 'disruption.options.movedIn' : 'disruption.options.replaced')})`}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  disclaimer: {
    backgroundColor: '#FFFBEB',
    color: '#92400E',
    borderRadius: radius.md,
    padding: 10,
    fontSize: 13,
    lineHeight: 19,
  },
  button: {
    flexDirection: 'row',
    gap: 8,
    minHeight: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    marginTop: 10,
  },
  outline: {backgroundColor: '#fff', borderWidth: 1.5, borderColor: colors.primary},
  disabled: {opacity: 0.5},
  buttonText: {color: '#fff', fontWeight: '700'},
  outlineText: {color: colors.primary},
  list: {marginTop: 8},
  listTitle: {color: colors.text, fontWeight: '700', fontSize: 14, marginBottom: 2},
  listItem: {color: colors.text, fontSize: 13, lineHeight: 20},
  side: {color: colors.faint, fontWeight: '700', fontSize: 12, marginTop: 4},
  day: {marginTop: 10},
});
