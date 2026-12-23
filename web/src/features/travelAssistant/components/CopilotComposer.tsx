import {FormEvent, KeyboardEvent, ReactNode} from 'react';
import {useTranslation} from 'react-i18next';
import {FiSend} from 'react-icons/fi';
import {IoClose, IoPinOutline} from 'react-icons/io5';
import DropdownSelect, {type DropdownOption} from '@/components/ui/DropdownSelect';
import {formatDate} from '@/lib/date';
import {COPILOT_MAX_MESSAGE, COPILOT_MAX_REFERENCES, type CopilotItineraryDay} from '../types';

export interface PickedReference {
  type: 'day' | 'activity';
  id: string;
  label: string;
}

const WHOLE_TRIP = '';
const PICK = '__pick__';

// The box a question is written in: the day it is about, the places it points at, the text. `extra` is where an
// other way to ask (voice) plugs in: it only has to put text in the box.
export default function CopilotComposer({
  value,
  onChange,
  onSend,
  disabled,
  days,
  date,
  onDateChange,
  references,
  onReferencesChange,
  extra,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
  days: CopilotItineraryDay[];
  date: string | null;
  onDateChange: (date: string | null) => void;
  references: PickedReference[];
  onReferencesChange: (references: PickedReference[]) => void;
  extra?: ReactNode;
}) {
  const {t} = useTranslation();

  const dayOptions: DropdownOption[] = [
    {value: WHOLE_TRIP, label: t('copilot.wholeTrip')},
    ...days
      .filter(day => day.date)
      .map(day => ({
        value: day.date!,
        label: t('copilot.dayOption', {number: day.number, date: formatDate(day.date!)}),
      })),
  ];

  const taken = new Set(references.map(item => `${item.type}:${item.id}`));
  const placeOptions: DropdownOption[] = [
    {value: PICK, label: t('copilot.pickPlace')},
    ...days.flatMap(day =>
      day.activities
        .filter(activity => !taken.has(`activity:${activity.id}`))
        .map(activity => ({
          value: activity.id,
          label: t('copilot.placeOption', {number: day.number, name: activity.name}),
          short: activity.name,
        })),
    ),
  ];

  const addPlace = (id: string) => {
    if (id === PICK || references.length >= COPILOT_MAX_REFERENCES) {
      return;
    }
    for (const day of days) {
      const activity = day.activities.find(item => item.id === id);
      if (activity) {
        onReferencesChange([...references, {type: 'activity', id, label: activity.name}]);
        return;
      }
    }
  };

  const text = value.trim();
  const tooLong = value.length > COPILOT_MAX_MESSAGE;
  const canSend = !disabled && text !== '' && !tooLong;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (canSend) {
      onSend();
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2 px-4 pt-1 pb-3 md:px-6 md:pb-5" aria-label={t('copilot.composer')}>
      <div className="grid gap-2 sm:grid-cols-2">
        <DropdownSelect
          label={t('copilot.dayLabel')}
          value={date ?? WHOLE_TRIP}
          options={dayOptions}
          onChange={next => onDateChange(next === WHOLE_TRIP ? null : next)}
          menuClassName="inset-x-0 bottom-full mb-2"
        />
        <DropdownSelect
          label={t('copilot.placeLabel')}
          value={PICK}
          options={placeOptions}
          onChange={addPlace}
          menuClassName="inset-x-0 bottom-full mb-2"
        />
      </div>

      {references.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t('copilot.pointingAt')}>
          {references.map(item => (
            <li
              key={`${item.type}-${item.id}`}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-brand-200 bg-brand-50 py-1 pr-1 pl-2.5 text-xs font-medium text-brand-800">
              <IoPinOutline size={13} aria-hidden />
              <span className="truncate">{item.label}</span>
              <button
                type="button"
                aria-label={t('copilot.removePlace', {name: item.label})}
                onClick={() => onReferencesChange(references.filter(other => other !== item))}
                className="grid size-5 place-items-center rounded-full hover:bg-brand-100">
                <IoClose size={13} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-end gap-2 rounded-3xl bg-white p-1.5 pl-4 shadow-soft ring-1 ring-slate-200 transition focus-within:ring-2 focus-within:ring-brand-400">
        <textarea
          placeholder={t('copilot.placeholder')}
          rows={1}
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label={t('copilot.message')}
          aria-invalid={tooLong || undefined}
          className="max-h-32 min-h-10 flex-1 resize-none bg-transparent py-2 text-[15px] outline-none [field-sizing:content] placeholder:text-slate-400"
        />
        {extra}
        <button
          type="submit"
          aria-label={t('copilot.send')}
          disabled={!canSend}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-500 text-white transition hover:bg-brand-600 disabled:bg-slate-200 disabled:text-slate-400">
          <FiSend size={18} />
        </button>
      </div>
      {value.length >= COPILOT_MAX_MESSAGE * 0.8 && (
        <p className={`text-right text-xs ${tooLong ? 'text-rose-600' : 'text-slate-400'}`} role={tooLong ? 'alert' : undefined}>
          {t(tooLong ? 'copilot.errors.tooLong' : 'copilot.counter', {count: value.length, max: COPILOT_MAX_MESSAGE})}
        </p>
      )}
    </form>
  );
}
