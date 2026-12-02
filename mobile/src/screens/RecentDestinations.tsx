import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useNavigation} from '@react-navigation/native';
import {useQueryClient} from '@tanstack/react-query';
import {RecentDestination, recentApi} from '../api';
import {BackPill, ConfirmModal} from '../components';
import EmptyState from '../components/EmptyState';
import ErrorText from '../components/ErrorText';
import {queryKeys, useRecentDestinations} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {formatDate} from '../lib/date';
import {colors, radius, shadow} from '../lib/theme';

// The destinations the user opened lately, newest visit first. Private: the server only ever answers
// with the caller's own list. Each entry can be removed, or the whole history cleared.
export default function RecentDestinations() {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const qc = useQueryClient();
  const query = useRecentDestinations();
  const [clearing, setClearing] = useState(false);
  const items = query.data?.items ?? [];

  const refresh = () =>
    qc.invalidateQueries({queryKey: queryKeys.recentDestinations});

  const remove = useApiMutation(
    (item: RecentDestination) => recentApi.remove(item.id),
    {
      onSuccess: refresh,
      onError: () => {
        alert.error(t('common.failed'), t('recent.deleteFailed'));
        refresh(); // it may be gone already
      },
    },
  );
  const clear = useApiMutation(() => recentApi.clear(), {
    onSuccess: () => {
      setClearing(false);
      alert.success(t('common.success'), t('recent.cleared'));
      refresh();
    },
    onError: () => {
      setClearing(false);
      alert.error(t('common.failed'), t('recent.deleteFailed'));
    },
  });

  return (
    <View style={styles.container}>
      <BackPill onPress={() => navigation.goBack()} />
      <Text style={styles.title}>{t('recent.title')}</Text>
      <Text style={styles.subtitle}>{t('recent.subtitle')}</Text>
      {items.length > 0 && (
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.clear}
          onPress={() => setClearing(true)}>
          <Ionicons name="trash-outline" size={16} color={colors.danger} />
          <Text style={styles.clearText}>{t('recent.clearAll')}</Text>
        </TouchableOpacity>
      )}
      {query.isLoading ? (
        <ActivityIndicator
          size={30}
          color={colors.primary}
          style={styles.loading}
        />
      ) : query.isError && items.length === 0 ? (
        <ErrorText message={t('recent.error')} />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          data={items}
          keyExtractor={item => item.id}
          ListEmptyComponent={
            <View>
              <EmptyState icon="time-outline" text={t('recent.empty')} />
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.more}
                onPress={() => navigation.navigate('Tabs', {screen: 'Explore'})}>
                <Text style={styles.moreText}>{t('recent.goExplore')}</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({item}) => (
            <View style={styles.card}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.cardBody}
                onPress={() =>
                  navigation.navigate('DestinationReviews', {
                    destination: item.destination,
                  })
                }>
                <View style={styles.row}>
                  <Ionicons name="location" size={16} color={colors.primary} />
                  <Text style={styles.name} numberOfLines={1}>
                    {item.destination}
                  </Text>
                </View>
                <Text style={styles.meta}>
                  {t('recent.viewedAt', {
                    date: formatDate(item.viewedAt, i18n.language),
                  })}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('recent.remove', {
                  place: item.destination,
                })}
                hitSlop={8}
                onPress={() => remove.mutate(item)}>
                <Ionicons name="close" size={20} color={colors.muted} />
              </TouchableOpacity>
            </View>
          )}
        />
      )}

      <ConfirmModal
        visible={clearing}
        title={t('recent.clearTitle')}
        confirmText={t('recent.clearAction')}
        onCancel={() => setClearing(false)}
        onConfirm={() => clear.mutate()}>
        <Text style={styles.confirmText}>{t('recent.clearText')}</Text>
      </ConfirmModal>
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
    marginTop: 4,
  },
  subtitle: {
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
    marginHorizontal: 24,
    marginTop: 4,
    marginBottom: 10,
  },
  clear: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 6,
    marginHorizontal: 15,
    marginBottom: 6,
  },
  clearText: {color: colors.danger, fontWeight: '700'},
  loading: {marginTop: 40},
  list: {paddingHorizontal: 15, paddingBottom: 110, gap: 10},
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  cardBody: {flex: 1, gap: 4},
  row: {flexDirection: 'row', alignItems: 'center', gap: 6},
  name: {flex: 1, fontSize: 16, fontWeight: '700', color: colors.text},
  meta: {fontSize: 13, color: colors.muted},
  confirmText: {textAlign: 'center', color: colors.muted},
  more: {alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 20},
  moreText: {color: colors.primary, fontWeight: '700'},
});
