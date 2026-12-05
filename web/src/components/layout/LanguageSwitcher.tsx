import {useSyncExternalStore} from 'react';
import {useTranslation} from 'react-i18next';
import Flag from '@/components/ui/Flag';
import DropdownSelect from '@/components/ui/DropdownSelect';
import {aiLanguageStatus, allLanguages, retryAiLanguage, subscribeAiStatus} from '@/lib/i18n';

// Language dropdown (every language in its own name, with the flag of its country). `tone="dark"` for use on
// top of photos. Languages the app does not ship are translated by the AI the first time they are chosen:
// English shows until the texts arrive.
export default function LanguageSwitcher({
  tone = 'light',
  className = '',
}: {
  tone?: 'light' | 'dark';
  className?: string;
}) {
  const {t, i18n} = useTranslation();
  // resolvedLanguage is the fallback (English) while the AI has not translated the chosen language yet
  const current = allLanguages.some(l => l.code === i18n.language) ? i18n.language : (i18n.resolvedLanguage ?? 'vi');
  const status = useSyncExternalStore(subscribeAiStatus, () => aiLanguageStatus(current));

  return (
    <div data-tone={tone} className={`${/(^|\s)(absolute|fixed)(\s|$)/.test(className) ? '' : 'relative'} w-[5.5rem] shrink-0 text-sm ${tone === 'dark' ? 'drop-shadow' : ''} ${className}`}>
      <DropdownSelect
        label={t('common.language')}
        value={current}
        options={allLanguages.map(l => ({
          value: l.code,
          label: l.label,
          icon: <Flag code={l.code} country={l.country} />,
          short: l.short,
        }))}
        menuClassName="right-0 w-52"
        onChange={code => i18n.changeLanguage(code)}
      />
      {status === 'pending' && (
        <p role="status" className="absolute right-0 top-full z-10 mt-1 w-56 rounded-lg bg-white p-2 text-xs text-slate-600 shadow ring-1 ring-slate-100">
          {t('common.translating')}
        </p>
      )}
      {status === 'failed' && (
        <button
          type="button"
          onClick={() => retryAiLanguage(current)}
          className="absolute right-0 top-full z-10 mt-1 w-56 rounded-lg bg-white p-2 text-left text-xs text-rose-600 shadow ring-1 ring-slate-100">
          {t('common.translateFailed')}
        </button>
      )}
    </div>
  );
}
