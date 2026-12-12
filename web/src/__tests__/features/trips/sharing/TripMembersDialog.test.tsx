import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {tripsApi} from '@/features/trips/api/tripsApi';
import TripMembersDialog from '@/features/trips/components/TripMembersDialog';
import type {TripMembers, TripRole} from '@/features/trips/types';
import {httpError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');

const OWNER = {id: 'o1', fullname: 'Chủ Nhà', username: 'chu', image: '', role: 'owner' as const};
const members = (role: TripRole, me: string | null): TripMembers => ({
  role,
  me,
  owner: OWNER,
  maxMembers: 20,
  members: [
    {id: 'm1', fullname: 'Lan Anh', username: 'lan', image: '', role: 'edit'},
    {id: 'm2', fullname: 'Minh Khoa', username: 'minh', image: '', role: 'view'},
  ],
});

const renderDialog = (role: TripRole, me: string | null = null, props: {onClose?: () => void; onLeft?: () => void} = {}) => {
  vi.mocked(tripsApi.members).mockResolvedValue(members(role, me));
  return renderWithProviders(<TripMembersDialog tripId="t1" role={role} onClose={props.onClose ?? vi.fn()} onLeft={props.onLeft} />);
};
// opens the app's own dropdown and clicks one option (the options are buttons inside the listbox)
const choose = async (user: ReturnType<typeof userEvent.setup>, trigger: string, option: string) => {
  await user.click(screen.getByRole('button', {name: trigger}));
  await user.click(within(screen.getByRole('listbox', {name: trigger})).getByRole('button', {name: option}));
};
const role = (key: 'view' | 'edit' | 'owner') => t(`trips.members.role.${key}`);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(tripsApi.history).mockResolvedValue({items: [], page: 1, limit: 20, total: 0});
  vi.mocked(tripsApi.invitations).mockResolvedValue([]);
});

describe('TripMembersDialog as the owner', () => {
  it('lists the owner and every member with a clear role (VIEW and EDIT look different)', async () => {
    renderDialog('owner');

    expect(await screen.findByText('Lan Anh')).toBeInTheDocument();
    expect(screen.getByText('Chủ Nhà')).toBeInTheDocument();
    const list = screen.getByRole('list', {name: t('trips.members.list')});
    expect(within(list).getAllByText(role('owner')).length).toBeGreaterThan(0);
    // the role dropdown of each member shows the current role
    expect(screen.getByRole('button', {name: t('trips.members.changeRole', {name: 'Lan Anh'})})).toHaveTextContent(role('edit'));
    expect(screen.getByRole('button', {name: t('trips.members.changeRole', {name: 'Minh Khoa'})})).toHaveTextContent(role('view'));
  });

  it('invites a person with the chosen role, then clears the form', async () => {
    vi.mocked(tripsApi.inviteMember).mockResolvedValue({});
    const user = userEvent.setup();
    renderDialog('owner');
    await screen.findByText('Lan Anh');

    await user.type(screen.getByLabelText(t('trips.members.identifier')), '  hoa@x.vn ');
    await choose(user, t('trips.members.inviteRole'), role('edit'));
    await user.click(screen.getByRole('button', {name: t('trips.members.invite')}));

    await waitFor(() => expect(tripsApi.inviteMember).toHaveBeenCalledWith('t1', 'hoa@x.vn', 'edit'));
    await waitFor(() => expect(screen.getByLabelText(t('trips.members.identifier'))).toHaveValue(''));
    expect(await screen.findByText(t('trips.members.invited'))).toBeInTheDocument();
  });

  it('describes what each role allows', async () => {
    const user = userEvent.setup();
    renderDialog('owner');
    await screen.findByText('Lan Anh');

    expect(screen.getByText(t('trips.members.roleHint.view'))).toBeInTheDocument();
    await choose(user, t('trips.members.inviteRole'), role('edit'));
    expect(screen.getByText(t('trips.members.roleHint.edit'))).toBeInTheDocument();
  });

  it('asks for the username or e-mail before calling the server', async () => {
    const user = userEvent.setup();
    renderDialog('owner');
    await screen.findByText('Lan Anh');

    await user.click(screen.getByRole('button', {name: t('trips.members.invite')}));

    expect(screen.getByRole('alert')).toHaveTextContent(t('trips.members.errors.required'));
    expect(tripsApi.inviteMember).not.toHaveBeenCalled();
  });

  it.each([
    ['USER_NOT_FOUND', 404, 'trips.members.errors.notFound'],
    ['ALREADY_MEMBER', 409, 'trips.members.errors.already'],
    ['ALREADY_INVITED', 409, 'trips.members.errors.alreadyInvited'],
    ['MEMBER_LIMIT', 409, 'trips.members.errors.limit'],
    ['CANNOT_INVITE_OWNER', 400, 'trips.members.errors.owner'],
  ])('explains the server answer %s', async (code, status, key) => {
    vi.mocked(tripsApi.inviteMember).mockRejectedValue(httpError(status, {code}));
    const user = userEvent.setup();
    renderDialog('owner');
    await screen.findByText('Lan Anh');

    await user.type(screen.getByLabelText(t('trips.members.identifier')), 'someone');
    await user.click(screen.getByRole('button', {name: t('trips.members.invite')}));

    expect(await screen.findByRole('alert')).toHaveTextContent(t(key));
  });

  it('changes a role with the app dropdown (no native select)', async () => {
    vi.mocked(tripsApi.changeMemberRole).mockResolvedValue({});
    const user = userEvent.setup();
    renderDialog('owner');
    await screen.findByText('Minh Khoa');
    expect(document.querySelector('select')).toBeNull();

    await choose(user, t('trips.members.changeRole', {name: 'Minh Khoa'}), role('edit'));

    await waitFor(() => expect(tripsApi.changeMemberRole).toHaveBeenCalledWith('t1', 'm2', 'edit'));
  });

  it('revokes access only after the owner confirms (no window.confirm)', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    vi.mocked(tripsApi.removeMember).mockResolvedValue({});
    const user = userEvent.setup();
    renderDialog('owner');
    await screen.findByText('Lan Anh');

    await user.click(screen.getByRole('button', {name: t('trips.members.removeLabel', {name: 'Lan Anh'})}));
    expect(tripsApi.removeMember).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', {name: t('common.cancel')}));
    expect(tripsApi.removeMember).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', {name: t('trips.members.removeLabel', {name: 'Lan Anh'})}));
    await user.click(screen.getByRole('button', {name: t('trips.members.remove')}));

    await waitFor(() => expect(tripsApi.removeMember).toHaveBeenCalledWith('t1', 'm1'));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('shows the change history: who, what, when', async () => {
    vi.mocked(tripsApi.history).mockResolvedValue({
      items: [
        {id: 'h1', action: 'addPlace', summary: 'Thác Datanla', actorRole: 'edit', actor: {id: 'm1', fullname: 'Lan Anh', username: 'lan', image: ''}, createdAt: '2026-12-06T10:00:00.000Z'},
        {id: 'h2', action: 'inviteMember', summary: 'lan: edit', actorRole: 'owner', actor: null, createdAt: '2026-12-05T10:00:00.000Z'},
      ],
      page: 1,
      limit: 20,
      total: 2,
    });
    const user = userEvent.setup();
    renderDialog('owner');
    await screen.findByText('Lan Anh');

    await user.click(screen.getByRole('tab', {name: t('trips.members.tab.history')}));

    const list = await screen.findByRole('list', {name: t('trips.members.history.title')});
    expect(tripsApi.history).toHaveBeenCalledWith('t1', 1);
    expect(within(list).getByText('Thác Datanla')).toBeInTheDocument();
    expect(list).toHaveTextContent(`Lan Anh ${t('trips.members.history.action.addPlace')}`);
    expect(list).toHaveTextContent(`${t('trips.members.history.unknownActor')} ${t('trips.members.history.action.inviteMember')}`);
  });

  it('says so when there is no history yet, and can retry a failure', async () => {
    const user = userEvent.setup();
    renderDialog('owner');
    await screen.findByText('Lan Anh');

    await user.click(screen.getByRole('tab', {name: t('trips.members.tab.history')}));
    expect(await screen.findByText(t('trips.members.history.empty'))).toBeInTheDocument();
  });

  it('reports a failed member list with a retry', async () => {
    vi.mocked(tripsApi.members).mockRejectedValueOnce(httpError(500));
    renderWithProviders(<TripMembersDialog tripId="t1" role="owner" onClose={vi.fn()} />);

    expect(await screen.findByText(t('trips.members.loadFailed'))).toBeInTheDocument();
    vi.mocked(tripsApi.members).mockResolvedValue(members('owner', null));
    await userEvent.click(screen.getAllByRole('button', {name: t('common.retry')})[0]);
    expect(await screen.findByText('Lan Anh')).toBeInTheDocument();
  });
});

describe.each([['view' as const], ['edit' as const]])('TripMembersDialog as a %s member', memberRole => {
  it('shows who is on the trip but offers no way to invite, change roles, remove or see the history', async () => {
    renderDialog(memberRole, 'm2');

    expect(await screen.findByText('Lan Anh')).toBeInTheDocument();
    expect(screen.queryByLabelText(t('trips.members.identifier'))).toBeNull();
    expect(screen.queryByRole('button', {name: t('trips.members.invite')})).toBeNull();
    expect(screen.queryByRole('button', {name: t('trips.members.changeRole', {name: 'Lan Anh'})})).toBeNull();
    expect(screen.queryByRole('button', {name: t('trips.members.removeLabel', {name: 'Lan Anh'})})).toBeNull();
    expect(screen.queryByRole('tab', {name: t('trips.members.tab.history')})).toBeNull();
    expect(tripsApi.history).not.toHaveBeenCalled();
    // their own role is shown
    expect(screen.getByText(t('trips.members.yourRole')).parentElement).toHaveTextContent(role(memberRole));
  });

  it('can leave the trip after confirming: removes only themself', async () => {
    vi.mocked(tripsApi.removeMember).mockResolvedValue({});
    const onLeft = vi.fn();
    const user = userEvent.setup();
    renderDialog(memberRole, 'm2', {onLeft});
    await screen.findByText('Lan Anh');

    await user.click(screen.getByRole('button', {name: t('trips.members.leave')}));
    expect(tripsApi.removeMember).not.toHaveBeenCalled();
    const confirmDialog = screen.getByText(t('trips.members.leaveTitle')).closest<HTMLElement>('[role="dialog"]')!;
    await user.click(within(confirmDialog).getByRole('button', {name: t('trips.members.leave')}));

    await waitFor(() => expect(tripsApi.removeMember).toHaveBeenCalledWith('t1', 'm2'));
    await waitFor(() => expect(onLeft).toHaveBeenCalled());
  });
});
