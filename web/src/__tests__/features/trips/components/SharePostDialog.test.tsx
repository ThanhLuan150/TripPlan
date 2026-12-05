import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {uploadImage} from '@/lib/upload';
import {tripsApi} from '@/features/trips/api/tripsApi';
import SharePostDialog from '@/features/trips/components/SharePostDialog';
import {httpError, networkError, renderWithProviders, t} from '../../../utils/render';

vi.mock('@/features/trips/api/tripsApi');
vi.mock('@/lib/upload', async importOriginal => ({...(await importOriginal<typeof import('@/lib/upload')>()), uploadImage: vi.fn()}));

const off = {isPosted: false, visibility: 'private' as const, content: '', postedAt: null};
const on = {isPosted: true, visibility: 'public' as const, content: 'Old intro', postedAt: '2026-01-01'};

const renderDialog = (onClose = vi.fn()) => {
  renderWithProviders(<SharePostDialog tripId="t1" onClose={onClose} />);
  return onClose;
};
const box = () => screen.getByLabelText(t('trips.post.contentLabel'));

beforeEach(() => vi.resetAllMocks());

describe('SharePostDialog', () => {
  it('explains that posting makes the plan public and shows it is not a post yet', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(off);
    renderDialog();

    expect(await screen.findByText(t('trips.post.notPosted'))).toBeInTheDocument();
    expect(screen.getByText(t('trips.post.notice'))).toBeInTheDocument();
    expect(screen.getByRole('button', {name: t('trips.post.share')})).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: t('trips.post.remove')})).not.toBeInTheDocument();
    expect(tripsApi.postStatus).toHaveBeenCalledWith('t1');
  });

  it('shares the plan with the introduction that was typed (trimmed) and shows the post status', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(off);
    vi.mocked(tripsApi.sharePost).mockResolvedValue({...on, content: 'Hello'});
    renderDialog();

    await userEvent.type(await screen.findByLabelText(t('trips.post.contentLabel')), '  Hello  ');
    await userEvent.click(screen.getByRole('button', {name: t('trips.post.share')}));

    await waitFor(() => expect(tripsApi.sharePost).toHaveBeenCalledWith('t1', 'Hello', [], 'public'));
    expect(await screen.findByText(t('trips.post.posted'))).toBeInTheDocument();
    expect(screen.getByText(t('trips.post.shared'))).toBeInTheDocument();
    expect(screen.getByRole('link', {name: t('trips.post.viewPost')})).toHaveAttribute('href', '/trip/t1');
  });

  it('the introduction is optional', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(off);
    vi.mocked(tripsApi.sharePost).mockResolvedValue(on);
    renderDialog();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.post.share')}));

    await waitFor(() => expect(tripsApi.sharePost).toHaveBeenCalledWith('t1', '', [], 'public'));
  });

  it('a plan that is already a post shows its introduction and updates it', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(on);
    vi.mocked(tripsApi.sharePost).mockResolvedValue({...on, content: 'New intro'});
    renderDialog();

    const input = await screen.findByLabelText(t('trips.post.contentLabel'));
    expect(input).toHaveValue('Old intro');
    expect(screen.getByText(t('trips.post.posted'))).toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, 'New intro');
    await userEvent.click(screen.getByRole('button', {name: t('trips.post.update')}));

    await waitFor(() => expect(tripsApi.sharePost).toHaveBeenCalledWith('t1', 'New intro', [], 'public'));
    expect(await screen.findByText(t('trips.post.updated'))).toBeInTheDocument();
  });

  it('counts the characters and refuses an introduction that is too long, without calling the API', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(off);
    renderDialog();
    await screen.findByLabelText(t('trips.post.contentLabel'));

    await userEvent.click(box());
    await userEvent.paste('a'.repeat(1001));

    expect(screen.getByText(t('trips.post.counter', {count: 1001, max: 1000}))).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(t('trips.post.tooLong', {max: 1000}));
    expect(screen.getByRole('button', {name: t('trips.post.share')})).toBeDisabled();
    expect(tripsApi.sharePost).not.toHaveBeenCalled();
  });

  it('says the plan needs a day when the server refuses an empty plan', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(off);
    vi.mocked(tripsApi.sharePost).mockRejectedValue(httpError(400, {message: 'Add at least one day to the trip before sharing it'}));
    renderDialog();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.post.share')}));

    expect(await screen.findByText(t('trips.post.noDays'))).toBeInTheDocument();
    expect(screen.getByText(t('trips.post.notPosted'))).toBeInTheDocument();
  });

  it('shows a generic error, and the network error when the server cannot be reached', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(off);
    vi.mocked(tripsApi.sharePost).mockRejectedValueOnce(httpError(500)).mockRejectedValueOnce(networkError());
    renderDialog();
    const share = await screen.findByRole('button', {name: t('trips.post.share')});

    await userEvent.click(share);
    expect(await screen.findByText(t('trips.post.failed'))).toBeInTheDocument();
    await userEvent.click(share);
    expect(await screen.findByText(t('common.networkError'))).toBeInTheDocument();
  });

  it('removing the post asks first, then makes the plan private again', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(on);
    vi.mocked(tripsApi.removePost).mockResolvedValue({...off});
    renderDialog();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.post.remove')}));
    expect(tripsApi.removePost).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', {name: t('trips.post.removeAction')}));

    await waitFor(() => expect(tripsApi.removePost).toHaveBeenCalledWith('t1'));
    expect(await screen.findByText(t('trips.post.notPosted'))).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: t('trips.post.remove')})).not.toBeInTheDocument();
  });

  it('cancelling the removal keeps the post', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(on);
    renderDialog();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.post.remove')}));
    await userEvent.click(screen.getByRole('button', {name: t('common.cancel')}));

    expect(tripsApi.removePost).not.toHaveBeenCalled();
    expect(screen.getByText(t('trips.post.posted'))).toBeInTheDocument();
  });

  it('shows an error when the post cannot be removed', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(on);
    vi.mocked(tripsApi.removePost).mockRejectedValue(httpError(500));
    renderDialog();

    await userEvent.click(await screen.findByRole('button', {name: t('trips.post.remove')}));
    await userEvent.click(screen.getByRole('button', {name: t('trips.post.removeAction')}));

    expect(await screen.findByText(t('trips.post.removeFailed'))).toBeInTheDocument();
    expect(screen.getByText(t('trips.post.posted'))).toBeInTheDocument();
  });

  it('offers a retry when the status cannot be loaded', async () => {
    vi.mocked(tripsApi.postStatus).mockRejectedValueOnce(httpError(500)).mockResolvedValue(off);
    renderDialog();

    await userEvent.click(await screen.findByRole('button', {name: t('common.retry')}));

    expect(await screen.findByText(t('trips.post.notPosted'))).toBeInTheDocument();
  });

  it('closes with the button and with Escape', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(off);
    const onClose = renderDialog();
    await screen.findByText(t('trips.post.notPosted'));

    await userEvent.click(screen.getByRole('button', {name: t('common.close')}));
    await userEvent.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('SharePostDialog photos', () => {
  it('uploads the chosen photos, shows them and sends them with the post; a photo can be removed', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(off);
    vi.mocked(tripsApi.sharePost).mockResolvedValue({...on, content: ''});
    vi.mocked(uploadImage).mockResolvedValueOnce('https://api/files/a1').mockResolvedValueOnce('https://api/files/b2');
    renderDialog();

    await screen.findByText(t('trips.post.notPosted'));
    await userEvent.upload(screen.getByTestId('post-photos'), [new File(['x'], 'a.png', {type: 'image/png'}), new File(['y'], 'b.png', {type: 'image/png'})]);

    expect(await screen.findByText(t('trips.post.photosLabel', {count: 2, max: 5}))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: t('trips.post.removePhoto', {n: 1})}));
    await userEvent.click(screen.getByRole('button', {name: t('trips.post.share')}));

    await waitFor(() => expect(tripsApi.sharePost).toHaveBeenCalledWith('t1', '', ['https://api/files/b2'], 'public'));
  });

  it('shows the photos of an existing post and says when a photo could not be uploaded', async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue({...on, images: ['https://api/files/c3']});
    vi.mocked(uploadImage).mockRejectedValue(networkError());
    const {container} = renderWithProviders(<SharePostDialog tripId="t1" onClose={vi.fn()} />);

    await screen.findByText(t('trips.post.posted'));
    expect(container.ownerDocument.querySelector('img[src="https://api/files/c3"]')).toBeInTheDocument();
    await userEvent.upload(screen.getByTestId('post-photos'), new File(['x'], 'a.png', {type: 'image/png'}));

    await waitFor(() => expect(uploadImage).toHaveBeenCalled());
    expect(screen.getByText(t('trips.post.photosLabel', {count: 1, max: 5}))).toBeInTheDocument();
  });

  it("says the photo is not usable when it is a plain failure, and a 400 without message is a generic error", async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue(off);
    vi.mocked(uploadImage).mockRejectedValue(new Error("bad"));
    vi.mocked(tripsApi.sharePost).mockRejectedValue(httpError(400, {}));
    renderDialog();
    await screen.findByLabelText(t("trips.post.contentLabel"));

    await userEvent.upload(screen.getByTestId("post-photos"), new File(["x"], "a.png", {type: "image/png"}));
    await waitFor(() => expect(uploadImage).toHaveBeenCalled());
    expect(await screen.findByText(t("trips.post.imageFailed"))).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", {name: t("trips.post.share")}));
    expect(await screen.findByText(t("trips.post.failed"))).toBeInTheDocument();
  });

  it("shares with the audience that was chosen and shows the one the post has", async () => {
    vi.mocked(tripsApi.postStatus).mockResolvedValue({...on, audience: "followers"});
    vi.mocked(tripsApi.sharePost).mockResolvedValue({...on, audience: "only_me"});
    renderDialog();

    const group = await screen.findByRole("radiogroup", {name: t("trips.audience.label")});
    expect(within(group).getByRole("radio", {name: new RegExp(t("trips.audience.followers"))})).toHaveAttribute("aria-checked", "true");
    await userEvent.click(within(group).getByRole("radio", {name: new RegExp(t("trips.audience.only_me"))}));
    await userEvent.click(screen.getByRole("button", {name: t("trips.post.update")}));

    await waitFor(() => expect(tripsApi.sharePost).toHaveBeenCalledWith("t1", "Old intro", [], "only_me"));
  });
});
