import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {
  PREFERENCE_GROUPS,
  PREFERENCE_LABEL_KEYS,
  TravelPreferences,
  hasSelection,
  selectionOf,
} from '../../api';
import {colors, radius, shadow} from '../../lib/theme';

const MAX_TAGS = 6;

interface Props {
  preferences: TravelPreferences;
  onRecommend: () => void;
  onSetup: () => void;
}

// "Just for you": the travel preferences the user set up with the AI recommendations built on them;
// without preferences it invites the user to set them up.
export default function ForYouCard({preferences, onRecommend, onSetup}: Props) {
  const {t} = useTranslation();
  const selection = selectionOf(preferences);
  const personal = hasSelection(selection);
  const tags = PREFERENCE_GROUPS.flatMap(group =>
    selection[group].map(option =>
      t(`profile.preferences.${PREFERENCE_LABEL_KEYS[group]}.${option}`),
    ),
  );
  return (
    <View style={[styles.card, shadow]}>
      <View style={styles.head}>
        <View style={styles.icon}>
          <Ionicons name="sparkles" size={20} color="#fff" />
        </View>
        <View style={styles.texts}>
          <Text style={styles.title}>{t('home.forYou')}</Text>
          <Text style={styles.hint}>
            {personal ? t('home.forYouText') : t('home.forYouEmpty')}
          </Text>
        </View>
      </View>
      {personal && (
        <View style={styles.tags}>
          {tags.slice(0, MAX_TAGS).map((tag, i) => (
            <Text key={`${tag}-${i}`} style={styles.tag}>
              {tag}
            </Text>
          ))}
          {tags.length > MAX_TAGS && (
            <Text style={styles.tag}>+{tags.length - MAX_TAGS}</Text>
          )}
        </View>
      )}
      <TouchableOpacity
        style={styles.button}
        activeOpacity={0.85}
        accessibilityRole="button"
        onPress={personal ? onRecommend : onSetup}>
        <Text style={styles.buttonText}>
          {personal ? t('home.forYouCta') : t('home.forYouSetup')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.tint,
    borderRadius: radius.lg,
    padding: 16,
    gap: 12,
    marginBottom: 4,
  },
  head: {flexDirection: 'row', gap: 12, alignItems: 'center'},
  icon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {flex: 1},
  title: {color: colors.text, fontSize: 16, fontWeight: '800'},
  hint: {color: colors.body, fontSize: 13, marginTop: 2},
  tags: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  tag: {
    backgroundColor: '#fff',
    color: colors.primaryDark,
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  buttonText: {color: '#fff', fontWeight: '700', fontSize: 14},
});
