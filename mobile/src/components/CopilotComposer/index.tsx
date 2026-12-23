import {ReactNode, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {COPILOT_MAX_MESSAGE, COPILOT_MAX_REFERENCES, CopilotItineraryDay} from '../../api';
import {useKeyboardVisible} from '../../hooks/useKeyboard';
import {formatDate} from '../../lib/date';
import {PickedReference} from '../../lib/travelAssistant';
import {colors, shadow} from '../../lib/theme';
import DropdownInput from '../DropdownInput';

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  // an answer is coming (or the conversation is not open): nothing can be sent
  disabled: boolean;
  days: CopilotItineraryDay[];
  date: string | null;
  onDateChange: (date: string | null) => void;
  references: PickedReference[];
  onReferencesChange: (references: PickedReference[]) => void;
  // where another way to ask (voice) plugs in: it only has to put text in the box
  extra?: ReactNode;
}

// The same label twice would be one option: the second gets a number
const unique = (labels: string[]) => {
  const seen = new Map<string, number>();
  return labels.map(label => {
    const count = (seen.get(label) ?? 0) + 1;
    seen.set(label, count);
    return count === 1 ? label : `${label} (${count})`;
  });
};

// The box a question is written in: the day it is about, the places it points at, the text.
export default function CopilotComposer({
  value,
  onChange,
  onSend,
  disabled,
  days,
  date,
  onDateChange,
  references,
  onReferencesChange,
  extra,
}: Props) {
  const {t, i18n} = useTranslation();
  const keyboard = useKeyboardVisible();
  const [showOptions, setShowOptions] = useState(false);
  const [dayOpen, setDayOpen] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);

  const datedDays = days.filter(day => day.date);
  const wholeTrip = t('copilot.wholeTrip');
  const dayLabels = unique(
    datedDays.map(day =>
      t('copilot.dayOption', {number: day.number, date: formatDate(day.date as string, i18n.language)}),
    ),
  );
  const selectedDay = datedDays.findIndex(day => day.date === date);

  const taken = new Set(references.map(item => `${item.type}:${item.id}`));
  const places = days.flatMap(day =>
    day.activities
      .filter(activity => !taken.has(`activity:${activity.id}`))
      .map(activity => ({
        id: activity.id,
        name: activity.name,
        label: t('copilot.placeOption', {number: day.number, name: activity.name}),
      })),
  );
  const placeLabels = unique(places.map(place => place.label));

  const text = value.trim();
  const tooLong = value.length > COPILOT_MAX_MESSAGE;
  const canSend = !disabled && text !== '' && !tooLong;

  return (
    <View style={[styles.wrap, keyboard ? styles.wrapKeyboard : styles.wrapIdle]}>
      {showOptions && (
        <View style={styles.options}>
          <Text style={styles.label}>{t('copilot.dayLabel')}</Text>
          <DropdownInput
            icon="calendar-outline"
            editable={false}
            value={selectedDay >= 0 ? dayLabels[selectedDay] : wholeTrip}
            placeholder={wholeTrip}
            open={dayOpen}
            options={[wholeTrip, ...dayLabels]}
            onToggle={() => setDayOpen(open => !open)}
            onPick={option => {
              const index = dayLabels.indexOf(option);
              onDateChange(index >= 0 ? (datedDays[index].date as string) : null);
              setDayOpen(false);
            }}
          />
          {references.length < COPILOT_MAX_REFERENCES && places.length > 0 && (
            <>
              <Text style={styles.label}>{t('copilot.placeLabel')}</Text>
              <DropdownInput
                icon="pin-outline"
                editable={false}
                value=""
                placeholder={t('copilot.pickPlace')}
                open={placeOpen}
                options={placeLabels}
                onToggle={() => setPlaceOpen(open => !open)}
                onPick={option => {
                  const place = places[placeLabels.indexOf(option)];
                  onReferencesChange([...references, {type: 'activity', id: place.id, label: place.name}]);
                  setPlaceOpen(false);
                }}
              />
            </>
          )}
        </View>
      )}

      {references.length > 0 && (
        <View style={styles.chips} accessibilityLabel={t('copilot.pointingAt')}>
          {references.map(item => (
            <View key={`${item.type}-${item.id}`} style={styles.chip}>
              <Ionicons name="pin-outline" size={13} color={colors.primaryDeep} />
              <Text numberOfLines={1} style={styles.chipText}>
                {item.label}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('copilot.removePlace', {name: item.label})}
                hitSlop={6}
                onPress={() => onReferencesChange(references.filter(other => other !== item))}>
                <Ionicons name="close" size={14} color={colors.primaryDeep} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      <View style={[styles.box, shadow]} accessibilityLabel={t('copilot.composer')}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('copilot.options')}
          accessibilityState={{expanded: showOptions}}
          style={styles.tune}
          onPress={() => setShowOptions(open => !open)}>
          <Ionicons name="options-outline" size={20} color={showOptions ? colors.primaryDark : colors.muted} />
        </TouchableOpacity>
        <TextInput
          accessibilityLabel={t('copilot.message')}
          placeholder={t('copilot.placeholder')}
          placeholderTextColor={colors.faint}
          style={styles.input}
          multiline
          value={value}
          onChangeText={onChange}
        />
        {extra}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('copilot.send')}
          style={[styles.send, canSend ? styles.sendOn : styles.sendOff]}
          disabled={!canSend}
          onPress={onSend}>
          {disabled && text !== '' ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Feather name="send" size={20} color="#fff" />
          )}
        </TouchableOpacity>
      </View>
      {value.length >= COPILOT_MAX_MESSAGE * 0.8 && (
        <Text style={[styles.counter, tooLong && styles.counterOver]} accessibilityLiveRegion="polite">
          {t('copilot.counter', {count: value.length, max: COPILOT_MAX_MESSAGE})}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {marginHorizontal: 16, gap: 8},
  wrapIdle: {marginBottom: 16},
  wrapKeyboard: {marginBottom: 8},
  options: {gap: 6},
  label: {color: colors.muted, fontSize: 12, fontWeight: '600'},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    paddingLeft: 10,
    paddingRight: 8,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#B8EFEA',
    backgroundColor: colors.tint,
  },
  chipText: {flexShrink: 1, color: colors.primaryDeep, fontSize: 12, fontWeight: '600'},
  box: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#fff',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#B8EFEA',
    paddingLeft: 6,
    paddingRight: 6,
    paddingVertical: 6,
  },
  tune: {width: 36, height: 40, alignItems: 'center', justifyContent: 'center'},
  input: {flex: 1, maxHeight: 96, minHeight: 40, paddingVertical: 8, fontSize: 15, color: colors.text},
  send: {width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginLeft: 6},
  sendOn: {backgroundColor: colors.primary},
  sendOff: {backgroundColor: colors.faint},
  counter: {alignSelf: 'flex-end', color: colors.muted, fontSize: 11},
  counterOver: {color: colors.error, fontWeight: '700'},
});
