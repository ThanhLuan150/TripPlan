// The reactions of a post, like Facebook (same list and order as the backend)
export const REACTIONS = ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry'] as const;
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

// colour of the label of the button once the user reacted (blue like, red love, yellow for the faces...)
export const REACTION_COLOR: Record<ReactionType, string> = {
  like: 'text-blue-600',
  love: 'text-rose-600',
  care: 'text-amber-600',
  haha: 'text-amber-600',
  wow: 'text-amber-600',
  sad: 'text-amber-600',
  angry: 'text-orange-600',
};

// The reactions with the most votes first, at most `limit` (the little faces next to the total)
export const topReactions = (counts: ReactionCounts | undefined, limit = 3): ReactionType[] =>
  REACTIONS.filter(type => (counts?.[type] ?? 0) > 0)
    .sort((a, b) => (counts?.[b] ?? 0) - (counts?.[a] ?? 0))
    .slice(0, limit);
