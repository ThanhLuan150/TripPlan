import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useQueryClient} from '@tanstack/react-query';
import {SearchHistoryEntry, searchHistoryApi} from '../api';
import {queryKeys, useSearchHistory} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {colors, radius} from '../lib/theme';
import ConfirmModal from './ConfirmModal';

// The keywords the user searched lately (private, newest first). Tap one to search it again, remove
// one, or clear them all. Nothing shows while there is no history (or it cannot be loaded): the
// search works without it.
export default function RecentSearches({
  onPick,
}: {
  onPick: (keyword: string) => void;
}) {
  const {t} = useTranslation();
  const qc = useQueryClient();
  const query = useSearchHistory();
  const [clearing, setClearing] = useState(false);
  const items = query.data?.items ?? [];

  const refresh = () =>
    qc.invalidateQueries({queryKey: queryKeys.searchHistory});

  const remove = useApiMutation(
    (item: SearchHistoryEntry) => searchHistoryApi.remove(item.id),
    {
      onSuccess: refresh,
      onError: () => {
        alert.error(t('common.failed'), t('trips.searchHistoryFailed'));
        refresh(); // it may be gone already
      },
    },
  );
  const clear = useApiMutation(() => searchHistoryApi.clear(), {
    onSuccess: () => {
      setClearing(false);
      alert.success(t('common.success'), t('trips.searchHistoryCleared'));
      refresh();
    },
    onError: () => {
      setClearing(false);
      alert.error(t('common.failed'), t('trips.searchHistoryFailed'));
    },
  });

  if (items.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.head}>
        <Text style={styles.title}>{t('trips.searchHistoryTitle')}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.searchHistoryClearAll')}
          hitSlop={8}
          disabled={clear.isPending}
          onPress={() => setClearing(true)}>
          <Text style={styles.clearAll}>{t('trips.searchHistoryClearAll')}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.chips}>
        {items.map(item => (
          <View key={item.id} style={styles.chip}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('trips.searchHistoryUse', {
                keyword: item.keyword,
              })}
              style={styles.chipText}
              onPress={() => onPick(item.keyword)}>
              <Text style={styles.keyword} numberOfLines={1}>
                {item.keyword}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('trips.searchHistoryRemove', {
                keyword: item.keyword,
              })}
              hitSlop={8}
              onPress={() => remove.mutate(item)}>
              <Ionicons name="close" size={16} color={colors.muted} />
            </TouchableOpacity>
          </View>
        ))}
      </View>

      <ConfirmModal
        visible={clearing}
        title={t('trips.searchHistoryClearTitle')}
        confirmText={t('trips.searchHistoryClearAction')}
        onCancel={() => setClearing(false)}
        onConfirm={() => clear.mutate()}>
        <Text style={styles.confirmText}>
          {t('trips.searchHistoryClearText')}
        </Text>
      </ConfirmModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {marginHorizontal: 15, marginBottom: 10, gap: 8},
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {fontSize: 13, fontWeight: '700', color: colors.body},
  clearAll: {fontSize: 12, fontWeight: '600', color: colors.danger},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipText: {flexShrink: 1},
  keyword: {fontSize: 13, color: colors.text},
  confirmText: {textAlign: 'center', color: colors.muted},
});
