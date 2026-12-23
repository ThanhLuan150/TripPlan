import {TFunction} from 'i18next';
import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {CopilotMessage as Message, CopilotSource} from '../../api';
import {formatDate} from '../../lib/date';
import {CopilotErrorInfo} from '../../lib/travelAssistant';
import {colors, shadow} from '../../lib/theme';
import ChatBubble from '../ChatBubble';
import CopilotReference from '../CopilotReference';

const sourceText = (source: CopilotSource, t: TFunction) => {
  if (source.type === 'itinerary') {
    return t('copilot.sources.itinerary', {name: source.label ?? ''});
  }
  if (source.type === 'preferences') {
    return t('copilot.sources.preferences');
  }
  return t('copilot.sources.weather', {provider: source.provider ?? ''});
};

// What the person asked: the text, the day it was about and the places it pointed at.
export function UserMessage({tripId, message}: {tripId: string; message: Message}) {
  const {i18n} = useTranslation();
  const {date, references = []} = message.metadata;
  return (
    <View testID="copilot-user-message">
      <ChatBubble mine text={message.content} />
      {(!!date || references.length > 0) && (
        <View style={styles.chips}>
          {!!date && (
            <View style={styles.date}>
              <Ionicons name="calendar-outline" size={12} color={colors.muted} />
              <Text style={styles.dateText}>{formatDate(date, i18n.language)}</Text>
            </View>
          )}
          {references.map(reference => (
            <CopilotReference key={`${reference.type}-${reference.id}`} tripId={tripId} reference={reference} />
          ))}
        </View>
      )}
    </View>
  );
}

// What the assistant answered. Three kinds of content are told apart:
//  - VERIFIED: what the answer relies on in the trip (the reference chips) and the data the AI was given (sources);
//  - the AI's own words (the answer, the reasons);
//  - ASSUMPTIONS: what the AI says it supposed. Not verified, and shown as such.
export function AssistantMessage({tripId, message}: {tripId: string; message: Message}) {
  const {t} = useTranslation();
  const meta = message.metadata;
  const references = meta.references ?? [];
  const recommendations = meta.recommendations ?? [];
  const assumptions = meta.assumptions ?? [];
  const sources = meta.sources ?? [];

  return (
    <View style={styles.assistant} testID="copilot-assistant-message">
      <ChatBubble mine={false} text={message.content} />

      {recommendations.map((item, index) => (
        <View
          key={`${item.title}-${index}`}
          testID="copilot-recommendation"
          style={[styles.recommendation, item.alternative && styles.alternative]}>
          <View style={styles.titleRow}>
            <Ionicons name="bulb-outline" size={15} color={colors.primaryDark} />
            <Text style={styles.recommendationTitle}>{item.title}</Text>
            {item.alternative && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{t('copilot.alternative')}</Text>
              </View>
            )}
          </View>
          <Text style={styles.why}>
            <Text style={styles.whyLabel}>{t('copilot.why')}</Text> {item.why}
          </Text>
          {!!item.ref && (
            <View style={styles.refs}>
              <CopilotReference tripId={tripId} reference={item.ref} />
            </View>
          )}
        </View>
      ))}

      {/* verified: what the answer is tied to in the trip */}
      {references.length > 0 ? (
        <View style={styles.verified} testID="copilot-verified">
          <View style={styles.titleRow}>
            <Ionicons name="checkmark-circle-outline" size={14} color="#065F46" />
            <Text style={styles.verifiedTitle}>{t('copilot.verified')}</Text>
          </View>
          <View style={styles.refs}>
            {references.map(reference => (
              <CopilotReference key={`${reference.type}-${reference.id}`} tripId={tripId} reference={reference} />
            ))}
          </View>
          {sources.length > 0 && (
            <Text style={styles.sources}>{sources.map(source => sourceText(source, t)).join(' · ')}</Text>
          )}
        </View>
      ) : (
        <View style={styles.titleRow} testID="copilot-ungrounded">
          <Ionicons name="alert-circle-outline" size={14} color={colors.muted} />
          <Text style={styles.ungrounded}>{t(meta.structured === false ? 'copilot.unstructured' : 'copilot.ungrounded')}</Text>
        </View>
      )}

      {/* the AI's own suppositions: never shown as facts */}
      {assumptions.length > 0 && (
        <View style={styles.assumptions} testID="copilot-assumptions">
          <View style={styles.titleRow}>
            <Ionicons name="alert-circle-outline" size={14} color="#78350F" />
            <Text style={styles.assumptionsTitle}>{t('copilot.assumptions')}</Text>
          </View>
          {assumptions.map((item, index) => (
            <Text key={index} style={styles.assumption}>
              • {item}
            </Text>
          ))}
          <Text style={styles.hint}>{t('copilot.assumptionsHint')}</Text>
        </View>
      )}

      {!!meta.context?.truncated && <Text style={styles.truncated}>{t('copilot.truncated')}</Text>}
    </View>
  );
}

// The question that could not be answered, with what went wrong and a way to ask again.
export function FailedMessage({
  error,
  busy,
  onRetry,
}: {
  error: CopilotErrorInfo;
  busy: boolean;
  onRetry: () => void;
}) {
  const {t} = useTranslation();
  return (
    <View style={styles.assistant} accessibilityRole="alert" testID="copilot-failed">
      <View style={[styles.failed, shadow]}>
        <Text style={styles.failedText}>{t(error.key, error.params ?? {})}</Text>
      </View>
      {error.retryable && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('copilot.retry')}
          disabled={busy}
          style={[styles.retry, busy && styles.disabled]}
          onPress={onRetry}>
          <Ionicons name="reload" size={14} color={colors.primaryDark} />
          <Text style={styles.retryText}>{t('copilot.retry')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6, marginTop: 4},
  date: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  dateText: {color: colors.muted, fontSize: 12},
  assistant: {alignItems: 'flex-start', gap: 8},
  titleRow: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6},
  recommendation: {
    alignSelf: 'stretch',
    padding: 12,
    gap: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#B8EFEA',
    backgroundColor: '#fff',
  },
  alternative: {borderStyle: 'dashed', borderColor: colors.faint, backgroundColor: colors.surface},
  recommendationTitle: {color: colors.text, fontSize: 14, fontWeight: '700', flexShrink: 1},
  badge: {paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.border},
  badgeText: {color: colors.body, fontSize: 11, fontWeight: '600'},
  why: {color: colors.body, fontSize: 13, lineHeight: 19},
  whyLabel: {fontWeight: '600'},
  refs: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4},
  verified: {alignSelf: 'stretch', padding: 10, borderRadius: 16, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0'},
  verifiedTitle: {color: '#065F46', fontSize: 12, fontWeight: '700'},
  sources: {color: '#047857', fontSize: 11, marginTop: 6},
  ungrounded: {color: colors.muted, fontSize: 12, flexShrink: 1},
  assumptions: {alignSelf: 'stretch', padding: 10, gap: 3, borderRadius: 16, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A'},
  assumptionsTitle: {color: '#78350F', fontSize: 12, fontWeight: '700'},
  assumption: {color: '#78350F', fontSize: 12, lineHeight: 18},
  hint: {color: '#92400E', fontSize: 11, marginTop: 2},
  truncated: {color: colors.faint, fontSize: 11},
  failed: {
    maxWidth: '88%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderTopLeftRadius: 4,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  failedText: {color: '#BE123C', fontSize: 14, lineHeight: 20},
  retry: {flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6},
  retryText: {color: colors.primaryDark, fontSize: 12, fontWeight: '700'},
  disabled: {opacity: 0.5},
});
