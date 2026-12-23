import {useEffect, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoAdd, IoChatbubblesOutline, IoClose, IoCreateOutline, IoTrashOutline} from 'react-icons/io5';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Toast from '@/components/ui/Toast';
import {formatDate} from '@/lib/date';
import {apiMessage} from '@/lib/apiClient';
import {copilotError} from '../errors';
import {
  useCopilotConversations,
  useDeleteCopilotConversation,
  useRenameCopilotConversation,
} from '../hooks/useTravelAssistant';
import {COPILOT_MAX_TITLE, type CopilotConversation} from '../types';

// Drawer with the conversations of this trip: open one, start a new one, rename, delete. Rename and delete ask
// in the app's own dialogs (never the browser's confirm).
export default function CopilotConversations({
  tripId,
  open,
  currentId,
  onClose,
  onSelect,
  onNew,
  onRenamed,
  onDeleted,
}: {
  tripId: string;
  open: boolean;
  currentId: string | null;
  onClose: () => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRenamed: (id: string, title: string) => void;
  onDeleted: (id: string) => void;
}) {
  const {t} = useTranslation();
  const {data: conversations = [], isLoading, isError, refetch} = useCopilotConversations(tripId, open);
  const rename = useRenameCopilotConversation(tripId);
  const remove = useDeleteCopilotConversation(tripId);
  const [toRename, setToRename] = useState<CopilotConversation | null>(null);
  const [title, setTitle] = useState('');
  const [titleError, setTitleError] = useState('');
  const [toDelete, setToDelete] = useState<CopilotConversation | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !toDelete && !toRename && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, toDelete, toRename]);

  if (!open) {
    return null;
  }

  const startRename = (conversation: CopilotConversation) => {
    setToRename(conversation);
    setTitle(conversation.title);
    setTitleError('');
  };

  const confirmRename = () => {
    const next = title.replace(/\s+/g, ' ').trim();
    if (!next) {
      setTitleError(t('copilot.rename.empty'));
      return;
    }
    if (next.length > COPILOT_MAX_TITLE) {
      setTitleError(t('copilot.rename.tooLong', {max: COPILOT_MAX_TITLE}));
      return;
    }
    const target = toRename!;
    rename.mutate(
      {id: target.id, title: next},
      {
        onSuccess: updated => {
          onRenamed(updated.id, updated.title);
          setToRename(null);
        },
        onError: error =>
          setTitleError(apiMessage(error) ? t(copilotError(error).key, copilotError(error).params) : t('copilot.rename.failed')),
      },
    );
  };

  return (
    <>
      <div className="absolute inset-0 z-20 animate-fade-in bg-slate-900/20" onClick={onClose} />
      <aside
        aria-label={t('copilot.history')}
        className="absolute inset-y-0 right-0 z-30 flex w-80 max-w-[88%] animate-fade-in flex-col bg-white shadow-2xl ring-1 ring-slate-200 md:rounded-l-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h2 className="font-semibold text-slate-900">{t('copilot.history')}</h2>
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={onClose}
            className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100">
            <IoClose size={20} />
          </button>
        </div>

        <div className="p-3">
          <button type="button" onClick={onNew} className="btn btn-primary w-full">
            <IoAdd size={18} />
            {t('copilot.newConversation')}
          </button>
        </div>

        <ul className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
          {isLoading &&
            [0, 1, 2].map(i => (
              <li key={i} className="animate-pulse space-y-2 rounded-xl p-3">
                <div className="h-3 w-3/4 rounded bg-slate-200" />
                <div className="h-2.5 w-1/3 rounded bg-slate-100" />
              </li>
            ))}
          {isError && (
            <li className="flex flex-col items-center gap-2 p-6 text-center text-sm text-slate-500" role="alert">
              {t('copilot.historyFailed')}
              <button type="button" onClick={() => refetch()} className="btn btn-outline px-3 py-1.5 text-sm">
                {t('copilot.retry')}
              </button>
            </li>
          )}
          {!isLoading && !isError && conversations.length === 0 && (
            <li className="flex flex-col items-center gap-2 p-6 text-center text-sm text-slate-500">
              <IoChatbubblesOutline size={28} className="text-slate-300" />
              {t('copilot.noHistory')}
            </li>
          )}
          {conversations.map(conversation => {
            const active = conversation.id === currentId;
            const name = conversation.title || t('copilot.untitled');
            return (
              <li key={conversation.id} className="group relative">
                <button
                  type="button"
                  onClick={() => onSelect(conversation.id)}
                  aria-current={active}
                  className={`w-full rounded-xl py-2.5 pr-[4.75rem] pl-3 text-left transition ${
                    active ? 'bg-brand-50 ring-1 ring-brand-200' : 'hover:bg-slate-50'
                  }`}>
                  <span className={`block truncate text-sm font-medium ${active ? 'text-brand-800' : 'text-slate-800'}`}>
                    {name}
                  </span>
                  <span className="text-xs text-slate-400">
                    {formatDate(conversation.updatedAt)} · {t('copilot.messageCount', {count: conversation.messageCount})}
                  </span>
                </button>
                <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center">
                  <button
                    type="button"
                    aria-label={t('copilot.rename.open', {name})}
                    title={t('copilot.rename.title')}
                    onClick={() => startRename(conversation)}
                    className="grid size-8 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                    <IoCreateOutline size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={t('copilot.delete.open', {name})}
                    title={t('copilot.delete.title')}
                    onClick={() => setToDelete(conversation)}
                    className="grid size-8 place-items-center rounded-full text-slate-400 transition hover:bg-rose-50 hover:text-rose-600">
                    <IoTrashOutline size={16} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </aside>

      <ConfirmModal
        visible={toRename !== null}
        title={t('copilot.rename.title')}
        confirmText={t('copilot.rename.save')}
        onCancel={() => setToRename(null)}
        onConfirm={confirmRename}>
        <label className="block text-sm text-slate-600">
          <span className="sr-only">{t('copilot.rename.field')}</span>
          <input
            type="text"
            value={title}
            maxLength={COPILOT_MAX_TITLE + 20}
            autoFocus
            aria-invalid={titleError !== '' || undefined}
            onChange={e => {
              setTitle(e.target.value);
              setTitleError('');
            }}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                confirmRename();
              }
            }}
            placeholder={t('copilot.rename.field')}
            className="field w-full"
          />
        </label>
        {titleError && (
          <p role="alert" className="mt-2 text-sm text-rose-600">
            {titleError}
          </p>
        )}
      </ConfirmModal>

      <ConfirmModal
        visible={toDelete !== null}
        title={t('copilot.delete.title')}
        confirmText={t('common.delete')}
        danger
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          const target = toDelete;
          setToDelete(null);
          if (!target) {
            return;
          }
          remove.mutate(target.id, {
            onSuccess: () => onDeleted(target.id),
            onError: () => Toast.show({type: 'error', text1: t('common.failed'), text2: t('copilot.delete.failed')}),
          });
        }}>
        <p className="text-center text-sm text-slate-600">
          {t('copilot.delete.text', {title: toDelete?.title || t('copilot.untitled')})}
        </p>
      </ConfirmModal>
    </>
  );
}
