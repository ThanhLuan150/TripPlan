import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {IoBookmark, IoBookmarkOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import BackHeader from '@/components/layout/BackHeader';
import {Disclaimer, Failure, Items, Loading, Sources} from '../components/Parts';
import {useGuide, useSaveGuide} from '../hooks';
import type {CulturalItem, CulturalSection} from '../types';

// AI-012: one guide: cards per category, the everyday situations, mistakes and what the statements rest on.
export default function GuidePage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {guideId} = useParams();
  const guide = useGuide(guideId);
  const save = useSaveGuide();
  const data = guide.data;

  return (
    <>
      <BackHeader title={data?.destinationName ?? t('cultural.title')} onBack={() => navigate(routes.CulturalScreen)} />
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Disclaimer />
        {guide.isError ? (
          <Failure error={guide.error} />
        ) : !data ? (
          <Loading />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary"
                aria-pressed={data.saved}
                disabled={save.isPending}
                onClick={() => save.mutate({id: data.id, saved: !data.saved})}>
                {data.saved ? <IoBookmark aria-hidden /> : <IoBookmarkOutline aria-hidden />}
                {t(data.saved ? 'cultural.guide.saved' : 'cultural.guide.save')}
              </button>
              <Link
                to={`${routes.CulturalAsk}?destination=${encodeURIComponent(data.destinationName)}&country=${data.countryCode}`}
                className="btn btn-outline">
                {t('cultural.ask.open')}
              </Link>
            </div>
            {save.isError && <Failure error={save.error} />}
            {data.stale && <p role="status" className="rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-700">{t('cultural.guide.stale')}</p>}
            {data.content.overview && <p className="card p-4 text-sm text-slate-700">{data.content.overview}</p>}
            <Personal items={data.content.personal} />
            <Sections title={t('cultural.guide.categories')} prefix="cultural.categories" sections={data.content.categories} />
            <Sections title={t('cultural.guide.scenarios')} prefix="cultural.scenarios" sections={data.content.scenarios} />
            {data.content.mistakes.length > 0 && (
              <section aria-label={t('cultural.guide.mistakes')} className="card space-y-3 p-4">
                <h2 className="text-sm font-semibold text-slate-900">{t('cultural.guide.mistakes')}</h2>
                <Items items={data.content.mistakes} />
              </section>
            )}
            <Sources sources={data.sourceReferences} />
          </>
        )}
      </main>
    </>
  );
}

function Personal({items}: {items: CulturalItem[]}) {
  const {t} = useTranslation();
  return items.length === 0 ? null : (
    <section aria-label={t('cultural.guide.personal')} className="card space-y-3 p-4">
      <h2 className="text-sm font-semibold text-slate-900">{t('cultural.guide.personal')}</h2>
      <Items items={items} />
    </section>
  );
}

// one card per category / situation, opened one at a time
function Sections({title, prefix, sections}: {title: string; prefix: string; sections: CulturalSection[]}) {
  const {t} = useTranslation();
  const [open, setOpen] = useState<string>();
  if (sections.length === 0) {
    return null;
  }
  return (
    <section aria-label={title} className="space-y-2">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      {sections.map(({key, items}) => (
        <div key={key} className="card p-4">
          <button
            type="button"
            aria-expanded={open === key}
            className="flex w-full items-center justify-between gap-3 text-left text-sm font-medium text-slate-900"
            onClick={() => setOpen(open === key ? undefined : key)}>
            {t(`${prefix}.${key}`)}
            <span className="text-xs text-slate-500">{t('cultural.guide.tips', {count: items.length})}</span>
          </button>
          {open === key && (
            <div className="mt-3">
              <Items items={items} />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
