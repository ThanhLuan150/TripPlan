import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {communityApi} from '@/features/community/api/communityApi';
import PeopleSearchPage from '@/features/community/pages/PeopleSearchPage';
import type {PeoplePage, PersonCard} from '@/features/community/types';
import {RECENT_PEOPLE_KEY} from '@/features/community/pages/PeopleSearchPage';
import {currentPath, httpError, pending, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/community/api/communityApi', () => ({
  PEOPLE_PAGE_SIZE: 10,
  communityApi: {searchPeople: vi.fn(), follow: vi.fn(), unfollow: vi.fn(), profile: vi.fn()},
}));

const person = (extra: Partial<PersonCard> = {}): PersonCard => ({
  id: 'u2',
  fullname: 'Lan Anh',
  image: 'http://img/2',
  experience: 120,
  followersCount: 4,
  following: false,
  ...extra,
});
const result = (items: PersonCard[], extra: Partial<PeoplePage> = {}): PeoplePage => ({
  items,
  page: 1,
  limit: 10,
  total: items.length,
  ...extra,
});
const box = () => screen.getByRole('searchbox', {name: t('community.people.searchLabel')});
const search = async (text: string) => {
  renderWithProviders(<PeopleSearchPage />, {route: '/people'});
  await userEvent.type(box(), text);
};

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
});

describe('PeopleSearchPage', () => {
  it('asks for at least 2 characters and does not search before', async () => {
    await search('a');

    expect(screen.getByText(t('community.people.hint'))).toBeInTheDocument();
    await new Promise(resolve => setTimeout(resolve, 500));
    expect(communityApi.searchPeople).not.toHaveBeenCalled();
  });

  it('searches by itself after the pause, trimmed, and lists the people with their follow state', async () => {
    vi.mocked(communityApi.searchPeople).mockResolvedValue(
      result([person(), person({id: 'u3', fullname: 'Lan Chi', image: undefined, following: true})]),
    );
    await search('  lan ');

    expect(await screen.findByText('Lan Anh')).toBeInTheDocument();
    expect(communityApi.searchPeople).toHaveBeenCalledWith('lan', 1);
    expect(screen.getByText('Lan Chi')).toBeInTheDocument();
    expect(screen.getByRole('link', {name: /Lan Anh/})).toHaveAttribute('href', '/user/u2');
    expect(screen.getByRole('button', {name: `${t('community.follow')} Lan Anh`})).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', {name: `${t('community.unfollow')} Lan Chi`})).toHaveAttribute('aria-pressed', 'true');
  });

  it('follows from the list and shows the new state and followers count', async () => {
    vi.mocked(communityApi.searchPeople).mockResolvedValue(result([person()]));
    vi.mocked(communityApi.follow).mockResolvedValue({message: 'ok', following: true, followersCount: 5, followingCount: 1});
    await search('lan');

    await userEvent.click(await screen.findByRole('button', {name: `${t('community.follow')} Lan Anh`}));

    expect(communityApi.follow).toHaveBeenCalledWith('u2');
    expect(await screen.findByRole('button', {name: `${t('community.unfollow')} Lan Anh`})).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`5 ${t('community.followers')}`))).toBeInTheDocument();
  });

  it('unfollows from the list', async () => {
    vi.mocked(communityApi.searchPeople).mockResolvedValue(result([person({following: true})]));
    vi.mocked(communityApi.unfollow).mockResolvedValue({message: 'ok', following: false, followersCount: 3, followingCount: 0});
    await search('lan');

    await userEvent.click(await screen.findByRole('button', {name: `${t('community.unfollow')} Lan Anh`}));

    expect(communityApi.unfollow).toHaveBeenCalledWith('u2');
    expect(await screen.findByRole('button', {name: `${t('community.follow')} Lan Anh`})).toBeInTheDocument();
  });

  it('says nobody was found', async () => {
    vi.mocked(communityApi.searchPeople).mockResolvedValue(result([]));
    await search('zzz');

    expect(await screen.findByText(t('community.people.empty', {q: 'zzz'}))).toBeInTheDocument();
  });

  it('pages the results', async () => {
    vi.mocked(communityApi.searchPeople).mockImplementation(async (_q, page = 1) =>
      result([person({id: `p${page}`, fullname: `Person ${page}`})], {page, total: 25}),
    );
    await search('per');

    expect(await screen.findByText('Person 1')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: t('community.people.prev')})).toBeDisabled();
    await userEvent.click(screen.getByRole('button', {name: t('community.people.next')}));

    expect(await screen.findByText('Person 2')).toBeInTheDocument();
    expect(communityApi.searchPeople).toHaveBeenLastCalledWith('per', 2);
  });

  it('shows an error with a retry button', async () => {
    vi.mocked(communityApi.searchPeople).mockRejectedValueOnce(httpError(500)).mockResolvedValue(result([person()]));
    await search('lan');

    await userEvent.click(await screen.findByRole('button', {name: t('common.retry')}));

    expect(await screen.findByText('Lan Anh')).toBeInTheDocument();
  });

  it('clears the search', async () => {
    vi.mocked(communityApi.searchPeople).mockReturnValue(pending());
    await search('lan');

    await userEvent.click(screen.getByRole('button', {name: t('community.people.clear')}));

    expect(box()).toHaveValue('');
    await waitFor(() => expect(screen.getByText(t('community.people.hint'))).toBeInTheDocument());
  });

  it('has the People chip, a Posts chip that carries the keyword to Explore, and a back arrow', async () => {
    vi.mocked(communityApi.searchPeople).mockResolvedValue(result([person()]));
    renderWithProviders(<PeopleSearchPage />, {route: '/people', history: ['/explore']});
    expect(screen.getByText(t('community.people.filterPeople'), {selector: 'span'})).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', {name: t('community.people.filterPosts')})).toHaveAttribute('href', '/explore');

    await userEvent.type(box(), 'lan');
    await screen.findByText('Lan Anh');
    expect(screen.getByRole('link', {name: t('community.people.filterPosts')})).toHaveAttribute('href', '/explore?q=lan');

    await userEvent.click(screen.getByRole('button', {name: t('common.back')}));
    expect(await currentPath()).toBe('/explore');
  });

  it('remembers a search (Enter), lists it as a recent search and searches it again when picked', async () => {
    vi.mocked(communityApi.searchPeople).mockResolvedValue(result([person()]));
    renderWithProviders(<PeopleSearchPage />, {route: '/people'});

    await userEvent.type(box(), '  lan   anh{Enter}');
    expect(JSON.parse(window.localStorage.getItem(RECENT_PEOPLE_KEY) ?? '[]')).toEqual(['lan anh']);

    await userEvent.click(screen.getByRole('button', {name: t('community.people.clear')}));
    expect(await screen.findByText('lan anh')).toBeInTheDocument();
    await userEvent.click(screen.getByText('lan anh'));

    expect(box()).toHaveValue('lan anh');
    expect(await screen.findByText('Lan Anh')).toBeInTheDocument();
  });

  it('remembers the keyword when a person from the results is opened, once, newest first', async () => {
    vi.mocked(communityApi.searchPeople).mockResolvedValue(result([person()]));
    window.localStorage.setItem(RECENT_PEOPLE_KEY, JSON.stringify(['old', 'LAN']));
    renderWithProviders(<PeopleSearchPage />, {route: '/people'});

    await userEvent.type(box(), 'lan');
    await userEvent.click(await screen.findByRole('link', {name: /Lan Anh/}));

    expect(JSON.parse(window.localStorage.getItem(RECENT_PEOPLE_KEY) ?? '[]')).toEqual(['lan', 'old']);
  });

  it('removes one recent search, then all of them', async () => {
    window.localStorage.setItem(RECENT_PEOPLE_KEY, JSON.stringify(['one', 'two']));
    renderWithProviders(<PeopleSearchPage />, {route: '/people'});

    await userEvent.click(screen.getByRole('button', {name: t('community.people.recentRemove', {keyword: 'one'})}));
    expect(screen.queryByText('one')).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(RECENT_PEOPLE_KEY) ?? '[]')).toEqual(['two']);

    await userEvent.click(screen.getByRole('button', {name: t('community.people.recentClear')}));
    expect(screen.queryByText('two')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(RECENT_PEOPLE_KEY)).toBe('[]');
    expect(screen.getByText(t('community.people.hint'))).toBeInTheDocument();
  });

  it('ignores a damaged recent searches value', async () => {
    window.localStorage.setItem(RECENT_PEOPLE_KEY, '{not json');
    renderWithProviders(<PeopleSearchPage />, {route: '/people'});

    expect(screen.getByText(t('community.people.hint'))).toBeInTheDocument();
  });
});
