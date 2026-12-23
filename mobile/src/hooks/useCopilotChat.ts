import {useEffect, useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {CopilotMessage, CopilotSendInput, travelAssistantApi} from '../api';
import {CopilotErrorInfo, PickedReference, copilotError, ymd} from '../lib/travelAssistant';
import {queryKeys, useCopilotConversation, useCopilotContext} from './queries';
import {useApiMutation} from './useApiMutation';

interface Attempt {
  input: CopilotSendInput;
  references: PickedReference[];
}

interface Initial {
  // a saved conversation to open
  conversationId?: string;
  // a day of the trip the questions are about (from the day's "ask" button)
  dayId?: string;
}

// State of one Live Travel Copilot chat about ONE trip (AI-008): the open conversation, the day and places the
// next question points at, sending (a conversation is created with the first question) and "retry". Nothing is
// saved when an answer fails, so asking again sends exactly the same input.
export function useCopilotChat(tripId: string, initial: Initial = {}) {
  const qc = useQueryClient();
  const context = useCopilotContext(tripId);
  const createConversation = useApiMutation(travelAssistantApi.create);
  const sendMessage = useApiMutation(({id, input}: {id: string; input: CopilotSendInput}) =>
    travelAssistantApi.send(id, input),
  );

  const [conversationId, setConversationId] = useState<string | null>(initial.conversationId ?? null);
  // the conversation whose messages are on screen (a new one starts empty and is not fetched)
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = useCopilotConversation(conversationId && conversationId !== loadedId ? conversationId : null);
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState<string | null>(null);
  const [references, setReferences] = useState<PickedReference[]>([]);
  const [text, setText] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [failure, setFailure] = useState<{attempt: Attempt; error: CopilotErrorInfo} | null>(null);

  // opened from a day of the trip: the questions are about that day
  useEffect(() => {
    if (!initial.dayId || conversationId) {
      return;
    }
    const day = context.data?.itinerary.days.find(item => item.id === initial.dayId);
    if (day?.date) {
      setDate(day.date);
    }
  }, [initial.dayId, conversationId, context.data]);

  // a saved conversation arrives
  useEffect(() => {
    const data = loading.data;
    if (!data || data.conversation.id !== conversationId) {
      return;
    }
    setMessages(data.messages);
    setTitle(data.conversation.title);
    setDate(data.conversation.selectedDate);
    setReferences([]);
    setFailure(null);
    setLoadedId(data.conversation.id);
  }, [loading.data, conversationId]);

  const startNew = () => {
    setConversationId(null);
    setLoadedId(null);
    setMessages([]);
    setTitle('');
    setDate(null);
    setReferences([]);
    setText('');
    setFailure(null);
  };

  const open = (id: string) => {
    if (id === conversationId) {
      return;
    }
    setConversationId(id);
    setLoadedId(null);
    setMessages([]);
    setFailure(null);
  };

  const busy = pending !== null || createConversation.isPending || sendMessage.isPending;

  const send = async (attempt: Attempt) => {
    if (busy) {
      return;
    }
    setFailure(null);
    setPending(attempt.input.message);
    let id = conversationId;
    try {
      if (!id) {
        const created = await createConversation.mutateAsync({
          tripPlanId: tripId,
          ...(attempt.input.date && {date: attempt.input.date}),
        });
        id = created.id;
        // loaded first: out of an event handler a state change renders at once, and a conversation that is open but
        // not yet "loaded" would be fetched, though it is the one that is on screen
        setLoadedId(id);
        setConversationId(id);
      }
      const exchange = await sendMessage.mutateAsync({id, input: attempt.input});
      setMessages(previous => [...previous, exchange.userMessage, exchange.assistantMessage]);
      setTitle(exchange.conversation.title);
      // a question that a failure brought back to the box is used up by its retry
      setText(current => (current.trim() === attempt.input.message ? '' : current));
      setReferences(current => (current === attempt.references ? [] : current));
      void qc.invalidateQueries({queryKey: queryKeys.copilotConversations(tripId)});
    } catch (error) {
      setFailure({attempt, error: copilotError(error)});
      // what was written comes back to the box, so it can be changed and sent again
      setText(current => current || attempt.input.message);
      setReferences(current => (current.length > 0 ? current : attempt.references));
    } finally {
      setPending(null);
    }
  };

  // Asks one question (the box is emptied at once: the question is on screen; a failure brings it back).
  const ask = (message: string) => {
    const input: CopilotSendInput = {
      message: message.trim(),
      date,
      today: ymd(new Date()),
      ...(references.length > 0 && {references: references.map(({type, id}) => ({type, id}))}),
    };
    if (!input.message) {
      return;
    }
    setText(current => (current.trim() === input.message ? '' : current));
    setReferences([]);
    void send({input, references});
  };

  const loadError = loading.isError && conversationId ? copilotError(loading.error) : null;
  const opening = !!conversationId && conversationId !== loadedId && !loadError;

  return {
    context,
    conversationId,
    messages,
    title,
    date,
    setDate,
    references,
    setReferences,
    text,
    setText,
    pending,
    failure,
    busy,
    opening,
    loadError,
    reload: () => void loading.refetch(),
    empty: messages.length === 0 && pending === null && !failure,
    ask,
    retry: () => failure && void send(failure.attempt),
    startNew,
    open,
    rename: setTitle,
  };
}
