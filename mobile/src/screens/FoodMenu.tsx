import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Image, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import ImageCropPicker from 'react-native-image-crop-picker';
import {Asset, ImagePickerResponse, launchCamera, launchImageLibrary} from 'react-native-image-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {foodApi} from '../api';
import {BackPill, ConfirmModal, Loading} from '../components';
import {Button} from '../components/DisruptionParts';
import {Disclaimer, LinkRow} from '../components/FoodParts';
import {queryKeys} from '../hooks/queries';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {allowCamera} from '../lib/camera';
import {formatDate} from '../lib/date';
import {foodError} from '../lib/food';
import {colors, radius, shadow} from '../lib/theme';

// the OCR needs small print to stay readable
const PICK = {mediaType: 'photo' as const, quality: 0.9 as const, maxWidth: 2200, maxHeight: 2200};

// AI-010: photograph or pick a menu, and see the earlier analyses.
export default function FoodMenu() {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const tripId = (useRoute<any>().params as {tripId?: string} | undefined)?.tripId;
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const list = useQuery({queryKey: queryKeys.foodAnalyses(page), queryFn: () => foodApi.list(page)});
  const [photo, setPhoto] = useState<Asset>();
  const [progress, setProgress] = useState(0);
  const [deleting, setDeleting] = useState<string>();
  const limits = list.data?.limits;

  const fail = (e: unknown) => {
    const {key, params} = foodError(e);
    alert.error(t(key, params ?? {}));
  };
  const refresh = () => client.invalidateQueries({queryKey: queryKeys.food});
  const analyze = useApiMutation((asset: Asset) => foodApi.analyze(asset, tripId, setProgress), {
    onSuccess: detail => {
      // the cut out copy of the menu is not left on the phone
      ImageCropPicker.clean().catch(() => {});
      setPhoto(undefined);
      client.setQueryData(queryKeys.foodAnalysis(detail.analysis.id), detail);
      refresh();
      navigation.navigate('FoodAnalysis', {id: detail.analysis.id});
    },
    onError: e => {
      fail(e);
      refresh();
    },
  });
  const remove = useApiMutation((id: string) => foodApi.remove(id), {onSuccess: refresh, onError: fail});

  const pick = async (source: (options: typeof PICK) => Promise<ImagePickerResponse>) => {
    if (source === launchCamera && !(await allowCamera())) {
      alert.error(t('food.errors.cameraDenied'));
      return;
    }
    let result = await source(PICK);
    // no camera (an emulator): the gallery instead
    if (result.errorCode === 'camera_unavailable') {
      result = await launchImageLibrary(PICK);
    }
    if (result.errorCode) {
      alert.error(t('food.errors.generic'));
      return;
    }
    if (result.assets?.[0]) {
      setPhoto(result.assets[0]);
      setProgress(0);
    }
  };

  // cuts the photo down to the dishes before it is sent
  const crop = async (asset: Asset) => {
    try {
      const image = await ImageCropPicker.openCropper({
        path: asset.uri!,
        mediaType: 'photo',
        freeStyleCropEnabled: true,
        compressImageQuality: 0.9,
        forceJpg: true,
        cropperToolbarTitle: t('food.upload.crop'),
        cropperChooseText: t('food.upload.cropDone'),
        cropperCancelText: t('food.upload.cropCancel'),
        // iOS would otherwise shrink the result to 200 px; on Android a size would fix the shape of the frame
        ...(Platform.OS === 'ios' && {width: asset.width ?? PICK.maxWidth, height: asset.height ?? PICK.maxHeight}),
      });
      const uri = image.path.startsWith('file://') ? image.path : `file://${image.path}`;
      setPhoto({uri, type: image.mime, fileName: 'menu.jpg', width: image.width, height: image.height});
    } catch (e) {
      // closing the cropper keeps the photo as it was
      if ((e as {code?: string}).code !== 'E_PICKER_CANCELLED') {
        alert.error(t('food.errors.generic'));
      }
    }
  };

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('food.title')}</Text>
        <Text style={styles.muted}>{t('food.intro')}</Text>
        <Disclaimer />
        <LinkRow label={t('food.saved.title')} onPress={() => navigation.navigate('FoodSaved')} />
        <LinkRow label={t('food.preferences.title')} onPress={() => navigation.navigate('FoodPreferences')} />

        <View style={[styles.card, shadow]}>
          <Text style={styles.heading}>{t('food.upload.title')}</Text>
          {limits && !limits.enabled && <Text style={styles.error}>{t('food.errors.disabled')}</Text>}
          <Button outline label={t('food.upload.camera')} disabled={analyze.isPending} onPress={() => pick(launchCamera)} />
          <Button outline label={t('food.upload.choose')} disabled={analyze.isPending} onPress={() => pick(launchImageLibrary)} />
          {limits && <Text style={styles.muted}>{t('food.upload.rules', {max: limits.maxImageMb, days: limits.retentionDays})}</Text>}
          {photo && (
            <>
              <Image accessibilityLabel={t('food.upload.preview')} source={{uri: photo.uri}} style={styles.preview} resizeMode="contain" />
              {analyze.isPending && (
                <Text accessibilityRole="progressbar" style={styles.muted}>
                  {progress < 100 ? t('food.upload.uploading', {percent: progress}) : t('food.upload.reading')}
                </Text>
              )}
              <Button outline label={t('food.upload.crop')} disabled={analyze.isPending} onPress={() => crop(photo)} />
              <Button
                label={t(analyze.isPending ? 'food.upload.analyzing' : 'food.upload.analyze')}
                busy={analyze.isPending}
                disabled={analyze.isPending || limits?.enabled === false}
                onPress={() => analyze.mutate(photo)}
              />
            </>
          )}
        </View>

        <Text style={styles.heading}>{t('food.history.title')}</Text>
        {list.isLoading && <Loading />}
        {list.isError && (
          <>
            <Text style={styles.error}>{t(foodError(list.error).key)}</Text>
            <Button outline label={t('food.retry')} onPress={() => list.refetch()} />
          </>
        )}
        {list.data?.analyses.length === 0 && <Text style={styles.muted}>{t('food.history.empty')}</Text>}
        {list.data?.analyses.map(item => {
          const date = formatDate(item.createdAt, i18n.language);
          const label =
            item.status === 'completed' ? t('food.history.dishes', {count: item.dishCount}) : t(`food.history.${item.status}`);
          return (
            <View key={item.id} style={[styles.card, styles.row, shadow]}>
              <TouchableOpacity accessibilityRole="button" style={styles.flex} onPress={() => navigation.navigate('FoodAnalysis', {id: item.id})}>
                <Text style={styles.itemTitle}>{label}</Text>
                <Text style={styles.muted}>{date}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('food.history.delete', {date})}
                style={styles.icon}
                onPress={() => setDeleting(item.id)}>
                <Ionicons name="trash-outline" size={20} color={colors.error} />
              </TouchableOpacity>
            </View>
          );
        })}
        {list.data && list.data.pages > 1 && (
          <View style={styles.row}>
            <Button outline label={t('food.history.newer')} disabled={page <= 1} onPress={() => setPage(page - 1)} />
            <Text style={styles.muted}>
              {page} / {list.data.pages}
            </Text>
            <Button outline label={t('food.history.older')} disabled={page >= list.data.pages} onPress={() => setPage(page + 1)} />
          </View>
        )}
      </ScrollView>
      <ConfirmModal
        visible={!!deleting}
        title={t('food.history.deleteTitle')}
        confirmText={t('food.history.deleteConfirm')}
        onCancel={() => setDeleting(undefined)}
        onConfirm={() => {
          remove.mutate(deleting!);
          setDeleting(undefined);
        }}>
        <Text style={styles.muted}>{t('food.history.deleteText')}</Text>
      </ConfirmModal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  title: {color: colors.text, fontSize: 22, fontWeight: '700'},
  heading: {color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 4},
  muted: {color: colors.faint, fontSize: 13, lineHeight: 19},
  error: {color: colors.error, fontSize: 13},
  card: {backgroundColor: '#fff', borderRadius: radius.lg, padding: 14, gap: 8},
  row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  flex: {flex: 1},
  itemTitle: {color: colors.text, fontWeight: '700'},
  icon: {width: 44, height: 44, alignItems: 'center', justifyContent: 'center'},
  preview: {width: '100%', height: 280, borderRadius: radius.md},
});
