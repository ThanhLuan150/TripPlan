import {Link} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {IoSparkles} from 'react-icons/io5';
import {routes} from '@/app/routes';
import {profileApi} from '@/features/profile/api/profileApi';
import {
  PREFERENCES_KEY,
  PREFERENCE_GROUPS,
  PREFERENCE_LABEL_KEYS,
  hasSelection,
  selectionOf,
} from '@/features/profile/preferences';

const MAX_TAGS = 6;

// "For you" on the home page: the travel preferences the user set up, with the AI recommendation
// built on them; without preferences it invites the user to set them up.
export default function ForYouSection() {
  const {t} = useTranslation();
  const {data, isLoading, isError} = useQuery({queryKey: PREFERENCES_KEY, queryFn: profileApi.preferences});
  if (isLoading || isError) return null;

  const selection = selectionOf(data);
  const tags = PREFERENCE_GROUPS.flatMap(group =>
    selection[group].map(option => ({
      key: `${group}:${option}`,
      label: t(`profile.preferences.${PREFERENCE_LABEL_KEYS[group]}.${option}`),
    })),
  );
  const personal = hasSelection(selection);

  return (
    <section
      aria-label={t('home.forYou')}
      className="card flex flex-col gap-4 bg-gradient-to-br from-brand-50 to-white p-5 sm:flex-row sm:items-center">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-600 text-white">
        <IoSparkles size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-bold text-slate-900">{t('home.forYou')}</h2>
        <p className="mt-0.5 text-sm text-slate-600">{personal ? t('home.forYouText') : t('home.forYouEmpty')}</p>
        {personal && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {tags.slice(0, MAX_TAGS).map(tag => (
              <li key={tag.key} className="rounded-full bg-white px-3 py-1 text-xs font-medium text-brand-700 ring-1 ring-brand-100">
                {tag.label}
              </li>
            ))}
            {tags.length > MAX_TAGS && (
              <li className="rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-500 ring-1 ring-slate-100">
                +{tags.length - MAX_TAGS}
              </li>
            )}
          </ul>
        )}
      </div>
      <Link to={personal ? routes.Recommend : routes.Preferences} className="btn btn-primary shrink-0 px-5">
        {personal ? t('home.forYouCta') : t('home.forYouSetup')}
      </Link>
    </section>
  );
}
