import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Image, PermissionsAndroid, Platform, ScrollView, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {Asset, ImagePickerResponse, launchCamera, launchImageLibrary} from 'react-native-image-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {landmarkApi} from '../api';
import {BackPill, ConfirmModal, Loading} from '../components';
import {Button} from '../components/DisruptionParts';
import {LinkRow} from '../components/FoodParts';
import {Disclaimer, styles} from '../components/LandmarkParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {formatDate} from '../lib/date';
import {landmarkError} from '../lib/landmark';
import {colors, shadow} from '../lib/theme';

// small enough to stay under the upload limit, large enough to recognise details
const PICK = {mediaType: 'photo' as const, quality: 0.8 as const, maxWidth: 1600, maxHeight: 1600};

// AI-014: photograph or pick a landmark, and see the earlier recognitions.
export default function Landmarks() {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const tripId = (useRoute<any>().params as {tripId?: string} | undefined)?.tripId;
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const list = useQuery({queryKey: queryKeys.landmarkHistory(page), queryFn: () => landmarkApi.history(page)});
  const [photo, setPhoto] = useState<Asset>();
  const [progress, setProgress] = useState(0);
  const [deleting, setDeleting] = useState<string>();
  const limits = list.data?.limits;

  const fail = (e: unknown) => {
    const {key, params} = landmarkError(e);
    alert.error(t(key, params ?? {}));
  };
  const refresh = () => client.invalidateQueries({queryKey: queryKeys.landmarks});
  const analyze = useApiMutation((asset: Asset) => landmarkApi.analyze(asset, tripId, setProgress), {
    onSuccess: detail => {
      setPhoto(undefined);
      client.setQueryData(queryKeys.landmarkRecognition(detail.recognition.id), detail);
      refresh();
      navigation.navigate('LandmarkResult', {id: detail.recognition.id});
    },
    onError: e => {
      fail(e);
      refresh();
    },
  });
  const remove = useApiMutation((id: string) => landmarkApi.remove(id), {onSuccess: refresh, onError: fail});

  const pick = async (source: (options: typeof PICK) => Promise<ImagePickerResponse>) => {
    // Android: the app declares CAMERA, so the picker refuses to open the camera until the person allows it
    if (source === launchCamera && Platform.OS === 'android') {
      const answer = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (answer !== PermissionsAndroid.RESULTS.GRANTED) {
        alert.error(t('landmarks.errors.cameraDenied'));
        return;
      }
    }
    let result = await source(PICK);
    // no camera (an emulator): the gallery instead
    if (result.errorCode === 'camera_unavailable') {
      result = await launchImageLibrary(PICK);
    }
    if (result.errorCode) {
      alert.error(t('landmarks.errors.generic'));
      return;
    }
    if (result.assets?.[0]) {
      setPhoto(result.assets[0]);
      setProgress(0);
    }
  };

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('landmarks.title')}</Text>
        <Text style={styles.muted}>{t('landmarks.intro')}</Text>
        <Disclaimer />
        <LinkRow label={t('landmarks.saved.title')} onPress={() => navigation.navigate('LandmarkSaved')} />

        <View style={[styles.card, shadow]}>
          <Text style={styles.heading}>{t('landmarks.upload.title')}</Text>
          {limits && !limits.enabled && <Text style={styles.error}>{t('landmarks.errors.disabled')}</Text>}
          <Button outline label={t('landmarks.upload.camera')} disabled={analyze.isPending} onPress={() => pick(launchCamera)} />
          <Button outline label={t('landmarks.upload.choose')} disabled={analyze.isPending} onPress={() => pick(launchImageLibrary)} />
          {limits && <Text style={styles.muted}>{t('landmarks.upload.rules', {max: limits.maxImageMb, days: limits.retentionDays})}</Text>}
          {photo && (
            <>
              <Image accessibilityLabel={t('landmarks.upload.preview')} source={{uri: photo.uri}} style={styles.preview} resizeMode="contain" />
              {analyze.isPending && (
                <Text accessibilityRole="progressbar" style={styles.muted}>
                  {progress < 100 ? t('landmarks.upload.uploading', {percent: progress}) : t('landmarks.upload.recognising')}
                </Text>
              )}
              <Button
                label={t(analyze.isPending ? 'landmarks.upload.analyzing' : 'landmarks.upload.analyze')}
                busy={analyze.isPending}
                disabled={analyze.isPending || limits?.enabled === false}
                onPress={() => analyze.mutate(photo)}
              />
            </>
          )}
        </View>

        <Text style={styles.heading}>{t('landmarks.history.title')}</Text>
        {list.isLoading && <Loading />}
        {list.isError && (
          <>
            <Text style={styles.error}>{t(landmarkError(list.error).key)}</Text>
            <Button outline label={t('landmarks.retry')} onPress={() => list.refetch()} />
          </>
        )}
        {list.data?.recognitions.length === 0 && <Text style={styles.muted}>{t('landmarks.history.empty')}</Text>}
        {list.data?.recognitions.map(item => {
          const date = formatDate(item.createdAt, i18n.language);
          // a doubtful first candidate is shown as "possibly"
          const label = item.top
            ? t(item.top.certain ? 'landmarks.history.likely' : 'landmarks.history.possibly', {name: item.top.landmarkName})
            : t(`landmarks.history.${item.status}`);
          return (
            <View key={item.id} style={[styles.card, styles.row, shadow]}>
              <TouchableOpacity accessibilityRole="button" style={styles.flex} onPress={() => navigation.navigate('LandmarkResult', {id: item.id})}>
                <Text style={styles.name}>{label}</Text>
                <Text style={styles.muted}>{date}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('landmarks.history.delete', {date})}
                style={styles.icon}
                onPress={() => setDeleting(item.id)}>
                <Ionicons name="trash-outline" size={20} color={colors.error} />
              </TouchableOpacity>
            </View>
          );
        })}
        {list.data && list.data.pages > 1 && (
          <View style={styles.row}>
            <Button outline label={t('landmarks.history.newer')} disabled={page <= 1} onPress={() => setPage(page - 1)} />
            <Text style={styles.muted}>
              {page} / {list.data.pages}
            </Text>
            <Button outline label={t('landmarks.history.older')} disabled={page >= list.data.pages} onPress={() => setPage(page + 1)} />
          </View>
        )}
      </ScrollView>
      <ConfirmModal
        visible={!!deleting}
        title={t('landmarks.history.deleteTitle')}
        confirmText={t('landmarks.history.deleteConfirm')}
        onCancel={() => setDeleting(undefined)}
        onConfirm={() => {
          remove.mutate(deleting!);
          setDeleting(undefined);
        }}>
        <Text style={styles.muted}>{t('landmarks.history.deleteText')}</Text>
      </ConfirmModal>
    </View>
  );
}
