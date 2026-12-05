import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import ReactionSummary from '@/features/trips/components/ReactionSummary';
import {networkError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const person = (type: 'like' | 'love' | 'haha', name: string | null) => ({
  type,
  author: name ? {id: `u-${name}`, fullname: name, image: ''} : null,
});
const page = (items: ReturnType<typeof person>[], total = items.length, extra = {}) => ({
  type: null,
  page: 1,
  limit: 20,
  total,
  reactions: {like: 1, love: 1, haha: 1},
  items,
  ...extra,
});

beforeEach(() => vi.resetAllMocks());

describe('ReactionSummary', () => {
  it('shows the faces and the total, and nothing to open when there is no reaction', () => {
    renderWithProviders(<ReactionSummary tripId="p1" counts={{love: 3, haha: 1}} total={4} />);

    expect(screen.getByTestId('likes-count')).toHaveTextContent('4');
    expect(screen.getByText('❤️')).toBeInTheDocument();
    expect(screen.getByText('😆')).toBeInTheDocument();

    renderWithProviders(<ReactionSummary tripId="p2" counts={{}} total={0} />);
    expect(screen.getAllByRole('button', {name: t('trips.reactions.listTitle')})[1]).toBeDisabled();
  });

  it('pointing at it lists who reacted, one line each, and counts the others', async () => {
    vi.mocked(tripsApi.listReactions).mockResolvedValue(page([person('love', 'Lan Anh'), person('haha', 'Minh Tuấn'), person('like', null)], 15));
    renderWithProviders(<ReactionSummary tripId="p1" counts={{love: 5, haha: 10}} total={15} />);

    await userEvent.hover(screen.getByRole('button', {name: t('trips.reactions.listTitle')}));

    const tip = await screen.findByRole('tooltip', {}, {timeout: 2000});
    expect(await within(tip).findByText(/Lan Anh/)).toBeInTheDocument();
    expect(within(tip).getByText(/Minh Tuấn/)).toBeInTheDocument();
    expect(within(tip).getByText(new RegExp(t('trips.postCard.anonymous')))).toBeInTheDocument();
    expect(within(tip).getByText(t('trips.reactions.andOthers', {count: 12}))).toBeInTheDocument();
    expect(tripsApi.listReactions).toHaveBeenCalledWith('p1', {limit: 10});
  });

  it('pointing at one face lists only the people who chose that reaction, and clicking it opens its tab', async () => {
    vi.mocked(tripsApi.listReactions).mockResolvedValue({
      ...page([person('haha', 'Minh Tuấn')], 4, {type: 'haha'}),
    });
    renderWithProviders(<ReactionSummary tripId="p1" counts={{love: 5, haha: 4}} total={9} />);

    await userEvent.hover(screen.getByRole('button', {name: `${t('trips.reactions.listTitle')}: ${t('trips.reactions.haha')}`}));

    const tip = await screen.findByRole('tooltip', {}, {timeout: 2000});
    expect(await within(tip).findByText('Minh Tuấn')).toBeInTheDocument();
    expect(within(tip).getByText(t('trips.reactions.haha'))).toBeInTheDocument();
    expect(within(tip).getByText(t('trips.reactions.andOthers', {count: 3}))).toBeInTheDocument();
    expect(tripsApi.listReactions).toHaveBeenCalledWith('p1', {type: 'haha', limit: 10});

    await userEvent.click(screen.getByRole('button', {name: `${t('trips.reactions.listTitle')}: ${t('trips.reactions.haha')}`}));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('tab', {name: t('trips.reactions.haha')})).toHaveAttribute('aria-selected', 'true');
  });

  it('clicking opens the whole list with a tab per reaction', async () => {
    vi.mocked(tripsApi.listReactions)
      .mockResolvedValueOnce(page([person('love', 'Lan Anh'), person('haha', 'Minh Tuấn')]))
      .mockResolvedValueOnce(page([person('haha', 'Minh Tuấn')], 1, {type: 'haha'}));
    renderWithProviders(<ReactionSummary tripId="p1" counts={{love: 1, haha: 1}} total={2} />);

    await userEvent.click(screen.getByRole('button', {name: t('trips.reactions.listTitle')}));
    const dialog = await screen.findByRole('dialog', {name: t('trips.reactions.listTitle')});
    expect(await within(dialog).findByText('Lan Anh')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', {name: /Lan Anh/})).toHaveAttribute('href', '/user/u-Lan Anh');

    await userEvent.click(within(dialog).getByRole('tab', {name: t('trips.reactions.haha')}));
    await waitFor(() => expect(tripsApi.listReactions).toHaveBeenLastCalledWith('p1', {type: 'haha', page: 1}));
    await waitFor(() => expect(within(dialog).queryByText('Lan Anh')).not.toBeInTheDocument());
    expect(within(dialog).getByText('Minh Tuấn')).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the photo of a person, a letter for one without, and no link for an account that is gone', async () => {
    vi.mocked(tripsApi.listReactions).mockResolvedValue(
      page([
        {type: 'like', author: {id: 'u1', fullname: 'Có Ảnh', image: 'https://img/a.png'}},
        {type: 'love', author: {id: 'u2', fullname: '', image: ''}},
        person('haha', null),
      ] as never),
    );
    renderWithProviders(<ReactionSummary tripId="p1" counts={{like: 1, love: 1, haha: 1}} total={3} />);

    await userEvent.click(screen.getByRole('button', {name: t('trips.reactions.listTitle')}));
    const dialog = await screen.findByRole('dialog', {name: t('trips.reactions.listTitle')});

    expect(await within(dialog).findByText('Có Ảnh')).toBeInTheDocument();
    expect(dialog.querySelector('img[src="https://img/a.png"]')).not.toBeNull();
    expect(within(dialog).getAllByText('A')).toHaveLength(2);
    expect(within(dialog).getByText(t('trips.postCard.anonymous'))).toBeInTheDocument();
    expect(within(dialog).getAllByRole('link')).toHaveLength(2);
  });

  it('offers retry when the list cannot be loaded and loads more people on request', async () => {
    vi.mocked(tripsApi.listReactions)
      .mockRejectedValueOnce(networkError())
      .mockResolvedValueOnce({...page([person('like', 'Một')], 2), limit: 1})
      .mockResolvedValueOnce({...page([person('like', 'Hai')], 2), page: 2, limit: 1});
    renderWithProviders(<ReactionSummary tripId="p1" counts={{like: 2}} total={2} />);

    await userEvent.click(screen.getByRole('button', {name: t('trips.reactions.listTitle')}));
    await userEvent.click(await screen.findByRole('button', {name: t('common.retry')}));
    expect(await screen.findByText('Một')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('trips.reactions.more')}));

    expect(await screen.findByText('Hai')).toBeInTheDocument();
    expect(tripsApi.listReactions).toHaveBeenLastCalledWith('p1', {type: undefined, page: 2});
  });
});
