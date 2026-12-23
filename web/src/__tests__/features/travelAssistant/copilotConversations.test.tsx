import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {travelAssistantApi} from '@/features/travelAssistant/api/travelAssistantApi';
import CopilotConversations from '@/features/travelAssistant/components/CopilotConversations';
import {httpError, pending, renderWithProviders, t} from '../../utils/render';
import {conversation} from '../../fixtures/travelAssistant';

vi.mock('@/features/travelAssistant/api/travelAssistantApi', () => ({
  travelAssistantApi: {tripContext: vi.fn(), list: vi.fn(), create: vi.fn(), get: vi.fn(), rename: vi.fn(), remove: vi.fn(), send: vi.fn()},
}));

const api = vi.mocked(travelAssistantApi);
const conversations = [conversation(), conversation({id: 'c2', title: '', messageCount: 1, updatedAt: '2026-12-19T08:00:00.000Z'})];

beforeEach(() => {
  vi.resetAllMocks();
  api.list.mockResolvedValue(conversations);
});

const render = (props: Partial<Parameters<typeof CopilotConversations>[0]> = {}) => {
  const handlers = {onClose: vi.fn(), onSelect: vi.fn(), onNew: vi.fn(), onRenamed: vi.fn(), onDeleted: vi.fn()};
  renderWithProviders(<CopilotConversations tripId="t1" open currentId="c1" {...handlers} {...props} />);
  return handlers;
};

describe('CopilotConversations: the history of a trip', () => {
  it('renders nothing while closed, and loads nothing', () => {
    render({open: false});

    expect(screen.queryByRole('complementary')).toBeNull();
    expect(api.list).not.toHaveBeenCalled();
  });

  it('lists the conversations of the trip with their size, the current one marked', async () => {
    render();

    const current = await screen.findByRole('button', {name: /^Tối nay làm gì\?/});
    expect(current).toHaveAttribute('aria-current', 'true');
    expect(current).toHaveTextContent(t('copilot.messageCount', {count: 2}));
    const untitled = screen.getByRole('button', {name: new RegExp(`^${t('copilot.untitled')} \\d`)});
    expect(untitled).toHaveAttribute('aria-current', 'false');
    expect(api.list).toHaveBeenCalledWith('t1');
  });

  it('opens a conversation, starts a new one and closes', async () => {
    const user = userEvent.setup();
    const {onSelect, onNew, onClose} = render();

    await user.click(await screen.findByRole('button', {name: /^Tối nay làm gì\?/}));
    await user.click(screen.getByRole('button', {name: t('copilot.newConversation')}));
    await user.click(screen.getByRole('button', {name: t('common.close')}));
    await user.keyboard('{Escape}');

    expect(onSelect).toHaveBeenCalledWith('c1');
    expect(onNew).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('says when there is nothing yet, while loading, and when the list cannot be loaded (with a retry)', async () => {
    api.list.mockResolvedValueOnce([]);
    const first = renderWithProviders(
      <CopilotConversations tripId="t1" open currentId={null} onClose={vi.fn()} onSelect={vi.fn()} onNew={vi.fn()} onRenamed={vi.fn()} onDeleted={vi.fn()} />,
    );
    expect(await screen.findByText(t('copilot.noHistory'))).toBeInTheDocument();
    first.unmount();

    api.list.mockReturnValueOnce(pending());
    const second = renderWithProviders(
      <CopilotConversations tripId="t1" open currentId={null} onClose={vi.fn()} onSelect={vi.fn()} onNew={vi.fn()} onRenamed={vi.fn()} onDeleted={vi.fn()} />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    second.unmount();

    api.list.mockRejectedValueOnce(httpError(500)).mockResolvedValueOnce(conversations);
    const user = userEvent.setup();
    render();
    expect(await screen.findByText(t('copilot.historyFailed'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: t('copilot.retry')}));
    expect(await screen.findByRole('button', {name: /^Tối nay làm gì\?/})).toBeInTheDocument();
  });
});

describe('CopilotConversations: rename (in the app\'s own dialog)', () => {
  const open = async () => {
    const user = userEvent.setup();
    const handlers = render();
    await user.click(await screen.findByRole('button', {name: t('copilot.rename.open', {name: 'Tối nay làm gì?'})}));
    return {user, ...handlers, dialog: screen.getByRole('dialog')};
  };

  it('renames a conversation and tells the page', async () => {
    api.rename.mockResolvedValue(conversation({title: 'Đà Lạt 3 ngày'}));
    const {user, onRenamed, dialog} = await open();

    const field = within(dialog).getByRole('textbox');
    expect(field).toHaveValue('Tối nay làm gì?');
    await user.clear(field);
    await user.type(field, '  Đà Lạt   3 ngày ');
    await user.click(within(dialog).getByRole('button', {name: t('copilot.rename.save')}));

    await waitFor(() => expect(onRenamed).toHaveBeenCalledWith('c1', 'Đà Lạt 3 ngày'));
    expect(api.rename).toHaveBeenCalledWith('c1', 'Đà Lạt 3 ngày');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('saves with Enter, and cancels with the button without changing anything', async () => {
    api.rename.mockResolvedValue(conversation({title: 'Mới'}));
    const {user, onRenamed, dialog} = await open();

    const field = within(dialog).getByRole('textbox');
    await user.clear(field);
    await user.type(field, 'Mới{Enter}');
    await waitFor(() => expect(api.rename).toHaveBeenCalledWith('c1', 'Mới'));

    await waitFor(() => expect(onRenamed).toHaveBeenCalled());
    await user.click(await screen.findByRole('button', {name: t('copilot.rename.open', {name: 'Tối nay làm gì?'})}));
    await user.click(screen.getByRole('button', {name: t('common.cancel')}));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.rename).toHaveBeenCalledTimes(1);
  });

  it('asks for a name, refuses one that is too long, and clears the message when typing again', async () => {
    const {user, dialog} = await open();
    const field = within(dialog).getByRole('textbox');

    await user.clear(field);
    await user.click(within(dialog).getByRole('button', {name: t('copilot.rename.save')}));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(t('copilot.rename.empty'));
    expect(field).toHaveAttribute('aria-invalid', 'true');

    await user.type(field, 'x');
    expect(within(dialog).queryByRole('alert')).toBeNull();

    await user.clear(field);
    await user.click(field);
    await user.paste('y'.repeat(121));
    await user.click(within(dialog).getByRole('button', {name: t('copilot.rename.save')}));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(t('copilot.rename.tooLong', {max: 120}));
    expect(api.rename).not.toHaveBeenCalled();
  });

  it('shows why a rename failed: the reason when the backend gives one, a generic text otherwise', async () => {
    api.rename.mockRejectedValueOnce(httpError(400, {message: 'title must be text of 1 to 120 characters', code: 'INVALID_TITLE'}));
    const {user, dialog} = await open();

    await user.click(within(dialog).getByRole('button', {name: t('copilot.rename.save')}));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(t('copilot.errors.generic'));

    api.rename.mockRejectedValueOnce(new Error('boom'));
    await user.click(within(dialog).getByRole('button', {name: t('copilot.rename.save')}));
    await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent(t('copilot.rename.failed')));
  });
});

describe('CopilotConversations: delete (in the app\'s own dialog)', () => {
  it('deletes after confirmation and tells the page', async () => {
    api.remove.mockResolvedValue({});
    const user = userEvent.setup();
    const {onDeleted} = render();

    await user.click(await screen.findByRole('button', {name: t('copilot.delete.open', {name: 'Tối nay làm gì?'})}));
    expect(screen.getByRole('dialog')).toHaveTextContent(t('copilot.delete.text', {title: 'Tối nay làm gì?'}));
    await user.click(screen.getByRole('button', {name: t('common.delete')}));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith('c1'));
    expect(api.remove).toHaveBeenCalledWith('c1');
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
  });

  it('names an untitled conversation, and does nothing when cancelled', async () => {
    const user = userEvent.setup();
    const {onDeleted} = render();

    await user.click(await screen.findByRole('button', {name: t('copilot.delete.open', {name: t('copilot.untitled')})}));
    expect(screen.getByRole('dialog')).toHaveTextContent(t('copilot.delete.text', {title: t('copilot.untitled')}));
    await user.click(screen.getByRole('button', {name: t('common.cancel')}));

    expect(api.remove).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('says so when the delete fails, and keeps the conversation', async () => {
    api.remove.mockRejectedValue(httpError(500));
    const user = userEvent.setup();
    const {onDeleted} = render();

    await user.click(await screen.findByRole('button', {name: t('copilot.delete.open', {name: 'Tối nay làm gì?'})}));
    await user.click(screen.getByRole('button', {name: t('common.delete')}));

    expect(await screen.findByText(t('copilot.delete.failed'))).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('does not close the drawer on Escape while a dialog is open', async () => {
    const user = userEvent.setup();
    const {onClose} = render();

    await user.click(await screen.findByRole('button', {name: t('copilot.delete.open', {name: 'Tối nay làm gì?'})}));
    await user.keyboard('{Escape}');

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
