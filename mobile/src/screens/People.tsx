import {useCallback, useEffect, useState} from 'react';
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
import {useNavigation} from '@react-navigation/native';
import {ErrorText} from '../components';
import EmptyState from '../components/EmptyState';
import {queryKeys, usePeopleSearch} from '../hooks/queries';
import PersonRow from '../components/PersonRow';
import {usePersonToggle} from '../hooks/usePersonToggle';
import {recentPeople, withKeyword} from '../lib/recentPeople';
import {colors, radius} from '../lib/theme';

// the backend refuses a shorter or a longer keyword
export const MIN_PEOPLE_SEARCH = 2;
const MAX_PEOPLE_SEARCH = 100;
// wait for the user to stop typing before asking the server
const SEARCH_DELAY_MS = 350;

// Find other people by name: open their profile or follow them from the list.
export default function People() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    recentPeople.load().then(setRecent);
  }, []);
  // a search the user chose to run (submit, or a person opened from the results) is remembered
  const remember = useCallback(
    (keyword: string) => {
      if (keyword.trim().length < MIN_PEOPLE_SEARCH) {
        return;
      }
      const list = withKeyword(recent, keyword);
      setRecent(list);
      recentPeople.save(list);
    },
    [recent],
  );
  const forget = (keyword?: string) => {
    const list = keyword === undefined ? [] : recent.filter(item => item !== keyword);
    setRecent(list);
    recentPeople.save(list);
  };

  useEffect(() => {
    const next = text.replace(/\s+/g, ' ').trim();
    if (next === q) {
      return;
    }
    const timer = setTimeout(() => setQ(next), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, q]);

  const searching = q.length >= MIN_PEOPLE_SEARCH;
  const query = usePeopleSearch(q);
  const items = query.data?.pages.flatMap(page => page.items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;

  const toggle = usePersonToggle(queryKeys.people(q));

  return (
    <View style={styles.container}>
      <View style={styles.top}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={styles.back}
          onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.faint} />
          <TextInput
            accessibilityLabel={t('community.people.searchLabel')}
            placeholder={t('community.people.searchPlaceholder')}
            placeholderTextColor={colors.faint}
            value={text}
            maxLength={MAX_PEOPLE_SEARCH}
            returnKeyType="search"
            autoFocus
            autoCorrect={false}
            autoCapitalize="none"
            style={styles.searchInput}
            onChangeText={setText}
            onSubmitEditing={() => remember(text)}
          />
          {text !== '' && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('community.people.clear')}
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
              onPress={() => {
                setText('');
                setQ('');
              }}>
              <Ionicons name="close-circle" size={20} color={colors.faint} />
            </TouchableOpacity>
          )}
        </View>
      </View>
      <View style={styles.chips}>
        <View style={[styles.chip, styles.chipOn]} accessibilityState={{selected: true}}>
          <Text style={[styles.chipText, styles.chipTextOn]}>
            {t('community.people.filterPeople')}
          </Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.chip}
          onPress={() => navigation.navigate('Explore', q ? {q} : undefined)}>
          <Text style={styles.chipText}>{t('community.people.filterPosts')}</Text>
        </TouchableOpacity>
      </View>
      {!searching && recent.length > 0 && (
        <View style={styles.recent}>
          <View style={styles.recentHead}>
            <Text style={styles.recentTitle}>{t('community.people.recent')}</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => forget()}>
              <Text style={styles.recentClear}>{t('community.people.recentClear')}</Text>
            </TouchableOpacity>
          </View>
          {recent.map(keyword => (
            <View key={keyword} style={styles.recentRow}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={keyword}
                style={styles.recentPick}
                onPress={() => {
                  setText(keyword);
                  setQ(keyword);
                }}>
                <View style={styles.recentIcon}>
                  <Ionicons name="time-outline" size={18} color={colors.body} />
                </View>
                <Text style={styles.recentText} numberOfLines={1}>
                  {keyword}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('community.people.recentRemove', {keyword})}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                onPress={() => forget(keyword)}>
                <Ionicons name="close" size={18} color={colors.faint} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}
      {!searching && recent.length === 0 && (
        <Text style={styles.hint}>{t('community.people.hint')}</Text>
      )}
      {searching && items.length > 0 && (
        <Text style={styles.results}>
          {t('community.people.count', {count: total})}
        </Text>
      )}
      {searching && query.isLoading ? (
        <ActivityIndicator size={30} color={colors.primary} style={styles.loading} />
      ) : searching && query.isError ? (
        <View>
          <ErrorText message={t('community.people.failed')} />
          <TouchableOpacity onPress={() => query.refetch()}>
            <Text style={styles.more}>{t('common.retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        searching && (
          <FlatList
            style={styles.card}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            data={items}
            keyExtractor={item => item.id}
            ListEmptyComponent={
              <EmptyState
                icon="search-outline"
                text={t('community.people.empty', {q})}
              />
            }
            renderItem={({item}) => (
              <PersonRow
                item={item}
                busy={toggle.isPending && toggle.variables?.id === item.id}
                onOpen={() => {
                  remember(q);
                  navigation.navigate('UserProfile', {id: item.id});
                }}
                onToggle={() => toggle.mutate(item)}
              />
            )}
            ListFooterComponent={
              query.hasNextPage ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={query.isFetchingNextPage}
                  onPress={() => query.fetchNextPage()}>
                  <Text style={styles.more}>{t('community.people.more')}</Text>
                </TouchableOpacity>
              ) : null
            }
          />
        )
      )}
      <ErrorText message={toggle.errorMessage} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.surface},
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 40,
    paddingHorizontal: 8,
    paddingBottom: 6,
    backgroundColor: '#fff',
  },
  back: {width: 40, height: 40, alignItems: 'center', justifyContent: 'center'},
  chips: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: '#E4E6EB',
  },
  chipOn: {backgroundColor: colors.tint},
  chipText: {color: colors.text, fontWeight: '600', fontSize: 13},
  chipTextOn: {color: colors.primary, fontWeight: '700'},
  recent: {backgroundColor: '#fff', marginTop: 8},
  recentHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  recentTitle: {fontSize: 16, fontWeight: '800', color: colors.text},
  recentClear: {color: colors.primary, fontWeight: '600', fontSize: 13},
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  recentPick: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12},
  recentIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E4E6EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentText: {flex: 1, color: colors.text, fontSize: 15},
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 8,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: '#E4E6EB',
  },
  searchInput: {flex: 1, color: colors.text, paddingVertical: 0},
  hint: {color: colors.faint, fontSize: 13, textAlign: 'center', marginTop: 8},
  results: {marginHorizontal: 15, marginBottom: 6, color: colors.body, fontSize: 13},
  loading: {marginTop: 40},
  card: {
    marginHorizontal: 12,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
  },
  list: {paddingBottom: 12},
  more: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    color: colors.primary,
    fontWeight: '700',
  },
});
