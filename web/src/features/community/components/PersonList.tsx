import {useMutation, useQueryClient, type QueryKey} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoPersonAddOutline, IoPersonRemoveOutline, IoStar} from 'react-icons/io5';
import {routes} from '@/app/routes';
import Toast from '@/components/ui/Toast';
import {communityApi} from '../api/communityApi';
import type {PeoplePage, PersonCard} from '../types';

function Avatar({person}: {person: PersonCard}) {
  return person.image ? (
    <img src={person.image} alt="" className="size-14 shrink-0 rounded-full bg-slate-100 object-cover" />
  ) : (
    <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-100 text-xl font-bold text-brand-700">
      {person.fullname.charAt(0).toUpperCase()}
    </span>
  );
}

// Rows of people, Facebook style: big avatar, name, points and followers, and a Follow /
// Following button on the right. Following from a row updates that page of results in the
// query cache (`queryKey`), so the row changes at once.
export default function PersonList({people, queryKey}: {people: PersonCard[]; queryKey: QueryKey}) {
  const {t} = useTranslation();
  const queryClient = useQueryClient();

  const toggle = useMutation({
    mutationFn: (person: PersonCard) =>
      person.following ? communityApi.unfollow(person.id) : communityApi.follow(person.id),
    onSuccess: (state, person) => {
      queryClient.setQueryData<PeoplePage>(
        queryKey,
        current =>
          current && {
            ...current,
            items: current.items.map(item =>
              item.id === person.id
                ? {...item, following: state.following, followersCount: state.followersCount}
                : item,
            ),
          },
      );
      // the profile pages show these counts too
      queryClient.invalidateQueries({queryKey: ['community-user']});
    },
    onError: () => Toast.show({type: 'error', text1: t('common.failed'), text2: t('community.failed')}),
  });

  return (
    <ul className="divide-y divide-slate-100">
      {people.map(person => (
        <li key={person.id} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
          <Link to={routes.UserProfile(person.id)} className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar person={person} />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold text-slate-900">{person.fullname}</span>
              <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-slate-500">
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <IoStar size={11} />
                  {t('profile.points', {count: person.experience})}
                </span>
                <span>
                  {person.followersCount} {t('community.followers')}
                </span>
              </span>
            </span>
          </Link>
          <button
            type="button"
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition disabled:opacity-60 ${
              person.following
                ? 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                : 'bg-brand-50 text-brand-700 hover:bg-brand-100'
            }`}
            aria-pressed={person.following}
            aria-label={`${person.following ? t('community.unfollow') : t('community.follow')} ${person.fullname}`}
            disabled={toggle.isPending}
            onClick={() => toggle.mutate(person)}>
            {person.following ? <IoPersonRemoveOutline size={17} /> : <IoPersonAddOutline size={17} />}
            <span className="hidden sm:inline">
              {person.following ? t('community.unfollow') : t('community.follow')}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
