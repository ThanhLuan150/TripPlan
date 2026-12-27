import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {landmarkApi, SavedLandmark} from '../api';
import {BackPill, ConfirmModal, Loading} from '../components';
import {Button} from '../components/DisruptionParts';
import {Confidence, LandmarkDetails, styles} from '../components/LandmarkParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {landmarkError} from '../lib/landmark';
import {colors, shadow} from '../lib/theme';

// AI-014: the personal collection; a landmark opens in place.
export default function LandmarkSaved() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const client = useQueryClient();
  const saved = useQuery({queryKey: queryKeys.landmarkSaved, queryFn: () => landmarkApi.saved()});
  const [opened, setOpened] = useState<string>();
  const [removing, setRemoving] = useState<SavedLandmark>();
  const remove = useApiMutation((id: string) => landmarkApi.unsave(id), {
    onSuccess: () => client.invalidateQueries({queryKey: queryKeys.landmarks}),
    onError: e => alert.error(t(landmarkError(e).key)),
  });

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('landmarks.saved.title')}</Text>
        {saved.isLoading && <Loading />}
        {saved.isError && (
          <>
            <Text style={styles.error}>{t(landmarkError(saved.error).key)}</Text>
            <Button outline label={t('landmarks.retry')} onPress={() => saved.refetch()} />
          </>
        )}
        {saved.data?.length === 0 && <Text style={styles.muted}>{t('landmarks.saved.empty')}</Text>}
        {saved.data?.map(item => (
          <View key={item.id}>
            <View style={[styles.card, styles.row, shadow]}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{expanded: opened === item.id}}
                style={styles.flex}
                onPress={() => setOpened(opened === item.id ? undefined : item.id)}>
                <Text style={styles.name}>{item.landmarkName}</Text>
                <Text style={styles.muted}>{item.location}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('landmarks.saved.removeNamed', {name: item.landmarkName})}
                style={styles.icon}
                onPress={() => setRemoving(item)}>
                <Ionicons name="trash-outline" size={20} color={colors.error} />
              </TouchableOpacity>
            </View>
            {opened === item.id && (
              <>
                <Confidence landmark={item} />
                <LandmarkDetails landmark={item} />
              </>
            )}
          </View>
        ))}
      </ScrollView>
      <ConfirmModal
        visible={!!removing}
        title={t('landmarks.saved.removeTitle')}
        confirmText={t('landmarks.saved.removeConfirm')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          remove.mutate(removing!.id);
          setRemoving(undefined);
        }}>
        <Text style={styles.muted}>{t('landmarks.saved.removeText', {name: removing?.landmarkName})}</Text>
      </ConfirmModal>
    </View>
  );
}
