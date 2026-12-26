import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Linking, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import type {CulturalItem, CulturalOptions, CulturalSource} from '../../api';
import {culturalError} from '../../lib/cultural';
import {colors, radius, shadow} from '../../lib/theme';
import DropdownInput from '../DropdownInput';

// Pieces shared by the cultural guide screens (AI-012).

// Always on screen: customs vary, and this is not legal advice.
export function Disclaimer() {
  const {t} = useTranslation();
  return <Text style={styles.disclaimer}>{t('cultural.disclaimer')}</Text>;
}

export function Failure({error}: {error: unknown}) {
  const {t} = useTranslation();
  const {key, params} = culturalError(error);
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

// A statement never stands alone: whether it is law, custom or advice, and what it rests on, is written under it.
export function Items({items}: {items: CulturalItem[]}) {
  const {t} = useTranslation();
  return (
    <>
      {items.map(item => (
        <View key={item.text} style={styles.item}>
          <Text style={styles.text}>{item.text}</Text>
          <Text style={[styles.muted, item.type === 'law' && styles.law]}>
            {t(`cultural.types.${item.type}`)} · {t(`cultural.basis.${item.basis}`)}
          </Text>
          {item.verifyLocally && <Text style={styles.warning}>{t('cultural.verifyLocally')}</Text>}
        </View>
      ))}
    </>
  );
}

export function Sources({sources}: {sources: CulturalSource[]}) {
  const {t} = useTranslation();
  return (
    <Card title={t('cultural.sources.title')}>
      {sources.length === 0 ? (
        <Text style={styles.muted}>{t('cultural.sources.none')}</Text>
      ) : (
        sources.map(source => {
          const line = `${source.name} — ${[source.publisher, t(`cultural.basis.${source.kind}`)].filter(Boolean).join(', ')}`;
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

export interface Place {
  destination: string;
  countryCode: string;
  language: string;
}

function Choice({value, placeholder, icon, items, onPick}: {
  value: string;
  placeholder: string;
  icon: string;
  items: {code: string; name: string}[];
  onPick: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <DropdownInput
      editable={false}
      icon={icon}
      value={items.find(item => item.code === value)?.name ?? value}
      placeholder={placeholder}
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
  );
}

// Destination, country and language of the answer: the same three on the guide and the question screen.
export function PlaceFields({value, onChange, options}: {value: Place; onChange: (value: Place) => void; options?: CulturalOptions}) {
  const {t} = useTranslation();
  return (
    <>
      <TextInput
        style={styles.input}
        maxLength={120}
        accessibilityLabel={t('cultural.form.destination')}
        placeholder={t('cultural.form.destination')}
        placeholderTextColor={colors.faint}
        value={value.destination}
        onChangeText={destination => onChange({...value, destination})}
      />
      <Choice
        icon="flag-outline"
        placeholder={t('cultural.form.country')}
        value={value.countryCode}
        items={options?.countries ?? []}
        onPick={countryCode => onChange({...value, countryCode})}
      />
      <Choice
        icon="language-outline"
        placeholder={t('cultural.form.language')}
        value={value.language}
        items={options?.languages ?? []}
        onPick={language => onChange({...value, language})}
      />
    </>
  );
}

export const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  content: {padding: 16, paddingTop: 96, paddingBottom: 40, gap: 10},
  title: {color: colors.text, fontSize: 22, fontWeight: '700'},
  disclaimer: {backgroundColor: '#FFFBEB', color: '#78350F', borderRadius: radius.md, padding: 10, fontSize: 13, lineHeight: 19},
  error: {color: colors.error, fontSize: 13},
  card: {backgroundColor: '#fff', borderRadius: radius.lg, padding: 14, gap: 8},
  heading: {color: colors.text, fontWeight: '700', fontSize: 15},
  item: {gap: 2, marginBottom: 4},
  text: {color: colors.body, fontSize: 13, lineHeight: 19},
  muted: {color: colors.faint, fontSize: 12, lineHeight: 18},
  law: {color: '#9F1239', fontWeight: '700'},
  warning: {color: '#92400E', fontSize: 12},
  link: {color: colors.primaryDark, fontSize: 13, lineHeight: 19, textDecorationLine: 'underline'},
  input: {borderWidth: 1.5, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 12, minHeight: 48, color: colors.text},
  row: {flexDirection: 'row', alignItems: 'center', gap: 10},
  flex: {flex: 1},
  name: {color: colors.text, fontWeight: '700', fontSize: 15},
  touch: {minHeight: 40, minWidth: 32, justifyContent: 'center'},
});
