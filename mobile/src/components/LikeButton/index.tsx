import {useEffect, useState} from 'react';
import {Modal, Pressable, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useTranslation} from 'react-i18next';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {tripsApi} from '../../api';
import {useApiMutation} from '../../hooks/useApiMutation';
import {alert} from '../../lib/alert';
import {errorText} from '../../lib/apiClient';
import {
  REACTIONS,
  REACTION_EMOJI,
  ReactionCounts,
  ReactionType,
} from '../../lib/reactions';
import {colors, radius, shadow} from '../../lib/theme';

interface Props {
  // the post (public trip) being reacted to
  tripId: string;
  liked?: boolean;
  likesCount?: number;
  // what the viewer reacted with (a plain like when missing but liked)
  reaction?: ReactionType | null;
  // told after every change, with the count of each reaction
  onChange?: (state: {
    likesCount: number;
    reaction: ReactionType | null;
    reactions: ReactionCounts;
  }) => void;
}

// Like / reactions of a post, like Facebook: a tap likes (or takes the reaction back) and a long press
// opens the seven reactions: like, love, care, haha, wow, sad, angry. What is shown is the state the server
// answered (the count is never worked out here), and the button is off while a request runs, so a double
// tap can never send two requests.
export default function LikeButton({
  tripId,
  liked = false,
  likesCount = 0,
  reaction = null,
  onChange,
}: Props) {
  const {t} = useTranslation();
  const mine = liked ? reaction ?? 'like' : null;
  const [state, setState] = useState({mine, likesCount});
  const [picking, setPicking] = useState(false);
  // new data from the server (another page, a refetch)
  useEffect(() => setState({mine, likesCount}), [mine, likesCount]);

  const react = useApiMutation(
    (type: ReactionType | null) =>
      type ? tripsApi.likePublic(tripId, type) : tripsApi.unlikePublic(tripId),
    {
      onSuccess: result => {
        const next = result.liked ? result.reaction ?? 'like' : null;
        setState({mine: next, likesCount: result.likesCount});
        onChange?.({
          likesCount: result.likesCount,
          reaction: next,
          reactions: result.reactions ?? {},
        });
      },
      onError: e => alert.error(t('trips.likeFailed'), errorText(e)),
    },
  );

  const choose = (type: ReactionType) => {
    setPicking(false);
    react.mutate(type);
  };

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t(state.mine ? 'trips.unlike' : 'trips.like')}
        accessibilityState={{
          selected: state.mine !== null,
          disabled: react.isPending,
        }}
        disabled={react.isPending}
        style={[
          styles.button,
          state.mine !== null && styles.liked,
          react.isPending && styles.disabled,
        ]}
        delayLongPress={350}
        onLongPress={() => setPicking(true)}
        onPress={() => react.mutate(state.mine ? null : 'like')}>
        {state.mine ? (
          <Text style={styles.emoji}>{REACTION_EMOJI[state.mine]}</Text>
        ) : (
          <Ionicons name="thumbs-up-outline" size={18} color={colors.muted} />
        )}
        <Text
          style={[styles.count, state.mine !== null && styles.countLiked]}
          testID="likes-count">
          {state.likesCount}
        </Text>
      </TouchableOpacity>
      <Modal
        transparent
        animationType="fade"
        visible={picking}
        onRequestClose={() => setPicking(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPicking(false)}>
          <View style={[styles.picker, shadow]}>
            {REACTIONS.map(type => (
              <TouchableOpacity
                key={type}
                accessibilityRole="button"
                accessibilityLabel={t(`trips.reactions.${type}`)}
                style={[styles.choice, state.mine === type && styles.chosen]}
                onPress={() => choose(type)}>
                <Text style={styles.choiceEmoji}>{REACTION_EMOJI[type]}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
  },
  liked: {backgroundColor: colors.tint},
  disabled: {opacity: 0.6},
  emoji: {fontSize: 18},
  count: {fontSize: 14, fontWeight: '600', color: colors.muted},
  countLiked: {color: colors.primaryDark},
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  picker: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 40,
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 2,
  },
  choice: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chosen: {backgroundColor: colors.surface},
  choiceEmoji: {fontSize: 28},
});
