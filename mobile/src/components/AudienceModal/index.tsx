import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Modal, Pressable, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useQueryClient} from '@tanstack/react-query';
import {AUDIENCES, PostAudience, tripsApi} from '../../api';
import {queryKeys} from '../../hooks/queries';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {errorText} from '../../lib/apiClient';
import {colors, radius, shadow} from '../../lib/theme';

export const AUDIENCE_ICON: Record<PostAudience, string> = {
  public: 'earth',
  followers: 'people',
  only_me: 'lock-closed',
};

// The three choices of "who can see this post", like Facebook's audience selector.
export function AudienceOptions({
  value,
  onChange,
}: {
  value: PostAudience;
  onChange: (audience: PostAudience) => void;
}) {
  const {t} = useTranslation();
  return (
    <View style={styles.options}>
      {AUDIENCES.map(audience => (
        <TouchableOpacity
          key={audience}
          accessibilityRole="radio"
          accessibilityLabel={t(`trips.audience.${audience}`)}
          accessibilityState={{selected: value === audience}}
          style={[styles.option, value === audience && styles.optionOn]}
          onPress={() => onChange(audience)}>
          <Ionicons
            name={AUDIENCE_ICON[audience]}
            size={20}
            color={value === audience ? colors.primary : colors.muted}
          />
          <View style={styles.flex}>
            <Text style={styles.optionTitle}>
              {t(`trips.audience.${audience}`)}
            </Text>
            <Text style={styles.optionHint}>
              {t(`trips.audience.${audience}Hint`)}
            </Text>
          </View>
          <Ionicons
            name={value === audience ? 'radio-button-on' : 'radio-button-off'}
            size={20}
            color={value === audience ? colors.primary : colors.faint}
          />
        </TouchableOpacity>
      ))}
    </View>
  );
}

interface Props {
  tripId: string;
  current: PostAudience;
  visible: boolean;
  onClose: () => void;
  onChanged?: (audience: PostAudience) => void;
}

// Change only who sees a post that is already shared (owner only).
export default function AudienceModal({tripId, current, visible, onClose, onChanged}: Props) {
  const {t} = useTranslation();
  const qc = useQueryClient();
  const [choice, setChoice] = useState<PostAudience>(current);

  const save = useApiMutation(() => tripsApi.setPostAudience(tripId, choice), {
    onSuccess: result => {
      qc.setQueryData(queryKeys.tripPost(tripId), result);
      qc.invalidateQueries({queryKey: queryKeys.publicTrips});
      onChanged?.(choice);
      alert.success(t('common.success'), t('trips.audience.saved'));
      onClose();
    },
    onError: e => alert.error(t('trips.audience.failed'), errorText(e)),
  });

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <Pressable onPress={onClose} style={styles.backdrop} />
      <View style={styles.center} pointerEvents="box-none">
        <View style={[styles.card, shadow]}>
          <Text style={styles.title}>{t('trips.audience.title')}</Text>
          <AudienceOptions value={choice} onChange={setChoice} />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('trips.audience.save')}
            disabled={save.isPending || choice === current}
            style={[styles.primary, (save.isPending || choice === current) && styles.disabled]}
            onPress={() => save.mutate()}>
            <Text style={styles.primaryText}>
              {t(save.isPending ? 'trips.audience.saving' : 'trips.audience.save')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.close} onPress={onClose}>
            <Text style={styles.closeText}>{t('common.close')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.5)'},
  center: {flex: 1, justifyContent: 'center', padding: 22},
  card: {backgroundColor: '#fff', borderRadius: radius.lg, padding: 22, gap: 12},
  title: {color: colors.text, fontWeight: '700', fontSize: 18, textAlign: 'center'},
  options: {gap: 8},
  flex: {flex: 1},
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  optionOn: {borderColor: colors.primary, backgroundColor: colors.tint},
  optionTitle: {color: colors.text, fontWeight: '700', fontSize: 14},
  optionHint: {color: colors.muted, fontSize: 12},
  primary: {
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {color: '#fff', fontWeight: '700'},
  disabled: {opacity: 0.5},
  close: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {color: colors.primary, fontWeight: '700'},
});
