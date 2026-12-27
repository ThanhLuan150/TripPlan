import {useEffect, useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {useNavigate, useParams, useSearchParams, Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {
  IoArrowBack,
  IoCalendarOutline,
  IoCamera,
  IoCheckmarkCircle,
  IoChevronDown,
  IoDocumentTextOutline,
  IoCameraOutline,
  IoEarthOutline,
  IoHeart,
  IoHeartOutline,
  IoLocationOutline,
  IoMap,
  IoPeopleOutline,
  IoShareSocialOutline,
  IoSparkles,
  IoWarningOutline,
  IoRestaurantOutline,
  IoAccessibilityOutline,
  IoTimeOutline,
} from 'react-icons/io5';
import {routes} from '@/app/routes';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Spinner from '@/components/ui/Spinner';
import Toast from '@/components/ui/Toast';
import {addCommas, formatDate} from '@/lib/date';
import {connectionErrorKey} from '@/lib/apiClient';
import {uploadErrorKey, uploadImage} from '@/lib/upload';
import {safeFileName, saveBlob} from '@/lib/download';
import {challengeApi, tripsApi} from '../api/tripsApi';
import AiEditPanel from '../components/AiEditPanel';
import DayRegeneratePanel from '../components/DayRegeneratePanel';
import RouteOptimizePanel from '../components/RouteOptimizePanel';
import BudgetEstimatePanel from '../components/BudgetEstimatePanel';
import ChallengeLocationDialog from '../components/ChallengeLocationDialog';
import ShareTripDialog from '../components/ShareTripDialog';
import SharePostDialog from '../components/SharePostDialog';
import TripMembersDialog, {RoleBadge} from '../components/TripMembersDialog';
import GroupExpenses from '../components/GroupExpenses';
import PackingList from '../components/PackingList';
import TripExpenses from '../components/TripExpenses';
import TripNotes from '../components/TripNotes';
import WeatherBadge from '../components/weather/WeatherBadge';
import WeatherWidget from '../components/WeatherWidget';
import TripDescription from '../components/TripDescription';
import TripVisibilityButton from '../components/TripVisibilityButton';
import {images} from '../data/provinceImages';
import {useFavoriteTrips, useToggleFavorite, useTripDetail, useTripWeather} from '../hooks/useTrips';
import type {Challenge} from '../types';

function Stat({label, value}: {label: string; value: string}) {
  return (
    <div className="card p-3 text-center">
      <p className="text-lg font-bold text-slate-900">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}

function Cost({label, value}: {label: string; value?: number}) {
  const {t} = useTranslation();
  return (
    <div className="rounded-xl border border-slate-100 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-semibold text-slate-900">{addCommas(value)} VND</p>
      <p className="text-[11px] text-slate-400">{t('trips.detail.perPerson')}</p>
    </div>
  );
}

export default function TripDetailPage() {
  const {t, i18n} = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {idTrip} = useParams();
  // ?day=<day id>: opened from a reminder, jump to that day
  const [searchParams] = useSearchParams();
  const targetDay = searchParams.get('day');
  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [posting, setPosting] = useState(false);
  const [managing, setManaging] = useState(false);
  const {data: result, isLoading, isError} = useTripDetail(idTrip);
  const favorites = useFavoriteTrips();
  const toggleFavorite = useToggleFavorite();
  // TRIP-005: one request feeds both the indicator of each day and the weather widget
  const weather = useTripWeather(idTrip);
  const isFavorite = (favorites.data ?? []).some(item => item._id === idTrip);

  const [openDays, setOpenDays] = useState<string[]>(['1']);
  const [imageSource, setImageSource] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<string | null>(null);
  const [retake, setRetake] = useState<Challenge | null>(null);
  // challenge whose "add photo" dialog is open (location check -> camera)
  const [locating, setLocating] = useState<Challenge | null>(null);
  const [heroError, setHeroError] = useState(false);

  // Downloads the PDF the backend builds from the saved trip (nothing is changed).
  const exportPdf = async () => {
    if (!idTrip || exporting) {
      return;
    }
    setExporting(true);
    try {
      const blob = await tripsApi.exportPdf(idTrip, i18n.resolvedLanguage ?? 'vi');
      saveBlob(blob, `${safeFileName(result?.nameTrip ?? result?.location, 'trip')}.pdf`);
    } catch (error) {
      console.log(error);
      Toast.show({
        type: 'error',
        text1: t('common.failed'),
        text2: t(connectionErrorKey(error) ?? 'trips.detail.exportPdfFailed'),
      });
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    const index = targetDay ? (result?.dataTripDays.findIndex(d => d._id === targetDay) ?? -1) : -1;
    if (index < 0) {
      return;
    }
    const key = String(index + 1);
    setOpenDays(prev => (prev.includes(key) ? prev : [...prev, key]));
    // after the day has opened
    const timer = setTimeout(
      () => document.getElementById(`day-${targetDay}`)?.scrollIntoView?.({behavior: 'smooth', block: 'start'}),
      50,
    );
    return () => clearTimeout(timer);
  }, [result, targetDay]);

  const toggleDay = (day: string) =>
    setOpenDays(prev => (prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]));

  // The dialog has already checked the user is at the place: upload the photo
  // and complete the challenge.
  const completeChallenge = async (challenge: Challenge, file: File) => {
    const chaId = challenge._id;
    setUploading(chaId);
    try {
      const url = await uploadImage(file);
      await challengeApi.complete(chaId, url);
      setImageSource(prev => ({...prev, [chaId]: url}));
      Toast.show({
        type: 'success',
        text1: t('common.success'),
        text2: t('trips.detail.earned', {points: challenge.points}),
      });
    } catch (error) {
      console.log(error);
      Toast.show({
        type: 'error',
        text1: t('common.failed'),
        text2: t(uploadErrorKey(error) ?? connectionErrorKey(error) ?? 'trips.detail.updateFailed'),
      });
    } finally {
      setUploading(null);
      queryClient.invalidateQueries({queryKey: ['trip', idTrip]});
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 px-4 pt-2 pb-6 md:px-6">
        <div className="h-56 animate-pulse rounded-3xl bg-slate-200 md:h-72" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map(i => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
        {[0, 1].map(i => (
          <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200" />
        ))}
      </div>
    );
  }

  if (isError || !result) {
    return (
      <div className="px-4 pt-2 pb-6 md:px-6">
        <div className="card mx-auto flex max-w-md flex-col items-center gap-3 p-8 text-center">
          <p className="font-semibold text-slate-900">{t('trips.detail.loadFailed')}</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate(routes.AddNewTrip)}>
            {t('trips.detail.backToList')}
          </button>
        </div>
      </div>
    );
  }

  const challenges = result.dataTripDays.flatMap(d => d.challenges);
  const isDone = (c: Challenge) => c.completed || !!imageSource[c._id];
  const doneCount = challenges.filter(isDone).length;
  const earned = challenges.filter(isDone).reduce((s, c) => s + (c.points ?? 0), 0);
  const totalPoints = challenges.reduce((s, c) => s + (c.points ?? 0), 0);
  const cover = images[result.location];
  // TRIP-001: the owner can do everything, an EDIT member changes the plan, a VIEW member only reads it.
  // (The backend refuses what the role does not allow; the screen just does not offer it.)
  const role = result.role ?? 'owner';
  const isOwner = role === 'owner';
  const canEdit = role !== 'view';

  return (
    <div className="space-y-4 px-4 pt-2 pb-6 md:px-6">
      {/* hero */}
      <div className="relative h-56 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-400 to-brand-800 shadow-soft md:h-72">
        {cover && !heroError && (
          <img
            src={cover}
            alt=""
            onError={() => setHeroError(true)}
            className="absolute inset-0 size-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" />
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2 sm:inset-x-4 sm:top-4">
          <button
            type="button"
            aria-label={t('trips.detail.backToList')}
            onClick={() => navigate(routes.AddNewTrip)}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-white/90 text-slate-800 backdrop-blur transition hover:bg-white">
            <IoArrowBack size={20} />
          </button>
          <div className="flex flex-wrap items-center justify-end gap-2 [&>*]:shrink-0">
            {isOwner && (
              <button
                type="button"
                aria-label={t(isFavorite ? 'trips.list.unfavorite' : 'trips.list.favorite')}
                aria-pressed={isFavorite}
                onClick={() =>
                  toggleFavorite.mutate(
                    {
                      trip: {
                        _id: idTrip!,
                        nameTrip: result.nameTrip ?? result.location,
                        location: result.location,
                        startDate: result.startDate,
                        endDate: result.endDate,
                        status: 'active',
                      },
                      favorite: !isFavorite,
                    },
                    {
                      onError: () =>
                        Toast.show({
                          type: 'error',
                          text1: t('common.failed'),
                          text2: t('trips.list.favoriteFailed'),
                        }),
                    },
                  )
                }
                className="grid size-10 place-items-center rounded-full bg-white/90 text-slate-800 backdrop-blur transition hover:bg-white">
                {isFavorite ? <IoHeart size={20} className="text-rose-500" /> : <IoHeartOutline size={20} />}
              </button>
            )}
            {isOwner && idTrip && <TripVisibilityButton tripId={idTrip} />}
            {isOwner && (
              <button
                type="button"
                aria-label={t('trips.post.openLabel')}
                onClick={() => setPosting(true)}
                className="flex h-10 items-center gap-2 rounded-full bg-white/90 px-3 text-sm font-semibold text-slate-800 backdrop-blur transition hover:bg-white md:px-4">
                <IoEarthOutline size={18} className="text-brand-600" />
                <span className="hidden sm:inline">{t('trips.post.open')}</span>
              </button>
            )}
            {isOwner && (
              <button
                type="button"
                aria-label={t('trips.share.open')}
                onClick={() => setSharing(true)}
                className="flex h-10 items-center gap-2 rounded-full bg-white/90 px-3 text-sm font-semibold text-slate-800 backdrop-blur transition hover:bg-white md:px-4">
                <IoShareSocialOutline size={18} className="text-brand-600" />
                <span className="hidden sm:inline">{t('trips.share.open')}</span>
              </button>
            )}
            <button
              type="button"
              aria-label={t('trips.members.open')}
              onClick={() => setManaging(true)}
              className="flex h-10 items-center gap-2 rounded-full bg-white/90 px-3 text-sm font-semibold text-slate-800 backdrop-blur transition hover:bg-white md:px-4">
              <IoPeopleOutline size={18} className="text-brand-600" />
              <span className="hidden sm:inline">{t('trips.members.open')}</span>
            </button>
            <button
              type="button"
              aria-label={t('trips.detail.exportPdf')}
              disabled={exporting}
              onClick={exportPdf}
              className="flex h-10 items-center gap-2 rounded-full bg-white/90 px-3 text-sm font-semibold text-slate-800 backdrop-blur transition hover:bg-white disabled:opacity-60 md:px-4">
              <IoDocumentTextOutline size={18} className="text-brand-600" />
              <span className="hidden sm:inline">
                {t(exporting ? 'trips.detail.exportingPdf' : 'trips.detail.exportPdf')}
              </span>
            </button>
            <button
              type="button"
              aria-label={t('disruption.open')}
              onClick={() => navigate(routes.DisruptionsScreen(idTrip!))}
              className="flex h-10 items-center gap-2 rounded-full bg-white/90 px-3 text-sm font-semibold whitespace-nowrap text-slate-800 backdrop-blur transition hover:bg-white sm:px-4">
              <IoWarningOutline size={18} className="text-amber-600" />
              <span className="hidden sm:inline">{t('disruption.open')}</span>
            </button>
            <button
              type="button"
              aria-label={t('food.openFromTrip')}
              onClick={() => navigate(`${routes.FoodScreen}?trip=${idTrip}`)}
              className="flex h-10 items-center gap-2 rounded-full bg-white/90 px-3 text-sm font-semibold whitespace-nowrap text-slate-800 backdrop-blur transition hover:bg-white sm:px-4">
              <IoRestaurantOutline size={18} className="text-orange-600" />
              <span className="hidden sm:inline">{t('food.openFromTrip')}</span>
            </button>
            <button
              type="button"
              aria-label={t('accessibility.openFromTrip')}
              onClick={() => navigate(`${routes.AccessibilityScreen}?province=${encodeURIComponent(result.location ?? '')}`)}
              className="flex h-10 items-center gap-2 rounded-full bg-white/90 px-3 text-sm font-semibold whitespace-nowrap text-slate-800 backdrop-blur transition hover:bg-white sm:px-4">
              <IoAccessibilityOutline size={18} className="text-teal-600" />
              <span className="hidden sm:inline">{t('accessibility.openFromTrip')}</span>
            </button>
            <button
              type="button"
              aria-label={t('landmarks.openFromTrip')}
              onClick={() => navigate(`${routes.LandmarkScreen}?trip=${idTrip}`)}
              className="flex h-10 items-center gap-2 rounded-full bg-white/90 px-3 text-sm font-semibold whitespace-nowrap text-slate-800 backdrop-blur transition hover:bg-white sm:px-4">
              <IoCameraOutline size={18} className="text-rose-600" />
              <span className="hidden sm:inline">{t('landmarks.openFromTrip')}</span>
            </button>
            <button
              type="button"
              aria-label={t('cultural.openFromTrip')}
              onClick={() => navigate(`${routes.CulturalScreen}?trip=${idTrip}`)}
              className="flex h-10 items-center gap-2 rounded-full bg-white/90 px-3 text-sm font-semibold whitespace-nowrap text-slate-800 backdrop-blur transition hover:bg-white sm:px-4">
              <IoEarthOutline size={18} className="text-indigo-600" />
              <span className="hidden sm:inline">{t('cultural.openFromTrip')}</span>
            </button>
            <button
              type="button"
              aria-label={t('copilot.open')}
              onClick={() => navigate(routes.TripCopilotScreen(idTrip!))}
              className="flex h-10 items-center gap-2 rounded-full bg-white/90 px-3 text-sm font-semibold whitespace-nowrap text-slate-800 backdrop-blur transition hover:bg-white sm:px-4">
              <IoSparkles size={18} className="text-brand-600" />
              <span className="hidden sm:inline">{t('copilot.open')}</span>
            </button>
            <button
              type="button"
              aria-label={t('trips.detail.viewMap')}
              onClick={() => navigate(routes.MapScreen(idTrip!))}
              className="flex h-10 items-center gap-2 rounded-full bg-white/90 px-3 text-sm font-semibold whitespace-nowrap text-slate-800 backdrop-blur transition hover:bg-white sm:px-4">
              <IoMap size={18} className="text-brand-600" />
              <span className="hidden sm:inline">{t('trips.detail.viewMap')}</span>
            </button>
          </div>
        </div>
        <div className="absolute inset-x-5 bottom-5 text-white">
          <p className="flex items-center gap-1.5 text-sm text-white/85">
            <IoCalendarOutline size={16} />
            {`${formatDate(result.startDate)} - ${formatDate(result.endDate)}`}
          </p>
          <h1 className="mt-1 text-2xl font-bold md:text-3xl">{result.location}</h1>
          {!isOwner && (
            <p className="mt-1.5 flex items-center gap-2 text-xs text-white/85">
              {t('trips.members.sharedWithYou')} <RoleBadge role={role} />
            </p>
          )}
        </div>
      </div>

      {idTrip && <TripDescription tripId={idTrip} description={result.description} canEdit={isOwner} />}

      {/* stats */}
      <div className="grid grid-cols-3 gap-3">
        <Stat label={t('trips.detail.challenges')} value={`${doneCount}/${challenges.length}`} />
        <Stat label={t('trips.detail.pointsEarned')} value={`${earned}/${totalPoints}`} />
        <Stat label={t('trips.detail.days')} value={`${result.dataTripDays.length}`} />
      </div>
      {challenges.length > 0 && (
        <div className="h-2 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-brand-500 transition-all"
            style={{width: `${(doneCount / challenges.length) * 100}%`}}
          />
        </div>
      )}

      {/* days */}
      {result.dataTripDays.map((day, i) => {
        const key = (i + 1).toString();
        const open = openDays.includes(key);
        return (
          <section key={key} id={`day-${day._id}`} className="card scroll-mt-20 overflow-hidden">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => toggleDay(key)}
              className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-slate-50">
              <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <span className="text-[10px] font-medium uppercase">{t('trips.detail.dayLabel')}</span>
                <span className="text-lg leading-none font-bold">{key}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-semibold text-slate-900">{day.title}</span>
                <span className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                  <IoTimeOutline size={13} />
                  {formatDate(day.date)} ·{' '}
                  {t('trips.detail.challengeCount', {
                    count: day.challenges.length,
                  })}
                </span>
              </span>
              <WeatherBadge day={weather.data?.days.find(w => w.dayId === day._id)} />
              <IoChevronDown size={20} className={`shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
            </button>

            {open && (
              <div className="space-y-3 border-t border-slate-100 p-4">
                {idTrip && day._id && (
                  <button
                    type="button"
                    onClick={() => navigate(`${routes.TripCopilotScreen(idTrip)}?day=${day._id}`)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline">
                    <IoSparkles size={13} aria-hidden />
                    {t('copilot.askAboutDay')}
                  </button>
                )}
                {day.challenges.map(activity => {
                  const image = imageSource[activity._id] || activity.imageUrl;
                  const done = isDone(activity);
                  return (
                    <div key={activity._id} className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3 sm:flex-row">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-slate-900">{activity.challengeSummary}</p>
                        {activity.location && (
                          <p
                            className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"
                            title={activity.location}>
                            <IoLocationOutline size={13} className="shrink-0" />
                            <span className="truncate">{activity.location}</span>
                          </p>
                        )}
                        {activity.nameLocation && (
                          <Link
                            to={`${routes.AccessibilityScreen}?name=${encodeURIComponent(activity.nameLocation)}&province=${encodeURIComponent(result.location ?? '')}`}
                            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline">
                            <IoAccessibilityOutline size={13} aria-hidden />
                            {t('accessibility.checkPlace')}
                          </Link>
                        )}
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                              done ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                            }`}>
                            {done && <IoCheckmarkCircle size={13} />}
                            {done ? t('trips.detail.done') : t('trips.detail.todo')}
                          </span>
                          <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700">
                            {t('trips.detail.points', {
                              count: activity.points,
                            })}
                          </span>
                        </div>
                      </div>
                      <div className="grid w-full shrink-0 place-items-center sm:w-24 md:w-28">
                        {uploading === activity._id ? (
                          <Spinner size={28} />
                        ) : image ? (
                          <button
                            type="button"
                            disabled={activity.completed}
                            title={activity.completed ? undefined : t('trips.detail.retake')}
                            onClick={() => setRetake(activity)}
                            className="h-40 w-full overflow-hidden rounded-lg sm:h-20 disabled:cursor-default disabled:opacity-100">
                            <img src={image} alt={activity.challengeSummary} className="size-full object-cover" />
                          </button>
                        ) : isOwner ? (
                          <button
                            type="button"
                            className="btn btn-primary w-full px-2 py-2 text-xs"
                            onClick={() => setLocating(activity)}>
                            <IoCamera size={16} />
                            {t('trips.detail.addPhoto')}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                <div className="grid gap-2 sm:grid-cols-3">
                  <Cost label={t('trips.detail.transport')} value={day.transportCost} />
                  <Cost label={t('trips.detail.food')} value={day.foodCost} />
                  {day.otherCost ? <Cost label={t('trips.detail.other')} value={day.otherCost} /> : null}
                </div>
              </div>
            )}
          </section>
        );
      })}

      {/* the weather is for everybody who can open the trip; the AI suggestion in it needs edit rights */}
      {idTrip && <WeatherWidget tripId={idTrip} days={result.dataTripDays} canEdit={canEdit} />}

      {/* editing tools: owner and EDIT members only */}
      {canEdit && idTrip && <AiEditPanel tripId={idTrip} days={result.dataTripDays} />}

      {canEdit && idTrip && <DayRegeneratePanel tripId={idTrip} days={result.dataTripDays} />}

      {canEdit && idTrip && <RouteOptimizePanel tripId={idTrip} days={result.dataTripDays} />}

      {/* budget, expenses and notes are private to the owner */}
      {isOwner && idTrip && <BudgetEstimatePanel tripId={idTrip} days={result.dataTripDays} />}

      {isOwner && idTrip && <TripExpenses tripId={idTrip} tripName={result?.nameTrip ?? result?.location} />}

      {/* group expenses are shared with every member of the trip, the owner included */}
      {idTrip && <GroupExpenses tripId={idTrip} role={role} />}

      {/* the packing list is personal: every person who can open the trip has a list of their own */}
      {idTrip && <PackingList tripId={idTrip} />}

      {isOwner && idTrip && <TripNotes tripId={idTrip} />}

      <ConfirmModal
        visible={retake !== null}
        title={t('trips.detail.retakeTitle')}
        onCancel={() => setRetake(null)}
        onConfirm={() => {
          setLocating(retake);
          setRetake(null);
        }}
      />

      {sharing && idTrip && <ShareTripDialog tripId={idTrip} onClose={() => setSharing(false)} />}
      {posting && idTrip && <SharePostDialog tripId={idTrip} onClose={() => setPosting(false)} />}
      {managing && idTrip && (
        <TripMembersDialog
          tripId={idTrip}
          role={role}
          onClose={() => setManaging(false)}
          onLeft={() => navigate(routes.AddNewTrip)}
        />
      )}

      {locating && (
        <ChallengeLocationDialog
          challenge={locating}
          onClose={() => setLocating(null)}
          onPhoto={file => completeChallenge(locating, file)}
        />
      )}
    </div>
  );
}
