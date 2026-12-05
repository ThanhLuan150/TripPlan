import {QueryKey, useQueryClient, InfiniteData} from '@tanstack/react-query';
import {PeoplePage, PersonCard, communityApi} from '../api';
import {useApiMutation} from './useApiMutation';

// Follow / unfollow a person from a list of people. The row changes at once: the answer is written into
// the cached pages under `queryKey`, and the profile screens (their counts) are refreshed.
export function usePersonToggle(queryKey: QueryKey) {
  const qc = useQueryClient();
  return useApiMutation(
    (person: PersonCard) =>
      person.following ? communityApi.unfollow(person.id) : communityApi.follow(person.id),
    {
      onSuccess: (state, person) => {
        qc.setQueryData<InfiniteData<PeoplePage>>(
          queryKey,
          current =>
            current && {
              ...current,
              pages: current.pages.map(page => ({
                ...page,
                items: page.items.map(item =>
                  item.id === person.id
                    ? {
                        ...item,
                        following: state.following,
                        followersCount: state.followersCount,
                      }
                    : item,
                ),
              })),
            },
        );
        qc.invalidateQueries({queryKey: ['communityUser']});
      },
    },
  );
}
