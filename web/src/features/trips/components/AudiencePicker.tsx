import {useEffect, useState} from 'react';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {IoClose, IoEarth, IoLockClosed, IoPeople} from 'react-icons/io5';
import {IconType} from 'react-icons';
import Toast from '@/components/ui/Toast';
import {connectionErrorKey} from '@/lib/apiClient';
import {tripsApi} from '../api/tripsApi';
import {AUDIENCES, type PostAudience} from '../types';

const ICONS: Record<PostAudience, IconType> = {public: IoEarth, followers: IoPeople, only_me: IoLockClosed};

// The little icon of who sees a post (next to the time, like Facebook).
export function AudienceIcon({audience = 'public', size = 12}: {audience?: PostAudience; size?: number}) {
  const {t} = useTranslation();
  const Icon = ICONS[audience];
  return <Icon size={size} role="img" aria-label={t(`trips.audience.${audience}`)} />;
}

// Public / Followers / Only me, each with a line that says who it is for.
export function AudiencePicker({value, onChange}: {value: PostAudience; onChange: (value: PostAudience) => void}) {
  const {t} = useTranslation();
  return (
    <div role="radiogroup" aria-label={t('trips.audience.label')} className="space-y-1.5">
      {AUDIENCES.map(audience => {
        const Icon = ICONS[audience];
        const selected = value === audience;
        return (
          <button
            key={audience}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(audience)}
            className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
              selected ? 'border-brand-400 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'
            }`}>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-700">
              <Icon size={18} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900">{t(`trips.audience.${audience}`)}</span>
              <span className="block text-xs text-slate-500">{t(`trips.audience.${audience}Hint`)}</span>
            </span>
            <span
              aria-hidden
              className={`grid size-5 place-items-center rounded-full border-2 ${selected ? 'border-brand-500' : 'border-slate-300'}`}>
              {selected && <span className="size-2.5 rounded-full bg-brand-500" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// "Edit audience" of the post menu: change who sees the post without touching its text or photos.
export default function AudienceDialog({
  tripId,
  current,
  onClose,
  onChanged,
}: {
  tripId: string;
  current: PostAudience;
  onClose: () => void;
  onChanged: (audience: PostAudience) => void;
}) {
  const {t} = useTranslation();
  const queryClient = useQueryClient();
  const [audience, setAudience] = useState<PostAudience>(current);

  const save = useMutation({
    mutationFn: () => tripsApi.setPostAudience(tripId, audience),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: ['tripPost', tripId]});
      queryClient.invalidateQueries({queryKey: ['publicTrips']});
      Toast.show({type: 'success', text1: t('trips.audience.saved')});
      onChanged(audience);
      onClose();
    },
    onError: error =>
      Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(error) ?? 'trips.audience.failed')}),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[900] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={t('trips.audience.title')}>
      <div className="absolute inset-0 animate-fade-in bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md animate-pop-in rounded-3xl bg-white p-6 shadow-2xl">
        <button
          type="button"
          aria-label={t('common.close')}
          onClick={onClose}
          className="absolute top-3 right-3 grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100">
          <IoClose size={20} />
        </button>
        <h2 className="text-lg font-semibold text-slate-900">{t('trips.audience.title')}</h2>
        <div className="mt-4">
          <AudiencePicker value={audience} onChange={setAudience} />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
            {t(save.isPending ? 'trips.audience.saving' : 'trips.audience.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
