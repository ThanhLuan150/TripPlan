import {useState} from 'react';
import {Image, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useTranslation} from 'react-i18next';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useNavigation} from '@react-navigation/native';
import type {PostAudience, PublicTripCard} from '../../api';
import {formatDate, timeAgo} from '../../lib/date';
import {addCommas} from '../../lib/money';
import {
  REACTION_EMOJI,
  ReactionCounts,
  ReactionType,
  topReactions,
} from '../../lib/reactions';
import {colors, radius, shadow} from '../../lib/theme';
import {useAuth} from '../../store/session';
import AudienceModal, {AUDIENCE_ICON} from '../AudienceModal';
import CommentSection from '../CommentSection';
import LikeButton from '../LikeButton';
import PostMenu from '../PostMenu';
import ReactionsModal from '../ReactionsModal';
import SaveButton from '../SaveButton';

// the introduction is cut here with a "See more" (like a long Facebook post)
const SEE_MORE_FROM = 180;

// One post of the feed, laid out like a Facebook post: who posted it and when, the introduction,
// the trip as a big picture, and a row of actions (Like, Save).
export default function PostCard({item}: {item: PublicTripCard}) {
  const {t, i18n} = useTranslation();
  const navigation = useNavigation<any>();
  const {user} = useAuth();
  const [audience, setAudience] = useState<PostAudience>(item.postAudience ?? 'public');
  const [pickAudience, setPickAudience] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [counts, setCounts] = useState<ReactionCounts>(item.reactions ?? {});
  const [likes, setLikes] = useState(item.likesCount ?? 0);
  const [comments, setComments] = useState(item.commentsCount ?? 0);
  const [showComments, setShowComments] = useState(false);
  const [showReactions, setShowReactions] = useState<{tab?: ReactionType} | null>(null);
  const photos = (item.postImages ?? []).slice(0, 5);
  // with photos the trip is a plain strip under them, without a photo it is the big coloured cover
  const strip = photos.length > 0;
  const name = item.author?.fullname ?? t('trips.postCardAnonymous');
  const content = item.postContent ?? '';
  const long = content.length > SEE_MORE_FROM;
  const when = timeAgo(item.postedAt, i18n.language);
  const cost =
    (item.transportCostTotal ?? 0) +
    (item.foodCostTotal ?? 0) +
    (item.otherCostTotal ?? 0);

  const author = (
    <>
      {item.author?.image ? (
        <Image source={{uri: item.author.image}} style={styles.avatar} />
      ) : (
        <View style={[styles.avatar, styles.avatarLetter]}>
          <Text style={styles.avatarText}>
            {name.charAt(0).toUpperCase() || 'A'}
          </Text>
        </View>
      )}
      <View style={styles.authorText}>
        <Text style={styles.author} numberOfLines={1}>
          {name}
        </Text>
        <View style={styles.row}>
          {!!when && <Text style={styles.when}>{`${when} ·`}</Text>}
          {item.mine ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('trips.postMenu.audience')}
              hitSlop={8}
              onPress={() => setPickAudience(true)}>
              <Ionicons
                name={AUDIENCE_ICON[audience]}
                size={12}
                color={colors.muted}
              />
            </TouchableOpacity>
          ) : (
            <Ionicons
              name={AUDIENCE_ICON[audience]}
              size={12}
              color={colors.muted}
            />
          )}
        </View>
      </View>
    </>
  );

  return (
    <View style={styles.card}>
      {pickAudience && (
        <AudienceModal
          tripId={item._id}
          current={audience}
          visible
          onClose={() => setPickAudience(false)}
          onChanged={setAudience}
        />
      )}
      <View style={styles.headerRow}>
        {item.author ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={name}
            style={[styles.header, styles.flex]}
            onPress={() =>
              navigation.navigate('UserProfile', {id: item.author!.id})
            }>
            {author}
          </TouchableOpacity>
        ) : (
          <View style={[styles.header, styles.flex]}>{author}</View>
        )}
        {(!!user || !!item.mine) && (
          <PostMenu item={item} audience={audience} onAudience={setAudience} />
        )}
      </View>

      {!!content && (
        <Text style={styles.content}>
          {long && !expanded
            ? `${content.slice(0, SEE_MORE_FROM).trimEnd()}… `
            : content}
          {long && !expanded && (
            <Text style={styles.seeMore} onPress={() => setExpanded(true)}>
              {t('trips.postCardSeeMore')}
            </Text>
          )}
        </Text>
      )}

      {photos.length > 0 && (
        <View style={styles.photos}>
          {photos.map((url, index) => (
            <TouchableOpacity
              key={url}
              accessibilityRole="button"
              accessibilityLabel={t('trips.postCardPhoto', {n: index + 1})}
              style={index === 0 ? styles.photoBig : styles.photoSmall}
              onPress={() =>
                navigation.navigate('PublicTripDetail', {id: item._id})
              }>
              <Image source={{uri: url}} style={styles.photoImage} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={item.nameTrip ?? item.location}
        style={strip ? styles.strip : styles.cover}
        onPress={() => navigation.navigate('PublicTripDetail', {id: item._id})}>
        <View style={styles.row}>
          <Ionicons
            name="location"
            size={14}
            color={strip ? colors.muted : "#fff"}
          />
          <Text style={[styles.coverLocation, strip && styles.stripMuted]} numberOfLines={1}>
            {item.location}
          </Text>
        </View>
        <Text style={[styles.coverName, strip && styles.stripName]} numberOfLines={1}>
          {item.nameTrip ?? item.location}
        </Text>
        <Text style={[styles.coverMeta, strip && styles.stripMuted]}>
          {`${formatDate(item.startDate, i18n.language)} - ${formatDate(
            item.endDate,
            i18n.language,
          )}`}
        </Text>
        <Text style={[styles.coverMeta, strip && styles.stripMuted]}>
          {t('trips.exploreCost', {amount: addCommas(cost)})}
        </Text>
      </TouchableOpacity>

      {likes > 0 && (
        <View style={styles.faces}>
          {(topReactions(counts).length ? topReactions(counts) : ['like' as const]).map(type => (
            <TouchableOpacity
              key={type}
              accessibilityRole="button"
              accessibilityLabel={`${t('trips.reactions.listTitle')}: ${t(`trips.reactions.${type}`)}`}
              onPress={() => setShowReactions({tab: type})}>
              <Text style={styles.face}>{REACTION_EMOJI[type]}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('trips.postCardReactions', {count: likes})}
            onPress={() => setShowReactions({})}>
            <Text style={styles.faceCount}>{likes}</Text>
          </TouchableOpacity>
        </View>
      )}
      {showReactions && (
        <ReactionsModal
          tripId={item._id}
          counts={counts}
          total={likes}
          initialTab={showReactions.tab}
          onClose={() => setShowReactions(null)}
        />
      )}

      {comments > 0 && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.postCardComments', {count: comments})}
          onPress={() => setShowComments(true)}>
          <Text style={styles.commentsCount}>
            {t('trips.postCardComments', {count: comments})}
          </Text>
        </TouchableOpacity>
      )}

      <View style={styles.actions}>
        <LikeButton
          tripId={item._id}
          liked={item.liked}
          likesCount={item.likesCount}
          reaction={item.reaction}
          onChange={state => {
            setLikes(state.likesCount);
            setCounts(state.reactions);
          }}
        />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.postCardComment')}
          accessibilityState={{expanded: showComments}}
          style={styles.commentButton}
          onPress={() => setShowComments(shown => !shown)}>
          <Ionicons name="chatbubble-outline" size={18} color={colors.muted} />
        </TouchableOpacity>
        <SaveButton tripId={item._id} saved={item.saved} />
      </View>

      {showComments && (
        <CommentSection tripId={item._id} onCount={setComments} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingTop: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadow,
  },
  headerRow: {flexDirection: 'row', alignItems: 'center', paddingRight: 8},
  flex: {flex: 1},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  avatar: {width: 40, height: 40, borderRadius: 20},
  avatarLetter: {
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {fontSize: 16, fontWeight: '700', color: colors.primaryDark},
  authorText: {flex: 1},
  author: {fontSize: 15, fontWeight: '700', color: colors.text},
  row: {flexDirection: 'row', alignItems: 'center', gap: 4},
  when: {fontSize: 12, color: colors.muted},
  content: {
    paddingHorizontal: 14,
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
  },
  seeMore: {fontWeight: '700', color: colors.muted},
  cover: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingTop: 70,
    paddingBottom: 14,
    gap: 3,
  },
  coverLocation: {fontSize: 13, color: '#fff', flexShrink: 1},
  coverName: {fontSize: 20, fontWeight: '700', color: '#fff'},
  coverMeta: {fontSize: 12, color: 'rgba(255,255,255,0.9)'},
  photos: {flexDirection: 'row', flexWrap: 'wrap', gap: 2},
  photoBig: {width: '100%', height: 220},
  photoSmall: {flexGrow: 1, flexBasis: '24%', height: 90},
  photoImage: {width: '100%', height: '100%', backgroundColor: colors.surface},
  strip: {
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 2,
  },
  stripName: {color: colors.text, fontSize: 16},
  stripMuted: {color: colors.muted},
  faces: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
  },
  face: {fontSize: 15},
  faceCount: {fontSize: 14, color: colors.muted, marginLeft: 2},
  commentsCount: {
    textAlign: 'right',
    paddingHorizontal: 14,
    fontSize: 13,
    color: colors.muted,
  },
  commentButton: {padding: 8, borderRadius: radius.pill},
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 6,
  },
});
