import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useQueryClient} from '@tanstack/react-query';
import {MAX_TRIP_DESCRIPTION, tripsApi} from '../../api';
import {queryKeys} from '../../hooks/queries';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {colors, radius} from '../../lib/theme';
import {ErrorText} from '..';

// The short description of a trip (what the global search also looks in). Everybody who can open the
// trip reads it; only the owner writes or changes it. A blank text removes it.
export default function TripDescription({
  tripId,
  description = '',
  canEdit,
}: {
  tripId: string;
  description?: string;
  canEdit: boolean;
}) {
  const {t} = useTranslation();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(description);
  const save = useApiMutation(() => tripsApi.setDescription(tripId, text), {
    onSuccess: () => {
      setEditing(false);
      alert.success(t('common.success'), t('trips.description.saved'));
      qc.invalidateQueries({queryKey: queryKeys.trip(tripId)});
    },
  });

  if (!editing && !description && !canEdit) {
    return null;
  }
  if (!editing) {
    return (
      <View style={styles.card}>
        <View style={styles.flex}>
          <Text style={styles.title}>{t('trips.description.title')}</Text>
          <Text style={description ? styles.text : styles.empty}>
            {description || t('trips.description.empty')}
          </Text>
        </View>
        {canEdit && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('trips.description.edit')}
            hitSlop={8}
            onPress={() => {
              setText(description);
              setEditing(true);
            }}>
            <Ionicons name="create-outline" size={20} color={colors.muted} />
          </TouchableOpacity>
        )}
      </View>
    );
  }
  return (
    <View style={styles.card}>
      <View style={styles.flex}>
        <Text style={styles.title}>{t('trips.description.title')}</Text>
        <TextInput
          accessibilityLabel={t('trips.description.title')}
          multiline
          value={text}
          maxLength={MAX_TRIP_DESCRIPTION}
          placeholder={t('trips.description.placeholder')}
          placeholderTextColor={colors.faint}
          style={styles.input}
          onChangeText={setText}
        />
        <ErrorText message={save.errorMessage} />
        <View style={styles.actions}>
          <Text style={styles.count}>{`${text.length}/${MAX_TRIP_DESCRIPTION}`}</Text>
          <TouchableOpacity accessibilityRole="button" disabled={save.isPending} onPress={() => setEditing(false)}>
            <Text style={styles.cancel}>{t('common.cancel')}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" disabled={save.isPending} onPress={() => save.mutate()}>
            <Text style={styles.save}>{t('trips.description.save')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 10,
    marginHorizontal: 15,
    marginTop: 12,
    padding: 14,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
  },
  flex: {flex: 1},
  title: {fontSize: 13, fontWeight: '700', color: colors.body},
  text: {marginTop: 4, color: colors.text, fontSize: 14, lineHeight: 20},
  empty: {marginTop: 4, color: colors.faint, fontSize: 14},
  input: {
    marginTop: 6,
    minHeight: 70,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    textAlignVertical: 'top',
  },
  actions: {flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 16, marginTop: 8},
  count: {flex: 1, color: colors.faint, fontSize: 12},
  cancel: {color: colors.muted, fontWeight: '600'},
  save: {color: colors.primary, fontWeight: '700'},
});
