import {useTranslation} from 'react-i18next';
import {StyleSheet, TouchableOpacity} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useNavigation} from '@react-navigation/native';
import {colors, shadowLift} from '../../lib/theme';

// UX-006: a round search button over every tab (the Home tab has its own search box) that opens the
// global search.
export default function SearchFab({current}: {current?: string}) {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  if (current === 'Home') {
    return null;
  }
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={t('search.open')}
      activeOpacity={0.85}
      style={[styles.fab, shadowLift]}
      onPress={() => navigation.navigate('Search')}>
      <Ionicons name="search" size={22} color="#fff" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 90,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
