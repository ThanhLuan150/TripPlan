import {ReactNode} from 'react';
import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import type {CompatibilityReason, DishInfo, FoodIngredient} from '../../api';
import {colors, radius, shadow} from '../../lib/theme';

// Pieces shared by the menu intelligence screens (AI-010).

// Always on screen: a photo can never prove a dish is free of something.
export function Disclaimer() {
  const {t} = useTranslation();
  return <Text style={styles.disclaimer}>{t('food.disclaimer')}</Text>;
}

const TONES = {
  conflict: {backgroundColor: '#FFE4E6', color: '#9F1239'},
  possible_conflict: {backgroundColor: '#FEF3C7', color: '#92400E'},
  unknown: {backgroundColor: '#F1F5F9', color: '#334155'},
  no_conflict_found: {backgroundColor: '#E0F2FE', color: '#075985'},
};

function Reasons({reasons}: {reasons: CompatibilityReason[]}) {
  const {t} = useTranslation();
  return (
    <>
      {reasons.map(reason => {
        const preference =
          reason.preference === 'excluded' ? t('food.reasons.excluded', {term: reason.term}) : t(`food.preferences.types.${reason.preference}`);
        const kind = reason.needsCertification ? 'certification' : reason.source;
        return (
          <Text key={`${reason.preference}-${reason.term ?? ''}-${reason.ingredient}`} style={styles.text}>
            • {t(`food.reasons.${kind}`, {preference, ingredient: reason.ingredient})}
          </Text>
        );
      })}
    </>
  );
}

// What the menu prints and what the AI estimates are two separate, labelled lists.
function IngredientList({title, items, estimated}: {title: string; items: FoodIngredient[]; estimated?: boolean}) {
  const {t} = useTranslation();
  return (
    <View>
      <Text style={styles.section}>{title}</Text>
      {items.length === 0 ? (
        <Text style={styles.muted}>{t('food.dish.none')}</Text>
      ) : (
        <View style={styles.chips}>
          {items.map(item => (
            <Text key={item.name} style={[styles.chip, estimated ? styles.estimated : styles.listed]}>
              {item.name}
              {item.certainty ? ` (${t(`food.dish.certainty.${item.certainty}`)})` : ''}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

export function DishCard({dish, children}: {dish: DishInfo; children?: ReactNode}) {
  const {t} = useTranslation();
  const level = dish.confidence >= 0.8 ? 'high' : dish.confidence >= 0.5 ? 'medium' : 'low';
  const status = dish.compatibility.status;
  return (
    <View style={[styles.card, shadow]}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.name}>{dish.name}</Text>
          {!!dish.translatedName && <Text style={styles.muted}>{dish.translatedName}</Text>}
          {!!dish.category && (
            <Text style={styles.muted}>
              {t('food.dish.category')} {dish.category}
            </Text>
          )}
          <Text style={styles.muted}>
            {t('food.dish.confidence', {level: t(`food.dish.levels.${level}`), percent: Math.round(dish.confidence * 100)})}
          </Text>
        </View>
        <Text style={styles.price}>{dish.price?.text ?? t('food.dish.noPrice')}</Text>
      </View>
      {status !== 'not_checked' && <Text style={[styles.badge, TONES[status]]}>{t(`food.compatibility.${status}`)}</Text>}
      <Reasons reasons={dish.compatibility.reasons} />
      {!!dish.description && (
        <Text style={styles.text}>
          {t('food.dish.menuSays')} {dish.description}
        </Text>
      )}
      {!!dish.cookingMethod && (
        <Text style={styles.text}>
          {t('food.dish.cooking')} {dish.cookingMethod}
        </Text>
      )}
      <IngredientList title={t('food.dish.listed')} items={dish.listedIngredients} />
      <IngredientList title={t('food.dish.inferred')} items={dish.inferredIngredients} estimated />
      {dish.uncertainties.length > 0 && (
        <View>
          <Text style={styles.section}>{t('food.dish.ask')}</Text>
          {dish.uncertainties.map(item => (
            <Text key={item} style={styles.text}>
              • {item}
            </Text>
          ))}
        </View>
      )}
      {children}
    </View>
  );
}

export function LinkRow({label, onPress}: {label: string; onPress: () => void}) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.linkRow}>
      <Text style={styles.link}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  disclaimer: {backgroundColor: '#FFFBEB', color: '#78350F', borderRadius: radius.md, padding: 10, fontSize: 13, lineHeight: 19},
  card: {backgroundColor: '#fff', borderRadius: radius.lg, padding: 14, gap: 6},
  header: {flexDirection: 'row', gap: 10},
  flex: {flex: 1},
  name: {color: colors.text, fontWeight: '700', fontSize: 16},
  price: {color: colors.primaryDark, fontWeight: '700'},
  muted: {color: colors.faint, fontSize: 12},
  text: {color: colors.body, fontSize: 13, lineHeight: 19},
  badge: {alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4, fontSize: 12, fontWeight: '700', overflow: 'hidden'},
  section: {color: colors.text, fontWeight: '700', fontSize: 12, marginTop: 4, marginBottom: 4},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  chip: {fontSize: 12, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4, color: colors.text, overflow: 'hidden'},
  listed: {backgroundColor: '#ECFDF5'},
  estimated: {borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border},
  linkRow: {minHeight: 40, justifyContent: 'center'},
  link: {color: colors.primaryDark, fontWeight: '700'},
});
