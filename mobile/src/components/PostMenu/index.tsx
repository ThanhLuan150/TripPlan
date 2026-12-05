import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Modal, Pressable, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useQueryClient} from '@tanstack/react-query';
import {PostAudience, PublicTripCard, tripsApi} from '../../api';
import {queryKeys} from '../../hooks/queries';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {errorText} from '../../lib/apiClient';
import {colors, radius, shadow} from '../../lib/theme';
import {useAuth} from '../../store/session';
import AudienceModal from '../AudienceModal';
import ConfirmModal from '../ConfirmModal';
import ReportPostModal from '../ReportPostModal';
import SharePostModal from '../SharePostModal';

interface Props {
  item: PublicTripCard;
  audience: PostAudience;
  onAudience: (audience: PostAudience) => void;
}

type Dialog = 'edit' | 'audience' | 'remove' | 'report' | null;

// The "..." of a post, like Facebook. The owner edits the post, changes who sees it or deletes it; anybody
// else saves it or reports it. Who owns the post comes from the server (`mine`).
export default function PostMenu({item, audience, onAudience}: Props) {
  const {t} = useTranslation();
  const {user} = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [saved, setSaved] = useState(Boolean(item.saved));
  const mine = Boolean(item.mine);

  const choose = (next: Dialog) => {
    setOpen(false);
    setDialog(next);
  };

  const toggleSave = useApiMutation(
    () => (saved ? tripsApi.unsavePost(item._id) : tripsApi.savePost(item._id)),
    {
      onSuccess: result => {
        setSaved(result.saved);
        setOpen(false);
        qc.invalidateQueries({queryKey: queryKeys.savedPosts});
      },
      onError: e => alert.error(t('trips.savePostFailed'), errorText(e)),
    },
  );

  const remove = useApiMutation(() => tripsApi.removePost(item._id), {
    onSuccess: () => {
      qc.invalidateQueries({queryKey: queryKeys.publicTrips});
      qc.invalidateQueries({queryKey: queryKeys.tripVisibility(item._id)});
      alert.success(t('common.success'), t('trips.postRemovedOk'));
    },
    onError: e => alert.error(t('trips.postRemoveFailed'), errorText(e)),
  });

  const row = (
    icon: string,
    label: string,
    onPress: () => void,
    danger = false,
  ) => (
    <TouchableOpacity
      key={label}
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      style={styles.row}
      onPress={onPress}>
      <Ionicons name={icon} size={20} color={danger ? colors.error : colors.text} />
      <Text style={[styles.rowText, danger && styles.danger]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('trips.postMenu.open')}
        hitSlop={8}
        style={styles.button}
        onPress={() => setOpen(true)}>
        <Ionicons name="ellipsis-horizontal" size={20} color={colors.muted} />
      </TouchableOpacity>

      <Modal animationType="fade" transparent visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable onPress={() => setOpen(false)} style={styles.backdrop} />
        <View style={styles.sheetWrap} pointerEvents="box-none">
          <View style={[styles.sheet, shadow]}>
            {mine ? (
              <>
                {row('create-outline', t('trips.postMenu.edit'), () => choose('edit'))}
                {row('people-outline', t('trips.postMenu.audience'), () => choose('audience'))}
                {row('trash-outline', t('trips.postMenu.delete'), () => choose('remove'), true)}
              </>
            ) : (
              <>
                {!!user &&
                  row(
                    saved ? 'bookmark' : 'bookmark-outline',
                    t(saved ? 'trips.postMenu.unsave' : 'trips.postMenu.save'),
                    () => toggleSave.mutate(),
                  )}
                {!!user &&
                  row('flag-outline', t('trips.postMenu.report'), () => choose('report'))}
              </>
            )}
          </View>
        </View>
      </Modal>

      {dialog === 'edit' && (
        <SharePostModal tripId={item._id} visible onClose={() => setDialog(null)} />
      )}
      {dialog === 'audience' && (
        <AudienceModal
          tripId={item._id}
          current={audience}
          visible
          onClose={() => setDialog(null)}
          onChanged={onAudience}
        />
      )}
      {dialog === 'report' && (
        <ReportPostModal tripId={item._id} visible onClose={() => setDialog(null)} />
      )}
      <ConfirmModal
        visible={dialog === 'remove'}
        title={t('trips.postRemoveConfirm')}
        confirmText={t('trips.postRemove')}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null);
          remove.mutate();
        }}>
        <Text style={styles.hint}>{t('trips.postRemoveText')}</Text>
      </ConfirmModal>
    </>
  );
}

const styles = StyleSheet.create({
  button: {padding: 6, borderRadius: radius.pill},
  backdrop: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.5)'},
  sheetWrap: {flex: 1, justifyContent: 'flex-end'},
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: 12,
    paddingBottom: 24,
  },
  row: {flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14},
  rowText: {fontSize: 15, fontWeight: '600', color: colors.text},
  danger: {color: colors.error},
  hint: {color: colors.body, fontSize: 13},
});
