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
import PostCard from '../components/PostCard';
import {useCommunityUser, useUserPosts} from '../hooks/queries';
import {colors} from '../lib/theme';

// The public posts of one account (id can be "me"), opened by tapping the posts number on a
// profile. The same cards as the Explore tab.
export default function UserPosts() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {id} = useRoute<any>().params as {id: string};
  const profile = useCommunityUser(id).data;
  const query = useUserPosts(id);
  const items = query.data?.pages.flatMap(page => page.items) ?? [];

  return (
    <View style={styles.container}>
      <BackHeader
        title={
          profile && !profile.isSelf
            ? t('community.posts.titleOf', {name: profile.fullname})
            : t('community.posts.title')
        }
        onBack={() => navigation.goBack()}
      />
      {query.isLoading ? (
        <ActivityIndicator size={30} color={colors.primary} style={styles.loading} />
      ) : query.isError && items.length === 0 ? (
        <View>
          <ErrorText message={t('community.posts.failed')} />
          <TouchableOpacity onPress={() => query.refetch()}>
            <Text style={styles.more}>{t('common.retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          data={items}
          keyExtractor={item => item._id}
          ListEmptyComponent={
            <EmptyState icon="newspaper-outline" text={t('community.posts.empty')} />
          }
          renderItem={({item}) => <PostCard item={item} />}
          ListFooterComponent={
            query.hasNextPage ? (
              <TouchableOpacity
                accessibilityRole="button"
                disabled={query.isFetchingNextPage}
                onPress={() => query.fetchNextPage()}>
                <Text style={styles.more}>{t('trips.exploreMore')}</Text>
              </TouchableOpacity>
            ) : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.bg},
  loading: {marginTop: 40},
  list: {paddingHorizontal: 15, paddingBottom: 60, gap: 12},
  more: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    color: colors.primary,
    fontWeight: '700',
  },
});
