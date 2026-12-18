import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {MentionSuggestion, tripsApi} from '../api';
import {mentionTokenAt} from '../lib/mentions';

// The @mention autocomplete of a text box (COMMUNITY-009): spread `inputProps` on the TextInput; `options` are the
// accounts to suggest while an "@name" is being typed, `choose` puts one in the text.
export function useMentions(tripId: string, text: string, setText: (value: string) => void, enabled = true) {
  // where the caret is (null: not known yet, so the end of the text)
  const [caret, setCaret] = useState<number | null>(null);
  const token = enabled ? mentionTokenAt(text, caret ?? text.length) : null;
  const suggestions = useQuery({
    queryKey: ['mentionSuggestions', tripId, token?.query],
    queryFn: () => tripsApi.mentionSuggestions(tripId, token!.query),
    enabled: token !== null,
    staleTime: 30_000,
  });
  const options: MentionSuggestion[] = token ? suggestions.data ?? [] : [];

  const choose = (person: MentionSuggestion) => {
    if (!token) {
      return;
    }
    const end = caret ?? text.length;
    setText(`${text.slice(0, token.start)}@${person.username} ${text.slice(end)}`);
    setCaret(null);
  };

  const inputProps = {
    onChangeText: (value: string) => {
      setText(value);
      setCaret(null);
    },
    onSelectionChange: (event: {nativeEvent: {selection: {start: number}}}) =>
      setCaret(event.nativeEvent.selection.start),
  };

  return {options, choose, inputProps};
}
