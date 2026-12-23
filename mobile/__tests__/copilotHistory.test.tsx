import {TextInput, TouchableOpacity} from 'react-native';
import {travelAssistantApi} from '../src/api';
import CopilotHistory from '../src/components/CopilotHistory';
import i18n from '../src/i18n';
import {subscribeAlert} from '../src/lib/alert';
import {formatDate} from '../src/lib/date';
import {conversation, httpError} from './helpers/copilot';
import {act, allText, flush, press, pressText, renderApp} from './helpers/render';

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  travelAssistantApi: {list: jest.fn(), rename: jest.fn(), remove: jest.fn()},
}));

const api = travelAssistantApi as jest.Mocked<typeof travelAssistantApi>;
const t = (key: string, opts?: object) => (i18n.t as any)(key, opts) as string;
type Tree = ReturnType<typeof renderApp>;

const second = conversation({id: 'c2', title: 'Ngày thác', messageCount: 1, updatedAt: '2026-12-21T08:00:00.000Z'});
const handlers = () => ({
  onClose: jest.fn(),
  onSelect: jest.fn(),
  onNew: jest.fn(),
  onRenamed: jest.fn(),
  onDeleted: jest.fn(),
});
const mount = async (over: Partial<{open: boolean; currentId: string | null}> = {}) => {
  const h = handlers();
  const tree = renderApp(<CopilotHistory tripId="t1" open currentId="c1" {...h} {...over} />);
  await flush();
  return {h, tree};
};
const byLabel = (tree: Tree, label: string) =>
  tree.root.findAll(n => n.type === TouchableOpacity && n.props.accessibilityLabel === label)[0];
const field = (tree: Tree) => tree.root.findAllByType(TextInput).find(n => n.props.accessibilityLabel === t('copilot.rename.field'))!;

let alerts: any[] = [];
let off: () => void;
beforeEach(() => {
  jest.clearAllMocks();
  alerts = [];
  off = subscribeAlert(a => alerts.push(a));
  api.list.mockResolvedValue([conversation(), second]);
});
afterEach(() => off());

describe('CopilotHistory', () => {
  it('lists the conversations of the trip with their size and day', async () => {
    const {tree} = await mount();

    expect(api.list).toHaveBeenCalledWith('t1');
    const text = allText(tree);
    expect(text).toContain(t('copilot.history'));
    expect(text).toContain('Tối nay làm gì?');
    expect(text).toContain('Ngày thác');
    expect(text).toContain(`${t('copilot.messageCount', {count: 2})} · ${formatDate('2026-12-20T10:05:00.000Z', i18n.language)}`);
    expect(text).toContain(t('copilot.messageCount', {count: 1}));
  });

  it('is not loaded while it is closed', async () => {
    await mount({open: false});

    expect(api.list).not.toHaveBeenCalled();
  });

  it('opens a conversation, starts a new one, and closes', async () => {
    const {h, tree} = await mount();

    pressText(tree, 'Ngày thác');
    expect(h.onSelect).toHaveBeenCalledWith('c2');
    pressText(tree, t('copilot.newConversation'));
    expect(h.onNew).toHaveBeenCalledTimes(1);
    press(byLabel(tree, t('common.close')));
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it('says so when there is nothing yet, and when the list cannot be loaded (with a retry)', async () => {
    api.list.mockResolvedValueOnce([]);
    const empty = await mount();
    expect(allText(empty.tree)).toContain(t('copilot.noHistory'));

    api.list.mockRejectedValueOnce(httpError(500)).mockResolvedValueOnce([second]);
    const failed = await mount();
    expect(allText(failed.tree)).toContain(t('copilot.historyFailed'));
    pressText(failed.tree, t('copilot.retry'));
    await flush();
    expect(allText(failed.tree)).toContain('Ngày thác');
  });

  it('a conversation with no title is shown as untitled', async () => {
    api.list.mockResolvedValue([conversation({title: ''})]);
    const {tree} = await mount();

    expect(allText(tree)).toContain(t('copilot.untitled'));
  });

  describe('rename', () => {
    const openRename = async (tree: Tree, name = 'Ngày thác') => {
      press(byLabel(tree, t('copilot.rename.open', {name})));
      await flush();
    };
    const confirm = async (tree: Tree) => {
      pressText(tree, t('copilot.rename.save'));
      await flush();
    };

    it('renames a conversation and tells the screen (when it is the open one, it changes the title)', async () => {
      api.rename.mockResolvedValue({...second, title: 'Thác Datanla'});
      const {h, tree} = await mount();
      await openRename(tree);

      expect(field(tree).props.value).toBe('Ngày thác');
      act(() => field(tree).props.onChangeText('  Thác Datanla  '));
      await confirm(tree);

      expect(api.rename).toHaveBeenCalledWith('c2', 'Thác Datanla');
      expect(h.onRenamed).toHaveBeenCalledWith('c2', 'Thác Datanla');
      expect(api.list).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['   ', 'copilot.rename.empty', {}],
      ['x'.repeat(121), 'copilot.rename.tooLong', {max: 120}],
    ])('refuses a name that is not valid, without calling the server', async (name, key, params) => {
      const {tree} = await mount();
      await openRename(tree);

      act(() => field(tree).props.onChangeText(name));
      await confirm(tree);

      expect(allText(tree)).toContain(t(key, params));
      expect(api.rename).not.toHaveBeenCalled();
    });

    it('says why when the server refuses, and keeps what was typed', async () => {
      api.rename.mockRejectedValue(httpError(500));
      const {h, tree} = await mount();
      await openRename(tree);
      act(() => field(tree).props.onChangeText('Mới'));

      await confirm(tree);

      expect(allText(tree)).toContain(t('copilot.rename.failed'));
      expect(field(tree).props.value).toBe('Mới');
      expect(h.onRenamed).not.toHaveBeenCalled();
    });

    it('can be cancelled', async () => {
      const {tree} = await mount();
      await openRename(tree);

      pressText(tree, t('common.cancel'));

      expect(api.rename).not.toHaveBeenCalled();
    });
  });

  describe('delete (asked first, in the app\'s own dialog)', () => {
    const askDelete = (tree: Tree, name = 'Ngày thác') => {
      press(byLabel(tree, t('copilot.delete.open', {name})));
      return alerts[alerts.length - 1];
    };

    it('asks before deleting and deletes only on confirm', async () => {
      api.remove.mockResolvedValue({});
      const {h, tree} = await mount();

      const dialog = askDelete(tree);
      expect(dialog).toMatchObject({
        type: 'confirm',
        title: t('copilot.delete.title'),
        message: t('copilot.delete.text', {title: 'Ngày thác'}),
        destructive: true,
      });
      expect(api.remove).not.toHaveBeenCalled();

      await act(async () => dialog.onConfirm());
      await flush();

      expect(api.remove).toHaveBeenCalledWith('c2');
      expect(h.onDeleted).toHaveBeenCalledWith('c2');
      expect(alerts.some(a => a.type === 'success' && a.message === t('copilot.delete.done'))).toBe(true);
      expect(api.list).toHaveBeenCalledTimes(2);
    });

    it('names an untitled conversation in the question', async () => {
      api.list.mockResolvedValue([conversation({title: ''})]);
      const {tree} = await mount();

      expect(askDelete(tree, t('copilot.untitled')).message).toBe(t('copilot.delete.text', {title: t('copilot.untitled')}));
    });

    it('says so when it could not be deleted, and tells the screen nothing', async () => {
      api.remove.mockRejectedValue(httpError(500));
      const {h, tree} = await mount();

      await act(async () => askDelete(tree).onConfirm());
      await flush();

      expect(alerts.some(a => a.type === 'error' && a.message === t('copilot.delete.failed'))).toBe(true);
      expect(h.onDeleted).not.toHaveBeenCalled();
    });
  });
});
