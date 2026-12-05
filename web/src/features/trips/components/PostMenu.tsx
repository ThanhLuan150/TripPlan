import {useEffect, useState} from 'react';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {useTranslation} from 'react-i18next';
import {
  IoBookmarkOutline,
  IoBookmark,
  IoCreateOutline,
  IoEllipsisHorizontal,
  IoFlagOutline,
  IoLinkOutline,
  IoPeopleOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {routes} from '@/app/routes';
import ConfirmModal from '@/components/ui/ConfirmModal';
import Toast from '@/components/ui/Toast';
import {getUser} from '@/features/auth/store/session';
import {useClickOutside} from '@/hooks/useClickOutside';
import {connectionErrorKey} from '@/lib/apiClient';
import {tripsApi} from '../api/tripsApi';
import type {PostAudience, PublicTripCard} from '../types';
import AudienceDialog from './AudiencePicker';
import {ReportPostDialog} from './ReportPostButton';
import SharePostDialog from './SharePostDialog';

// The "..." of a post, like Facebook. The owner edits the post (text and photos), changes who sees it or
// deletes it; anybody else saves it, copies its link or reports it. onRemoved: the post was deleted.
export default function PostMenu({
  item,
  audience,
  onAudience,
  onRemoved,
}: {
  item: PublicTripCard;
  audience: PostAudience;
  onAudience: (audience: PostAudience) => void;
  onRemoved: () => void;
}) {
  const {t} = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<'edit' | 'audience' | 'remove' | 'report' | null>(null);
  const [saved, setSaved] = useState(Boolean(item.saved));
  const ref = useClickOutside(() => setOpen(false));
  useEffect(() => setSaved(Boolean(item.saved)), [item.saved]);

  const me = getUser();
  const isOwner = Boolean(item.mine);
  const row = 'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold hover:bg-slate-100';

  const failed = (error: unknown, fallback: string) =>
    Toast.show({type: 'error', text1: t('common.failed'), text2: t(connectionErrorKey(error) ?? fallback)});

  const toggleSave = useMutation({
    mutationFn: () => (saved ? tripsApi.unsavePost(item._id) : tripsApi.savePost(item._id)),
    onSuccess: result => {
      setSaved(result.saved);
      queryClient.invalidateQueries({queryKey: ['savedPosts']});
    },
    onError: error => failed(error, 'trips.savePost.failed'),
  });

  const remove = useMutation({
    mutationFn: () => tripsApi.removePost(item._id),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: ['publicTrips']});
      queryClient.invalidateQueries({queryKey: ['userPosts']});
      Toast.show({type: 'success', text1: t('trips.post.removed')});
      onRemoved();
    },
    onError: error => failed(error, 'trips.post.removeFailed'),
  });

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${routes.PublicTrip(item._id)}`);
      Toast.show({type: 'success', text1: t('trips.postCard.linkCopied')});
    } catch {
      Toast.show({type: 'error', text1: t('common.failed'), text2: t('trips.postCard.copyFailed')});
    }
  };

  const choose = (next: typeof dialog) => {
    setOpen(false);
    setDialog(next);
  };

  return (
    <div ref={ref} className="relative ml-auto self-start">
      <button
        type="button"
        aria-label={t('trips.postMenu.open')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100">
        <IoEllipsisHorizontal size={20} />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1 w-64 rounded-xl bg-white p-1.5 shadow-xl ring-1 ring-slate-100">
          {isOwner ? (
            <>
              <button type="button" role="menuitem" className={`${row} text-slate-800`} onClick={() => choose('edit')}>
                <IoCreateOutline size={20} />
                {t('trips.postMenu.edit')}
              </button>
              <button type="button" role="menuitem" className={`${row} text-slate-800`} onClick={() => choose('audience')}>
                <IoPeopleOutline size={20} />
                {t('trips.postMenu.audience')}
              </button>
              <button type="button" role="menuitem" className={`${row} text-rose-600`} onClick={() => choose('remove')}>
                <IoTrashOutline size={20} />
                {t('trips.postMenu.delete')}
              </button>
            </>
          ) : (
            <>
              {me && (
                <button
                  type="button"
                  role="menuitem"
                  className={`${row} text-slate-800`}
                  disabled={toggleSave.isPending}
                  onClick={() => {
                    setOpen(false);
                    toggleSave.mutate();
                  }}>
                  {saved ? <IoBookmark size={20} /> : <IoBookmarkOutline size={20} />}
                  {t(saved ? 'trips.postMenu.unsave' : 'trips.postMenu.save')}
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                className={`${row} text-slate-800`}
                onClick={() => {
                  setOpen(false);
                  copyLink();
                }}>
                <IoLinkOutline size={20} />
                {t('trips.postMenu.copyLink')}
              </button>
              {me && (
                <button type="button" role="menuitem" className={`${row} text-slate-800`} onClick={() => choose('report')}>
                  <IoFlagOutline size={20} />
                  {t('trips.postMenu.report')}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {dialog === 'edit' && <SharePostDialog tripId={item._id} onClose={() => setDialog(null)} />}
      {dialog === 'audience' && (
        <AudienceDialog tripId={item._id} current={audience} onClose={() => setDialog(null)} onChanged={onAudience} />
      )}
      {dialog === 'report' && <ReportPostDialog tripId={item._id} onClose={() => setDialog(null)} />}
      <ConfirmModal
        visible={dialog === 'remove'}
        danger
        title={t('trips.post.removeTitle')}
        confirmText={t('trips.post.removeAction')}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null);
          remove.mutate();
        }}>
        <p className="text-center text-sm text-slate-600">{t('trips.post.removeText')}</p>
      </ConfirmModal>
    </div>
  );
}
