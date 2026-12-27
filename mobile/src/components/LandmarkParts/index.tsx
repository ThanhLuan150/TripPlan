import {useTranslation} from 'react-i18next';
import {Linking, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {Landmark, LANDMARK_SECTIONS} from '../../api';
import {colors, radius, shadow} from '../../lib/theme';

// Pieces shared by the landmark screens (AI-014).

export function Disclaimer() {
  const {t} = useTranslation();
  return <Text style={styles.warning}>{t('landmarks.disclaimer')}</Text>;
}

export function Confidence({landmark}: {landmark: Pick<Landmark, 'confidence' | 'confidenceLevel'>}) {
  const {t} = useTranslation();
  return (
    <Text style={[styles.badge, styles[landmark.confidenceLevel]]}>
      {t('landmarks.confidence', {level: t(`landmarks.levels.${landmark.confidenceLevel}`), percent: Math.round(landmark.confidence * 100)})}
    </Text>
  );
}

const open = (url: string) => Linking.openURL(url).catch(() => {});

// Everything known about a landmark; each statement is numbered to the source that backs it.
export function LandmarkDetails({landmark}: {landmark: Landmark}) {
  const {t} = useTranslation();
  const number = new Map(landmark.sourceReferences.map((source, i) => [source.id, i + 1]));
  return (
    <>
      {!landmark.hasDetails && <Text style={styles.muted}>{t('landmarks.noDetails')}</Text>}
      {LANDMARK_SECTIONS.filter(section => landmark.details[section].length > 0).map(section => (
        <View key={section} style={[styles.card, shadow]}>
          <Text style={styles.heading}>{t(`landmarks.sections.${section}`)}</Text>
          {landmark.details[section].map(item => (
            <Text key={item.text} style={styles.text}>
              {item.text} [{item.sourceIds.map(id => number.get(id)).join(', ')}]
            </Text>
          ))}
        </View>
      ))}
      {landmark.nearby.length > 0 && (
        <View style={[styles.card, shadow]}>
          <Text style={styles.heading}>{t('landmarks.nearby')}</Text>
          {landmark.nearby.map(place => (
            <TouchableOpacity key={place.url} accessibilityRole="link" style={styles.touch} onPress={() => open(place.url)}>
              <Text style={styles.link}>{place.name}</Text>
              <Text style={styles.muted}>{t('landmarks.meters', {count: place.distanceM})}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {landmark.sourceReferences.length > 0 && (
        <View style={[styles.card, shadow]}>
          <Text style={styles.heading}>{t('landmarks.sources')}</Text>
          {landmark.sourceReferences.map((source, i) => (
            <TouchableOpacity
              key={source.id}
              accessibilityRole={source.url ? 'link' : 'text'}
              disabled={!source.url}
              style={styles.touch}
              onPress={() => open(source.url)}>
              <Text style={source.url ? styles.link : styles.text}>
                {i + 1}. {source.name}
                {source.publisher ? ` · ${source.publisher}` : ''}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </>
  );
}

export const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  title: {color: colors.text, fontSize: 22, fontWeight: '700'},
  heading: {color: colors.text, fontSize: 16, fontWeight: '700'},
  text: {color: colors.body, fontSize: 14, lineHeight: 20},
  muted: {color: colors.faint, fontSize: 13, lineHeight: 19},
  link: {color: colors.primary, fontSize: 14, textDecorationLine: 'underline', flexShrink: 1},
  error: {color: colors.error, fontSize: 13},
  warning: {color: '#92400E', backgroundColor: '#FFFBEB', borderRadius: radius.md, padding: 10, fontSize: 13},
  card: {backgroundColor: '#fff', borderRadius: radius.lg, padding: 14, gap: 8},
  row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  touch: {minHeight: 44, justifyContent: 'center'},
  flex: {flex: 1},
  name: {color: colors.text, fontWeight: '700'},
  icon: {width: 44, height: 44, alignItems: 'center', justifyContent: 'center'},
  preview: {width: '100%', height: 260, borderRadius: radius.md},
  badge: {alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, fontSize: 12, fontWeight: '700', overflow: 'hidden'},
  high: {backgroundColor: '#D1FAE5', color: '#065F46'},
  medium: {backgroundColor: '#FEF3C7', color: '#92400E'},
  low: {backgroundColor: '#FFE4E6', color: '#9F1239'},
  input: {borderWidth: 1, borderColor: '#E2E8F0', borderRadius: radius.md, paddingHorizontal: 12, minHeight: 44, color: colors.text},
  question: {alignSelf: 'flex-end', backgroundColor: colors.primary, color: '#fff', borderRadius: radius.md, padding: 10, overflow: 'hidden'},
  answer: {alignSelf: 'flex-start', backgroundColor: '#F1F5F9', color: colors.body, borderRadius: radius.md, padding: 10, overflow: 'hidden'},
});
