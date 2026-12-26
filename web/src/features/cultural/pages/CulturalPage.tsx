import {FormEvent, useEffect, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {IoTrashOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DatePicker from '@/components/ui/DatePicker';
import {toInputDate} from '@/lib/date';
import {Disclaimer, Failure, Loading, type Place, PlaceFields} from '../components/Parts';
import {useCulturalOptions, useGenerateGuide, useGuides, useRemoveGuide, useTripContext} from '../hooks';
import type {GuideHead} from '../types';

const toList = (value: string) => value.split(',').map(item => item.trim()).filter(Boolean);

// AI-012: build a guide for a destination (or a trip: ?trip=<id>), and come back to the saved ones.
export default function CulturalPage() {
  const {t, i18n} = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const tripId = params.get('trip');
  const options = useCulturalOptions();
  const trip = useTripContext(tripId);
  const generate = useGenerateGuide();
  const today = toInputDate(new Date());
  const [place, setPlace] = useState<Place>({
    destination: params.get('destination') ?? '',
    countryCode: 'VN',
    language: i18n.language.split('-')[0],
  });
  const [withDates, setWithDates] = useState(false);
  const [dates, setDates] = useState({start: today, end: today});
  const [activities, setActivities] = useState('');
  const [points, setPoints] = useState('');
  const [picked, setPicked] = useState<string[]>([]);

  // a trip fills in what it knows, once
  const context = trip.data;
  useEffect(() => {
    if (!context) {
      return;
    }
    setPlace(current => ({...current, destination: current.destination || context.destination}));
    setPicked(context.pointsOfInterest);
    if (context.startDate) {
      setWithDates(true);
      setDates({start: context.startDate, end: context.endDate || context.startDate});
    }
  }, [context]);

  const ready = place.destination.trim().length >= 2;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) {
      return;
    }
    generate.mutate(
      {
        ...place,
        destination: place.destination.trim(),
        tripPlanId: context?.tripPlanId,
        startDate: withDates ? dates.start : undefined,
        endDate: withDates ? (dates.end < dates.start ? dates.start : dates.end) : undefined,
        activities: toList(activities),
        pointsOfInterest: [...new Set([...picked, ...toList(points)])].slice(0, 15),
      },
      {onSuccess: guide => navigate(routes.CulturalGuideScreen(guide.id))},
    );
  };

  return (
    <>
      <BackHeader title={t('cultural.title')} onBack={() => navigate(routes.Home)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Disclaimer />
        <Link to={`${routes.CulturalAsk}${tripId ? `?trip=${tripId}` : ''}`} className="btn btn-outline w-full">
          {t('cultural.ask.open')}
        </Link>

        <form onSubmit={submit} aria-label={t('cultural.form.title')} className="card space-y-3 p-4">
          <h2 className="text-sm font-semibold text-slate-900">{t('cultural.form.title')}</h2>
          <PlaceFields value={place} onChange={setPlace} options={options.data} />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" className="size-4 accent-brand-700" checked={withDates} onChange={e => setWithDates(e.target.checked)} />
            {t('cultural.form.withDates')}
          </label>
          {withDates && (
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <p id="cultural-from" className="mb-1 text-xs text-slate-500">
                  {t('cultural.form.from')}
                </p>
                <DatePicker labelledBy="cultural-from" value={dates.start} onChange={start => setDates({...dates, start})} />
              </div>
              <div>
                <p id="cultural-to" className="mb-1 text-xs text-slate-500">
                  {t('cultural.form.to')}
                </p>
                <DatePicker
                  labelledBy="cultural-to"
                  align="right"
                  min={dates.start}
                  value={dates.end < dates.start ? dates.start : dates.end}
                  onChange={end => setDates({...dates, end})}
                />
              </div>
            </div>
          )}
          {!!context?.pointsOfInterest.length && (
            <fieldset className="space-y-1">
              <legend className="mb-1 text-xs text-slate-500">{t('cultural.form.tripPlaces')}</legend>
              {context.pointsOfInterest.map(item => (
                <label key={item} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    className="size-4 accent-brand-700"
                    checked={picked.includes(item)}
                    onChange={() => setPicked(picked.includes(item) ? picked.filter(other => other !== item) : [...picked, item])}
                  />
                  {item}
                </label>
              ))}
            </fieldset>
          )}
          <input
            className="field w-full"
            aria-label={t('cultural.form.activities')}
            placeholder={t('cultural.form.activities')}
            maxLength={500}
            value={activities}
            onChange={e => setActivities(e.target.value)}
          />
          <input
            className="field w-full"
            aria-label={t('cultural.form.points')}
            placeholder={t('cultural.form.points')}
            maxLength={500}
            value={points}
            onChange={e => setPoints(e.target.value)}
          />
          {generate.isError && <Failure error={generate.error} />}
          <button type="submit" className="btn btn-primary w-full" disabled={!ready || generate.isPending}>
            {t(generate.isPending ? 'cultural.form.generating' : 'cultural.form.submit')}
          </button>
        </form>

        <Guides />
      </main>
    </>
  );
}

function Guides() {
  const {t, i18n} = useTranslation();
  const [saved, setSaved] = useState(true);
  const guides = useGuides(saved);
  const remove = useRemoveGuide();
  const [removing, setRemoving] = useState<GuideHead>();

  return (
    <section aria-label={t('cultural.guides.title')} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900">{t('cultural.guides.title')}</h2>
        <button type="button" aria-pressed={!saved} className="text-sm font-medium text-brand-700 hover:underline" onClick={() => setSaved(!saved)}>
          {t(saved ? 'cultural.guides.showAll' : 'cultural.guides.showSaved')}
        </button>
      </div>
      {guides.isError ? (
        <Failure error={guides.error} />
      ) : !guides.data ? (
        <Loading />
      ) : guides.data.length === 0 ? (
        <p className="card p-4 text-center text-sm text-slate-500">{t('cultural.guides.empty')}</p>
      ) : (
        <ul className="space-y-2">
          {guides.data.map(guide => (
            <li key={guide.id} className="card flex items-center gap-3 p-3">
              <Link to={routes.CulturalGuideScreen(guide.id)} className="min-w-0 flex-1">
                <span className="block font-medium text-slate-900">{guide.destinationName}</span>
                <span className="block text-xs text-slate-500">
                  {[guide.countryCode, guide.language, new Date(guide.generatedAt).toLocaleDateString(i18n.language)].join(' · ')}
                  {guide.stale && ` · ${t('cultural.guides.stale')}`}
                </span>
              </Link>
              <button
                type="button"
                aria-label={t('cultural.guides.delete', {name: guide.destinationName})}
                className="grid size-10 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
                onClick={() => setRemoving(guide)}>
                <IoTrashOutline size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {remove.isError && <Failure error={remove.error} />}
      <ConfirmModal
        visible={!!removing}
        danger
        title={t('cultural.guides.deleteTitle')}
        confirmText={t('cultural.guides.confirmDelete')}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          remove.mutate(removing!.id);
          setRemoving(undefined);
        }}
      />
    </section>
  );
}
