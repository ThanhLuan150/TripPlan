import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoChatbubbles, IoCompass, IoMap, IoTrophy} from 'react-icons/io5';
import {routes} from '@/app/routes';
import SectionHeader from '@/components/ui/SectionHeader';

const features = [
  {key: 'chat', to: routes.Chat, icon: IoChatbubbles, tone: 'bg-sky-50 text-sky-600'},
  {key: 'plan', to: routes.TripPlanChoose, icon: IoMap, tone: 'bg-brand-50 text-brand-600'},
  {key: 'community', to: routes.Explore, icon: IoCompass, tone: 'bg-violet-50 text-violet-600'},
  {key: 'challenge', to: routes.Ranking, icon: IoTrophy, tone: 'bg-amber-50 text-amber-600'},
] as const;

// "What is Aloca": what the site does, so a new user sees it at once
export default function AboutSection() {
  const {t} = useTranslation();
  return (
    <section aria-label={t('home.about.title')}>
      <SectionHeader title={t('home.about.title')} to={routes.WhatAloca} linkText={t('home.about.more')} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {features.map(({key, to, icon: Icon, tone}) => (
          <Link
            key={key}
            to={to}
            className="card flex flex-col gap-2 p-4 transition hover:-translate-y-0.5 hover:shadow-md">
            <span className={`grid size-10 place-items-center rounded-xl ${tone}`}>
              <Icon size={20} />
            </span>
            <span className="font-semibold text-slate-900">{t(`home.about.${key}.title`)}</span>
            <span className="text-sm text-slate-500">{t(`home.about.${key}.text`)}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
