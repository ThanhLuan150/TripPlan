import {useMemo} from 'react';
import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {provices} from '../../lib/provinces';
import {removeVietnameseTones} from '../../lib/text';
import {colors, radius, shadow} from '../../lib/theme';

const MAX_PROVINCES = 4;
const normalize = (text: string) => removeVietnameseTones(text).toLowerCase();

interface Props {
  query: string;
  // a province: its reviews and rating
  onProvince: (name: string) => void;
  onPlan: (place: string) => void;
  onPosts: (place: string) => void;
  // UX-006: search the whole app (trips, posts, people, places)
  onAll?: (text: string) => void;
}

// What the home search box offers while something is typed: the matching provinces (accents are
// optional), plan a trip there, or read what the community posted about it.
export default function SearchSuggestions({
  query,
  onProvince,
  onPlan,
  onPosts,
  onAll,
}: Props) {
  const {t} = useTranslation();
  const text = query.trim();
  const provinces = useMemo(() => {
    const key = normalize(text);
    return key
      ? provices.filter(name => normalize(name).includes(key)).slice(0, MAX_PROVINCES)
      : [];
  }, [text]);
  if (!text) {
    return null;
  }

  const rows = [
    ...provinces.map(name => ({
      id: `p-${name}`,
      icon: 'location-outline',
      label: name,
      hint: t('home.searchDestination'),
      onPress: () => onProvince(name),
    })),
    {
      id: 'plan',
      icon: 'airplane',
      label: t('home.searchPlan', {place: text}),
      hint: t('home.searchPlanHint'),
      onPress: () => onPlan(text),
    },
    ...(onAll
      ? [
          {
            id: 'all',
            icon: 'search',
            label: t('home.searchGlobal', {place: text}),
            hint: t('home.searchGlobalHint'),
            onPress: () => onAll(text),
          },
        ]
      : []),
    {
      id: 'posts',
      icon: 'chatbubbles',
      label: t('home.searchPosts', {place: text}),
      hint: t('home.searchPostsHint'),
      onPress: () => onPosts(text),
    },
  ];

  return (
    <View style={[styles.box, shadow]}>
      {rows.map(row => (
        <TouchableOpacity
          key={row.id}
          style={styles.row}
          activeOpacity={0.8}
          accessibilityRole="button"
          onPress={row.onPress}>
          <View style={styles.icon}>
            <Ionicons name={row.icon} size={18} color={colors.primaryDark} />
          </View>
          <View style={styles.texts}>
            <Text numberOfLines={1} style={styles.label}>
              {row.label}
            </Text>
            <Text numberOfLines={1} style={styles.hint}>
              {row.hint}
            </Text>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginTop: 12,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    padding: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: radius.md,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {flex: 1},
  label: {color: colors.text, fontSize: 14, fontWeight: '700'},
  hint: {color: colors.muted, fontSize: 12, marginTop: 1},
});
