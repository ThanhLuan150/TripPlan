import {Image, TextInput, TouchableOpacity} from 'react-native';
import {launchImageLibrary} from 'react-native-image-picker';
import i18n from '../src/i18n';
import {tripsApi} from '../src/api';
import CommentSection from '../src/components/CommentSection';
import LikeButton from '../src/components/LikeButton';
import PostCard from '../src/components/PostCard';
import SharePostModal from '../src/components/SharePostModal';
import PublicTripDetail from '../src/screens/PublicTripDetail';
import {uploadImage} from '../src/lib/upload';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, makeAuth, press, pressText, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/lib/upload', () => ({uploadImage: jest.fn()}));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {
    listComments: jest.fn(),
    listReactions: jest.fn(),
    addComment: jest.fn(),
    deleteComment: jest.fn(),
    getPublic: jest.fn(),
    likePublic: jest.fn(),
    unlikePublic: jest.fn(),
    savePost: jest.fn(),
    unsavePost: jest.fn(),
    postStatus: jest.fn(),
    sharePost: jest.fn(),
    removePost: jest.fn(),
  },
}));

const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
const api = tripsApi as unknown as Record<string, jest.Mock>;
type Tree = ReturnType<typeof renderApp>;

const byLabel = (tree: Tree, label: string) =>
  tree.root.findAllByType(TouchableOpacity).filter(n => n.props.accessibilityLabel === label);
const field = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.props.accessibilityLabel === label && n.type === TextInput)[0];

const comment = (id: string, content: string, canDelete = false) => ({
  _id: id,
  content,
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  author: {id: 'u2', fullname: 'Minh Tuấn', image: ''},
  canDelete,
});
const page = (items: ReturnType<typeof comment>[], total = items.length) => ({page: 1, limit: 20, total, items});
const post = (extra: object = {}) => ({
  _id: 'p1',
  nameTrip: 'Đà Lạt 3 ngày',
  location: 'Lâm Đồng',
  startDate: '2026-03-02T09:00:00',
  endDate: '2026-03-04T09:00:00',
  likesCount: 0,
  liked: false,
  postContent: 'Chuyến đi tuyệt vời',
  author: {id: 'u9', fullname: 'Lan Anh', image: ''},
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  resetNav({id: 'p1'});
});

describe('CommentSection', () => {
  it('lists the comments with the writer and when', async () => {
    api.listComments.mockResolvedValue(page([comment('c1', 'Hay quá')]));
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    expect(allText(tree)).toContain('Hay quá');
    expect(allText(tree)).toContain('Minh Tuấn');
    expect(api.listComments).toHaveBeenCalledWith('p1', 1, 'relevant');
    expect(byLabel(tree, t('trips.commentDelete'))).toHaveLength(0);
  });

  it('says when there are none', async () => {
    api.listComments.mockResolvedValue(page([]));
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    expect(allText(tree)).toContain(t('trips.commentsEmpty'));
  });

  it('posts a comment, clears the box and reports the new count', async () => {
    api.listComments.mockResolvedValue(page([]));
    api.addComment.mockResolvedValue({item: comment('c9', 'Đẹp'), commentsCount: 1});
    const onCount = jest.fn();
    const tree = renderApp(<CommentSection tripId="p1" onCount={onCount} />);
    await flush();

    await act(async () => field(tree, t('trips.commentPlaceholder')).props.onChangeText('  Đẹp  '));
    press(byLabel(tree, t('trips.commentSend'))[0]);
    await flush();

    expect(api.addComment).toHaveBeenCalledWith('p1', 'Đẹp', undefined);
    expect(onCount).toHaveBeenCalledWith(1);
    expect(field(tree, t('trips.commentPlaceholder')).props.value).toBe('');
  });

  it('the send button is off for an empty comment', async () => {
    api.listComments.mockResolvedValue(page([]));
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    expect(byLabel(tree, t('trips.commentSend'))[0].props.disabled).toBe(true);
  });

  it('deletes a comment the viewer may delete', async () => {
    api.listComments.mockResolvedValue(page([comment('c1', 'Xóa tôi', true)]));
    api.deleteComment.mockResolvedValue({commentsCount: 0});
    const onCount = jest.fn();
    const tree = renderApp(<CommentSection tripId="p1" onCount={onCount} />);
    await flush();

    press(byLabel(tree, t('trips.commentDelete'))[0]);
    await flush();
    // the writer is asked first
    pressText(tree, t('trips.commentDelete'), 'last');
    await flush();

    expect(api.deleteComment).toHaveBeenCalledWith('p1', 'c1');
    expect(onCount).toHaveBeenCalledWith(0);
  });

  it('a visitor who is not signed in can read but cannot write', async () => {
    api.listComments.mockResolvedValue(page([comment('c1', 'Hay')]));
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />, {auth: makeAuth({user: null})});
    await flush();

    expect(allText(tree)).toContain(t('trips.commentSignIn'));
    expect(field(tree, t('trips.commentPlaceholder'))).toBeUndefined();
  });

  it('loads more comments on request and offers retry when loading fails', async () => {
    api.listComments
      .mockResolvedValueOnce({page: 1, limit: 1, total: 2, items: [comment('c1', 'Một')]})
      .mockResolvedValueOnce({page: 2, limit: 1, total: 2, items: [comment('c2', 'Hai')]});
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();
    press(byLabel(tree, t('trips.commentsMore'))[0]);
    await flush();
    expect(allText(tree)).toContain('Hai');
    expect(api.listComments).toHaveBeenLastCalledWith('p1', 2, 'relevant');

    api.listComments.mockRejectedValueOnce(new Error('offline'));
    const failed = renderApp(<CommentSection tripId="p2" onCount={jest.fn()} />);
    await flush();
    expect(allText(failed)).toContain(t('trips.commentsLoadFailed'));
  });
});

describe('PostCard photos and comments', () => {
  it('shows the photos of the post, each opening it', async () => {
    const tree = renderApp(<PostCard item={post({postImages: ['https://api/files/a', 'https://api/files/b']})} />);
    await flush();

    const photos = tree.root.findAllByType(Image).filter(i => String(i.props.source?.uri).startsWith('https://api/files/'));
    expect(photos).toHaveLength(2);
    press(byLabel(tree, t('trips.postCardPhoto', {n: 1}))[0]);
    expect(nav.navigate).toHaveBeenCalledWith('PublicTripDetail', {id: 'p1'});
  });

  it('opens the comments from the button, and the count follows new comments', async () => {
    api.listComments.mockResolvedValue(page([]));
    api.addComment.mockResolvedValue({item: comment('c1', 'Hay'), commentsCount: 3});
    const tree = renderApp(<PostCard item={post({commentsCount: 2})} />);
    await flush();

    expect(allText(tree)).toContain(t('trips.postCardComments', {count: 2}));
    press(byLabel(tree, t('trips.postCardComment'))[0]);
    await flush();
    await act(async () => field(tree, t('trips.commentPlaceholder')).props.onChangeText('Hay'));
    press(byLabel(tree, t('trips.commentSend'))[0]);
    await flush();

    expect(allText(tree)).toContain(t('trips.postCardComments', {count: 3}));
  });
});

describe('PublicTripDetail author, photos and comments', () => {
  it('shows who posted it, the photos and the comments', async () => {
    api.getPublic.mockResolvedValue({
      ...post(),
      dataTripDays: [],
      postImages: ['https://api/files/a'],
    });
    api.listComments.mockResolvedValue(page([comment('c1', 'Chuyến đi hay quá')]));
    const tree = renderApp(<PublicTripDetail />);
    await flush();

    expect(allText(tree)).toContain('Lan Anh');
    expect(allText(tree)).toContain('Chuyến đi hay quá');
    expect(tree.root.findAllByType(Image).some(i => i.props.source?.uri === 'https://api/files/a')).toBe(true);
    press(byLabel(tree, 'Lan Anh')[0]);
    expect(nav.navigate).toHaveBeenCalledWith('UserProfile', {id: 'u9'});
  });
});

describe('SharePostModal photos', () => {
  const off = {isPosted: false, visibility: 'private', content: '', postedAt: null};

  it('uploads the chosen photos and sends them with the post; a photo can be removed', async () => {
    api.postStatus.mockResolvedValue(off);
    api.sharePost.mockResolvedValue({...off, isPosted: true});
    (launchImageLibrary as jest.Mock).mockResolvedValue({assets: [{uri: 'file:///a.jpg'}, {uri: 'file:///b.jpg'}]});
    (uploadImage as jest.Mock).mockResolvedValueOnce('https://api/files/a1').mockResolvedValueOnce('https://api/files/b2');
    const tree = renderApp(<SharePostModal tripId="t1" visible onClose={jest.fn()} />);
    await flush();

    press(byLabel(tree, t('trips.postAddPhotos'))[0]);
    await flush();
    expect(allText(tree)).toContain(t('trips.postPhotosLabel', {count: 2, max: 5}));
    press(byLabel(tree, t('trips.postRemovePhoto', {n: 1}))[0]);
    await flush();
    press(byLabel(tree, t('trips.postShare'))[0]);
    await flush();

    expect(api.sharePost).toHaveBeenCalledWith('t1', '', ['https://api/files/b2'], 'public');
  });

  it('keeps the photos when the picker is cancelled and says when an upload fails', async () => {
    api.postStatus.mockResolvedValue({...off, isPosted: true, images: ['https://api/files/c3']});
    (launchImageLibrary as jest.Mock).mockResolvedValueOnce({didCancel: true});
    const tree = renderApp(<SharePostModal tripId="t1" visible onClose={jest.fn()} />);
    await flush();

    press(byLabel(tree, t('trips.postAddPhotos'))[0]);
    await flush();
    expect(allText(tree)).toContain(t('trips.postPhotosLabel', {count: 1, max: 5}));

    (launchImageLibrary as jest.Mock).mockResolvedValueOnce({assets: [{uri: 'file:///x.jpg'}]});
    (uploadImage as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    press(byLabel(tree, t('trips.postAddPhotos'))[0]);
    await flush();
    expect(allText(tree)).toContain(t('trips.postPhotosLabel', {count: 1, max: 5}));
  });
});

describe('LikeButton reactions', () => {
  it('a long press opens the seven reactions and the chosen one is sent and shown', async () => {
    api.likePublic.mockResolvedValue({liked: true, likesCount: 1, reaction: 'angry', reactions: {angry: 1}});
    const onChange = jest.fn();
    const tree = renderApp(<LikeButton tripId="p1" liked={false} likesCount={0} onChange={onChange} />);
    await flush();

    await act(async () => byLabel(tree, t('trips.like'))[0].props.onLongPress());
    for (const type of ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry']) {
      expect(byLabel(tree, t(`trips.reactions.${type}`)).length).toBeGreaterThanOrEqual(1);
    }
    press(byLabel(tree, t('trips.reactions.angry'))[0]);
    await flush();

    expect(api.likePublic).toHaveBeenCalledWith('p1', 'angry');
    expect(onChange).toHaveBeenCalledWith({likesCount: 1, reaction: 'angry', reactions: {angry: 1}});
    expect(allText(tree)).toContain('😡');
  });

  it('shows the reaction the viewer made, and a tap takes it back', async () => {
    api.unlikePublic.mockResolvedValue({liked: false, likesCount: 0, reaction: null, reactions: {}});
    const tree = renderApp(<LikeButton tripId="p1" liked likesCount={2} reaction="love" />);
    await flush();

    expect(allText(tree)).toContain('❤️');
    press(byLabel(tree, t('trips.unlike'))[0]);
    await flush();

    expect(api.unlikePublic).toHaveBeenCalledWith('p1');
    expect(allText(tree)).not.toContain('❤️');
  });

  it('a post card shows the faces of its reactions', async () => {
    const tree = renderApp(<PostCard item={post({likesCount: 3, reactions: {haha: 2, wow: 1}})} />);
    await flush();

    expect(allText(tree)).toContain('😆');
    expect(allText(tree)).toContain('😮');
  });

  describe('who reacted', () => {
    const person = (type: string, name: string | null) => ({
      type,
      author: name ? {id: 'u-' + name, fullname: name, image: ''} : null,
    });
    const reactions = (items: object[], total = items.length, extra = {}) => ({
      type: null,
      page: 1,
      limit: 20,
      total,
      reactions: {},
      items,
      ...extra,
    });
    const open = async () => {
      const tree = renderApp(<PostCard item={post({likesCount: 2, reactions: {love: 1, haha: 1}})} />);
      await flush();
      press(byLabel(tree, t('trips.postCardReactions', {count: 2}))[0]);
      await flush();
      return tree;
    };

    it('tapping the faces lists the people with what they reacted with', async () => {
      api.listReactions.mockResolvedValue(reactions([person('love', 'Lan Anh'), person('haha', null)]));
      const tree = await open();

      expect(allText(tree)).toContain(t('trips.reactions.listTitle'));
      expect(allText(tree)).toContain('Lan Anh');
      expect(allText(tree)).toContain(t('trips.postCardAnonymous'));
      expect(api.listReactions).toHaveBeenCalledWith('p1', {type: undefined, page: 1});
    });

    it('tapping one face opens the list on that reaction only', async () => {
      api.listReactions.mockResolvedValue(reactions([person('haha', 'Minh')], 1));
      const tree = renderApp(<PostCard item={post({likesCount: 2, reactions: {love: 1, haha: 1}})} />);
      await flush();

      press(byLabel(tree, `${t('trips.reactions.listTitle')}: ${t('trips.reactions.haha')}`)[0]);
      await flush();

      expect(api.listReactions).toHaveBeenCalledWith('p1', {type: 'haha', page: 1});
      expect(allText(tree)).toContain('Minh');
    });

    it('a tab shows only one reaction, and the cross closes the list', async () => {
      api.listReactions
        .mockResolvedValueOnce(reactions([person('love', 'Bảo'), person('haha', 'Minh')]))
        .mockResolvedValueOnce(reactions([person('haha', 'Minh')], 1));
      const tree = await open();

      press(tree.root.findAll(n => n.props.accessibilityLabel === t('trips.reactions.haha') && n.props.onPress)[0]);
      await flush();
      expect(api.listReactions).toHaveBeenLastCalledWith('p1', {type: 'haha', page: 1});
      expect(allText(tree)).not.toContain('Bảo');

      press(byLabel(tree, t('common.close'))[0]);
      await flush();
      expect(allText(tree)).not.toContain(t('trips.reactions.listTitle'));
    });

    it('offers a retry when it fails and loads more people', async () => {
      api.listReactions
        .mockRejectedValueOnce(new Error('x'))
        .mockResolvedValueOnce({...reactions([person('like', 'Một')], 2), limit: 1})
        .mockResolvedValueOnce({...reactions([person('like', 'Hai')], 2), page: 2, limit: 1});
      const tree = await open();
      expect(allText(tree)).toContain(t('trips.reactions.listFailed'));

      press(byLabel(tree, t('common.retry'))[0]);
      await flush();
      expect(allText(tree)).toContain('Một');

      press(byLabel(tree, t('trips.reactions.more'))[0]);
      await flush();
      expect(api.listReactions).toHaveBeenLastCalledWith('p1', {type: undefined, page: 2});
    });
  });
});
