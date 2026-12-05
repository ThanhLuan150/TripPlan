import {useEffect, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQueryClient} from '@tanstack/react-query';
import {searchHistoryApi} from '../api';
import EmptyState from '../components/EmptyState';
import RecentSearches from '../components/RecentSearches';
import PostCard from '../components/PostCard';
import ErrorText from '../components/ErrorText';
import {queryKeys, usePublicTrips} from '../hooks/queries';
import {colors, radius} from '../lib/theme';

// the backend rejects a longer keyword
export const MAX_SEARCH_LENGTH = 100;
// wait for the user to stop typing before asking the server
const SEARCH_DELAY_MS = 350;
// the server keeps only keywords with a letter or a digit
const isRecordable = (keyword: string) => /[\p{L}\p{N}]/u.test(keyword);

// The Explore tab: plans other people made public. Search them, open one to read it, like it and keep
// a private copy. Only the plan is listed (no owner, progress or photos).
export default function PublicTrips() {
  const navigation = useNavigation<any>();
  const {t} = useTranslation();
  // a keyword the home search sent along (navigate('Explore', {q}))
  const start = String((useRoute<any>().params as {q?: string} | undefined)?.q ?? '').trim();
  // what is typed, and the keyword being searched (typing searches after a short pause)
  const [text, setText] = useState(start);
  const [q, setQ] = useState(start);
  const query = usePublicTrips(q);
  const qc = useQueryClient();
  const items = query.data?.pages.flatMap(page => page.items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;
  const searching = q !== '';

  // the tab stays mounted: a new keyword from the home search replaces the current one
  useEffect(() => {
    if (start) {
      setText(start);
      setQ(start);
    }
  }, [start]);

  useEffect(() => {
    const next = text.trim();
    if (next === q) {
      return;
    }
    const timer = setTimeout(() => setQ(next), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, q]);

  // a search the user chose to run (submit, or a keyword picked from the history) goes into their
  // history; it is a bonus, so a failure is ignored
  const remember = (keyword: string) => {
    const next = keyword.trim();
    if (next && isRecordable(next)) {
      searchHistoryApi
        .record(next)
        .then(() => qc.invalidateQueries({queryKey: queryKeys.searchHistory}))
        .catch(() => undefined);
    }
  };

  const clear = () => {
    setText('');
    setQ('');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('trips.exploreTitle')}</Text>
      <TouchableOpacity
        accessibilityRole="link"
        accessibilityLabel={t('community.people.link')}
        style={styles.people}
        onPress={() => navigation.navigate('People')}>
        <Ionicons name="people-outline" size={16} color={colors.primary} />
        <Text style={styles.peopleText}>{t('community.people.link')}</Text>
      </TouchableOpacity>
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.faint} />
        <TextInput
          accessibilityLabel={t('trips.searchLabel')}
          placeholder={t('trips.searchPlaceholder')}
          placeholderTextColor={colors.faint}
          value={text}
          maxLength={MAX_SEARCH_LENGTH}
          returnKeyType="search"
          autoCorrect={false}
          style={styles.searchInput}
          onChangeText={setText}
          onSubmitEditing={() => {
            setQ(text.trim());
            remember(text);
          }}
        />
        {text !== '' && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('trips.searchClear')}
            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
            onPress={clear}>
            <Ionicons name="close-circle" size={20} color={colors.faint} />
          </TouchableOpacity>
        )}
      </View>
      {!searching && (
        <RecentSearches
          onPick={keyword => {
            setText(keyword);
            setQ(keyword);
            remember(keyword);
          }}
        />
      )}
      {searching && items.length > 0 && (
        <Text style={styles.results}>
          {t('trips.searchResults', {q, count: total})}
        </Text>
      )}
      {query.isLoading ? (
        <ActivityIndicator
          size={30}
          color={colors.primary}
          style={styles.loading}
        />
      ) : query.isError && items.length === 0 ? (
        <ErrorText
          message={t(searching ? 'trips.searchFailed' : 'trips.exploreError')}
        />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          data={items}
          keyExtractor={item => item._id}
          ListEmptyComponent={
            searching ? (
              <View>
                <EmptyState
                  icon="search-outline"
                  text={t('trips.searchEmpty', {q})}
                />
                <Text style={styles.hint}>{t('trips.searchEmptyHint')}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t('trips.searchClear')}
                  style={styles.more}
                  onPress={clear}>
                  <Text style={styles.moreText}>{t('trips.searchClear')}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <EmptyState icon="compass-outline" text={t('trips.exploreEmpty')} />
            )
          }
          renderItem={({item}) => <PostCard item={item} />}
          ListFooterComponent={
            query.hasNextPage ? (
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.more}
                disabled={query.isFetchingNextPage}
                onPress={() => query.fetchNextPage()}>
                <Text style={styles.moreText}>{t('trips.exploreMore')}</Text>
              </TouchableOpacity>
            ) : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.bg, paddingTop: 36},
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    marginVertical: 14,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 15,
    marginBottom: 10,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  searchInput: {flex: 1, color: colors.text, paddingVertical: 0},
  results: {
    marginHorizontal: 15,
    marginBottom: 6,
    color: colors.body,
    fontSize: 13,
  },
  people: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    marginBottom: 10,
  },
  peopleText: {color: colors.primary, fontWeight: '700', fontSize: 13},
  hint: {color: colors.faint, fontSize: 12, textAlign: 'center'},
  loading: {marginTop: 40},
  list: {paddingHorizontal: 15, paddingBottom: 110, gap: 12},
  more: {alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 20},
  moreText: {color: colors.primary, fontWeight: '700'},
});
