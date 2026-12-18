import {useMutation, useQueryClient} from '@tanstack/react-query';
import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoCreateOutline} from 'react-icons/io5';
import Toast from '@/components/ui/Toast';
import {connectionErrorKey} from '@/lib/apiClient';
import {tripsApi} from '../api/tripsApi';
import {MAX_TRIP_DESCRIPTION} from '../types';

// The short description of a trip (what the global search also looks in). Everybody who can open the
// trip reads it; only the owner can write or change it. A blank text removes it.
export default function TripDescription({
  tripId,
  description = '',
  canEdit,
}: {
  tripId: string;
  description?: string;
  canEdit: boolean;
}) {
  const {t} = useTranslation();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(description);

  const save = useMutation({
    mutationFn: () => tripsApi.setDescription(tripId, text),
    onSuccess: () => {
      setEditing(false);
      Toast.show({type: 'success', text1: t('trips.description.saved')});
      queryClient.invalidateQueries({queryKey: ['trip', tripId]});
    },
    onError: failure =>
      Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(failure) ?? 'trips.description.failed')}),
  });

  if (!editing && !description && !canEdit) return null;

  if (!editing) {
    return (
      <section aria-label={t('trips.description.title')} className="card flex items-start gap-3 p-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-slate-700">{t('trips.description.title')}</h2>
          <p className={`mt-1 text-sm whitespace-pre-line ${description ? 'text-slate-700' : 'text-slate-400'}`}>
            {description || t('trips.description.empty')}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            aria-label={t('trips.description.edit')}
            className="grid size-9 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
            onClick={() => {
              setText(description);
              setEditing(true);
            }}>
            <IoCreateOutline size={18} />
          </button>
        )}
      </section>
    );
  }

  return (
    <form
      aria-label={t('trips.description.title')}
      className="card space-y-2 p-4"
      onSubmit={event => {
        event.preventDefault();
        save.mutate();
      }}>
      <label htmlFor="trip-description" className="text-sm font-semibold text-slate-700">
        {t('trips.description.title')}
      </label>
      <textarea
        id="trip-description"
        value={text}
        maxLength={MAX_TRIP_DESCRIPTION}
        rows={3}
        placeholder={t('trips.description.placeholder')}
        onChange={event => setText(event.target.value)}
        className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-400">{`${text.length}/${MAX_TRIP_DESCRIPTION}`}</span>
        <div className="flex gap-2">
          <button type="button" className="btn btn-outline" disabled={save.isPending} onClick={() => setEditing(false)}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={save.isPending}>
            {t('trips.description.save')}
          </button>
        </div>
      </div>
    </form>
  );
}
