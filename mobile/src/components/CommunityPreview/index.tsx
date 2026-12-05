import {useTranslation} from 'react-i18next';
import {Image, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {PublicTripCard} from '../../api';
import {imageSource} from '../../lib/imageSource';
import {colors, radius, shadow} from '../../lib/theme';

interface Props {
  posts: PublicTripCard[];
  onOpen: (id: string) => void;
}

// "From the community": the newest public posts, as small cards with the first photo.
export default function CommunityPreview({posts, onOpen}: Props) {
  const {t} = useTranslation();
  if (!posts.length) {
    return <Text style={styles.empty}>{t('home.communityEmpty')}</Text>;
  }
  return (
    <View style={styles.list}>
      {posts.map(post => {
        const image = post.postImages?.[0];
        return (
          <TouchableOpacity
            key={post._id}
            style={[styles.card, shadow]}
            activeOpacity={0.85}
            onPress={() => onOpen(post._id)}>
            {!!image && (
              <Image source={imageSource(image)} style={styles.image} />
            )}
            <View style={styles.body}>
              <Text numberOfLines={1} style={styles.title}>
                {post.nameTrip || post.location}
              </Text>
              <View style={styles.place}>
                <Ionicons
                  name="location-outline"
                  size={15}
                  color={colors.primary}
                />
                <Text numberOfLines={1} style={styles.hint}>
                  {post.location}
                </Text>
              </View>
              {!!post.postContent && (
                <Text numberOfLines={2} style={styles.content}>
                  {post.postContent}
                </Text>
              )}
              <View style={styles.meta}>
                {!!post.author && (
                  <Text numberOfLines={1} style={styles.author}>
                    {post.author.fullname}
                  </Text>
                )}
                <Ionicons name="heart-outline" size={14} color={colors.faint} />
                <Text style={styles.count}>{post.likesCount ?? 0}</Text>
                <Ionicons
                  name="chatbubble-outline"
                  size={14}
                  color={colors.faint}
                />
                <Text style={styles.count}>{post.commentsCount ?? 0}</Text>
              </View>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {gap: 12},
  empty: {color: colors.muted, textAlign: 'center', paddingVertical: 12},
  card: {
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: 4,
  },
  image: {width: '100%', height: 150},
  body: {padding: 14, gap: 4},
  title: {color: colors.text, fontSize: 15, fontWeight: '700'},
  place: {flexDirection: 'row', alignItems: 'center', gap: 4},
  hint: {color: colors.muted, fontSize: 13, flexShrink: 1},
  content: {color: colors.body, fontSize: 13},
  meta: {flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4},
  author: {flex: 1, color: colors.muted, fontSize: 12, fontWeight: '600'},
  count: {color: colors.faint, fontSize: 12},
});
