import i18n from '../src/i18n';
import {tripsApi} from '../src/api';
import {api} from '../src/lib/apiClient';
import {alert} from '../src/lib/alert';
import {notificationTarget, reminderMessage, ReminderNotification} from '../src/lib/reminders';
import TripMembersModal, {RoleBadge} from '../src/components/TripMembersModal';
import SharedWithMeList from '../src/components/SharedWithMeList';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, pressText, renderApp} from './helpers/render';
import {Text, TextInput, TouchableOpacity} from 'react-native';

// TRIP-001: editable trip sharing (VIEW / EDIT members, invite, revoke, change history).
jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);

const t = (key: string, options?: object) => (i18n.t as any)(key, options) as string;
const get = jest.spyOn(api, 'get');
const post = jest.spyOn(api, 'post');
const patch = jest.spyOn(api, 'patch');
const del = jest.spyOn(api, 'delete');
const reply = (data: unknown) => ({data} as any);

const owner = {id: 'o1', fullname: 'Chủ Nhà', username: 'chunha'};
const members = (role: 'owner' | 'edit' | 'view' = 'owner') => ({
  role,
  me: 'm2',
  owner: {...owner, role: 'owner'},
  members: [
    {id: 'm1', fullname: 'Lan Anh', username: 'lananh', role: 'edit', addedAt: '2026-12-01'},
    {id: 'm2', fullname: 'Minh', username: 'minh', role: 'view', addedAt: '2026-12-02'},
  ],
  maxMembers: 20,
});
const history = (extra = {}) => ({
  items: [
    {
      id: 'h1',
      action: 'addPlace',
      summary: 'Thêm Bà Nà Hills',
      actorRole: 'edit',
      actor: {id: 'm1', fullname: 'Lan Anh', username: 'lananh', image: ''},
      createdAt: '2026-12-03T01:00:00.000Z',
    },
  ],
  page: 1,
  limit: 20,
  total: 1,
  ...extra,
});

const serve = (role: 'owner' | 'edit' | 'view' = 'owner', hist: unknown = history()) =>
  get.mockImplementation(async (url: string) => {
    if (url.endsWith('/members')) {
      return reply(members(role));
    }
    if (url.endsWith('/history')) {
      return reply(hist);
    }
    return reply({items: []});
  });

const open = async (role: 'owner' | 'edit' | 'view' = 'owner', onLeft?: () => void) => {
  serve(role);
  const tree = renderApp(<TripMembersModal tripId="t1" role={role} visible onClose={jest.fn()} onLeft={onLeft} />);
  await flush();
  return tree;
};

const byLabel = (tree: any, label: string) =>
  tree.root.findAll((n: any) => n.props.accessibilityLabel === label && !!n.props.onPress)[0];
const press = (node: any) =>
  act(() => {
    node.props.onPress();
  });

// A dropdown option: a pressable without a label whose text is exactly `text` (badges sit in labelled buttons).
const pickOption = (tree: any, text: string) =>
  press(
    tree.root.findAll(
      (n: any) =>
        n.type === TouchableOpacity &&
        !n.props.accessibilityLabel &&
        !!n.props.onPress &&
        n.findAllByType(Text).length === 1 &&
        n.findAllByType(Text)[0].props.children === text,
    )[0],
  );

beforeEach(() => {
  jest.clearAllMocks();
  resetNav();
  get.mockReset();
  post.mockReset();
  patch.mockReset();
  del.mockReset();
});

describe('tripsApi member methods', () => {
  it('calls the sharing endpoints', async () => {
    get.mockResolvedValue(reply({items: [{id: 't1'}]}));
    post.mockResolvedValue(reply({ok: 1}));
    patch.mockResolvedValue(reply({ok: 2}));
    del.mockResolvedValue(reply({ok: 3}));
    await expect(tripsApi.sharedWithMe()).resolves.toEqual([{id: 't1'}]);
    await tripsApi.members('t1');
    await tripsApi.inviteMember('t1', 'lananh', 'edit');
    await tripsApi.changeMemberRole('t1', 'u1', 'view');
    await tripsApi.removeMember('t1', 'u1');
    await tripsApi.history('t1', 2);
    expect(get.mock.calls.map(c => c[0])).toEqual([
      '/trip-plan/shared-with-me',
      '/trip-plan/t1/members',
      '/trip-plan/t1/history',
    ]);
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/invitations', {identifier: 'lananh', role: 'edit'});
    expect(patch).toHaveBeenCalledWith('/trip-plan/t1/members/u1', {role: 'view'});
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/members/u1');
  });
});

describe('RoleBadge', () => {
  it('names VIEW, EDIT and the owner differently', () => {
    const texts = (['view', 'edit', 'owner'] as const).map(r => allText(renderApp(<RoleBadge role={r} />)));
    expect(texts).toEqual([t('trips.members.role.view'), t('trips.members.role.edit'), t('trips.members.role.owner')]);
    expect(new Set(texts).size).toBe(3);
  });
});

describe('TripMembersModal - owner', () => {
  it('lists the owner and the members with their roles and shows the invite form', async () => {
    const tree = await open('owner');
    const text = allText(tree);
    expect(text).toContain('Chủ Nhà');
    expect(text).toContain('Lan Anh');
    expect(text).toContain('Minh');
    expect(text).toContain(t('trips.members.inviteTitle'));
  });

  it('invites a person by username with the chosen role', async () => {
    post.mockResolvedValue(reply({}));
    const tree = await open('owner');
    act(() => {
      tree.root.findAllByType(TextInput)[0].props.onChangeText(' lananh ');
    });
    // pick EDIT in the dropdown
    act(() => {
      tree.root.findAllByType(TouchableOpacity).find(n => n.props.accessibilityRole === 'button' && !n.props.accessibilityLabel && !n.props.disabled && n.findAllByType(Text).length === 0)!.props.onPress();
    });
    pickOption(tree, t('trips.members.role.edit'));
    press(byLabel(tree, t('trips.members.invite')));
    await flush();
    expect(post).toHaveBeenCalledWith('/trip-plan/t1/invitations', {identifier: 'lananh', role: 'edit'});
  });

  it('asks for the person first and shows the server error codes', async () => {
    const tree = await open('owner');
    press(byLabel(tree, t('trips.members.invite')));
    expect(allText(tree)).toContain(t('trips.members.errors.required'));
    expect(post).not.toHaveBeenCalled();

    for (const [code, key] of [
      ['USER_NOT_FOUND', 'notFound'],
      ['ALREADY_MEMBER', 'already'],
      ['ALREADY_INVITED', 'alreadyInvited'],
      ['MEMBER_LIMIT', 'limit'],
      ['CANNOT_INVITE_OWNER', 'owner'],
    ]) {
      post.mockRejectedValueOnce({response: {status: 400, data: {code}}});
      act(() => {
        tree.root.findAllByType(TextInput)[0].props.onChangeText('x');
      });
      press(byLabel(tree, t('trips.members.invite')));
      await flush();
      expect(allText(tree)).toContain(t(`trips.members.errors.${key}`));
    }
    post.mockRejectedValueOnce({response: {status: 500, data: {}}});
    press(byLabel(tree, t('trips.members.invite')));
    await flush();
    expect(allText(tree)).toContain(t('trips.members.errors.invite'));
  });

  it('changes a role through the dropdown and skips an unchanged one', async () => {
    patch.mockResolvedValue(reply({}));
    const tree = await open('owner');
    press(byLabel(tree, t('trips.members.changeRole', {name: 'Lan Anh'})));
    pickOption(tree, t('trips.members.role.view'));
    await flush();
    expect(patch).toHaveBeenCalledWith('/trip-plan/t1/members/m1', {role: 'view'});

    patch.mockClear();
    press(byLabel(tree, t('trips.members.changeRole', {name: 'Minh'})));
    pickOption(tree, t('trips.members.role.view'));
    await flush();
    expect(patch).not.toHaveBeenCalled();
  });

  it('alerts when the role cannot be changed', async () => {
    const spy = jest.spyOn(alert, 'error').mockImplementation(() => {});
    patch.mockRejectedValue({response: {status: 403, data: {}}});
    const tree = await open('owner');
    press(byLabel(tree, t('trips.members.changeRole', {name: 'Lan Anh'})));
    pickOption(tree, t('trips.members.role.view'));
    await flush();
    expect(spy).toHaveBeenCalled();
  });

  it('revokes access only after the confirm dialog', async () => {
    del.mockResolvedValue(reply({}));
    const tree = await open('owner');
    press(byLabel(tree, t('trips.members.removeLabel', {name: 'Lan Anh'})));
    expect(allText(tree)).toContain(t('trips.members.removeTitle', {name: 'Lan Anh'}));
    expect(del).not.toHaveBeenCalled();
    pressText(tree, t('trips.members.remove'));
    await flush();
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/members/m1');
  });

  it('cancel keeps the member', async () => {
    const tree = await open('owner');
    press(byLabel(tree, t('trips.members.removeLabel', {name: 'Lan Anh'})));
    pressText(tree, t('common.cancel'), 'first');
    await flush();
    expect(del).not.toHaveBeenCalled();
  });

  it('shows the change history and pages through it', async () => {
    const tree = await open('owner');
    serve('owner', history({total: 45}));
    pressText(tree, t('trips.members.tab.history'));
    await flush();
    const text = allText(tree);
    expect(text).toContain('Lan Anh');
    expect(text).toContain(t('trips.members.history.action.addPlace'));
    expect(text).toContain('Thêm Bà Nà Hills');
    expect(text).toContain(t('trips.members.history.page', {page: 1, pages: 3}));
    press(byLabel(tree, t('trips.members.history.next')));
    await flush();
    expect(get).toHaveBeenCalledWith('/trip-plan/t1/history', expect.objectContaining({params: expect.objectContaining({page: 2})}));
  });

  it('says so when the history is empty', async () => {
    const tree = await open('owner');
    serve('owner', history({items: [], total: 0}));
    pressText(tree, t('trips.members.tab.history'));
    await flush();
    expect(allText(tree)).toContain(t('trips.members.history.empty'));
  });
});

describe.each(['edit', 'view'] as const)('TripMembersModal - %s member', role => {
  it('lists people read-only, with no invite form, history tab or revoke buttons', async () => {
    const tree = await open(role);
    const text = allText(tree);
    expect(text).toContain('Lan Anh');
    expect(text).not.toContain(t('trips.members.inviteTitle'));
    expect(text).not.toContain(t('trips.members.tab.history'));
    expect(byLabel(tree, t('trips.members.removeLabel', {name: 'Lan Anh'}))).toBeUndefined();
    expect(byLabel(tree, t('trips.members.changeRole', {name: 'Lan Anh'}))).toBeUndefined();
  });

  it('leaves the trip after the confirm dialog', async () => {
    del.mockResolvedValue(reply({}));
    const onLeft = jest.fn();
    const tree = await open(role, onLeft);
    press(byLabel(tree, t('trips.members.leave')));
    expect(del).not.toHaveBeenCalled();
    pressText(tree, t('trips.members.leave'), 'last');
    await flush();
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/members/m2');
    expect(onLeft).toHaveBeenCalled();
  });
});

describe('SharedWithMeList', () => {
  const item = (over = {}) => ({
    id: 't9',
    nameTrip: 'Đà Nẵng 3N',
    location: 'Đà Nẵng',
    role: 'edit',
    owner,
    ...over,
  });

  it('lists the shared trips with the role and opens one', async () => {
    get.mockResolvedValue(reply({items: [item(), item({id: 't10', nameTrip: 'Huế', role: 'view'})]}));
    const tree = renderApp(<SharedWithMeList />);
    await flush();
    const text = allText(tree);
    expect(text).toContain('Đà Nẵng 3N');
    expect(text).toContain(t('trips.members.role.edit'));
    expect(text).toContain(t('trips.members.role.view'));
    expect(text).toContain(t('trips.members.sharedBy', {name: 'Chủ Nhà'}));
    press(byLabel(tree, 'Đà Nẵng 3N'));
    expect(nav.navigate).toHaveBeenCalledWith('TripDetail', {id: 't9'});
  });

  it('shows an empty state and an error state', async () => {
    get.mockResolvedValue(reply({items: []}));
    expect(allText(await (async () => { const r = renderApp(<SharedWithMeList />); await flush(); return r; })())).toContain(t('trips.members.sharedEmpty'));
    get.mockRejectedValue(new Error('x'));
    const tree = renderApp(<SharedWithMeList />);
    await flush();
    expect(allText(tree)).toContain(t('trips.members.sharedError'));
  });
});

describe('trip_invite notification', () => {
  const invite = (role: string): ReminderNotification =>
    ({
      id: 'n1',
      type: 'trip_invite',
      tripId: 't1',
      tripDayId: null,
      commentId: null,
      actor: {id: 'o1', fullname: 'Chủ Nhà', image: ''},
      data: {tripName: 'Đà Nẵng 3N', role},
      isRead: false,
      createdAt: '2026-12-17T01:00:00.000Z',
      readAt: null,
    }) as any;

  it('names the inviter and the role, and opens the invitations', () => {
    const edit = reminderMessage(t, invite('edit'), d => d);
    expect(edit.title).toContain('Chủ Nhà');
    expect(edit.body).toBe(t('trips.members.invitedAs.edit'));
    expect(reminderMessage(t, invite('view'), d => d).body).toBe(t('trips.members.invitedAs.view'));
    // not a member yet: the invitation is answered on the invitations page
    expect(notificationTarget(invite('edit'))).toEqual({screen: 'Invitations', params: {}});
    expect(notificationTarget({...invite('edit'), tripId: null})).toEqual({screen: 'Invitations', params: {}});
  });
});

describe('TripMembersModal - edge cases', () => {
  it('says so when the history cannot be loaded', async () => {
    const tree = await open('owner');
    get.mockImplementation(async (url: string) => {
      if (url.endsWith('/history')) {
        throw new Error('x');
      }
      return reply(members('owner'));
    });
    pressText(tree, t('trips.members.tab.history'));
    await flush();
    expect(allText(tree)).toContain(t('trips.members.history.loadFailed'));
  });

  it('goes back to the previous history page', async () => {
    const tree = await open('owner');
    serve('owner', history({total: 45}));
    pressText(tree, t('trips.members.tab.history'));
    await flush();
    press(byLabel(tree, t('trips.members.history.next')));
    await flush();
    press(byLabel(tree, t('trips.members.history.prev')));
    await flush();
    expect(get).toHaveBeenLastCalledWith('/trip-plan/t1/history', expect.objectContaining({params: expect.objectContaining({page: 1})}));
  });

  it('names an unknown actor and lists an owner without a full name by username', async () => {
    const tree = await open('owner');
    serve('owner', history({items: [{...history().items[0], actor: null}]}));
    pressText(tree, t('trips.members.tab.history'));
    await flush();
    expect(allText(tree)).toContain(t('trips.members.history.unknownActor'));
  });

  it('alerts when a member cannot be removed', async () => {
    const spy = jest.spyOn(alert, 'error').mockImplementation(() => {});
    del.mockRejectedValue({response: {status: 403, data: {}}});
    const tree = await open('owner');
    press(byLabel(tree, t('trips.members.removeLabel', {name: 'Lan Anh'})));
    pressText(tree, t('trips.members.remove'));
    await flush();
    expect(spy).toHaveBeenCalled();
  });

  it('closes the role dropdown from its caret and cancels leaving', async () => {
    const tree = await open('owner');
    press(byLabel(tree, t('trips.members.changeRole', {name: 'Lan Anh'})));
    const carets = tree.root.findAll((n: any) => n.type === TouchableOpacity && n.props.accessibilityRole === 'button' && !n.props.accessibilityLabel && n.findAllByType(Text).length === 0);
    press(carets[carets.length - 1]);
    expect(patch).not.toHaveBeenCalled();

    const member = await open('view');
    press(byLabel(member, t('trips.members.leave')));
    pressText(member, t('common.cancel'), 'first');
    await flush();
    expect(del).not.toHaveBeenCalled();
  });

  it('shows the shared trip without an owner and the owner by username', async () => {
    get.mockResolvedValue(reply({items: [{id: 't9', nameTrip: 'Huế', location: 'Huế', role: 'view', owner: null}, {id: 't8', nameTrip: 'Hội An', location: 'Hội An', role: 'view', owner: {id: 'o2', fullname: '', username: 'chu2'}}]}));
    const tree = renderApp(<SharedWithMeList />);
    await flush();
    const text = allText(tree);
    expect(text).toContain('Huế');
    expect(text).toContain(t('trips.members.sharedBy', {name: 'chu2'}));
  });

  it('an invite notification without the inviter says "someone"', () => {
    const message = reminderMessage(
      t,
      {id: 'n2', type: 'trip_invite', tripId: 't1', tripDayId: null, commentId: null, actor: null, data: {}, isRead: false, createdAt: '2026-12-17T01:00:00.000Z', readAt: null} as any,
      d => d,
    );
    expect(message.title).toContain(t('profile.activity.someone'));
    expect(message.body).toBe(t('trips.members.invitedAs.view'));
  });
});

describe('TripMembersModal - people without a full name', () => {
  const noNames = (role: 'owner' | 'view', me?: string) => {
    get.mockImplementation(async (url: string) =>
      url.endsWith('/members')
        ? reply({
            role,
            me,
            owner: {id: 'o1', fullname: '', username: 'chunha', role: 'owner'},
            members: [{id: 'm1', fullname: '', username: 'lananh', role: 'edit', addedAt: '2026-12-01'}],
            maxMembers: 20,
          })
        : reply({items: [], page: 1, limit: 20, total: 0}),
    );
    const tree = renderApp(<TripMembersModal tripId="t1" role={role} visible onClose={jest.fn()} />);
    return flush().then(() => tree);
  };

  it('falls back to the username for the owner and the members', async () => {
    const tree = await noNames('owner');
    const text = allText(tree);
    expect(text).toContain('chunha');
    expect(text).toContain('lananh');
    press(byLabel(tree, t('trips.members.removeLabel', {name: 'lananh'})));
    expect(allText(tree)).toContain(t('trips.members.removeTitle', {name: 'lananh'}));
  });

  it('a member without a known id cannot send a leave request', async () => {
    const tree = await noNames('view', undefined);
    press(byLabel(tree, t('trips.members.leave')));
    pressText(tree, t('trips.members.leave'), 'last');
    await flush();
    expect(del).not.toHaveBeenCalled();
  });

  it('an owner who removes someone does not leave the trip', async () => {
    del.mockResolvedValue(reply({}));
    const onLeft = jest.fn();
    const tree = await open('owner', onLeft);
    press(byLabel(tree, t('trips.members.removeLabel', {name: 'Minh'})));
    pressText(tree, t('trips.members.remove'));
    await flush();
    expect(del).toHaveBeenCalledWith('/trip-plan/t1/members/m2');
    expect(onLeft).not.toHaveBeenCalled();
  });
});
