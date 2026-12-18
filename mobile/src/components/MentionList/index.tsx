import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {MentionSuggestion} from '../../api';
import {colors} from '../../lib/theme';

// The accounts suggested while typing "@..." (see useMentions).
export default function MentionList({
  options,
  onChoose,
}: {
  options: MentionSuggestion[];
  onChoose: (person: MentionSuggestion) => void;
}) {
  const {t} = useTranslation();
  if (options.length === 0) {
    return null;
  }
  return (
    <View accessibilityLabel={t('trips.comments.mentionList')} style={styles.box}>
      {options.map(person => (
        <TouchableOpacity
          key={person.id}
          accessibilityRole="button"
          accessibilityLabel={`@${person.username}`}
          style={styles.row}
          onPress={() => onChoose(person)}>
          <Text style={styles.name}>{person.fullname}</Text>
          <Text style={styles.user}>@{person.username}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginBottom: 6,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {paddingHorizontal: 12, paddingVertical: 8},
  name: {fontSize: 13, fontWeight: '700', color: colors.text},
  user: {fontSize: 12, color: colors.muted},
});
