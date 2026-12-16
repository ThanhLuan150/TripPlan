import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoSparklesOutline} from 'react-icons/io5';
import DropdownSelect from '@/components/ui/DropdownSelect';
import FieldError from '@/components/ui/FieldError';
import {packingHintError} from '../../packingValidation';
import {MAX_PACKING_HINT, PACKING_TRIP_TYPES, type PackingGenerateInput, type PackingTripType} from '../../types';

// Ask the AI what to pack: it looks at the destination, the dates, the days and the planned activities of the trip
// (and the kind of trip and a note when the person gives them). Nothing is changed before the answer is checked.
export default function PackingAiPanel({
  aiNotes,
  hasSuggestions,
  busy,
  onGenerate,
}: {
  // what the AI said the last time (weather, assumptions)
  aiNotes: string[];
  // the list already has suggestions: the button says "regenerate"
  hasSuggestions: boolean;
  busy: boolean;
  onGenerate: (input: PackingGenerateInput) => void;
}) {
  const {t} = useTranslation();
  const [tripType, setTripType] = useState<PackingTripType | ''>('');
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState(false);
  const hintError = touched ? packingHintError(notes) : null;

  const submit = () => {
    setTouched(true);
    if (packingHintError(notes) || busy) {
      return;
    }
    onGenerate({...(tripType && {tripType}), ...(notes.trim() && {notes: notes.trim()})});
  };

  return (
    <div className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3" role="group" aria-label={t('trips.packing.ai.title')}>
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <IoSparklesOutline size={16} className="text-violet-600" aria-hidden />
          {t('trips.packing.ai.title')}
        </h3>
        <p className="mt-1 text-xs text-slate-600">{t('trips.packing.ai.hint')}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="text-sm text-slate-700">
          <span>{t('trips.packing.ai.tripType')}</span>
          <DropdownSelect
            className="mt-1"
            label={t('trips.packing.ai.tripType')}
            value={tripType}
            options={[
              {value: '', label: t('trips.packing.ai.anyType')},
              ...PACKING_TRIP_TYPES.map(type => ({value: type, label: t(`trips.packing.ai.types.${type}`)})),
            ]}
            onChange={value => setTripType(value as PackingTripType | '')}
          />
        </div>
        <div className="text-sm text-slate-700">
          <label htmlFor="packing-ai-notes">{t('trips.packing.ai.notes')}</label>
          <input
            id="packing-ai-notes"
            value={notes}
            maxLength={MAX_PACKING_HINT + 20}
            placeholder={t('trips.packing.ai.notesPlaceholder')}
            aria-invalid={hintError ? true : undefined}
            onChange={event => setNotes(event.target.value)}
            className="field mt-1 block w-full"
          />
          <FieldError role="alert">{hintError ? String(t(hintError, {max: MAX_PACKING_HINT})) : undefined}</FieldError>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{t('trips.packing.ai.weather')}</p>
        <button type="button" className="btn btn-primary flex items-center gap-1.5 px-4 py-2 text-sm" disabled={busy} onClick={submit}>
          <IoSparklesOutline size={16} aria-hidden />
          {busy ? t('trips.packing.ai.loading') : t(hasSuggestions ? 'trips.packing.ai.regenerate' : 'trips.packing.ai.generate')}
        </button>
      </div>
      {aiNotes.length > 0 && (
        <div data-testid="packing-ai-notes">
          <h4 className="text-xs font-semibold text-slate-700">{t('trips.packing.ai.notesTitle')}</h4>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-600">
            {aiNotes.map((note, index) => (
              <li key={index}>{note}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
