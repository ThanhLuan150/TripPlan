import {useId, useState} from 'react';
import FieldError from '@/components/ui/FieldError';
import {useTranslation} from 'react-i18next';
import AdminModal from '../components/AdminModal';
import AdminSelect from '../components/AdminSelect';
import {adminButton, adminInput} from '../components/styles';
import type {AdminUser} from '../types';
import {UserSummaryList} from './UserSummary';

interface DialogProps {
  users: AdminUser[];
  busy: boolean;
  error?: string;
  onClose: () => void;
}

const ErrorNote = ({error}: {error?: string}) =>
  error ? (
    <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
      {error}
    </p>
  ) : null;

// Lengths an admin can pick: days, or "indefinite" (until an admin restores the account).
export const SUSPENSION_DURATIONS = [
  {value: '1', days: 1, labelKey: 'd1'},
  {value: '3', days: 3, labelKey: 'd3'},
  {value: '7', days: 7, labelKey: 'd7'},
  {value: '14', days: 14, labelKey: 'd14'},
  {value: '30', days: 30, labelKey: 'd30'},
  {value: '90', days: 90, labelKey: 'd90'},
  {value: '365', days: 365, labelKey: 'd365'},
  {value: 'indefinite', days: null, labelKey: 'indefinite'},
] as const;

export const DEFAULT_DURATION = '7';

// Suspend one or several accounts: the reason is required and so is a length (days or indefinite).
// The users cannot use the app until the time is up or an admin restores the account; their data is kept.
export function UserSuspendDialog({
  users,
  busy,
  error,
  onSubmit,
  onClose,
}: DialogProps & {onSubmit: (reason: string, days: number | null) => void}) {
  const {t} = useTranslation();
  const id = useId();
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState<string>(DEFAULT_DURATION);
  const [submitted, setSubmitted] = useState(false);
  const missing = reason.trim().length < 3;

  const submit = () => {
    setSubmitted(true);
    if (!missing) {
      onSubmit(reason.trim(), SUSPENSION_DURATIONS.find(option => option.value === duration)?.days ?? null);
    }
  };

  return (
    <AdminModal
      title={users.length > 1 ? t('admin.users.dialogs.suspendMany', {count: users.length}) : t('admin.users.suspendAccount')}
      description={t('admin.users.dialogs.suspendText')}
      onClose={onClose}
      busy={busy}
      role="alertdialog"
      footer={
        <>
          <button type="button" className={adminButton.secondary} onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="button" className={adminButton.danger} disabled={busy} onClick={submit}>
            {busy ? t('admin.users.dialogs.saving') : t('admin.users.dialogs.confirmSuspension')}
          </button>
        </>
      }>
      <div className="space-y-4">
        <ErrorNote error={error} />
        <UserSummaryList users={users} />
        <div>
          <label htmlFor={`${id}-duration`} className="mb-1 block text-sm font-medium text-slate-700">
            {t('admin.users.dialogs.duration')}
          </label>
          <AdminSelect
            id={`${id}-duration`}
            value={duration}
            onChange={setDuration}
            options={SUSPENSION_DURATIONS.map(option => ({value: option.value, label: t(`admin.users.dialogs.durations.${option.labelKey}`)}))}
          />
          <p className="mt-1 text-xs text-slate-500">{t('admin.users.dialogs.durationHelp')}</p>
        </div>
        <div>
          <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
            {t('admin.users.dialogs.reason')}
          </label>
          <textarea
            id={id}
            rows={3}
            maxLength={500}
            value={reason}
            onChange={e => setReason(e.target.value)}
            aria-invalid={submitted && missing}
            aria-describedby={submitted && missing ? `${id}-error` : undefined}
            placeholder={t('admin.users.dialogs.reasonPlaceholder')}
            className={`${adminInput} h-auto resize-none py-2 ${submitted && missing ? 'border-rose-400' : ''}`}
          />
          <FieldError id={`${id}-error`} className="mt-1">
            {submitted && missing && t('admin.users.errors.reasonRequired')}
          </FieldError>
        </div>
      </div>
    </AdminModal>
  );
}

// Reactivate (unlock) one or several accounts.
// An optional note is kept in the moderation history of the account.
export function UserReactivateDialog({users, busy, error, onSubmit, onClose}: DialogProps & {onSubmit: (note?: string) => void}) {
  const {t} = useTranslation();
  const id = useId();
  const [note, setNote] = useState('');
  return (
    <AdminModal
      title={users.length > 1 ? t('admin.users.dialogs.reactivateMany', {count: users.length}) : t('admin.users.reactivateAccount')}
      description={t('admin.users.dialogs.reactivateText')}
      onClose={onClose}
      busy={busy}
      role="alertdialog"
      footer={
        <>
          <button type="button" className={adminButton.secondary} onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="button" className={adminButton.primary} disabled={busy} onClick={() => onSubmit(note.trim() || undefined)}>
            {busy ? t('admin.users.dialogs.saving') : t('admin.users.dialogs.confirmReactivation')}
          </button>
        </>
      }>
      <div className="space-y-4">
        <ErrorNote error={error} />
        <UserSummaryList users={users} />
        <div>
          <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
            {t('admin.users.dialogs.restoreNote')}
          </label>
          <textarea
            id={id}
            rows={2}
            maxLength={500}
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder={t('admin.users.dialogs.restoreNotePlaceholder')}
            className={`${adminInput} h-auto resize-none py-2`}
          />
        </div>
      </div>
    </AdminModal>
  );
}

// Delete an account: the user can no longer sign in (soft delete on the backend).
export function UserDeleteDialog({users, busy, error, onSubmit, onClose}: DialogProps & {onSubmit: () => void}) {
  const {t} = useTranslation();
  return (
    <AdminModal
      title={users.length > 1 ? t('admin.users.dialogs.deleteMany', {count: users.length}) : t('admin.users.deleteAccount')}
      description={t('admin.users.dialogs.deleteText')}
      onClose={onClose}
      busy={busy}
      role="alertdialog"
      footer={
        <>
          <button type="button" className={adminButton.secondary} onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="button" className={adminButton.danger} disabled={busy} onClick={onSubmit}>
            {busy ? t('admin.users.dialogs.deleting') : t('admin.users.deleteAccount')}
          </button>
        </>
      }>
      <div className="space-y-4">
        <ErrorNote error={error} />
        <UserSummaryList users={users} />
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{t('admin.users.dialogs.deleteWarning')}</p>
      </div>
    </AdminModal>
  );
}
