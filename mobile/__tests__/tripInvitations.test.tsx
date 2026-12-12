import i18n from '../src/i18n';
import {api} from '../src/lib/apiClient';
import {alert} from '../src/lib/alert';
import {tripsApi} from '../src/api';
import {notificationTarget, reminderMessage, ReminderNotification} from '../src/lib/reminders';
import TripMembersModal, {InvitationStatusBadge, PersonAvatar} from '../src/components/TripMembersModal';
import PendingInvitationsList from '../src/components/PendingInvitationsList';
import Trips from '../src/screens/Trips';
import Assistant from '../src/screens/Assistant';
import Invitations from '../src/screens/Invitations';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, pressText, renderApp} from './helpers/render';
import {Text, TouchableOpacity} from 'react-native';

// TRIP-002: invitations to a trip: send, accept, decline, revoke, statuses, the invitations tab and notifications.
jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
// renders only the page the Assistant selected
jest.mock('react-native-tab-view', () => {
  const R = require('react');
  return {
    SceneMap: (scenes: Record<string, any>) => scenes,
    TabView: ({navigationState, renderScene}: any) => R.createElement(renderScene[navigationState.routes[navigationState.index].key]),
    TabBar: () => null,
  };
});

const t = (key: string, options?: object) => (i18n.t as any)(key, options) as string;
const get = jest.spyOn(api, 'get');
const post = jest.spyOn(api, 'post');
const del = jest.spyOn(api, 'delete');
const reply = (data: unknown) => ({data} as any);
const success = jest.spyOn(alert, 'success').mockImplementation(() => {});
const failure = jest.spyOn(alert, 'error').mockImplementation(() => {});

const person = (id: string, name: string) => ({id, fullname: name, username: name.toLowerCase().replace(/\s/g, ''), image: ''});
const mine = (id: string, extra: object = {}) => ({
  id,
  role: 'edit',
  status: 'pending',
  inviter: person('o1', 'Chủ Nhà'),
  expiresAt: '2026-12-20T00:00:00.000Z',
  createdAt: '2026-12-13T00:00:00.000Z',
  trip: {id: 't1', nameTrip: 'Hội An cuối tuần', location: 'Quảng Nam', startDate: '2026-04-01', endDate: '2026-04-03', imageUrl: ''},
  ...extra,
});
const sent = (id: string, name: string, status: string, role = 'view') => ({
  id,
  tripId: 't1',
  role,
  status,
  invitee: person(`u-${id}`, name),
  inviter: person('o1', 'Chủ Nhà'),
  expiresAt: '2026-12-20T00:00:00.000Z',
  createdAt: '2026-12-13T00:00:00.000Z',
  respondedAt: null,
});
const press = (node: any) => act(() => node.props.onPress());
const byLabel = (tree: any, label: string) =>
  tree.root.findAll((n: any) => n.props.accessibilityLabel === label && !!n.props.onPress)[0];

// what the server answers, by URL
const serve = (routes: Record<string, unknown>) =>
  get.mockImplementation(async (url: string) => {
    const hit = Object.keys(routes).find(key => url.endsWith(key));
    return reply(hit ? routes[hit] : {items: []});
  });

beforeEach(() => {
  jest.clearAllMocks();
  resetNav();
  get.mockReset();
  post.mockReset();
  del.mockReset();
});

describe('tripsApi invitation methods', () => {
  it('calls the invitation endpoints', async () => {
    get.mockResolvedValueOnce(reply({items: [{id: 'i1'}]})).mockResolvedValueOnce(reply({items: [{id: 'i2'}]})).mockResolvedValueOnce(reply({count: 4}));
    post.mockResolvedValue(reply({tripId: 't1'}));
    del.mockResolvedValue(reply({}));

    await expect(tripsApi.invitations('t1')).resolves.toEqual([{id: 'i1'}]);
    await expect(tripsApi.myInvitations()).resolves.toEqual([{id: 'i2'}]);
    await expect(tripsApi.myInvitationCount()).resolves.toBe(4);
    await expect(tripsApi.acceptInvitation('i1')).resolves.toEqual({tripId: 't1'});
    await tripsApi.declineInvitation('i1');
    await tripsApi.revokeInvitation('t1', 'i1');

    expect(get.mock.calls.map(c => c[0])).toEqual(['/trip-plan/t1/invitations', '/trip-plan/invitations', '/trip-plan/invitations/count']);
    expect(post.mock.calls.map(c => c[0])).toEqual(['/trip-plan/invitations/i1/accept', '/trip-plan/invitations/i1/decline']);
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/invitations/i1');
  });
});

describe('PendingInvitationsList', () => {
  const open = async (items: unknown[] = [mine('i1'), mine('i2', {role: 'view', inviter: null})]) => {
    get.mockResolvedValue(reply({items}));
    const tree = renderApp(<PendingInvitationsList />);
    await flush();
    return tree;
  };

  it('shows each invitation with the trip, the role, who invited and when it expires', async () => {
    const tree = await open();
    const text = allText(tree);

    expect(text).toContain('Hội An cuối tuần');
    expect(text).toContain('Quảng Nam');
    expect(text).toContain(t('trips.invitations.from', {name: 'Chủ Nhà'}));
    expect(text).toContain(t('trips.invitations.from', {name: t('profile.activity.someone')}));
    expect(text).toContain(t('trips.members.role.edit'));
    expect(text).toContain(t('trips.members.role.view'));
  });

  it('accepts: calls the server, tells the person and reloads', async () => {
    post.mockResolvedValue(reply({tripId: 't1', role: 'edit'}));
    const tree = await open();
    const before = get.mock.calls.length;

    press(byLabel(tree, t('trips.invitations.accept')));
    await flush();

    expect(post).toHaveBeenCalledWith('/trip-plan/invitations/i1/accept');
    expect(success).toHaveBeenCalledWith(t('common.success'), t('trips.invitations.accepted', {trip: 'Hội An cuối tuần'}));
    expect(get.mock.calls.length).toBeGreaterThan(before);
  });

  it('declines without joining', async () => {
    post.mockResolvedValue(reply({}));
    const tree = await open();

    press(tree.root.findAll((n: any) => n.type === TouchableOpacity && n.props.accessibilityLabel === t('trips.invitations.decline'))[1]);
    await flush();

    expect(post).toHaveBeenCalledWith('/trip-plan/invitations/i2/decline');
    expect(success).toHaveBeenCalledWith(t('common.success'), t('trips.invitations.declined'));
  });

  it.each([
    ['INVITATION_EXPIRED', 'trips.invitations.errors.expired'],
    ['INVITATION_NOT_PENDING', 'trips.invitations.errors.notPending'],
    ['INVITATION_NOT_FOUND', 'trips.invitations.errors.notPending'],
    ['TRIP_NOT_FOUND', 'trips.invitations.errors.tripGone'],
    ['MEMBER_LIMIT', 'trips.invitations.errors.limit'],
    ['ALREADY_MEMBER', 'trips.invitations.errors.notPending'],
  ])('explains the server answer %s and reloads the list', async (code, key) => {
    post.mockRejectedValue({response: {status: 409, data: {code}}});
    const tree = await open();
    const before = get.mock.calls.length;

    press(byLabel(tree, t('trips.invitations.accept')));
    await flush();

    expect(failure).toHaveBeenCalledWith(t('common.failed'), t(key));
    expect(get.mock.calls.length).toBeGreaterThan(before);
  });

  it('falls back to the server text for an unknown failure', async () => {
    post.mockRejectedValue({response: {status: 500, data: {message: 'boom'}}});
    const tree = await open();

    press(byLabel(tree, t('trips.invitations.decline')));
    await flush();

    expect(failure).toHaveBeenCalledWith(t('common.failed'), expect.any(String));
  });

  it('disables both buttons while an answer is on its way', async () => {
    post.mockReturnValue(new Promise(() => {}));
    const tree = await open();

    press(byLabel(tree, t('trips.invitations.accept')));
    await flush();

    const buttons = tree.root.findAll((n: any) => n.type === TouchableOpacity && [t('trips.invitations.accept'), t('trips.invitations.decline')].includes(n.props.accessibilityLabel));
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons.every((n: any) => n.props.disabled === true)).toBe(true);
  });

  it('falls back to the username of the inviter', async () => {
    const tree = await open([mine('i1', {inviter: {id: 'o1', fullname: '', username: 'chunha', image: ''}})]);
    expect(allText(tree)).toContain(t('trips.invitations.from', {name: 'chunha'}));
  });

  it('says so when nothing waits, and when the list cannot be loaded', async () => {
    expect(allText(await open([]))).toContain(t('trips.invitations.emptyText'));

    get.mockRejectedValue(new Error('x'));
    const tree = renderApp(<PendingInvitationsList />);
    await flush();
    expect(allText(tree)).toContain(t('trips.invitations.error'));
  });
});

describe('Trips: the invitations tab', () => {
  const tab = (tree: any, label: string) =>
    tree.root.findAll((n: any) => n.props.accessibilityRole === 'tab' && !!n.props.onPress).find((n: any) => n.findAllByType(Text)[0]?.props.children === label)!;

  it('shows how many invitations wait and opens the list', async () => {
    serve({'/invitations/count': {count: 2}, '/trip-plan/invitations': {items: [mine('i1')]}});
    const tree = renderApp(<Trips />);
    await flush();

    const label = `${t('trips.tabInvitations')} (2)`;
    act(() => tab(tree, label).props.onPress());
    await flush();

    expect(tree.root.findAllByType(PendingInvitationsList)).toHaveLength(1);
    expect(allText(tree)).toContain('Hội An cuối tuần');
    act(() => tab(tree, t('trips.tabAll')).props.onPress());
    expect(tree.root.findAllByType(PendingInvitationsList)).toHaveLength(0);
  });

  it('has no number without invitations', async () => {
    serve({'/invitations/count': {count: 0}});
    const tree = renderApp(<Trips />);
    await flush();
    expect(tab(tree, t('trips.tabInvitations'))).toBeDefined();
  });

  it('opens on the invitations tab when a notification asks for it (params.tab)', async () => {
    resetNav({tab: 'invitations'});
    serve({'/invitations/count': {count: 1}, '/trip-plan/invitations': {items: [mine('i1')]}});
    const tree = renderApp(<Trips />);
    await flush();

    expect(tree.root.findAllByType(PendingInvitationsList)).toHaveLength(1);
  });

  it('the assistant page opens on the plans page for that notification', async () => {
    resetNav({tab: 'invitations'});
    serve({'/invitations/count': {count: 1}, '/trip-plan/invitations': {items: [mine('i1')]}});
    const tree = renderApp(<Assistant />);
    await flush();

    expect(tree.root.findAllByType(Trips)).not.toHaveLength(0);
  });
});

describe('TripMembersModal: invitations (owner)', () => {
  const members = (role = 'owner') => ({
    role,
    me: 'm1',
    owner: {...person('o1', 'Chủ Nhà'), role: 'owner'},
    members: [{...person('m1', 'Lan Anh'), role: 'edit', addedAt: '2026-12-02'}],
    maxMembers: 20,
  });
  const open = async (role = 'owner') => {
    serve({
      '/members': members(role),
      '/invitations': {items: [sent('i1', 'Minh Khoa', 'pending', 'edit'), sent('i2', 'Hoa Binh', 'accepted'), sent('i3', 'Tuan Anh', 'declined'), sent('i4', 'Bao Chau', 'revoked'), sent('i5', 'Cam Tu', 'expired')]},
    });
    const tree = renderApp(<TripMembersModal tripId="t1" role={role as any} visible onClose={jest.fn()} />);
    await flush();
    return tree;
  };

  it('shows the creator, when a member joined, and every invitation with its status', async () => {
    const text = allText(await open());

    expect(text).toContain(t('trips.members.creator'));
    expect(text).toContain(t('trips.members.joined', {date: new Date('2026-12-02').toLocaleDateString(i18n.language)}));
    for (const status of ['pending', 'accepted', 'declined', 'revoked', 'expired']) {
      expect(text).toContain(t(`trips.members.invitations.status.${status}`));
    }
    expect(text).toContain('Minh Khoa');
  });

  it('only the pending invitation can be revoked, after a confirmation', async () => {
    del.mockResolvedValue(reply({}));
    const tree = await open();
    expect(tree.root.findAll((n: any) => n.type === TouchableOpacity && String(n.props.accessibilityLabel ?? '').startsWith(t('trips.members.invitations.revokeLabel', {name: ''}).trim()))).toHaveLength(1);

    press(byLabel(tree, t('trips.members.invitations.revokeLabel', {name: 'Minh Khoa'})));
    expect(allText(tree)).toContain(t('trips.members.invitations.revokeTitle', {name: 'Minh Khoa'}));
    expect(del).not.toHaveBeenCalled();
    pressText(tree, t('trips.members.invitations.revoke'), 'last');
    await flush();

    expect(del).toHaveBeenCalledWith('/trip-plan/t1/invitations/i1');
    expect(success).toHaveBeenCalledWith(t('common.success'), t('trips.members.invitations.revoked'));
  });

  it('cancel keeps the invitation; a failed revoke is reported and reloaded', async () => {
    const tree = await open();
    press(byLabel(tree, t('trips.members.invitations.revokeLabel', {name: 'Minh Khoa'})));
    pressText(tree, t('common.cancel'), 'first');
    await flush();
    expect(del).not.toHaveBeenCalled();

    del.mockRejectedValue({response: {status: 409, data: {code: 'INVITATION_NOT_PENDING'}}});
    const before = get.mock.calls.length;
    press(byLabel(tree, t('trips.members.invitations.revokeLabel', {name: 'Minh Khoa'})));
    pressText(tree, t('trips.members.invitations.revoke'), 'last');
    await flush();
    expect(failure).toHaveBeenCalledWith(t('trips.members.errors.revoke'), expect.any(String));
    expect(get.mock.calls.length).toBeGreaterThan(before);
  });

  it('says so when nothing was sent or the list cannot be loaded', async () => {
    serve({'/members': members()});
    let tree = renderApp(<TripMembersModal tripId="t1" role="owner" visible onClose={jest.fn()} />);
    await flush();
    expect(allText(tree)).toContain(t('trips.members.invitations.empty'));

    get.mockImplementation(async (url: string) => {
      if (url.endsWith('/invitations')) {
        throw new Error('x');
      }
      return reply(members());
    });
    tree = renderApp(<TripMembersModal tripId="t1" role="owner" visible onClose={jest.fn()} />);
    await flush();
    expect(allText(tree)).toContain(t('trips.members.invitations.loadFailed'));
  });

  it('falls back to usernames and shows members without a join date', async () => {
    serve({
      '/members': {...members(), members: [{id: 'm1', fullname: '', username: 'lananh', image: '', role: 'edit'}]},
      '/invitations': {items: [{...sent('i1', 'x', 'pending'), invitee: {id: 'u1', fullname: '', username: 'minhkhoa', image: ''}}]},
    });
    const tree = renderApp(<TripMembersModal tripId="t1" role="owner" visible onClose={jest.fn()} />);
    await flush();

    expect(allText(tree)).toContain('minhkhoa');
    expect(allText(tree)).not.toContain(t('trips.members.joined', {date: ''}).split(' ')[0] + ' ' + 'Invalid');
    press(byLabel(tree, t('trips.members.invitations.revokeLabel', {name: 'minhkhoa'})));
    expect(allText(tree)).toContain(t('trips.members.invitations.revokeTitle', {name: 'minhkhoa'}));
  });

  it('a member never sees or loads the invitations', async () => {
    const tree = await open('edit');

    expect(get.mock.calls.some(c => String(c[0]).endsWith('/invitations'))).toBe(false);
    expect(allText(tree)).not.toContain(t('trips.members.invitations.title'));
  });
});

describe('Invitations screen', () => {
  it('has its own page with the list and a back button', async () => {
    serve({'/trip-plan/invitations': {items: [mine('i1')]}});
    const tree = renderApp(<Invitations />);
    await flush();

    expect(allText(tree)).toContain(t('trips.invitations.title'));
    expect(allText(tree)).toContain('Hội An cuối tuần');
    expect(tree.root.findAllByType(PendingInvitationsList)).toHaveLength(1);
    act(() => tree.root.findAll((n: any) => n.type === TouchableOpacity)[0].props.onPress());
    expect(nav.goBack).toHaveBeenCalled();
  });
});

describe('PersonAvatar', () => {
  it('shows the photo, or the first letter when there is none', () => {
    const {Image} = require('react-native');
    expect(renderApp(<PersonAvatar name="lan" image="http://x/a.png" />).root.findAllByType(Image)).toHaveLength(1);
    expect(allText(renderApp(<PersonAvatar name=" lan" />))).toBe('L');
    expect(allText(renderApp(<PersonAvatar name="" />))).toBe('?');
  });
});

describe('InvitationStatusBadge', () => {
  it('names each status', () => {
    const texts = (['pending', 'accepted', 'declined', 'revoked', 'expired'] as const).map(s => allText(renderApp(<InvitationStatusBadge status={s} />)));
    expect(new Set(texts).size).toBe(5);
  });
});

describe('answers to an invitation (notifications for the owner)', () => {
  const answer = (type: string, extra: object = {}): ReminderNotification =>
    ({
      id: 'n1',
      type,
      tripId: 't1',
      tripDayId: null,
      commentId: null,
      actor: {id: 'm1', fullname: 'Minh Khoa', image: ''},
      data: {tripName: 'Đà Lạt', role: 'edit'},
      isRead: false,
      createdAt: '2026-12-17T01:00:00.000Z',
      readAt: null,
      ...extra,
    }) as any;

  it.each(['trip_invite_accepted', 'trip_invite_declined'])('%s names the person, the trip and the role, and opens the trip', type => {
    expect(reminderMessage(t, answer(type), d => d)).toEqual({
      title: t(`profile.activity.${type}.title`, {name: 'Minh Khoa', trip: 'Đà Lạt'}),
      body: t('trips.members.role.edit'),
    });
    expect(reminderMessage(t, answer(type, {actor: null, data: {tripName: 'X', role: 'view'}}), d => d)).toEqual({
      title: t(`profile.activity.${type}.title`, {name: t('profile.activity.someone'), trip: 'X'}),
      body: t('trips.members.role.view'),
    });
    expect(notificationTarget(answer(type))).toEqual({screen: 'TripDetail', params: {id: 't1'}});
    expect(notificationTarget(answer(type, {tripId: null}))).toBeNull();
  });
});
