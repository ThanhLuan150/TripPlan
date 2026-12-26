import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {useNavigate, useSearchParams} from 'react-router-dom';
import {IoTrashOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import ConfirmModal from '@/components/ui/ConfirmModal';
import {Disclaimer, Failure, Items, Loading, type Place, PlaceFields, Sources} from '../components/Parts';
import {useAsk, useCulturalOptions, useHistory, useRemoveQuery, useTripContext} from '../hooks';
import type {Answer} from '../types';

const SUGGESTIONS = ['temple', 'tipping', 'wear', 'photos', 'mistakes'];

// AI-012: ask about customs (?destination=&country= or ?trip=), and read earlier answers.
export default function AskPage() {
  const {t, i18n} = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const tripId = params.get('trip');
  const options = useCulturalOptions();
  const trip = useTripContext(tripId);
  const ask = useAsk();
  const [question, setQuestion] = useState('');
  const [place, setPlace] = useState<Place>({
    destination: params.get('destination') ?? '',
    countryCode: params.get('country') ?? 'VN',
    language: i18n.language.split('-')[0],
  });
  const destination = place.destination || trip.data?.destination || '';
  const ready = destination.trim().length >= 2 && question.trim().length >= 3;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) {
      ask.mutate(
        {...place, destination: destination.trim(), question: question.trim(), tripPlanId: trip.data?.tripPlanId},
        {onSuccess: () => setQuestion('')},
      );
    }
  };

  return (
    <>
      <BackHeader title={t('cultural.ask.title')} onBack={() => navigate(routes.CulturalScreen)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Disclaimer />
        <form onSubmit={submit} aria-label={t('cultural.ask.title')} className="card space-y-3 p-4">
          <PlaceFields value={{...place, destination}} onChange={setPlace} options={options.data} />
          <textarea
            className="field w-full"
            rows={3}
            maxLength={500}
            aria-label={t('cultural.ask.question')}
            placeholder={t('cultural.ask.question')}
            value={question}
            onChange={e => setQuestion(e.target.value)}
          />
          <ul className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map(key => (
              <li key={key}>
                <button
                  type="button"
                  className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-700 hover:bg-brand-50"
                  onClick={() => setQuestion(t(`cultural.ask.suggestions.${key}`))}>
                  {t(`cultural.ask.suggestions.${key}`)}
                </button>
              </li>
            ))}
          </ul>
          {ask.isError && <Failure error={ask.error} />}
          <button type="submit" className="btn btn-primary w-full" disabled={!ready || ask.isPending}>
            {t(ask.isPending ? 'cultural.ask.asking' : 'cultural.ask.submit')}
          </button>
        </form>
        {ask.data && (
          <section aria-label={t('cultural.ask.answer')} className="space-y-3">
            <AnswerCard answer={ask.data} />
            <Sources sources={ask.data.sourceReferences} />
          </section>
        )}
        <HistoryList />
      </main>
    </>
  );
}

function AnswerCard({answer, onDelete}: {answer: Answer; onDelete?: () => void}) {
  const {t} = useTranslation();
  return (
    <article className="card space-y-3 p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900">{answer.question}</h3>
          <p className="text-xs text-slate-500">{answer.destinationName}</p>
        </div>
        {onDelete && (
          <button
            type="button"
            aria-label={t('cultural.history.delete', {question: answer.question})}
            className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
            onClick={onDelete}>
            <IoTrashOutline size={16} aria-hidden />
          </button>
        )}
      </div>
      <p className="text-sm text-slate-700">{answer.answer}</p>
      {answer.verifyLocally && <p className="text-xs font-medium text-amber-700">{t('cultural.verifyLocally')}</p>}
      <Items items={answer.items} />
    </article>
  );
}

function HistoryList() {
  const {t} = useTranslation();
  const [page, setPage] = useState(1);
  const history = useHistory(page);
  const remove = useRemoveQuery();
  const [removing, setRemoving] = useState<Answer>();

  return (
    <section aria-label={t('cultural.history.title')} className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-900">{t('cultural.history.title')}</h2>
      {history.isError ? (
        <Failure error={history.error} />
      ) : !history.data ? (
        <Loading />
      ) : history.data.queries.length === 0 ? (
        <p className="card p-4 text-center text-sm text-slate-500">{t('cultural.history.empty')}</p>
      ) : (
        history.data.queries.map(answer => <AnswerCard key={answer.id} answer={answer} onDelete={() => setRemoving(answer)} />)
      )}
      {remove.isError && <Failure error={remove.error} />}
      {history.data && (page > 1 || history.data.hasMore) && (
        <div className="flex justify-between">
          <button type="button" className="btn btn-outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
            {t('cultural.history.newer')}
          </button>
          <button type="button" className="btn btn-outline" disabled={!history.data.hasMore} onClick={() => setPage(page + 1)}>
            {t('cultural.history.older')}
          </button>
        </div>
      )}
      <ConfirmModal
        visible={!!removing}
        danger
        title={t('cultural.history.deleteTitle')}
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
