import {TextInput, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {tripsApi} from '../src/api';
import {api as http} from '../src/lib/apiClient';
import {subscribeAlert} from '../src/lib/alert';
import AudienceModal from '../src/components/AudienceModal';
import CommentSection from '../src/components/CommentSection';
import PostCard from '../src/components/PostCard';
import PostMenu from '../src/components/PostMenu';
import SharePostModal from '../src/components/SharePostModal';
import {resetNav} from './helpers/nav';
import {act, allText, flush, makeAuth, press, pressText, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {
    listComments: jest.fn(),
    listReplies: jest.fn(),
    addComment: jest.fn(),
    editComment: jest.fn(),
    deleteComment: jest.fn(),
    likeComment: jest.fn(),
    unlikeComment: jest.fn(),
    listReactions: jest.fn(),
    likePublic: jest.fn(),
    unlikePublic: jest.fn(),
    savePost: jest.fn(),
    unsavePost: jest.fn(),
    postStatus: jest.fn(),
    sharePost: jest.fn(),
    setPostAudience: jest.fn(),
    removePost: jest.fn(),
    reportPost: jest.fn(),
  },
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
const api = tripsApi as unknown as Record<string, jest.Mock>;
type Tree = ReturnType<typeof renderApp>;

const byLabel = (tree: Tree, label: string) =>
  tree.root.findAllByType(TouchableOpacity).filter(n => n.props.accessibilityLabel === label);
const confirm = async (tree: Tree, text: string) => {
  pressText(tree, text, 'last');
  await flush();
};
const tap = async (tree: Tree, label: string, index = 0) => {
  press(byLabel(tree, label)[index]);
  await flush();
};
const field = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.props.accessibilityLabel === label && n.type === TextInput)[0];
const type = (tree: Tree, label: string, text: string) => act(() => field(tree, label).props.onChangeText(text));

const comment = (id: string, extra: object = {}) => ({
  _id: id,
  content: `Nội dung ${id}`,
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  author: {id: 'u2', fullname: 'Minh Tuấn', image: ''},
  likesCount: 0,
  liked: false,
  repliesCount: 0,
  canEdit: false,
  canDelete: false,
  ...extra,
});
const page = (items: object[], total = items.length) => ({page: 1, limit: 20, total, items});
const post = (extra: object = {}) => ({
  _id: 'p1',
  nameTrip: 'Đà Lạt',
  location: 'Lâm Đồng',
  startDate: '2026-03-02T09:00:00',
  endDate: '2026-03-04T09:00:00',
  postContent: 'Hay',
  author: {id: 'u9', fullname: 'Lan Anh', image: ''},
  ...extra,
});

let alerts: any[] = [];
let stop: () => void;
beforeEach(() => {
  jest.resetAllMocks();
  resetNav({id: 'p1'});
  alerts = [];
  stop = subscribeAlert(a => alerts.push(a));
});
afterEach(() => stop());

describe('comments like Facebook', () => {
  const open = async (items: object[]) => {
    api.listComments.mockResolvedValue(page(items));
    const onCount = jest.fn();
    const tree = renderApp(<CommentSection tripId="p1" onCount={onCount} />);
    await flush();
    return {tree, onCount};
  };

  it('sorts the comments: most relevant first, then newest or oldest', async () => {
    const {tree} = await open([comment('c1')]);
    expect(api.listComments).toHaveBeenLastCalledWith('p1', 1, 'relevant');

    await tap(tree, t('trips.comments.sortNewest'));
    expect(api.listComments).toHaveBeenLastCalledWith('p1', 1, 'newest');
    await tap(tree, t('trips.comments.sortOldest'));
    expect(api.listComments).toHaveBeenLastCalledWith('p1', 1, 'oldest');
  });

  it('likes and unlikes a comment with the count the server answers', async () => {
    api.likeComment.mockResolvedValue({liked: true, likesCount: 3});
    api.unlikeComment.mockResolvedValue({liked: false, likesCount: 2});
    const {tree} = await open([comment('c1', {likesCount: 2})]);

    await tap(tree, t('trips.comments.like'));
    expect(api.likeComment).toHaveBeenCalledWith('p1', 'c1', 'like');
    expect(allText(tree)).toContain('3');

    await tap(tree, t('trips.comments.unlike'));
    expect(api.unlikeComment).toHaveBeenCalledWith('p1', 'c1');
    expect(allText(tree)).toContain('2');
  });

  it('says so when the like fails', async () => {
    api.likeComment.mockRejectedValue(new Error('offline'));
    const {tree} = await open([comment('c1')]);

    await tap(tree, t('trips.comments.like'));

    expect(alerts.map(a => a.title)).toContain(t('trips.comments.likeFailed'));
  });

  it('a visitor can read but not like, reply or write', async () => {
    api.listComments.mockResolvedValue(page([comment('c1')]));
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />, {auth: makeAuth({user: null})});
    await flush();

    expect(byLabel(tree, t('trips.comments.like'))).toHaveLength(0);
    expect(byLabel(tree, t('trips.comments.reply'))).toHaveLength(0);
    expect(allText(tree)).toContain(t('trips.commentSignIn'));
  });

  it('replies to a comment, then the box goes back to a plain comment', async () => {
    api.addComment.mockResolvedValue({item: comment('c2'), commentsCount: 2});
    const {tree, onCount} = await open([comment('c1')]);

    await tap(tree, t('trips.comments.reply'));
    expect(allText(tree)).toContain(t('trips.comments.replyingTo', {name: 'Minh Tuấn'}));
    type(tree, t('trips.comments.replyPlaceholder'), ' Đúng rồi ');
    await tap(tree, t('trips.commentSend'));

    expect(api.addComment).toHaveBeenCalledWith('p1', 'Đúng rồi', 'c1');
    expect(onCount).toHaveBeenCalledWith(2);
    expect(allText(tree)).not.toContain(t('trips.comments.replyingTo', {name: 'Minh Tuấn'}));
  });

  it('cancels a reply and reports a reply that fails', async () => {
    api.addComment.mockRejectedValue(new Error('offline'));
    const {tree} = await open([comment('c1')]);

    await tap(tree, t('trips.comments.reply'));
    await tap(tree, t('trips.comments.cancel'));
    expect(allText(tree)).not.toContain(t('trips.comments.replyingTo', {name: 'Minh Tuấn'}));

    await tap(tree, t('trips.comments.reply'));
    type(tree, t('trips.comments.replyPlaceholder'), 'Hi');
    await tap(tree, t('trips.commentSend'));
    expect(alerts.map(a => a.title)).toContain(t('trips.comments.replyFailed'));
  });

  it('shows and hides the replies of a comment, a reply to a reply goes under the same comment', async () => {
    api.listReplies.mockResolvedValue(page([comment('r1', {parentId: 'c1', content: 'Trả lời 1'})]));
    api.addComment.mockResolvedValue({item: comment('r2'), commentsCount: 3});
    const {tree} = await open([comment('c1', {repliesCount: 1})]);

    await tap(tree, t('trips.comments.viewReplies', {count: 1}));
    expect(api.listReplies).toHaveBeenCalledWith('p1', 'c1', 1);
    expect(allText(tree)).toContain('Trả lời 1');

    // the reply button of the reply (second "Reply") answers the top comment
    await tap(tree, t('trips.comments.reply'), 1);
    type(tree, t('trips.comments.replyPlaceholder'), 'Ok');
    await tap(tree, t('trips.commentSend'));
    expect(api.addComment).toHaveBeenCalledWith('p1', 'Ok', 'c1');

    await tap(tree, t('trips.comments.hideReplies'));
    expect(allText(tree)).not.toContain('Trả lời 1');
  });

  it('loads more replies on request', async () => {
    api.listReplies
      .mockResolvedValueOnce({page: 1, limit: 1, total: 2, items: [comment('r1', {content: 'Một'})]})
      .mockResolvedValueOnce({page: 2, limit: 1, total: 2, items: [comment('r2', {content: 'Hai'})]});
    const {tree} = await open([comment('c1', {repliesCount: 2})]);

    await tap(tree, t('trips.comments.viewReplies', {count: 2}));
    await tap(tree, t('trips.comments.moreReplies'));

    expect(api.listReplies).toHaveBeenLastCalledWith('p1', 'c1', 2);
    expect(allText(tree)).toContain('Hai');
  });

  it('edits my own comment and marks it edited; only the writer is offered Edit', async () => {
    api.editComment.mockResolvedValue({item: comment('c1', {content: 'Đã sửa'})});
    const {tree} = await open([comment('c1', {canEdit: true}), comment('c2')]);
    expect(byLabel(tree, t('trips.comments.edit'))).toHaveLength(1);

    await tap(tree, t('trips.comments.edit'));
    type(tree, t('trips.comments.editPlaceholder'), ' Đã sửa ');
    await tap(tree, t('trips.comments.save'));

    expect(api.editComment).toHaveBeenCalledWith('p1', 'c1', 'Đã sửa');
    expect(allText(tree)).toContain(t('trips.comments.edited'));
  });

  it('cancelling an edit keeps the text; a blank edit cannot be saved; a failed edit says so', async () => {
    api.editComment.mockRejectedValue(new Error('offline'));
    const {tree} = await open([comment('c1', {canEdit: true})]);

    await tap(tree, t('trips.comments.edit'));
    type(tree, t('trips.comments.editPlaceholder'), '   ');
    expect(byLabel(tree, t('trips.comments.save'))[0].props.disabled).toBe(true);
    await tap(tree, t('trips.comments.cancel'));
    expect(allText(tree)).toContain('Nội dung c1');

    await tap(tree, t('trips.comments.edit'));
    type(tree, t('trips.comments.editPlaceholder'), 'Mới');
    await tap(tree, t('trips.comments.save'));
    expect(alerts.map(a => a.title)).toContain(t('trips.comments.editFailed'));
  });

  it('asks before deleting, and says so when deleting fails', async () => {
    api.deleteComment.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({commentsCount: 0});
    const {tree, onCount} = await open([comment('c1', {canDelete: true})]);

    await tap(tree, t('trips.commentDelete'));
    expect(api.deleteComment).not.toHaveBeenCalled();
    await confirm(tree, t('trips.commentDelete'));
    expect(alerts.map(a => a.title)).toContain(t('trips.commentDeleteFailed'));

    await tap(tree, t('trips.commentDelete'));
    await confirm(tree, t('trips.commentDelete'));
    expect(onCount).toHaveBeenCalledWith(0);
  });
});

describe('audience of a post', () => {
  it('the modal changes only the audience, tells the card and closes', async () => {
    api.setPostAudience.mockResolvedValue({isPosted: true, audience: 'followers'});
    const onClose = jest.fn();
    const onChanged = jest.fn();
    const tree = renderApp(<AudienceModal tripId="p1" current="public" visible onClose={onClose} onChanged={onChanged} />);
    await flush();
    expect(byLabel(tree, t('trips.audience.save'))[0].props.disabled).toBe(true);

    await tap(tree, t('trips.audience.followers'));
    await tap(tree, t('trips.audience.save'));

    expect(api.setPostAudience).toHaveBeenCalledWith('p1', 'followers');
    expect(onChanged).toHaveBeenCalledWith('followers');
    expect(onClose).toHaveBeenCalled();
  });

  it('says so when the audience cannot be changed', async () => {
    api.setPostAudience.mockRejectedValue(new Error('offline'));
    const tree = renderApp(<AudienceModal tripId="p1" current="public" visible onClose={jest.fn()} />);
    await flush();

    await tap(tree, t('trips.audience.only_me'));
    await tap(tree, t('trips.audience.save'));

    expect(alerts.map(a => a.title)).toContain(t('trips.audience.failed'));
  });

  it('the share dialog sends the audience that was picked (public by default)', async () => {
    api.postStatus.mockResolvedValue({isPosted: true, visibility: 'public', audience: 'followers', content: 'x', postedAt: '2026-01-01'});
    api.sharePost.mockResolvedValue({isPosted: true, audience: 'only_me'});
    const tree = renderApp(<SharePostModal tripId="t1" visible onClose={jest.fn()} />);
    await flush();

    await tap(tree, t('trips.audience.only_me'));
    await tap(tree, t('trips.postUpdate'));

    expect(api.sharePost).toHaveBeenCalledWith('t1', 'x', [], 'only_me');
  });
});

describe('menu of a post', () => {
  const menu = async (item: object, auth = makeAuth()) => {
    const onAudience = jest.fn();
    const tree = renderApp(<PostMenu item={post(item) as any} audience="public" onAudience={onAudience} />, {auth});
    await flush();
    await tap(tree, t('trips.postMenu.open'));
    return tree;
  };

  it('the owner edits the post, changes who sees it, or deletes it', async () => {
    api.postStatus.mockResolvedValue({isPosted: true, visibility: 'public', content: 'x', postedAt: '2026-01-01'});
    const tree = await menu({mine: true});
    expect(byLabel(tree, t('trips.postMenu.save'))).toHaveLength(0);

    await tap(tree, t('trips.postMenu.edit'));
    expect(api.postStatus).toHaveBeenCalledWith('p1');
  });

  it('the owner opens the audience dialog', async () => {
    const tree = await menu({mine: true});

    await tap(tree, t('trips.postMenu.audience'));

    expect(allText(tree)).toContain(t('trips.audience.title'));
  });

  it('the owner deletes the post after confirming; a failure is reported', async () => {
    api.removePost.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({isPosted: false});
    const tree = await menu({mine: true});

    await tap(tree, t('trips.postMenu.delete'));
    expect(api.removePost).not.toHaveBeenCalled();
    await confirm(tree, t('trips.postRemove'));
    expect(alerts.map(a => a.title)).toContain(t('trips.postRemoveFailed'));

    await tap(tree, t('trips.postMenu.open'));
    await tap(tree, t('trips.postMenu.delete'));
    await confirm(tree, t('trips.postRemove'));
    expect(alerts.map(a => a.title)).toContain(t('common.success'));
  });

  it('a reader saves and unsaves the post and can report it', async () => {
    api.savePost.mockResolvedValue({saved: true});
    api.unsavePost.mockResolvedValue({saved: false});
    const tree = await menu({});
    expect(byLabel(tree, t('trips.postMenu.edit'))).toHaveLength(0);

    await tap(tree, t('trips.postMenu.save'));
    expect(api.savePost).toHaveBeenCalledWith('p1');
    await tap(tree, t('trips.postMenu.open'));
    await tap(tree, t('trips.postMenu.unsave'));
    expect(api.unsavePost).toHaveBeenCalledWith('p1');

    await tap(tree, t('trips.postMenu.open'));
    await tap(tree, t('trips.postMenu.report'));
    expect(allText(tree)).toContain(t('trips.reportTitle'));
  });

  it('says so when saving fails', async () => {
    api.savePost.mockRejectedValue(new Error('offline'));
    const tree = await menu({});

    await tap(tree, t('trips.postMenu.save'));

    expect(alerts.map(a => a.title)).toContain(t('trips.savePostFailed'));
  });

  it('a visitor has no menu on a post of somebody else, the card shows the audience icon', async () => {
    const visitor = makeAuth({user: null});
    const tree = renderApp(<PostCard item={post() as any} />, {auth: visitor});
    await flush();
    expect(byLabel(tree, t('trips.postMenu.open'))).toHaveLength(0);

    const owner = renderApp(<PostCard item={post({mine: true, postAudience: 'followers'}) as any} />, {auth: visitor});
    await flush();
    expect(byLabel(owner, t('trips.postMenu.open'))).toHaveLength(1);
  });
});

describe('tripsApi: audience and comments', () => {
  const get = jest.spyOn(http, 'get');
  const postFn = jest.spyOn(http, 'post');
  const put = jest.spyOn(http, 'put');
  const del = jest.spyOn(http, 'delete');
  const real = jest.requireActual('../src/api').tripsApi;

  it('sends the audience and each action of a comment to its route', async () => {
    for (const spy of [get, postFn, put, del]) {
      spy.mockResolvedValue({data: {}} as any);
    }

    await real.sharePost('t1', 'Hi', [], 'followers');
    await real.setPostAudience('t1', 'only_me');
    await real.listComments('p1', 2, 'newest');
    await real.listReplies('p1', 'c1', 3);
    await real.addComment('p1', 'Hi', 'c1');
    await real.editComment('p1', 'c1', 'New');
    await real.likeComment('p1', 'c1');
    await real.unlikeComment('p1', 'c1');

    expect(postFn).toHaveBeenCalledWith('/trip-plan/t1/post', {content: 'Hi', images: [], audience: 'followers'});
    expect(put).toHaveBeenCalledWith('/trip-plan/t1/post/audience', {audience: 'only_me'});
    expect(get).toHaveBeenCalledWith('/public-trip/p1/comments', {params: {page: 2, sort: 'newest'}});
    expect(get).toHaveBeenCalledWith('/public-trip/p1/comments/c1/replies', {params: {page: 3}});
    expect(postFn).toHaveBeenCalledWith('/public-trip/p1/comments', {content: 'Hi', parentId: 'c1'});
    expect(put).toHaveBeenCalledWith('/public-trip/p1/comments/c1', {content: 'New'});
    expect(postFn).toHaveBeenCalledWith('/public-trip/p1/comments/c1/like', undefined);
    expect(del).toHaveBeenCalledWith('/public-trip/p1/comments/c1/like');
  });
});
