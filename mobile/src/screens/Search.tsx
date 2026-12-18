import {useEffect, useRef, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQueryClient} from '@tanstack/react-query';
import {
  MIN_SEARCH,
  PlaceHit,
  PostHit,
  SEARCH_GROUPS,
  SEARCH_TYPES,
  SearchGroup,
  SearchType,
  TripHit,
  UserHit,
  searchHistoryApi,
} from '../api';
import {ErrorText} from '../components';
import EmptyState from '../components/EmptyState';
import RecentSearches from '../components/RecentSearches';
import {
  queryKeys,
  useGlobalSearch,
  usePopularSearches,
  useSearchSuggest,
} from '../hooks/queries';
import {placeTarget, suggestionTarget} from '../lib/searchLinks';
import {colors, radius} from '../lib/theme';

const MAX_SEARCH = 100;
// wait for the user to stop typing before asking the server
export const SEARCH_DELAY_MS = 350;

const ICONS: Record<SearchGroup, string> = {
  trips: 'airplane-outline',
  posts: 'chatbubbles-outline',
  users: 'person-outline',
  places: 'location-outline',
};

const clean = (value: string) => value.replace(/\s+/g, ' ').trim();

interface Row {
  key: string;
  group: SearchGroup;
  title: string;
  lines: string[];
  go: () => void;
}

// UX-006 Global search. Typing suggests (after a short pause); submitting (or picking a recent /
// popular keyword) shows the results, filtered by type and paginated. The answered keyword is
// remembered in the search history.
export default function Search() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const qc = useQueryClient();
  const [text, setText] = useState<string>(route.params?.q ?? '');
  const [q, setQ] = useState<string>(clean(route.params?.q ?? ''));
  const [type, setType] = useState<SearchType>('all');
  const [typed, setTyped] = useState(clean(route.params?.q ?? ''));

  // the keyword the suggestions follow: updated after the user stops typing
  useEffect(() => {
    const next = clean(text);
    if (next === typed) {
      return;
    }
    const timer = setTimeout(() => setTyped(next), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, typed]);

  const searching = q.length >= MIN_SEARCH;
  const suggesting = !searching || clean(text) !== q;
  const results = useGlobalSearch(q, type);
  const suggestions = useSearchSuggest(suggesting ? typed : '');
  const popular = usePopularSearches();

  const submit = (keyword: string) => {
    const next = clean(keyword);
    setText(next);
    setTyped(next);
    if (next.length >= MIN_SEARCH) {
      setQ(next);
      setType('all');
    }
  };

  // a search that was answered is remembered once
  const remembered = useRef('');
  useEffect(() => {
    if (results.isSuccess && remembered.current !== q) {
      remembered.current = q;
      searchHistoryApi.record(q).then(
        () => qc.invalidateQueries({queryKey: queryKeys.searchHistory}),
        () => undefined,
      );
    }
  }, [results.isSuccess, q, qc]);

  const pages = results.data?.pages ?? [];
  const first = pages[0];
  const counts = first?.counts ?? {};
  const visible: SearchGroup[] = type === 'all' ? SEARCH_GROUPS : [type];

  const rowsOf = (group: SearchGroup): Row[] => {
    const items = pages.flatMap(
      page => (page.groups[group]?.items ?? []) as any[],
    );
    return items.map<Row>(item => {
      if (group === 'trips') {
        const trip = item as TripHit;
        return {
          key: `trips-${trip.id}`,
          group,
          title: trip.nameTrip,
          lines: [trip.location, trip.description].filter(Boolean),
          go: () => navigation.navigate('TripDetail', {id: trip.id}),
        };
      }
      if (group === 'posts') {
        const post = item as PostHit;
        return {
          key: `posts-${post.id}`,
          group,
          title: post.nameTrip,
          lines: [
            [post.author?.fullname ?? t('search.unknownAuthor'), post.location]
              .filter(Boolean)
              .join(' · '),
            post.content,
          ].filter(Boolean),
          go: () => navigation.navigate('PublicTripDetail', {id: post.id}),
        };
      }
      if (group === 'users') {
        const user = item as UserHit;
        return {
          key: `users-${user.id}`,
          group,
          title: user.fullname,
          lines: [
            `@${user.username}`,
            user.following
              ? t('search.following')
              : t('search.points', {count: user.experience}),
          ],
          go: () => navigation.navigate('UserProfile', {id: user.id}),
        };
      }
      const place = item as PlaceHit;
      return {
        key: `places-${place.id}`,
        group,
        title: place.name,
        lines: [
          [t(`search.kinds.${place.kind}`, {defaultValue: t('search.kinds.place')}), place.city, place.country]
            .filter((part, i, all) => part && all.indexOf(part) === i)
            .join(' · '),
          place.tripName ? t('search.inTrip', {name: place.tripName}) : '',
        ].filter(Boolean),
        go: () => {
          const [screen, params] = placeTarget(place);
          navigation.navigate(screen, params);
        },
      };
    });
  };

  const sections = visible
    .map(group => ({group, rows: rowsOf(group), total: first?.groups[group]?.total ?? 0}))
    .filter(section => section.total > 0);
  const nothing = results.isSuccess && sections.length === 0;

  const renderRow = (row: Row, onPress = row.go) => (
    <TouchableOpacity
      key={row.key}
      accessibilityRole="button"
      accessibilityLabel={row.title}
      style={styles.row}
      onPress={onPress}>
      <View style={styles.rowIcon}>
        <Ionicons name={ICONS[row.group]} size={20} color={colors.primaryDark} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {row.title}
        </Text>
        {row.lines.map(line => (
          <Text key={line} style={styles.rowLine} numberOfLines={1}>
            {line}
          </Text>
        ))}
      </View>
    </TouchableOpacity>
  );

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
            accessibilityLabel={t('search.box.label')}
            placeholder={t('search.box.placeholder')}
            placeholderTextColor={colors.faint}
            value={text}
            maxLength={MAX_SEARCH}
            returnKeyType="search"
            autoFocus={!searching}
            autoCorrect={false}
            autoCapitalize="none"
            style={styles.searchInput}
            onChangeText={setText}
            onSubmitEditing={() => submit(text)}
          />
          {text !== '' && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('search.box.clear')}
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
              onPress={() => {
                setText('');
                setTyped('');
                setQ('');
              }}>
              <Ionicons name="close-circle" size={20} color={colors.faint} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {searching && !suggesting && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipBar} contentContainerStyle={styles.chips}>
          {SEARCH_TYPES.map(item => (
            <TouchableOpacity
              key={item}
              accessibilityRole="button"
              accessibilityState={{selected: type === item}}
              style={[styles.chip, type === item && styles.chipOn]}
              onPress={() => setType(item)}>
              <Text style={[styles.chipText, type === item && styles.chipTextOn]}>
                {t(`search.types.${item}`)}
                {item !== 'all' && counts[item] !== undefined ? ` ${counts[item]}` : ''}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {suggesting ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
          {typed.length >= MIN_SEARCH ? (
            <>
              <TouchableOpacity accessibilityRole="button" style={styles.row} onPress={() => submit(typed)}>
                <View style={styles.rowIcon}>
                  <Ionicons name="search" size={20} color={colors.primaryDark} />
                </View>
                <Text style={[styles.rowTitle, styles.flex]} numberOfLines={1}>
                  {t('search.box.searchFor', {q: typed})}
                </Text>
              </TouchableOpacity>
              {(suggestions.data ?? []).map(item => {
                const target = suggestionTarget(item);
                return renderRow(
                  {
                    key: `s-${item.type}-${item.id}`,
                    group: item.type,
                    title: item.label,
                    lines: [[t(`search.types.${item.type}`), item.subtitle].filter(Boolean).join(' · ')],
                    go: () => undefined,
                  },
                  () => (target ? navigation.navigate(target[0], target[1]) : submit(item.label)),
                );
              })}
            </>
          ) : (
            <>
              <Text style={styles.hint}>{t('search.hint', {min: MIN_SEARCH})}</Text>
              <RecentSearches onPick={submit} />
              {(popular.data?.length ?? 0) > 0 && (
                <View style={styles.popular}>
                  <Text style={styles.sectionTitle}>{t('search.popular')}</Text>
                  <View style={styles.popularChips}>
                    {popular.data?.map(item => (
                      <TouchableOpacity
                        key={item.keyword}
                        accessibilityRole="button"
                        accessibilityLabel={item.keyword}
                        style={styles.keywordChip}
                        onPress={() => submit(item.keyword)}>
                        <Text style={styles.keyword}>{item.keyword}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
            </>
          )}
        </ScrollView>
      ) : results.isLoading ? (
        <ActivityIndicator size={30} color={colors.primary} style={styles.loading} />
      ) : results.isError ? (
        <View>
          <ErrorText message={t('search.failed')} />
          <TouchableOpacity accessibilityRole="button" onPress={() => results.refetch()}>
            <Text style={styles.more}>{t('common.retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : nothing ? (
        <EmptyState icon="search-outline" text={`${t('search.empty', {q})}\n${t('search.emptyHint')}`} />
      ) : (
        <FlatList
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.body}
          data={sections}
          keyExtractor={section => section.group}
          renderItem={({item: section}) => (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.sectionTitle}>{t(`search.types.${section.group}`)}</Text>
                <Text style={styles.rowLine}>{t('search.count', {count: section.total})}</Text>
              </View>
              {section.rows.map(row => renderRow(row))}
              {type === 'all' && section.total > section.rows.length && (
                <TouchableOpacity accessibilityRole="button" onPress={() => setType(section.group)}>
                  <Text style={styles.more}>{t('search.seeAll', {count: section.total})}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          ListFooterComponent={
            results.hasNextPage ? (
              <TouchableOpacity
                accessibilityRole="button"
                disabled={results.isFetchingNextPage}
                onPress={() => results.fetchNextPage()}>
                <Text style={styles.more}>{t('search.more')}</Text>
              </TouchableOpacity>
            ) : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.surface},
  flex: {flex: 1},
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 40,
    paddingHorizontal: 8,
    paddingBottom: 6,
    backgroundColor: '#fff',
  },
  back: {width: 40, height: 40, alignItems: 'center', justifyContent: 'center'},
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
  chipBar: {flexGrow: 0, backgroundColor: '#fff'},
  chips: {gap: 8, paddingHorizontal: 12, paddingVertical: 8},
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: '#E4E6EB',
  },
  chipOn: {backgroundColor: colors.tint},
  chipText: {color: colors.text, fontWeight: '600', fontSize: 13},
  chipTextOn: {color: colors.primary, fontWeight: '700'},
  body: {paddingTop: 8, paddingBottom: 24},
  hint: {color: colors.faint, fontSize: 13, textAlign: 'center', marginVertical: 10},
  loading: {marginTop: 40},
  card: {
    marginHorizontal: 12,
    marginBottom: 12,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    paddingBottom: 4,
  },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
  },
  sectionTitle: {fontSize: 16, fontWeight: '800', color: colors.text},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 9},
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {color: colors.text, fontSize: 15, fontWeight: '600'},
  rowLine: {color: colors.muted, fontSize: 12},
  popular: {marginHorizontal: 15, gap: 8},
  popularChips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  keywordChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  keyword: {fontSize: 13, color: colors.text},
  more: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    color: colors.primary,
    fontWeight: '700',
  },
});
