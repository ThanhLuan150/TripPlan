import {QueryClientProvider} from '@tanstack/react-query';
import {act, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import AssistantLayout from '@/components/layout/AssistantLayout';
import BackHeader from '@/components/layout/BackHeader';
import LanguageSwitcher from '@/components/layout/LanguageSwitcher';
import MainLayout from '@/components/layout/MainLayout';
import Page from '@/components/layout/Page';
import {saveSession} from '@/features/auth/store/session';
import i18n, {allLanguages} from '@/lib/i18n';
import {createTestQueryClient, currentPath, renderWithProviders, t} from '../../utils/render';

vi.mock('@/features/assistant/pages/ChatPage', () => ({ChatPage: () => <p>chat page</p>}));

afterEach(async () => {
  await act(() => i18n.changeLanguage('vi'));
});

describe('BackHeader / Page', () => {
  it('goes back in history by default', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BackHeader title="Video" />, {route: '/videos', history: ['/home']});

    expect(screen.getByRole('heading', {name: 'Video'})).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: t('common.back')}));

    expect(await currentPath()).toBe('/home');
  });

  it('uses a custom back action and shows the right slot', async () => {
    const onBack = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<BackHeader title="x" onBack={onBack} right={<span>extra</span>} />);

    await user.click(screen.getByRole('button', {name: t('common.back')}));

    expect(onBack).toHaveBeenCalled();
    expect(screen.getByText('extra')).toBeInTheDocument();
  });

  it('Page renders its title, content and width', () => {
    const {container, rerender} = renderWithProviders(<Page title="Thông báo">nội dung</Page>);

    expect(screen.getByRole('heading', {name: 'Thông báo'})).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent('nội dung');
    expect(container.querySelector('main')).toHaveClass('max-w-3xl');

    rerender(
      <QueryClientProvider client={createTestQueryClient()}>
        <MemoryRouter>
          <Page title="Video" wide>
            x
          </Page>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('main')).toHaveClass('max-w-5xl');
  });
});

describe('LanguageSwitcher', () => {
  it('lists every language with a flag and switches language', async () => {
    const user = userEvent.setup();
    render(<LanguageSwitcher />);
    const button = screen.getByRole('button', {name: t('common.language')});

    expect(button).toHaveTextContent('VI');
    await user.click(button);
    const list = screen.getByRole('listbox');
    expect(within(list).getAllByRole('option')).toHaveLength(allLanguages.length);
    expect(list.querySelectorAll('[data-flag]')).toHaveLength(allLanguages.length);
    expect(list.querySelector('img[data-flag="th"]')).toHaveAttribute('src', 'https://flagcdn.com/w40/th.png');
    await user.click(within(list).getByRole('button', {name: 'English'}));

    expect(i18n.resolvedLanguage).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem('aloca.lang')).toBe('en');
    expect(screen.getByRole('button', {name: t('common.language')})).toHaveTextContent('EN');
  });

  it('stays where the page puts it: relative by default, never relative when the page makes it absolute', () => {
    const {unmount} = render(<LanguageSwitcher />);
    expect(screen.getByRole('button', {name: t('common.language')}).closest('[data-tone]')).toHaveClass('relative');
    unmount();

    render(<LanguageSwitcher className="absolute top-4 right-4" />);
    const box = screen.getByRole('button', {name: t('common.language')}).closest('[data-tone]');
    expect(box).toHaveClass('absolute');
    expect(box).not.toHaveClass('relative');
  });

  it('tells the user while the AI translates, and offers a retry when it failed', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({status: 503, json: async () => ({})});
    vi.stubGlobal('fetch', fetchMock);
    render(<LanguageSwitcher />);

    await user.click(screen.getByRole('button', {name: t('common.language')}));
    await user.click(within(screen.getByRole('listbox')).getByRole('button', {name: allLanguages.find(l => l.code === 'sw')!.label}));

    await waitFor(() => expect(document.querySelector('button.text-rose-600')).not.toBeNull());
    const retry = document.querySelector('button.text-rose-600') as HTMLElement;
    fetchMock.mockReturnValue(new Promise(() => {}));
    await user.click(retry);

    expect(await screen.findByRole('status')).toBeInTheDocument();
    vi.unstubAllGlobals();
    await act(() => i18n.changeLanguage('vi'));
  });

  it('loads a language that is not bundled and falls back to English for missing keys', async () => {
    const user = userEvent.setup();
    render(<LanguageSwitcher tone="dark" className="extra" />);
    expect(screen.getByRole('button', {name: t('common.language')}).closest('[data-tone]')).toHaveClass('extra');

    await user.click(screen.getByRole('button', {name: t('common.language')}));
    await user.click(within(screen.getByRole('listbox')).getByRole('button', {name: '日本語'}));

    await waitFor(() => expect(i18n.resolvedLanguage).toBe('ja'));
    await waitFor(() => expect(i18n.t('common.cancel')).toBe('キャンセル'));
    // a key only English has -> English, not Vietnamese
    i18n.addResource('en', 'translation', 'test.onlyEnglish', 'Only English');
    expect(i18n.t('test.onlyEnglish')).toBe('Only English');
  });
});

const renderLayout = (path: string) =>
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/home" element={<p>home content</p>} />
            <Route path="/ranking" element={<p>ranking content</p>} />
            <Route path="/assistant" element={<AssistantLayout />}>
              <Route path="chat" element={null} />
              <Route path="trips" element={<p>trip list</p>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('MainLayout', () => {
  it('shows the page with the tab bar (top and bottom)', async () => {
    saveSession({accessToken: 't', data: {username: 'lan', fullname: 'Lan Nguyễn'}});
    renderLayout('/home');

    expect(screen.getByText('home content')).toBeInTheDocument();
    const navs = screen.getAllByRole('navigation', {name: t('nav.main')});
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      expect(within(nav).getByRole('link', {name: t('nav.home')})).toHaveAttribute('aria-current', 'page');
      expect(within(nav).getByRole('link', {name: t('nav.ranking')})).toHaveAttribute('href', '/ranking');
      expect(within(nav).getByRole('link', {name: t('nav.explore')})).toHaveAttribute('href', '/explore');
    }
    // Explore sits between Assistant and Ranking
    for (const nav of navs) {
      const labels = within(nav).getAllByRole('link').map(link => link.textContent);
      expect(labels.indexOf(t('nav.explore'))).toBe(labels.indexOf(t('nav.assistant')) + 1);
      expect(labels.indexOf(t('nav.ranking'))).toBe(labels.indexOf(t('nav.explore')) + 1);
    }
    expect(await screen.findByText('Lan Nguyễn')).toBeInTheDocument();
    // no photo: the initial letter
    expect(screen.getByText('L')).toBeInTheDocument();
  });

  it("shows the user's photo when there is one", async () => {
    saveSession({accessToken: 't', data: {username: 'lan', image: 'http://img/me.jpg'}});
    const {container} = renderLayout('/ranking');

    await vi.waitFor(() => expect(container.querySelector('img[src="http://img/me.jpg"]')).not.toBeNull());
  });

  it("falls back to 'A' without any name", () => {
    renderLayout('/home');
    expect(screen.getByText('A')).toBeInTheDocument();
  });
});

describe('AssistantLayout', () => {
  it('keeps the chat mounted and shows it on /assistant/chat', () => {
    renderLayout('/assistant/chat');

    expect(screen.getByText('chat page')).toBeVisible();
    expect(screen.queryByText('trip list')).toBeNull();
    const tabs = screen.getByRole('navigation', {name: t('nav.assistant')});
    expect(within(tabs).getByRole('link', {name: t('nav.chat')})).toHaveAttribute('aria-current', 'page');
  });

  it('no longer has an Explore tab (it is in the main navigation)', () => {
    renderLayout('/assistant/chat');

    const tabs = screen.getByRole('navigation', {name: t('nav.assistant')});
    expect(within(tabs).queryByRole('link', {name: t('nav.explore')})).toBeNull();
  });

  it('hides the chat on the plans tab', () => {
    renderLayout('/assistant/trips');

    expect(screen.getByText('trip list')).toBeInTheDocument();
    expect(screen.getByText('chat page').parentElement).toHaveAttribute('hidden');
  });
});
