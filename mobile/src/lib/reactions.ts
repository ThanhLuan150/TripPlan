// The reactions of a post, like Facebook (same list and order as the backend)
export const REACTIONS = [
  'like',
  'love',
  'care',
  'haha',
  'wow',
  'sad',
  'angry',
] as const;
export type ReactionType = (typeof REACTIONS)[number];
export type ReactionCounts = Partial<Record<ReactionType, number>>;

export const REACTION_EMOJI: Record<ReactionType, string> = {
  like: '👍',
  love: '❤️',
  care: '🥰',
  haha: '😆',
  wow: '😮',
  sad: '😢',
  angry: '😡',
};

// The reactions with the most votes first, at most `limit` (the little faces next to the total)
export const topReactions = (
  counts: ReactionCounts | undefined,
  limit = 3,
): ReactionType[] =>
  REACTIONS.filter(type => (counts?.[type] ?? 0) > 0)
    .sort((a, b) => (counts?.[b] ?? 0) - (counts?.[a] ?? 0))
    .slice(0, limit);
