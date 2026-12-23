import {useRef, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {CopilotMessage} from '../api';
import {BackPill, Loading} from '../components';
import ChatBubble from '../components/ChatBubble';
import ChatToolbar from '../components/ChatToolbar';
import CopilotComposer from '../components/CopilotComposer';
import CopilotContextBanner from '../components/CopilotContextBanner';
import CopilotHistory from '../components/CopilotHistory';
import {AssistantMessage, FailedMessage, UserMessage} from '../components/CopilotMessage';
import TypingDots from '../components/TypingDots';
import {useCopilotChat} from '../hooks/useCopilotChat';
import {colors, shadow} from '../lib/theme';

const suggestionKeys = [
  'copilot.suggestions.waiting',
  'copilot.suggestions.moreTime',
  'copilot.suggestions.prepare',
  'copilot.suggestions.afternoon',
];

// AI-008 Live Travel Copilot: a chat about ONE trip. Opened from the trip (optionally about one day of it, or on a
// saved conversation). The conversation is created with the first question.
export default function TripCopilot() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {id, dayId, conversationId} = useRoute<any>().params as {id: string; dayId?: string; conversationId?: string};
  const chat = useCopilotChat(id, {dayId, conversationId});
  const [historyOpen, setHistoryOpen] = useState(false);
  const list = useRef<FlatList<CopilotMessage>>(null);

  const startNew = () => {
    setHistoryOpen(false);
    chat.startNew();
  };

  if (chat.context.isLoading) {
    return <Loading />;
  }

  // the trip does not exist or the person cannot open it (the backend answers 404 for both)
  if (chat.context.isError || !chat.context.data) {
    return (
      <View style={styles.unavailable} accessibilityRole="alert">
        <BackPill onPress={() => navigation.goBack()} />
        <Text style={styles.unavailableText}>{t('copilot.tripUnavailable')}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.retryButton}
          onPress={() => chat.context.refetch()}>
          <Ionicons name="reload" size={16} color={colors.primaryDark} />
          <Text style={styles.retryButtonText}>{t('copilot.retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const context = chat.context.data;
  const days = context.itinerary.days;

  return (
    // Android resizes the window by itself (adjustResize); only iOS needs the padding
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <BackPill onPress={() => navigation.goBack()} />
      <View style={styles.toolbar}>
        <ChatToolbar
          title={chat.title || t('copilot.title')}
          canStartNew={!chat.busy && !(chat.empty && !chat.conversationId)}
          onHistory={() => setHistoryOpen(true)}
          onNew={startNew}
        />
      </View>
      <CopilotContextBanner context={context} date={chat.date} />
      <CopilotHistory
        tripId={context.trip.id}
        open={historyOpen}
        currentId={chat.conversationId}
        onClose={() => setHistoryOpen(false)}
        onSelect={conversation => {
          setHistoryOpen(false);
          chat.open(conversation);
        }}
        onNew={startNew}
        onRenamed={(renamed, title) => renamed === chat.conversationId && chat.rename(title)}
        onDeleted={deleted => deleted === chat.conversationId && startNew()}
      />

      {chat.opening ? (
        <View style={styles.center} accessibilityLabel={t('copilot.loading')}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : chat.loadError ? (
        <View style={styles.center} accessibilityRole="alert">
          <Text style={styles.errorText}>{t(chat.loadError.key, chat.loadError.params ?? {})}</Text>
          <View style={styles.errorActions}>
            {chat.loadError.retryable && (
              <TouchableOpacity accessibilityRole="button" style={styles.retryButton} onPress={chat.reload}>
                <Ionicons name="reload" size={16} color={colors.primaryDark} />
                <Text style={styles.retryButtonText}>{t('copilot.retry')}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity accessibilityRole="button" style={styles.newButton} onPress={startNew}>
              <Text style={styles.newButtonText}>{t('copilot.newConversation')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <FlatList
          ref={list}
          style={styles.messages}
          data={chat.messages}
          keyExtractor={message => message.id}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.messagesContent}
          onContentSizeChange={() => list.current?.scrollToEnd()}
          renderItem={({item}) => (
            <View style={styles.message}>
              {item.role === 'user' ? (
                <UserMessage tripId={context.trip.id} message={item} />
              ) : (
                <AssistantMessage tripId={context.trip.id} message={item} />
              )}
            </View>
          )}
          ListHeaderComponent={
            chat.empty ? (
              <View testID="copilot-empty">
                <View style={[styles.intro, shadow]}>
                  <Text style={styles.introTitle}>{t('copilot.empty.title', {name: context.trip.name})}</Text>
                  <Text style={styles.introText}>{t('copilot.empty.text')}</Text>
                </View>
                <View style={styles.suggestions}>
                  {suggestionKeys.map(key => (
                    <TouchableOpacity
                      key={key}
                      accessibilityRole="button"
                      disabled={chat.busy}
                      style={[styles.suggestion, chat.busy && styles.disabled]}
                      onPress={() => chat.ask(t(key))}>
                      <Ionicons name="sparkles" size={14} color={colors.primaryDark} />
                      <Text style={styles.suggestionText}>{t(key)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null
          }
          ListFooterComponent={
            <View style={styles.footer}>
              {(chat.pending !== null || chat.failure) && (
                <ChatBubble mine text={chat.pending ?? chat.failure?.attempt.input.message ?? ''} />
              )}
              {chat.pending !== null && (
                <View accessibilityLabel={t('copilot.typing')} testID="copilot-typing">
                  <TypingDots />
                </View>
              )}
              {chat.failure && chat.pending === null && (
                <FailedMessage error={chat.failure.error} busy={chat.busy} onRetry={chat.retry} />
              )}
            </View>
          }
        />
      )}

      <CopilotComposer
        value={chat.text}
        onChange={chat.setText}
        onSend={() => chat.ask(chat.text)}
        disabled={chat.busy || chat.opening || !!chat.loadError}
        days={days}
        date={chat.date}
        onDateChange={chat.setDate}
        references={chat.references}
        onReferencesChange={chat.setReferences}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#fff', paddingTop: 36},
  toolbar: {paddingLeft: 36},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12},
  messages: {flex: 1, paddingHorizontal: 16},
  messagesContent: {flexGrow: 1, justifyContent: 'flex-end', paddingVertical: 12},
  message: {marginTop: 8},
  footer: {gap: 8, marginTop: 8},
  intro: {padding: 14, gap: 4, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: '#B8EFEA'},
  introTitle: {color: colors.text, fontSize: 15, fontWeight: '700'},
  introText: {color: colors.body, fontSize: 13, lineHeight: 19},
  suggestions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12, marginBottom: 8},
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#B8EFEA',
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  suggestionText: {color: colors.primaryDeep, fontSize: 13, fontWeight: '500', flexShrink: 1},
  disabled: {opacity: 0.5},
  unavailable: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32, backgroundColor: '#fff'},
  unavailableText: {color: colors.body, fontSize: 15, textAlign: 'center', lineHeight: 22},
  errorText: {color: colors.body, fontSize: 14, textAlign: 'center', lineHeight: 21},
  errorActions: {flexDirection: 'row', gap: 10},
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
  },
  retryButtonText: {color: colors.primaryDark, fontWeight: '700'},
  newButton: {paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: colors.primary},
  newButtonText: {color: '#fff', fontWeight: '700'},
});
