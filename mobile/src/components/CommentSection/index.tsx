import {useState} from 'react';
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
import {useInfiniteQuery, useQueryClient} from '@tanstack/react-query';
import {MAX_COMMENT_LENGTH, PostComment, tripsApi} from '../../api';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {errorText} from '../../lib/apiClient';
import {timeAgo} from '../../lib/date';
import {colors} from '../../lib/theme';
import {useAuth} from '../../store/session';

interface Props {
  tripId: string;
  // the number of comments after writing or deleting one
  onCount: (count: number) => void;
}

// The comments of one post, like under a Facebook post: the writer's photo and name in a grey bubble, the
// time and a delete link (writer, post owner or admin), and a box to write one. Anyone reads; writing
// needs sign-in.
export default function CommentSection({tripId, onCount}: Props) {
  const {t, i18n} = useTranslation();
  const {user} = useAuth();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const queryKey = ['postComments', tripId];

  const comments = useInfiniteQuery({
    queryKey,
    initialPageParam: 1,
    queryFn: ({pageParam}) => tripsApi.listComments(tripId, pageParam),
    getNextPageParam: last =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
  });
  const items: PostComment[] =
    comments.data?.pages.flatMap(page => page.items) ?? [];

  const add = useApiMutation(() => tripsApi.addComment(tripId, text.trim()), {
    onSuccess: result => {
      setText('');
      onCount(result.commentsCount);
      qc.invalidateQueries({queryKey});
    },
    onError: e => alert.error(t('trips.commentFailed'), errorText(e)),
  });

  const remove = useApiMutation(
    (commentId: string) => tripsApi.deleteComment(tripId, commentId),
    {
      onSuccess: result => {
        onCount(result.commentsCount);
        qc.invalidateQueries({queryKey});
      },
      onError: e => alert.error(t('trips.commentDeleteFailed'), errorText(e)),
    },
  );

  const blank = text.trim() === '' || text.trim().length > MAX_COMMENT_LENGTH;

  return (
    <View style={styles.container}>
      {comments.isLoading && (
        <ActivityIndicator color={colors.primary} style={styles.loading} />
      )}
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

      {items.map(comment => {
        const name = comment.author?.fullname ?? t('trips.postCardAnonymous');
        return (
          <View key={comment._id} style={styles.row}>
            {comment.author?.image ? (
              <Image
                source={{uri: comment.author.image}}
                style={styles.avatar}
              />
            ) : (
              <View style={[styles.avatar, styles.avatarLetter]}>
                <Text style={styles.avatarText}>
                  {name.charAt(0).toUpperCase() || 'A'}
                </Text>
              </View>
            )}
            <View style={styles.flex}>
              <View style={styles.bubble}>
                <Text style={styles.name}>{name}</Text>
                <Text style={styles.content}>{comment.content}</Text>
              </View>
              <View style={styles.meta}>
                <Text style={styles.time}>
                  {timeAgo(comment.createdAt, i18n.language)}
                </Text>
                {comment.canDelete && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('trips.commentDelete')}
                    disabled={remove.isPending}
                    onPress={() => remove.mutate(comment._id)}>
                    <Text style={styles.delete}>{t('trips.commentDelete')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        );
      })}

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
        <View style={styles.composer}>
          <TextInput
            accessibilityLabel={t('trips.commentPlaceholder')}
            placeholder={t('trips.commentPlaceholder')}
            placeholderTextColor={colors.faint}
            value={text}
            maxLength={MAX_COMMENT_LENGTH}
            onChangeText={setText}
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
  meta: {flexDirection: 'row', gap: 12, paddingHorizontal: 12, marginTop: 2},
  time: {fontSize: 12, color: colors.muted},
  delete: {fontSize: 12, fontWeight: '700', color: colors.muted},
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
