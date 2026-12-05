import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {colors, radius, shadow} from '../../lib/theme';

export type AboutKey = 'chat' | 'plan' | 'community' | 'challenge';

const features: {key: AboutKey; icon: string; color: string; background: string}[] = [
  {key: 'chat', icon: 'chatbubbles', color: '#0284C7', background: '#E0F2FE'},
  {key: 'plan', icon: 'map', color: colors.primaryDark, background: colors.tint},
  {key: 'community', icon: 'compass', color: '#7C3AED', background: '#EDE9FE'},
  {key: 'challenge', icon: 'trophy', color: '#D97706', background: '#FEF3C7'},
];

// "What can Aloca do for you?": four tiles that explain the app and open each feature.
export default function AboutGrid({onPick}: {onPick: (key: AboutKey) => void}) {
  const {t} = useTranslation();
  return (
    <View style={styles.grid}>
      {features.map(f => (
        <TouchableOpacity
          key={f.key}
          style={[styles.tile, shadow]}
          activeOpacity={0.85}
          onPress={() => onPick(f.key)}>
          <View style={[styles.icon, {backgroundColor: f.background}]}>
            <Ionicons name={f.icon} size={20} color={f.color} />
          </View>
          <Text style={styles.title}>{t(`home.about.${f.key}.title`)}</Text>
          <Text style={styles.text}>{t(`home.about.${f.key}.text`)}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 12},
  tile: {
    width: '47.5%',
    flexGrow: 1,
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    padding: 14,
    gap: 6,
    marginBottom: 4,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {color: colors.text, fontSize: 14, fontWeight: '700'},
  text: {color: colors.muted, fontSize: 12},
});
