import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import type {CoachFeedback, CoachWord} from '../../api';
import {languageCoachError} from '../../lib/languageCoach';
import {colors, radius, shadow} from '../../lib/theme';
import DropdownInput from '../DropdownInput';

// Pieces shared by the language coach screens (AI-013).

// Always on screen: the AI can be wrong, and this is not a certificate.
export function Disclaimer({emergency = false}: {emergency?: boolean}) {
  const {t} = useTranslation();
  return (
    <Text style={styles.disclaimer}>
      {t('languageCoach.disclaimer')}
      {emergency ? ` ${t('languageCoach.emergencyNote')}` : ''}
    </Text>
  );
}

export function Failure({error}: {error: unknown}) {
  const {t} = useTranslation();
  const {key, params} = languageCoachError(error);
  return (
    <Text accessibilityRole="alert" style={styles.error}>
      {t(key, {...params})}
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

export function Words({words}: {words: CoachWord[]}) {
  return (
    <>
      {words.map(word => (
        <View key={word.term}>
          <Text style={styles.text}>
            <Text style={styles.name}>{word.term}</Text> — {word.meaning}
          </Text>
          {!!word.example && <Text style={styles.muted}>{word.example}</Text>}
        </View>
      ))}
    </>
  );
}

function Lines({title, lines}: {title: string; lines: string[]}) {
  if (!lines.length) {
    return null;
  }
  return (
    <View>
      <Text style={styles.label}>{title}</Text>
      {lines.map(line => (
        <Text key={line} style={styles.text}>
          • {line}
        </Text>
      ))}
    </View>
  );
}

// The AI's notes on one answer of the learner; only the latest one starts open.
export function FeedbackPanel({feedback, initiallyOpen}: {feedback: CoachFeedback; initiallyOpen: boolean}) {
  const {t} = useTranslation();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View style={styles.feedback}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('languageCoach.feedback.title')}
        accessibilityState={{expanded: open}}
        style={styles.touch}
        onPress={() => setOpen(!open)}>
        <Text style={styles.link}>{t('languageCoach.feedback.title')}</Text>
      </TouchableOpacity>
      {open && (
        <>
          {!!feedback.comment && <Text style={styles.text}>{feedback.comment}</Text>}
          <Text style={styles.label}>{t('languageCoach.feedback.grammar')}</Text>
          {feedback.grammar.length === 0 && <Text style={styles.muted}>{t('languageCoach.feedback.noMistakes')}</Text>}
          {feedback.grammar.map(item => (
            <View key={`${item.original}-${item.correction}`}>
              <Text style={styles.text}>
                {!!item.original && <Text style={styles.wrong}>{item.original} → </Text>}
                <Text style={styles.right}>{item.correction}</Text>
              </Text>
              {!!item.explanation && <Text style={styles.muted}>{item.explanation}</Text>}
            </View>
          ))}
          <Lines title={t('languageCoach.feedback.natural')} lines={feedback.natural} />
          <Lines title={t('languageCoach.feedback.alternatives')} lines={feedback.alternatives} />
          {feedback.vocabulary.length > 0 && (
            <>
              <Text style={styles.label}>{t('languageCoach.feedback.vocabulary')}</Text>
              <Words words={feedback.vocabulary} />
            </>
          )}
          <Lines
            title={t('languageCoach.feedback.pronunciation')}
            lines={feedback.pronunciation.map(item => `${item.term}: ${item.guide}`)}
          />
        </>
      )}
    </View>
  );
}

// The app's own dropdown over coded choices (language, level).
export function Choice({value, label, icon, items, onPick}: {
  value: string;
  label: string;
  icon: string;
  items: {code: string; name: string}[];
  onPick: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <DropdownInput
        editable={false}
        icon={icon}
        value={items.find(item => item.code === value)?.name ?? ''}
        placeholder={label}
        open={open}
        options={items.map(item => item.name)}
        onToggle={() => setOpen(!open)}
        onPick={name => {
          const found = items.find(item => item.name === name);
          if (found) {
            onPick(found.code);
          }
          setOpen(false);
        }}
      />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  title: {color: colors.text, fontSize: 22, fontWeight: '700'},
  disclaimer: {backgroundColor: '#FFFBEB', color: '#78350F', borderRadius: radius.md, padding: 10, fontSize: 13, lineHeight: 19},
  error: {color: colors.error, fontSize: 13},
  card: {backgroundColor: '#fff', borderRadius: radius.lg, padding: 14, gap: 8},
  selected: {borderWidth: 2, borderColor: colors.primary},
  heading: {color: colors.text, fontWeight: '700', fontSize: 15},
  label: {color: colors.faint, fontSize: 12, fontWeight: '700', marginTop: 4},
  text: {color: colors.body, fontSize: 13, lineHeight: 19},
  muted: {color: colors.faint, fontSize: 12, lineHeight: 18},
  name: {color: colors.text, fontWeight: '700', fontSize: 14},
  link: {color: colors.primaryDark, fontSize: 13, fontWeight: '700'},
  wrong: {color: '#BE123C', textDecorationLine: 'line-through'},
  right: {color: '#047857', fontWeight: '700'},
  feedback: {backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 10, gap: 4},
  bubble: {maxWidth: '85%', borderRadius: 18, padding: 10, gap: 4},
  theirs: {alignSelf: 'flex-start', backgroundColor: '#E2E8F0'},
  mine: {alignSelf: 'flex-end', backgroundColor: colors.primaryDark},
  mineText: {color: '#fff', fontSize: 14, lineHeight: 20},
  theirText: {color: colors.text, fontSize: 14, lineHeight: 20},
  input: {borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 12, minHeight: 56, color: colors.text},
  row: {flexDirection: 'row', alignItems: 'center', gap: 10},
  flex: {flex: 1},
  stat: {flex: 1, backgroundColor: '#fff', borderRadius: radius.md, padding: 10, alignItems: 'center'},
  statValue: {color: colors.text, fontSize: 22, fontWeight: '700'},
  calendar: {flexDirection: 'row', alignItems: 'flex-end', height: 56, gap: 2},
  bar: {flex: 1, borderRadius: 2, backgroundColor: '#E2E8F0'},
  barOn: {backgroundColor: colors.primary},
  touch: {minHeight: 40, minWidth: 40, justifyContent: 'center'},
});
