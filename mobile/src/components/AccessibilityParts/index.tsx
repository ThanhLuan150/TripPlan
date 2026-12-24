import {useTranslation} from 'react-i18next';
import {Linking, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import type {AccessibilityAnalysis, AccessibilityAssessment, AccessibilityBasis, AccessibilityFact, AccessibilityObservation, AccessibilitySource, OverallMatch, RequirementStatus} from '../../api';
import {useCategoryLabel} from '../../lib/accessibility';
import {colors, radius, shadow} from '../../lib/theme';

// Pieces shared by the accessibility screens (AI-011).

// Always on screen: nothing here is a certification.
export function Disclaimer() {
  const {t} = useTranslation();
  return <Text style={styles.disclaimer}>{t('accessibility.disclaimer')}</Text>;
}

const TONES = {
  good: {backgroundColor: '#D1FAE5', color: '#065F46'},
  some: {backgroundColor: '#FEF3C7', color: '#92400E'},
  bad: {backgroundColor: '#FFE4E6', color: '#9F1239'},
  none: {backgroundColor: '#F1F5F9', color: '#334155'},
};
const STATUS_TONE: Record<RequirementStatus, keyof typeof TONES> = {met: 'good', partial: 'some', not_met: 'bad', unknown: 'none'};
const OVERALL_TONE: Record<OverallMatch, keyof typeof TONES> = {compatible: 'good', partial: 'some', barriers: 'bad', unknown: 'none'};

// A status never stands alone: what it rests on is written under it, and an AI estimate is worded as one.
export function StatusBadge({status, basis}: {status: RequirementStatus; basis: AccessibilityBasis}) {
  const {t} = useTranslation();
  const estimate = basis === 'ai' && status !== 'unknown';
  return (
    <View>
      <Text style={[styles.badge, TONES[estimate ? 'none' : STATUS_TONE[status]]]}>
        {t(`accessibility.${estimate ? 'aiStatus' : 'status'}.${status}`)}
      </Text>
      {!!basis && <Text style={styles.muted}>{t(`accessibility.basis.${basis}`)}</Text>}
    </View>
  );
}

// True when something counted in favour of the place was not checked by anyone.
export const restsOnUnverified = (data: AccessibilityAssessment) =>
  [...data.requirements, ...data.custom].some(item => (item.status === 'met' || item.status === 'partial') && item.basis !== 'verified');

export function OverallBadge({overall}: {overall: OverallMatch}) {
  const {t} = useTranslation();
  return <Text style={[styles.badge, TONES[OVERALL_TONE[overall]]]}>{t(`accessibility.overall.${overall}`)}</Text>;
}

// One recorded fact, always saying where it comes from.
export function FactLine({fact}: {fact: AccessibilityFact}) {
  const {t} = useTranslation();
  return (
    <Text style={styles.muted}>
      {t(`accessibility.kind.${fact.kind}`)}: {t(`accessibility.value.${fact.status}`)}
      {fact.note ? ` — ${fact.note}` : ''}
      {fact.distanceM !== undefined ? ` — ${t('accessibility.nearby', {distance: fact.distanceM})}` : ''}
      {fact.tag ? ` (${fact.tag})` : ''}
    </Text>
  );
}

export function Card({title, children}: {title?: string; children: React.ReactNode}) {
  return (
    <View style={[styles.card, shadow]}>
      {!!title && <Text style={styles.heading}>{title}</Text>}
      {children}
    </View>
  );
}

const WALKING: AccessibilityObservation['type'][] = ['nearest_stop'];
const STAIRS: AccessibilityObservation['type'][] = ['place_steps', 'steps_nearby', 'elevator_nearby', 'elevation'];

function Observations({title, items}: {title: string; items: AccessibilityObservation[]}) {
  const {t} = useTranslation();
  return (
    <Card title={title}>
      {items.length === 0 ? (
        <Text style={styles.muted}>{t('accessibility.analysis.noInformation')}</Text>
      ) : (
        items.map(item => (
          <Text key={item.type} style={styles.text}>
            •{' '}
            {t(`accessibility.observations.${item.type}`, {
              value: item.value || t('accessibility.analysis.unnamed'),
              distance: item.distanceM,
              count: item.count,
            })}
          </Text>
        ))
      )}
    </Card>
  );
}

// What is known about the place: features, barriers, walking, stairs, transport and what nobody recorded.
export function AnalysisView({analysis}: {analysis: AccessibilityAnalysis}) {
  const {t} = useTranslation();
  const label = useCategoryLabel();
  const facts = new Map(analysis.facts.map(fact => [fact.id, fact]));
  const results = (title: string, items: AccessibilityAnalysis['features'], empty: string) => (
    <Card title={title}>
      {items.length === 0 ? (
        <Text style={styles.muted}>{empty}</Text>
      ) : (
        items.map(item => (
          <View key={item.key} style={styles.item}>
            <Text style={styles.strong}>{label(item.key, item.label)}</Text>
            <StatusBadge status={item.status} basis={item.basis} />
            {item.conflict && <Text style={styles.warning}>{t('accessibility.analysis.conflict')}</Text>}
            {item.evidence.map(id => (facts.has(id) ? <FactLine key={id} fact={facts.get(id)!} /> : null))}
          </View>
        ))
      )}
    </Card>
  );
  const observed = (types: AccessibilityObservation['type'][]) => analysis.observations.filter(item => types.includes(item.type));
  const status = analysis.openDataStatus;

  return (
    <>
      {(status === 'unavailable' || status === 'not_located' || status === 'no_match') && (
        <Text style={styles.notice}>{t(`accessibility.openData.${status}`)}</Text>
      )}
      {results(t('accessibility.analysis.features'), analysis.features, t('accessibility.analysis.noFeatures'))}
      {results(t('accessibility.analysis.barriers'), analysis.barriers, t('accessibility.analysis.noBarriers'))}
      <Observations title={t('accessibility.analysis.walking')} items={observed(WALKING)} />
      <Observations title={t('accessibility.analysis.stairs')} items={observed(STAIRS)} />
      <Card title={t('accessibility.analysis.missing')}>
        {analysis.missing.length === 0 ? (
          <Text style={styles.muted}>{t('accessibility.analysis.nothingMissing')}</Text>
        ) : (
          analysis.missing.map(item => (
            <Text key={item.key} style={styles.text}>
              • {label(item.key)}
              {item.outdated ? ` (${t('accessibility.analysis.outdated')})` : ''}
            </Text>
          ))
        )}
        {analysis.unverified.length > 0 && (
          <Text style={styles.muted}>{t('accessibility.analysis.unverified', {list: analysis.unverified.map(key => label(key)).join(', ')})}</Text>
        )}
      </Card>
    </>
  );
}

export function Sources({sources}: {sources: AccessibilitySource[]}) {
  const {t, i18n} = useTranslation();
  return (
    <Card title={t('accessibility.sources.title')}>
      {sources.length === 0 ? (
        <Text style={styles.muted}>{t('accessibility.sources.none')}</Text>
      ) : (
        sources.map(source => {
          const line = `${source.name} — ${t(`accessibility.kind.${source.kind}`)}, ${new Date(source.date).toLocaleDateString(i18n.language)}`;
          return source.url ? (
            <TouchableOpacity key={source.id} accessibilityRole="link" accessibilityLabel={source.name} onPress={() => Linking.openURL(source.url)}>
              <Text style={styles.link}>{line}</Text>
            </TouchableOpacity>
          ) : (
            <Text key={source.id} style={styles.text}>
              {line}
            </Text>
          );
        })
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  disclaimer: {backgroundColor: '#FFFBEB', color: '#78350F', borderRadius: radius.md, padding: 10, fontSize: 13, lineHeight: 19},
  notice: {backgroundColor: '#F1F5F9', color: '#334155', borderRadius: radius.md, padding: 10, fontSize: 13},
  card: {backgroundColor: '#fff', borderRadius: radius.lg, padding: 14, gap: 6},
  heading: {color: colors.text, fontWeight: '700', fontSize: 15},
  item: {gap: 4, marginBottom: 4},
  strong: {color: colors.text, fontWeight: '700', fontSize: 13},
  text: {color: colors.body, fontSize: 13, lineHeight: 19},
  muted: {color: colors.faint, fontSize: 12, lineHeight: 18},
  warning: {color: '#92400E', fontSize: 12},
  link: {color: colors.primaryDark, fontSize: 13, lineHeight: 19, textDecorationLine: 'underline'},
  badge: {alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4, fontSize: 12, fontWeight: '700', overflow: 'hidden'},
});
