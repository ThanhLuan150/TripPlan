import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useQueryClient} from '@tanstack/react-query';
import {COPILOT_MAX_TITLE, CopilotConversation, travelAssistantApi} from '../../api';
import {queryKeys, useCopilotConversations} from '../../hooks/queries';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {formatDate} from '../../lib/date';
import {colors, radius} from '../../lib/theme';
import ConfirmModal from '../ConfirmModal';
import EmptyState from '../EmptyState';
import FieldError from '../FieldError';

interface Props {
  tripId: string;
  open: boolean;
  currentId: string | null;
  onClose: () => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRenamed: (id: string, title: string) => void;
  onDeleted: (id: string) => void;
}

// Side panel with the conversations about THIS trip: open one, rename one, delete one (asked first, in the app's own
// dialog), or start a new one.
export default function CopilotHistory({tripId, open, currentId, onClose, onSelect, onNew, onRenamed, onDeleted}: Props) {
  const {t, i18n} = useTranslation();
  const qc = useQueryClient();
  const conversations = useCopilotConversations(tripId, open);
  const [renaming, setRenaming] = useState<CopilotConversation | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  const refresh = () => qc.invalidateQueries({queryKey: queryKeys.copilotConversations(tripId)});

  const rename = useApiMutation(({id, title}: {id: string; title: string}) => travelAssistantApi.rename(id, title), {
    onSuccess: saved => {
      void refresh();
      onRenamed(saved.id, saved.title);
      setRenaming(null);
    },
    onError: () => setError(t('copilot.rename.failed')),
  });

  const remove = useApiMutation(travelAssistantApi.remove, {
    onSuccess: (_res, id) => {
      void refresh();
      alert.success(t('common.success'), t('copilot.delete.done'));
      onDeleted(id);
    },
    onError: () => alert.error(t('common.failed'), t('copilot.delete.failed')),
  });

  const startRename = (item: CopilotConversation) => {
    setRenaming(item);
    setDraft(item.title);
    setError('');
  };

  const saveRename = () => {
    const title = draft.trim();
    if (!title) {
      setError(t('copilot.rename.empty'));
    } else if (title.length > COPILOT_MAX_TITLE) {
      setError(t('copilot.rename.tooLong', {max: COPILOT_MAX_TITLE}));
    } else if (renaming) {
      setError('');
      rename.mutate({id: renaming.id, title});
    }
  };

  const askDelete = (item: CopilotConversation) =>
    alert.confirm({
      title: t('copilot.delete.title'),
      message: t('copilot.delete.text', {title: item.title || t('copilot.untitled')}),
      confirmText: t('common.delete'),
      destructive: true,
      onConfirm: () => remove.mutate(item.id),
    });

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.panel}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('copilot.history')}</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={colors.muted} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.85} style={styles.newButton} onPress={onNew}>
            <Ionicons name="add" size={20} color="#fff" />
            <Text style={styles.newText}>{t('copilot.newConversation')}</Text>
          </TouchableOpacity>
          {conversations.isLoading ? (
            <ActivityIndicator color={colors.primary} style={styles.loading} />
          ) : conversations.isError ? (
            <View accessibilityRole="alert">
              <EmptyState icon="alert-circle-outline" text={t('copilot.historyFailed')} />
              <TouchableOpacity accessibilityRole="button" style={styles.retry} onPress={() => conversations.refetch()}>
                <Text style={styles.retryText}>{t('copilot.retry')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={conversations.data ?? []}
              keyExtractor={item => item.id}
              contentContainerStyle={styles.list}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={<EmptyState icon="chatbubbles-outline" text={t('copilot.noHistory')} />}
              renderItem={({item}) => {
                const active = item.id === currentId;
                const name = item.title || t('copilot.untitled');
                return (
                  <View style={[styles.item, active && styles.itemActive]}>
                    <TouchableOpacity accessibilityRole="button" style={styles.itemBody} onPress={() => onSelect(item.id)}>
                      <Text numberOfLines={1} style={[styles.itemTitle, active && styles.itemTitleActive]}>
                        {name}
                      </Text>
                      <Text style={styles.itemDate}>
                        {t('copilot.messageCount', {count: item.messageCount})} ·{' '}
                        {formatDate(item.updatedAt ?? item.createdAt, i18n.language)}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={t('copilot.rename.open', {name})}
                      style={styles.action}
                      onPress={() => startRename(item)}
                      hitSlop={8}>
                      <Ionicons name="create-outline" size={18} color={colors.faint} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={t('copilot.delete.open', {name})}
                      style={styles.action}
                      onPress={() => askDelete(item)}
                      hitSlop={8}>
                      <Ionicons name="trash-outline" size={18} color={colors.faint} />
                    </TouchableOpacity>
                  </View>
                );
              }}
            />
          )}
        </View>
      </View>
      <ConfirmModal
        visible={renaming !== null}
        title={t('copilot.rename.title')}
        confirmText={t('copilot.rename.save')}
        onCancel={() => setRenaming(null)}
        onConfirm={saveRename}>
        <TextInput
          accessibilityLabel={t('copilot.rename.field')}
          value={draft}
          onChangeText={setDraft}
          autoFocus
          style={[styles.input, !!error && styles.invalid]}
        />
        <FieldError message={error} />
      </ConfirmModal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, flexDirection: 'row', justifyContent: 'flex-end'},
  backdrop: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.3)'},
  panel: {
    width: '86%',
    maxWidth: 340,
    backgroundColor: '#fff',
    paddingTop: 44,
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {color: colors.text, fontSize: 17, fontWeight: '700'},
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    margin: 14,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  newText: {color: '#fff', fontWeight: '700'},
  loading: {marginTop: 24},
  retry: {alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8},
  retryText: {color: colors.primaryDark, fontWeight: '700'},
  list: {paddingHorizontal: 10, paddingBottom: 24},
  item: {flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, marginBottom: 4},
  itemActive: {backgroundColor: colors.tint, borderWidth: 1, borderColor: '#B8EFEA'},
  itemBody: {flex: 1, paddingVertical: 11, paddingLeft: 12},
  itemTitle: {color: colors.text, fontSize: 14, fontWeight: '600'},
  itemTitleActive: {color: colors.primaryDeep},
  itemDate: {color: colors.faint, fontSize: 12, marginTop: 2},
  action: {paddingVertical: 12, paddingHorizontal: 8},
  input: {
    height: 46,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 12,
    marginBottom: 12,
    paddingLeft: 14,
    color: colors.text,
  },
  invalid: {borderColor: colors.error},
});
