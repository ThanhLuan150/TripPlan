import {useEffect, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useNavigation} from '@react-navigation/native';
import {useInfiniteQuery, useQueryClient} from '@tanstack/react-query';
import {CommentSort, MAX_COMMENT_LENGTH, PostComment, tripsApi} from '../../api';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {errorText} from '../../lib/apiClient';
import {timeAgo} from '../../lib/date';
import {REACTION_EMOJI, REACTIONS, ReactionType, topReactions} from '../../lib/reactions';
import {splitMentions} from '../../lib/mentions';
import {useMentions} from '../../hooks/useMentions';
import {colors} from '../../lib/theme';
import {useAuth} from '../../store/session';
import ConfirmModal from '../ConfirmModal';
import MentionList from '../MentionList';
import ReportPostModal from '../ReportPostModal';

interface Props {
  tripId: string;
  // the number of comments after writing or deleting one
  onCount: (count: number) => void;
}

const SORTS: CommentSort[] = ['relevant', 'newest', 'oldest'];
const SORT_KEY: Record<CommentSort, string> = {
  relevant: 'sortRelevant',
  newest: 'sortNewest',
  oldest: 'sortOldest',
};

const nextPage = (last: {page: number; limit: number; total: number}) =>
  last.page * last.limit < last.total ? last.page + 1 : undefined;

function Avatar({author}: {author: PostComment['author']}) {
  const {t} = useTranslation();
  const name = author?.fullname ?? t('trips.postCardAnonymous');
  return author?.image ? (
    <Image source={{uri: author.image}} style={styles.avatar} />
  ) : (
    <View style={[styles.avatar, styles.avatarLetter]}>
      <Text style={styles.avatarText}>{name.charAt(0).toUpperCase() || 'A'}</Text>
    </View>
  );
}

interface ItemProps {
  tripId: string;
  comment: PostComment;
  // the box below is writing to this comment
  signedIn: boolean;
  reply: boolean;
  onReply: (comment: PostComment) => void;
  onCount: (count: number) => void;
}

// One comment (or reply): the grey bubble, then Like · Reply · Edit · Delete under it, and its replies.
function CommentItem({tripId, comment, signedIn, reply, onReply, onCount}: ItemProps) {
  const {t, i18n} = useTranslation();
  const qc = useQueryClient();
  const navigation = useNavigation<any>();
  const [reporting, setReporting] = useState(false);
  const [mine, setMine] = useState<ReactionType | null>(comment.liked ? comment.reaction ?? 'like' : null);
  const [likes, setLikes] = useState(comment.likesCount ?? 0);
  const [counts, setCounts] = useState(comment.reactions ?? (comment.likesCount ? {like: comment.likesCount} : {}));
  const [picking, setPicking] = useState(false);
  const [content, setContent] = useState(comment.content);
  const [edited, setEdited] = useState(Boolean(comment.editedAt));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.content);
  const draftMentions = useMentions(tripId, draft, setDraft, editing);
  const [removing, setRemoving] = useState(false);
  const [showReplies, setShowReplies] = useState(false);
  // new data from the server (another sort, a refetch)
  useEffect(() => {
    setMine(comment.liked ? comment.reaction ?? 'like' : null);
    setLikes(comment.likesCount ?? 0);
    setCounts(comment.reactions ?? (comment.likesCount ? {like: comment.likesCount} : {}));
    setContent(comment.content);
    setEdited(Boolean(comment.editedAt));
  }, [comment]);

  const name = comment.author?.fullname ?? t('trips.postCardAnonymous');
  const refresh = () => {
    qc.invalidateQueries({queryKey: ['postComments', tripId]});
    qc.invalidateQueries({queryKey: ['commentReplies', tripId]});
  };

  const replies = useInfiniteQuery({
    queryKey: ['commentReplies', tripId, comment._id],
    initialPageParam: 1,
    enabled: showReplies,
    queryFn: ({pageParam}) => tripsApi.listReplies(tripId, comment._id, pageParam),
    getNextPageParam: nextPage,
  });
  const replyItems = replies.data?.pages.flatMap(page => page.items) ?? [];

  const like = useApiMutation(
    (type: ReactionType | null) =>
      type ? tripsApi.likeComment(tripId, comment._id, type) : tripsApi.unlikeComment(tripId, comment._id),
    {
      onSuccess: state => {
        setMine(state.liked ? state.reaction ?? 'like' : null);
        setLikes(state.likesCount);
        setCounts(state.reactions ?? {});
        setPicking(false);
      },
      onError: e => alert.error(t('trips.comments.likeFailed'), errorText(e)),
    },
  );

  const edit = useApiMutation(() => tripsApi.editComment(tripId, comment._id, draft.trim()), {
    onSuccess: result => {
      setContent(result.item.content);
      setEdited(true);
      setEditing(false);
      refresh();
    },
    onError: e => alert.error(t('trips.comments.editFailed'), errorText(e)),
  });

  const remove = useApiMutation(() => tripsApi.deleteComment(tripId, comment._id), {
    onSuccess: result => {
      onCount(result.commentsCount);
      refresh();
    },
    onError: e => alert.error(t('trips.commentDeleteFailed'), errorText(e)),
  });

  const blank = draft.trim() === '' || draft.trim().length > MAX_COMMENT_LENGTH;
  const link = (label: string, onPress: () => void, disabled = false) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}>
      <Text style={styles.link}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View>
      <View style={styles.row}>
        <Avatar author={comment.author} />
        <View style={styles.flex}>
          {editing ? (
            <View style={styles.editBox}>
              <MentionList options={draftMentions.options} onChoose={draftMentions.choose} />
              <TextInput
                multiline
                autoFocus
                accessibilityLabel={t('trips.comments.editPlaceholder')}
                placeholder={t('trips.comments.editPlaceholder')}
                placeholderTextColor={colors.faint}
                value={draft}
                maxLength={MAX_COMMENT_LENGTH}
                {...draftMentions.inputProps}
                style={styles.editInput}
              />
              <View style={styles.meta}>
                {link(t('trips.comments.save'), () => edit.mutate(), blank || edit.isPending)}
                {link(t('trips.comments.cancel'), () => {
                  setDraft(content);
                  setEditing(false);
                })}
              </View>
            </View>
          ) : (
            <>
              <View style={styles.bubble}>
                <Text style={styles.name}>{name}</Text>
                {comment.hidden && !content ? (
                  <Text style={styles.hiddenText}>{t('trips.comments.hiddenByModerator')}</Text>
                ) : (
                  <Text style={styles.content}>
                    {comment.hidden && (
                      <Text style={styles.hiddenTag}>[{t('trips.comments.hidden')}] </Text>
                    )}
                    {splitMentions(content, comment.mentions).map((part, index) =>
                      part.mention ? (
                        <Text
                          key={index}
                          accessibilityRole="link"
                          style={styles.mention}
                          onPress={() => navigation.navigate('UserProfile', {id: part.mention!.id})}>
                          {part.text}
                        </Text>
                      ) : (
                        part.text
                      ),
                    )}
                  </Text>
                )}
              </View>
              {likes > 0 && (
                <View style={styles.likesBadge}>
                  {topReactions(counts).map(type => (
                    <Text key={type} style={styles.face}>
                      {REACTION_EMOJI[type]}
                    </Text>
                  ))}
                  <Text style={styles.likesText}>{likes}</Text>
                </View>
              )}
              <View style={styles.meta}>
                <Text style={styles.time}>{timeAgo(comment.createdAt, i18n.language)}</Text>
                {edited && <Text style={styles.time}>{t('trips.comments.edited')}</Text>}
                {signedIn && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t(mine ? 'trips.comments.unlike' : 'trips.comments.like')}
                    accessibilityHint={t('trips.reactions.title')}
                    disabled={like.isPending}
                    onPress={() => like.mutate(mine ? null : 'like')}
                    onLongPress={() => setPicking(shown => !shown)}>
                    <Text style={[styles.link, !!mine && styles.linkOn]}>
                      {mine ? t(`trips.reactions.${mine}`) : t('trips.comments.like')}
                    </Text>
                  </TouchableOpacity>
                )}
                {signedIn && !comment.hidden && link(t('trips.comments.reply'), () => onReply(comment))}
                {comment.canEdit && link(t('trips.comments.edit'), () => setEditing(true))}
                {comment.canReport && link(t('trips.comments.report'), () => setReporting(true))}
                {comment.canDelete &&
                  link(t('trips.commentDelete'), () => setRemoving(true), remove.isPending)}
              </View>
            </>
          )}

          {picking && (
            <View accessibilityLabel={t('trips.reactions.title')} style={styles.picker}>
              {REACTIONS.map(type => (
                <TouchableOpacity
                  key={type}
                  accessibilityRole="button"
                  accessibilityLabel={t(`trips.reactions.${type}`)}
                  disabled={like.isPending}
                  onPress={() => like.mutate(type)}>
                  <Text style={[styles.pick, mine === type && styles.pickOn]}>
                    {REACTION_EMOJI[type]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
          {!reply && (comment.repliesCount ?? 0) > 0 && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t(
                showReplies ? 'trips.comments.hideReplies' : 'trips.comments.viewReplies',
                {count: comment.repliesCount},
              )}
              style={styles.toggle}
              onPress={() => setShowReplies(shown => !shown)}>
              <Text style={styles.link}>
                {t(showReplies ? 'trips.comments.hideReplies' : 'trips.comments.viewReplies', {
                  count: comment.repliesCount,
                })}
              </Text>
            </TouchableOpacity>
          )}
          {showReplies && (
            <View style={styles.replies}>
              {replies.isLoading && <ActivityIndicator color={colors.primary} />}
              {replyItems.map(item => (
                <CommentItem
                  key={item._id}
                  reply
                  tripId={tripId}
                  comment={item}
                  signedIn={signedIn}
                  // a reply to a reply goes under the same comment, like Facebook
                  onReply={() => onReply(comment)}
                  onCount={onCount}
                />
              ))}
              {replies.hasNextPage && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t('trips.comments.moreReplies')}
                  disabled={replies.isFetchingNextPage}
                  onPress={() => replies.fetchNextPage()}>
                  <Text style={styles.link}>{t('trips.comments.moreReplies')}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      </View>
      <ReportPostModal
        tripId={tripId}
        commentId={comment._id}
        visible={reporting}
        onClose={() => setReporting(false)}
      />
      <ConfirmModal
        visible={removing}
        title={t('trips.commentDelete')}
        confirmText={t('trips.commentDelete')}
        onCancel={() => setRemoving(false)}
        onConfirm={() => {
          setRemoving(false);
          remove.mutate();
        }}
      />
    </View>
  );
}

// The comments of one post, like under a Facebook post: the writer's photo and name in a grey bubble, then
// Like, Reply, Edit and Delete, replies folded under their comment, a sort choice, and a box to write one.
// Anyone reads; writing needs sign-in.
export default function CommentSection({tripId, onCount}: Props) {
  const {t} = useTranslation();
  const {user} = useAuth();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [sort, setSort] = useState<CommentSort>('relevant');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const queryKey = ['postComments', tripId, sort];

  const comments = useInfiniteQuery({
    queryKey,
    initialPageParam: 1,
    queryFn: ({pageParam}) => tripsApi.listComments(tripId, pageParam, sort),
    getNextPageParam: nextPage,
  });
  const items: PostComment[] = comments.data?.pages.flatMap(page => page.items) ?? [];

  const add = useApiMutation(
    () => tripsApi.addComment(tripId, text.trim(), replyTo?._id),
    {
      onSuccess: result => {
        setText('');
        setReplyTo(null);
        onCount(result.commentsCount);
        qc.invalidateQueries({queryKey: ['postComments', tripId]});
        qc.invalidateQueries({queryKey: ['commentReplies', tripId]});
      },
      onError: e =>
        alert.error(t(replyTo ? 'trips.comments.replyFailed' : 'trips.commentFailed'), errorText(e)),
    },
  );

  const mentions = useMentions(tripId, text, setText, Boolean(user));
  const blank = text.trim() === '' || text.trim().length > MAX_COMMENT_LENGTH;
  const placeholder = t(replyTo ? 'trips.comments.replyPlaceholder' : 'trips.commentPlaceholder');

  return (
    <View style={styles.container}>
      <View style={styles.sorts}>
        {SORTS.map(option => (
          <TouchableOpacity
            key={option}
            accessibilityRole="button"
            accessibilityLabel={t(`trips.comments.${SORT_KEY[option]}`)}
            accessibilityState={{selected: sort === option}}
            style={[styles.sort, sort === option && styles.sortOn]}
            onPress={() => setSort(option)}>
            <Text style={[styles.sortText, sort === option && styles.sortTextOn]}>
              {t(`trips.comments.${SORT_KEY[option]}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {comments.isLoading && <ActivityIndicator color={colors.primary} style={styles.loading} />}
      {comments.isError && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('common.retry')}
          onPress={() => comments.refetch()}>
          <Text style={styles.muted}>{t('trips.commentsLoadFailed')}</Text>
        </TouchableOpacity>
      )}
      {!!comments.data && items.length === 0 && (
        <Text style={styles.empty}>{t('trips.commentsEmpty')}</Text>
      )}

      {items.map(comment => (
        <CommentItem
          key={comment._id}
          reply={false}
          tripId={tripId}
          comment={comment}
          signedIn={Boolean(user)}
          onReply={setReplyTo}
          onCount={onCount}
        />
      ))}

      {comments.hasNextPage && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.commentsMore')}
          disabled={comments.isFetchingNextPage}
          onPress={() => comments.fetchNextPage()}>
          <Text style={styles.more}>{t('trips.commentsMore')}</Text>
        </TouchableOpacity>
      )}

      {user ? (
        <View>
          {replyTo && (
            <View style={styles.replying}>
              <Text style={styles.time}>
                {t('trips.comments.replyingTo', {
                  name: replyTo.author?.fullname ?? t('trips.postCardAnonymous'),
                })}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('trips.comments.cancel')}
                onPress={() => setReplyTo(null)}>
                <Ionicons name="close" size={16} color={colors.muted} />
              </TouchableOpacity>
            </View>
          )}
          <MentionList options={mentions.options} onChoose={mentions.choose} />
          <View style={styles.composer}>
            <TextInput
              accessibilityLabel={placeholder}
              placeholder={placeholder}
              placeholderTextColor={colors.faint}
              value={text}
              maxLength={MAX_COMMENT_LENGTH}
              {...mentions.inputProps}
              style={styles.input}
            />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('trips.commentSend')}
              disabled={blank || add.isPending}
              style={[styles.send, (blank || add.isPending) && styles.disabled]}
              onPress={() => add.mutate()}>
              <Ionicons name="send" size={18} color={colors.primary} />
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <Text style={styles.muted}>{t('trips.commentSignIn')}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  loading: {marginVertical: 8},
  flex: {flex: 1},
  sorts: {flexDirection: 'row', gap: 6},
  sort: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  sortOn: {backgroundColor: colors.tint},
  sortText: {fontSize: 12, fontWeight: '600', color: colors.muted},
  sortTextOn: {color: colors.primaryDark},
  row: {flexDirection: 'row', gap: 8},
  avatar: {width: 32, height: 32, borderRadius: 16},
  avatarLetter: {
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {fontSize: 13, fontWeight: '700', color: colors.primaryDark},
  bubble: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  name: {fontSize: 13, fontWeight: '700', color: colors.text},
  content: {fontSize: 15, color: colors.text},
  mention: {fontWeight: '700', color: colors.primary},
  hiddenText: {fontSize: 14, fontStyle: 'italic', color: colors.muted},
  hiddenTag: {fontSize: 12, fontWeight: '700', color: colors.danger},
  likesBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    alignSelf: 'flex-start',
    marginLeft: 12,
    marginTop: 2,
  },
  likesText: {fontSize: 11, color: colors.muted},
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingHorizontal: 12,
    marginTop: 2,
  },
  time: {fontSize: 12, color: colors.muted},
  link: {fontSize: 12, fontWeight: '700', color: colors.muted},
  linkOn: {color: colors.primary},
  face: {fontSize: 12},
  picker: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border,
  },
  pick: {fontSize: 22},
  pickOn: {backgroundColor: colors.surface, borderRadius: 14},
  toggle: {paddingHorizontal: 12, marginTop: 4},
  replies: {gap: 8, marginTop: 8},
  editBox: {gap: 4},
  editInput: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  replying: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 4,
  },
  empty: {textAlign: 'center', fontSize: 13, color: colors.faint},
  muted: {textAlign: 'center', fontSize: 13, color: colors.muted},
  more: {fontSize: 13, fontWeight: '700', color: colors.muted},
  composer: {flexDirection: 'row', alignItems: 'center', gap: 8},
  input: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  send: {padding: 8},
  disabled: {opacity: 0.4},
});
