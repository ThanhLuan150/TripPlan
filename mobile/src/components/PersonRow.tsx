import {useTranslation} from 'react-i18next';
import {Image, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import type {PersonCard} from '../api';
import {imageSource} from '../lib/imageSource';
import {colors} from '../lib/theme';

interface Props {
  item: PersonCard;
  busy?: boolean;
  onOpen: () => void;
  onToggle: () => void;
}

// A person in a list, Facebook style: big avatar, name, points and followers, and a Follow /
// Following button on the right.
export default function PersonRow({item, busy, onOpen, onToggle}: Props) {
  const {t} = useTranslation();
  return (
    <View style={styles.row}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={item.fullname}
        style={styles.who}
        onPress={onOpen}>
        <Image source={imageSource(item.image)} style={styles.avatar} />
        <View style={styles.names}>
          <Text style={styles.name} numberOfLines={1}>
            {item.fullname}
          </Text>
          <Text style={styles.meta}>
            ⭐ {t('profile.points', {count: item.experience})} ·{' '}
            {item.followersCount} {t('community.followers')}
          </Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        disabled={busy}
        style={[styles.action, item.following && styles.actionOn]}
        onPress={onToggle}>
        <Text style={[styles.actionText, item.following && styles.actionTextOn]}>
          {item.following ? t('community.unfollow') : t('community.follow')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  who: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10},
  avatar: {width: 56, height: 56, borderRadius: 28, backgroundColor: colors.border},
  names: {flex: 1},
  name: {fontWeight: '700', color: colors.text, fontSize: 15},
  meta: {color: colors.body, fontSize: 12, marginTop: 2},
  action: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.tint,
  },
  actionOn: {backgroundColor: '#E4E6EB'},
  actionText: {color: colors.primary, fontWeight: '700', fontSize: 13},
  actionTextOn: {color: colors.text},
});
