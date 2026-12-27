import {useTranslation} from 'react-i18next';
import {Image, ScrollView, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQuery} from '@tanstack/react-query';
import {landmarkApi} from '../api';
import {BackPill, Loading} from '../components';
import {Button} from '../components/DisruptionParts';
import {Confidence, Disclaimer, styles} from '../components/LandmarkParts';
import {queryKeys} from '../hooks/queries';
import {landmarkError, landmarkImageSource} from '../lib/landmark';
import {shadow} from '../lib/theme';

// AI-014: the photo and what it may show. A doubtful result is never worded as a fact.
export default function LandmarkResult() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {id} = useRoute<any>().params as {id: string};
  const result = useQuery({queryKey: queryKeys.landmarkRecognition(id), queryFn: () => landmarkApi.get(id)});
  const data = result.data;

  return (
    <View style={styles.screen}>
      <BackPill onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('landmarks.result.title')}</Text>
        {result.isLoading && <Loading />}
        {result.isError && (
          <>
            <Text style={styles.error}>{t(landmarkError(result.error).key)}</Text>
            <Button outline label={t('landmarks.retry')} onPress={() => result.refetch()} />
          </>
        )}
        {data?.recognition.hasImage && (
          <Image accessibilityLabel={t('landmarks.result.photo')} source={landmarkImageSource(id)} style={styles.preview} resizeMode="contain" />
        )}
        {data && data.candidates.length === 0 && (
          <>
            <Text style={styles.text}>{t(data.recognition.status === 'failed' ? 'landmarks.result.failed' : 'landmarks.result.unknown')}</Text>
            <Button label={t('landmarks.result.another')} onPress={() => navigation.goBack()} />
          </>
        )}
        {data && data.candidates.length > 0 && (
          <>
            <Disclaimer />
            <Text style={styles.heading}>
              {t(data.certain ? 'landmarks.result.certain' : data.candidates.length > 1 ? 'landmarks.result.several' : 'landmarks.result.unsure')}
            </Text>
            {data.candidates.map(candidate => (
              <TouchableOpacity
                key={candidate.id}
                accessibilityRole="button"
                accessibilityLabel={candidate.landmarkName}
                style={[styles.card, shadow]}
                onPress={() => navigation.navigate('LandmarkDetail', {id, candidateId: candidate.id})}>
                <Text style={styles.name}>{candidate.landmarkName}</Text>
                {!!candidate.location && <Text style={styles.muted}>{candidate.location}</Text>}
                <Confidence landmark={candidate} />
                {!!candidate.description && <Text style={styles.text}>{t('landmarks.clue', {clue: candidate.description})}</Text>}
              </TouchableOpacity>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}
