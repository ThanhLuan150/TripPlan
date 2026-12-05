import {useTranslation} from 'react-i18next';
import {PEOPLE_PAGE_SIZE} from '../api/communityApi';

// Previous / next buttons under a page of people (nothing when there is a single page)
export default function Pager({result, onPage}: {result: {page: number; limit: number; total: number}; onPage: (page: number) => void}) {
  const {t} = useTranslation();
  const pages = Math.max(1, Math.ceil(result.total / (result.limit || PEOPLE_PAGE_SIZE)));
  const page = result.page;
  if (pages <= 1) return null;
  return (
    <nav className="flex items-center justify-between gap-2" aria-label={t('community.people.page', {page, pages})}>
      <button type="button" className="btn btn-outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {t('community.people.prev')}
      </button>
      <span className="text-sm text-slate-500">{t('community.people.page', {page, pages})}</span>
      <button type="button" className="btn btn-outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {t('community.people.next')}
      </button>
    </nav>
  );
}
