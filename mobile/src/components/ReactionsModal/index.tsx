import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {useInfiniteQuery} from '@tanstack/react-query';
import {ReactionPerson, tripsApi} from '../../api';
import {
  REACTION_EMOJI,
  REACTIONS,
  ReactionCounts,
  ReactionType,
} from '../../lib/reactions';
import {colors, radius} from '../../lib/theme';

interface Props {
  tripId: string;
  counts: ReactionCounts;
  total: number;
  // the reaction whose people are listed first (undefined: everybody)
  initialTab?: ReactionType;
  onClose: () => void;
}

// Who reacted to a post, like Facebook's list: a tab per reaction (with its count) and each person with
// the reaction they chose. Anyone can read it.
export default function ReactionsModal({tripId, counts, total, initialTab, onClose}: Props) {
  const {t} = useTranslation();
  const [tab, setTab] = useState<ReactionType | undefined>(initialTab);
  const tabs = REACTIONS.filter(type => (counts[type] ?? 0) > 0);

  const list = useInfiniteQuery({
    queryKey: ['postReactions', tripId, tab ?? 'all'],
    initialPageParam: 1,
    queryFn: ({pageParam}) =>
      tripsApi.listReactions(tripId, {type: tab, page: pageParam}),
    getNextPageParam: last =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
  });
  const items: ReactionPerson[] =
    list.data?.pages.flatMap(page => page.items) ?? [];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('trips.reactions.listTitle')}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={onClose}>
              <Text style={styles.close}>✕</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.tabs}>
            {[undefined, ...tabs].map(type => (
              <TouchableOpacity
                key={type ?? 'all'}
                accessibilityRole="tab"
                accessibilityState={{selected: tab === type}}
                accessibilityLabel={
                  type ? t(`trips.reactions.${type}`) : t('trips.reactions.all')
                }
                onPress={() => setTab(type)}
                style={[styles.tab, tab === type && styles.tabOn]}>
                <Text style={[styles.tabText, tab === type && styles.tabTextOn]}>
                  {type
                    ? `${REACTION_EMOJI[type]} ${counts[type] ?? 0}`
                    : `${t('trips.reactions.all')} ${total}`}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {list.isLoading ? (
            <ActivityIndicator style={styles.pad} color={colors.primary} />
          ) : list.isError ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('common.retry')}
              onPress={() => list.refetch()}>
              <Text style={[styles.note, styles.pad]}>
                {t('trips.reactions.listFailed')} {t('common.retry')}
              </Text>
            </TouchableOpacity>
          ) : items.length === 0 ? (
            <Text style={[styles.note, styles.pad]}>
              {t('trips.reactions.empty')}
            </Text>
          ) : (
            <FlatList
              data={items}
              keyExtractor={(item, index) => `${item.author?.id ?? 'x'}-${index}`}
              renderItem={({item}) => (
                <View style={styles.row}>
                  {item.author?.image ? (
                    <Image source={{uri: item.author.image}} style={styles.avatar} />
                  ) : (
                    <View style={styles.avatar} />
                  )}
                  <Text style={styles.name} numberOfLines={1}>
                    {item.author?.fullname ?? t('trips.postCardAnonymous')}
                  </Text>
                  <Text style={styles.emoji}>{REACTION_EMOJI[item.type]}</Text>
                </View>
              )}
              ListFooterComponent={
                list.hasNextPage ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('trips.reactions.more')}
                    disabled={list.isFetchingNextPage}
                    onPress={() => list.fetchNextPage()}>
                    <Text style={[styles.note, styles.pad]}>
                      {t('trips.reactions.more')}
                    </Text>
                  </TouchableOpacity>
                ) : null
              }
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '75%',
    backgroundColor: colors.card,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
  },
  title: {fontSize: 17, fontWeight: '700', color: colors.text},
  close: {fontSize: 18, color: colors.muted, padding: 4},
  tabs: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 14},
  tab: {paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill},
  tabOn: {backgroundColor: colors.surface},
  tabText: {fontSize: 14, color: colors.muted},
  tabTextOn: {color: colors.primary, fontWeight: '700'},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  name: {flex: 1, fontSize: 15, fontWeight: '600', color: colors.text},
  emoji: {fontSize: 18},
  note: {textAlign: 'center', color: colors.muted, fontSize: 14},
  pad: {padding: 20},
});
