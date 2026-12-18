import {Text, TextInput, TouchableOpacity} from 'react-native';
import i18n from '../src/i18n';
import {tripsApi} from '../src/api';
import CommentSection from '../src/components/CommentSection';
import ReportPostModal from '../src/components/ReportPostModal';
import {mentionTokenAt, splitMentions} from '../src/lib/mentions';
import {nav, resetNav} from './helpers/nav';
import {act, allText, flush, press, renderApp} from './helpers/render';

jest.mock('@react-navigation/native', () => require('./helpers/nav').navModule);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  tripsApi: {
    listComments: jest.fn(),
    listReplies: jest.fn(),
    addComment: jest.fn(),
    mentionSuggestions: jest.fn(),
    reportComment: jest.fn(),
    editComment: jest.fn(),
    reportPost: jest.fn(),
  },
}));

// COMMUNITY-009: replies, @mention autocomplete, hidden comments and reporting a comment.
const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
const api = tripsApi as unknown as Record<string, jest.Mock>;
type Tree = ReturnType<typeof renderApp>;

const byLabel = (tree: Tree, label: string) =>
  tree.root.findAllByType(TouchableOpacity).filter(n => n.props.accessibilityLabel === label);
const field = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.props.accessibilityLabel === label && n.type === TextInput)[0];
const comment = (id: string, content: string, extra: object = {}) => ({
  _id: id,
  content,
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  author: {id: 'u2', fullname: 'Minh Tuấn', image: ''},
  canDelete: false,
  ...extra,
});
const page = (items: object[]) => ({page: 1, limit: 20, total: items.length, items});
const people = [
  {id: 'u3', username: 'lan_anh', fullname: 'Lan Anh', image: ''},
  {id: 'u4', username: 'lan_huong', fullname: 'Lan Hương', image: ''},
];
const box = t('trips.commentPlaceholder');
const write = async (tree: Tree, label: string, value: string) =>
  act(async () => field(tree, label).props.onChangeText(value));

beforeEach(() => {
  jest.clearAllMocks();
  resetNav();
  api.listComments.mockResolvedValue(page([]));
  api.listReplies.mockResolvedValue(page([]));
  api.mentionSuggestions.mockResolvedValue(people);
});

describe('mention helpers', () => {
  it('finds the name being typed after an @ at the start or after a space', () => {
    expect(mentionTokenAt('@lan', 4)).toEqual({query: 'lan', start: 0});
    expect(mentionTokenAt('hi @la', 6)).toEqual({query: 'la', start: 3});
    expect(mentionTokenAt('hi @', 4)).toEqual({query: '', start: 3});
    expect(mentionTokenAt('a@b.com', 7)).toBeNull();
    expect(mentionTokenAt('hi @lan more', 12)).toBeNull();
  });

  it('splits a text into plain parts and the mentions the server confirmed', () => {
    const mentions = [{id: 'u3', username: 'lan_anh'}];

    expect(splitMentions('no mention')).toEqual([{text: 'no mention'}]);
    expect(splitMentions('hi @lan_anh. and @ghost_user', mentions)).toEqual([
      {text: 'hi '},
      {text: '@lan_anh', mention: mentions[0]},
      {text: '.'},
      {text: ' and '},
      {text: '@ghost_user'},
    ]);
  });
});

describe('mention autocomplete', () => {
  it('suggests accounts after "@", and choosing one inserts it before sending', async () => {
    api.addComment.mockResolvedValue({item: comment('n1', 'x'), commentsCount: 1});
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    await write(tree, box, 'hi @lan');
    await flush();
    expect(api.mentionSuggestions).toHaveBeenCalledWith('p1', 'lan');
    expect(allText(tree)).toContain('@lan_anh');

    press(byLabel(tree, '@lan_huong')[0]);
    await flush();
    expect(field(tree, box).props.value).toBe('hi @lan_huong ');
    expect(byLabel(tree, '@lan_huong')).toHaveLength(0);

    press(byLabel(tree, t('trips.commentSend'))[0]);
    await flush();
    expect(api.addComment).toHaveBeenCalledWith('p1', 'hi @lan_huong', undefined);
  });

  it('asks for nothing while the text has no mention being typed', async () => {
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    await write(tree, box, 'mail me a@b.com');
    await flush();

    expect(api.mentionSuggestions).not.toHaveBeenCalled();
  });
});

describe('mentions, hidden comments and replies', () => {
  it('shows a confirmed mention as a link to the profile and leaves other @words as text', async () => {
    api.listComments.mockResolvedValue(
      page([comment('c1', 'cc @lan_anh and @ghost_user', {mentions: [{id: 'u3', username: 'lan_anh'}]})]),
    );
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    const links = tree.root.findAllByType(Text).filter(n => n.props.accessibilityRole === 'link');
    expect(links).toHaveLength(1);
    press(links[0]);
    expect(nav.navigate).toHaveBeenCalledWith('UserProfile', {id: 'u3'});
    expect(allText(tree)).toContain('@ghost_user');
  });

  it('a hidden comment shows a placeholder, with no Reply for a normal reader', async () => {
    api.listComments.mockResolvedValue(page([comment('c1', '', {hidden: true})]));
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    expect(allText(tree)).toContain(t('trips.comments.hiddenByModerator'));
    expect(byLabel(tree, t('trips.comments.reply'))).toHaveLength(0);
  });

  it('shows the number of replies, opens and collapses them', async () => {
    api.listComments.mockResolvedValue(page([comment('c1', 'Top', {repliesCount: 2})]));
    api.listReplies.mockResolvedValue(page([comment('r1', 'First reply'), comment('r2', 'Second reply')]));
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    press(byLabel(tree, t('trips.comments.viewReplies', {count: 2}))[0]);
    await flush();
    expect(allText(tree)).toContain('First reply');
    expect(api.listReplies).toHaveBeenCalledWith('p1', 'c1', 1);

    press(byLabel(tree, t('trips.comments.hideReplies', {count: 2}))[0]);
    await flush();
    expect(allText(tree)).not.toContain('First reply');
  });
});

describe('reporting a comment', () => {
  it('only a comment the viewer can report has the Report action', async () => {
    api.listComments.mockResolvedValue(page([comment('c1', 'Mine', {canReport: false}), comment('c2', 'Theirs', {canReport: true})]));
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    expect(byLabel(tree, t('trips.comments.report'))).toHaveLength(1);
  });

  it('opens the report of that comment and sends it', async () => {
    api.listComments.mockResolvedValue(page([comment('c2', 'Theirs', {canReport: true})]));
    api.reportComment.mockResolvedValue({message: 'ok'});
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    press(byLabel(tree, t('trips.comments.report'))[0]);
    await flush();
    expect(allText(tree)).toContain(t('trips.reportCommentTitle'));
    press(byLabel(tree, t('trips.reportReasons.inappropriate'))[0]);
    press(byLabel(tree, t('trips.reportSubmit'))[0]);
    await flush();

    expect(api.reportComment).toHaveBeenCalledWith('p1', 'c2', 'inappropriate', undefined);
    expect(api.reportPost).not.toHaveBeenCalled();
    expect(allText(tree)).toContain(t('trips.reportCommentSentText'));
  });

  it('says so when the comment was already reported, and when it is the own comment', async () => {
    const tree = renderApp(<ReportPostModal tripId="p1" commentId="c2" visible onClose={jest.fn()} />);
    api.reportComment.mockRejectedValueOnce({isAxiosError: true, response: {status: 409, data: {message: 'x'}}});
    press(byLabel(tree, t('trips.reportSubmit'))[0]);
    await flush();
    expect(allText(tree)).toContain(t('trips.reportCommentDuplicate'));

    api.reportComment.mockRejectedValueOnce({isAxiosError: true, response: {status: 400, data: {message: 'You cannot report your own comment'}}});
    press(byLabel(tree, t('trips.reportSubmit'))[0]);
    await flush();
    expect(allText(tree)).toContain(t('trips.reportCommentOwn'));
  });
});

describe('mention autocomplete when editing a comment', () => {
  it('suggests accounts in the edit box and inserts the chosen one before saving', async () => {
    api.listComments.mockResolvedValue(page([comment('c1', 'Hay', {canEdit: true})]));
    api.editComment.mockResolvedValue({item: comment('c1', 'Hay @lan_huong ')});
    const tree = renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    press(byLabel(tree, t('trips.comments.edit'))[0]);
    await flush();
    const editLabel = t('trips.comments.editPlaceholder');
    await write(tree, editLabel, 'Hay @lan');
    await flush();
    expect(api.mentionSuggestions).toHaveBeenCalledWith('p1', 'lan');

    press(byLabel(tree, '@lan_huong')[0]);
    await flush();
    expect(field(tree, editLabel).props.value).toBe('Hay @lan_huong ');

    press(byLabel(tree, t('trips.comments.save'))[0]);
    await flush();
    expect(api.editComment).toHaveBeenCalledWith('p1', 'c1', 'Hay @lan_huong');
  });

  it('asks for nothing while the comment is not being edited', async () => {
    api.listComments.mockResolvedValue(page([comment('c1', 'Hay @lan', {canEdit: true})]));
    renderApp(<CommentSection tripId="p1" onCount={jest.fn()} />);
    await flush();

    expect(api.mentionSuggestions).not.toHaveBeenCalled();
  });
});
