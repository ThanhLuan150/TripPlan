import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoDownloadOutline, IoEyeOffOutline, IoEyeOutline, IoOpenOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import AdminAvatar from '../components/AdminAvatar';
import AdminCard from '../components/AdminCard';
import AdminLoadingState from '../components/AdminLoadingState';
import AdminModal from '../components/AdminModal';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminPagination from '../components/AdminPagination';
import AdminSearch from '../components/AdminSearch';
import AdminStatusBadge from '../components/AdminStatusBadge';
import NoResults from '../components/NoResults';
import {adminButton, adminInput, adminToolbar} from '../components/styles';
import {commentsTable} from '../exports';
import {useModerateComment, useReportedComments} from '../hooks/useAdminData';
import {useAdminFormat} from '../hooks/useAdminFormat';
import {useAdminToast} from '../hooks/useAdminToast';
import {useTableState} from '../hooks/useTableState';
import {downloadPdf} from '../pdf';
import {moderationReasonLabel} from '../status';
import type {AdminReportedComment, CommentModerationFilter, ModerationReason} from '../types';

const TABS: CommentModerationFilter[] = ['pending', 'hidden', 'all'];
const MAX_NOTE = 300;

const matches = (comment: AdminReportedComment, tab: CommentModerationFilter) =>
  tab === 'all' ? true : tab === 'hidden' ? comment.hidden : comment.pendingReports > 0 && !comment.hidden;

// Reported comments (COMMUNITY-009): who was reported for what, hide / restore a comment, and what moderators
// did before (the history of each comment). Who reported is never shown.
export default function CommentModerationPage() {
  const {t, i18n} = useTranslation();
  const format = useAdminFormat();
  const toast = useAdminToast();
  const moderate = useModerateComment();
  const {data, isLoading} = useReportedComments('all');
  const [tab, setTab] = useState<CommentModerationFilter>('pending');
  const table = useTableState(
    data?.filter(comment => matches(comment, tab)),
    {searchText: comment => `${comment.content} ${comment.author} ${comment.postTitle}`, pageSize: 6},
  );
  const [target, setTarget] = useState<{comment: AdminReportedComment; hide: boolean} | null>(null);
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<string | null>(null);

  const close = () => {
    setTarget(null);
    setNote('');
  };

  return (
    <>
      <AdminPageHeader
        title={t('admin.commentModeration.title')}
        description={t('admin.commentModeration.description')}
        actions={
          <button
            type="button"
            className={adminButton.secondary}
            disabled={!table.total}
            onClick={() => downloadPdf(commentsTable(table.all, t, format, i18n.language)).catch(toast.failed)}>
            <IoDownloadOutline size={16} aria-hidden />
            {t('admin.common.export')}
          </button>
        }
      />

      <AdminCard>
        <div className={adminToolbar}>
          <div role="group" aria-label={t('admin.common.status')} className="flex rounded-lg bg-slate-100 p-0.5">
            {TABS.map(value => (
              <button
                key={value}
                type="button"
                aria-pressed={tab === value}
                onClick={() => {
                  setTab(value);
                  table.setPage(1);
                }}
                className={`flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition sm:flex-none ${
                  tab === value ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}>
                {t(`admin.commentModeration.tabs.${value}`)}
                <span className="text-xs text-slate-400 tabular-nums">
                  {(data ?? []).filter(comment => matches(comment, value)).length}
                </span>
              </button>
            ))}
          </div>
          <AdminSearch value={table.query} onChange={table.setQuery} placeholder={t('admin.commentModeration.search')} />
        </div>

        {isLoading ? (
          <AdminLoadingState variant="table" />
        ) : table.rows.length ? (
          <ul className="divide-y divide-slate-100">
            {table.rows.map(comment => (
              <li key={comment.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{comment.postTitle || t('admin.commentModeration.unknownPost')}</span>
                    <span aria-hidden>·</span>
                    <span>{format.relative(comment.lastReportedAt)}</span>
                    <AdminStatusBadge tone={comment.hidden ? 'danger' : 'success'}>
                      {t(comment.hidden ? 'admin.commentModeration.hidden' : 'admin.commentModeration.visible')}
                    </AdminStatusBadge>
                    {comment.isReply && <AdminStatusBadge tone="neutral">{t('admin.commentModeration.reply')}</AdminStatusBadge>}
                  </div>
                  <p className="mt-1.5 text-sm break-words whitespace-pre-line text-slate-900">{comment.content}</p>
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <AdminAvatar name={comment.author} size="sm" />
                    {comment.author}
                    <span aria-hidden>·</span>
                    {t('admin.commentModeration.reports', {count: comment.reportsCount})}
                    {(Object.entries(comment.reasons) as [ModerationReason, number][]).map(([reason, count]) => (
                      <AdminStatusBadge key={reason} tone="warning">
                        {t(moderationReasonLabel[reason])} ({count})
                      </AdminStatusBadge>
                    ))}
                  </p>
                  {comment.details.map((detail, index) => (
                    <p key={index} className="mt-1.5 rounded-lg bg-slate-50 p-2 text-sm break-words whitespace-pre-line text-slate-700">
                      <span className="block text-xs font-medium text-slate-500">{t('admin.moderation.reporterNote')}</span>
                      {detail.details}
                    </p>
                  ))}
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <a
                      href={`${routes.PublicTrip(comment.postId)}?comment=${comment.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
                      <IoOpenOutline size={14} aria-hidden />
                      {t('admin.moderation.openPost')}
                    </a>
                    {comment.history.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={history === comment.id}
                        onClick={() => setHistory(history === comment.id ? null : comment.id)}
                        className="text-sm font-medium text-slate-600 hover:underline">
                        {t('admin.commentModeration.history', {count: comment.history.length})}
                      </button>
                    )}
                  </div>
                  {history === comment.id && (
                    <ol aria-label={t('admin.commentModeration.historyTitle')} className="mt-2 space-y-1 border-l-2 border-slate-200 pl-3 text-sm text-slate-600">
                      {comment.history.map((entry, index) => (
                        <li key={index}>
                          <span className="font-medium text-slate-800">{t(`admin.commentModeration.actions.${entry.action}`)}</span> ·{' '}
                          {entry.by} · {format.dateTime(entry.at)}
                          {entry.note && <span className="block text-xs text-slate-500">{entry.note}</span>}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
                <div className="flex shrink-0 gap-2">
                  {comment.hidden ? (
                    <button
                      type="button"
                      className={adminButton.primary}
                      aria-label={t('admin.commentModeration.restoreItem', {name: comment.content})}
                      onClick={() => setTarget({comment, hide: false})}>
                      <IoEyeOutline size={16} aria-hidden />
                      {t('admin.commentModeration.restore')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={adminButton.danger}
                      aria-label={t('admin.commentModeration.hideItem', {name: comment.content})}
                      onClick={() => setTarget({comment, hide: true})}>
                      <IoEyeOffOutline size={16} aria-hidden />
                      {t('admin.commentModeration.hide')}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <NoResults onReset={table.reset} />
        )}
        <AdminPagination {...table} onPageChange={table.setPage} />
      </AdminCard>

      {target && (
        <AdminModal
          title={t(target.hide ? 'admin.commentModeration.hideTitle' : 'admin.commentModeration.restoreTitle')}
          description={t(target.hide ? 'admin.commentModeration.hideText' : 'admin.commentModeration.restoreText')}
          onClose={close}
          busy={moderate.isPending}
          footer={
            <>
              <button type="button" className={adminButton.secondary} onClick={close}>
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className={target.hide ? adminButton.danger : adminButton.primary}
                disabled={moderate.isPending}
                onClick={() => {
                  const {comment, hide} = target;
                  moderate.mutate(
                    {id: comment.id, hide, note: note.trim() || undefined},
                    {
                      onSuccess: () => {
                        close();
                        toast.done(t(hide ? 'admin.commentModeration.hidden_done' : 'admin.commentModeration.restored_done'));
                      },
                      onError: toast.failed,
                    },
                  );
                }}>
                {t(target.hide ? 'admin.commentModeration.hide' : 'admin.commentModeration.restore')}
              </button>
            </>
          }>
          <label htmlFor="comment-moderation-note" className="mb-1 block text-sm font-medium text-slate-700">
            {t('admin.commentModeration.noteLabel')}
          </label>
          <input
            id="comment-moderation-note"
            value={note}
            maxLength={MAX_NOTE}
            onChange={event => setNote(event.target.value)}
            placeholder={t('admin.commentModeration.notePlaceholder')}
            className={adminInput}
          />
        </AdminModal>
      )}
    </>
  );
}
