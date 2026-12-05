import {useTranslation} from 'react-i18next';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {CommunityUser} from '../api';
import {colors} from '../lib/theme';

// Activity numbers under the name on a profile. Only the numbers that really have data are
// shown (a 0 is left out). Followers / following come from the always-current top-level counts
// (follow / unfollow update those), the rest from `stats`. `trips` and `favorites` are sent by
// the server for the owner only, so another account never shows them.
export default function ProfileStats({user}: {user: CommunityUser}) {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const stats = user.stats;
  const items = [
    {key: 'trips', value: stats?.trips, label: t('community.stats.trips'), open: user.isSelf ? () => navigation.navigate('Assistant') : undefined},
    {key: 'posts', value: stats?.posts, label: t('community.stats.posts'), open: () => navigation.navigate('UserPosts', {id: user.id})},
    {key: 'favorites', value: stats?.favorites, label: t('community.stats.favorites')},
    {key: 'followers', value: user.followersCount, label: t('community.followers'), open: () => navigation.navigate('FollowList', {id: user.id, kind: 'followers'})},
    {key: 'following', value: user.followingCount, label: t('community.following'), open: () => navigation.navigate('FollowList', {id: user.id, kind: 'following'})},
  ].filter(item => (item.value ?? 0) > 0);

  if (items.length === 0) {
    // a new account: nothing to count yet (only the owner is told, with a hint)
    return user.isSelf ? (
      <Text style={styles.empty} testID="stats-empty">
        {t('community.stats.empty')}
      </Text>
    ) : null;
  }

  return (
    <View style={styles.counts}>
      {items.map(item => {
        const testID =
          item.key === 'followers' || item.key === 'following'
            ? `${item.key}-count`
            : `stat-${item.key}`;
        const text = (
          <Text style={styles.count} testID={testID}>
            <Text style={styles.countValue}>{item.value}</Text> {item.label}
          </Text>
        );
        return item.open ? (
          <TouchableOpacity
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={`${item.value} ${item.label}`}
            hitSlop={{top: 6, bottom: 6, left: 4, right: 4}}
            onPress={item.open}>
            {text}
          </TouchableOpacity>
        ) : (
          <View key={item.key}>{text}</View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  counts: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16, rowGap: 4, marginTop: 8},
  count: {color: colors.body, fontSize: 13},
  countValue: {color: colors.text, fontWeight: '800'},
  empty: {color: colors.muted, fontSize: 13, marginTop: 8, textAlign: 'center'},
});
