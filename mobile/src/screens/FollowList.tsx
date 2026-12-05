import {useTranslation} from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {BackHeader, ErrorText} from '../components';
import EmptyState from '../components/EmptyState';
import PersonRow from '../components/PersonRow';
import {FollowKind} from '../api';
import {queryKeys, useCommunityUser, useFollows} from '../hooks/queries';
import {usePersonToggle} from '../hooks/usePersonToggle';
import {colors, radius} from '../lib/theme';

// Who follows an account, or whom it follows (id can be "me"). Opened by tapping the numbers on a
// profile; the two tabs switch between the lists.
export default function FollowList() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {id, kind} = useRoute<any>().params as {id: string; kind: FollowKind};
  const profile = useCommunityUser(id).data;
  const query = useFollows(id, kind);
  const toggle = usePersonToggle(queryKeys.follows(id, kind));
  const items = query.data?.pages.flatMap(page => page.items) ?? [];

  const tab = (target: FollowKind) => {
    const count =
      target === 'followers' ? profile?.followersCount : profile?.followingCount;
    const active = target === kind;
    return (
      <TouchableOpacity
        key={target}
        accessibilityRole="tab"
        accessibilityState={{selected: active}}
        style={[styles.tab, active && styles.tabOn]}
        onPress={() => !active && navigation.replace('FollowList', {id, kind: target})}>
        <Text style={[styles.tabText, active && styles.tabTextOn]}>
          {t(`community.${target}`)}
          {count === undefined ? '' : ` (${count})`}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <BackHeader
        title={
          profile?.isSelf
            ? t('community.mine')
            : profile?.fullname ?? t('community.title')
        }
        onBack={() => navigation.goBack()}
      />
      <View style={styles.tabs}>
        {tab('followers')}
        {tab('following')}
      </View>
      {query.isLoading ? (
        <ActivityIndicator size={30} color={colors.primary} style={styles.loading} />
      ) : query.isError ? (
        <View>
          <ErrorText message={t('community.follows.failed')} />
          <TouchableOpacity onPress={() => query.refetch()}>
            <Text style={styles.more}>{t('common.retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          style={styles.card}
          data={items}
          keyExtractor={item => item.id}
          ListEmptyComponent={
            <EmptyState
              icon="people-outline"
              text={t(`community.follows.empty_${kind}`)}
            />
          }
          renderItem={({item}) => (
            <PersonRow
              item={item}
              busy={toggle.isPending && toggle.variables?.id === item.id}
              onOpen={() => navigation.navigate('UserProfile', {id: item.id})}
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
      )}
      <ErrorText message={toggle.errorMessage} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.surface},
  tabs: {flexDirection: 'row', marginHorizontal: 12, marginTop: 4},
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabOn: {borderBottomColor: colors.primary},
  tabText: {color: colors.body, fontWeight: '600', fontSize: 14},
  tabTextOn: {color: colors.primary, fontWeight: '700'},
  card: {
    marginHorizontal: 12,
    marginTop: 8,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
  },
  loading: {marginTop: 40},
  more: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    color: colors.primary,
    fontWeight: '700',
  },
});
