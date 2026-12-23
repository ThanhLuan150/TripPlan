import {FormEvent, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoClose, IoImageOutline} from 'react-icons/io5';
import DropdownSelect from '@/components/ui/DropdownSelect';
import Field from '@/components/ui/Field';
import Spinner from '@/components/ui/Spinner';
import {formatDate} from '@/lib/date';
import {uploadErrorKey, uploadImage} from '@/lib/upload';
import type {TripDay} from '@/features/trips/types';
import {DISRUPTION_CATEGORIES, type DisruptionCategory, type DisruptionReport} from '../types';

const MAX_PHOTOS = 3;
const MAX_DELAY = 10080;

export default function ReportForm({
  days,
  busy,
  error,
  onSubmit,
}: {
  days: TripDay[];
  busy: boolean;
  // why the last report was refused (translated)
  error?: string;
  onSubmit: (report: DisruptionReport) => void;
}) {
  const {t} = useTranslation();
  const [category, setCategory] = useState<DisruptionCategory>('flight');
  const [customCategory, setCustomCategory] = useState('');
  const [date, setDate] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [delay, setDelay] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  const [touched, setTouched] = useState(false);

  const dayDate = (day: TripDay) => (day.date ? day.date.slice(0, 10) : '');
  const descriptionError = !description.trim() || description.trim().length > 1000;
  const delayError = delay.trim() !== '' && !(/^\d+$/.test(delay.trim()) && Number(delay) <= MAX_DELAY);

  const toggle = (id: string) =>
    setSelected(current => (current.includes(id) ? current.filter(item => item !== id) : [...current, id]));

  const addPhoto = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    setPhotoError(undefined);
    setUploading(true);
    try {
      const url = await uploadImage(file);
      setPhotos(current => [...current, url]);
    } catch (e) {
      setPhotoError(t(uploadErrorKey(e) ?? 'disruption.errors.generic'));
    } finally {
      setUploading(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (descriptionError || delayError) {
      return;
    }
    onSubmit({
      category,
      ...(category === 'other' && customCategory.trim() && {customCategory: customCategory.trim()}),
      description: description.trim(),
      affectedActivityIds: selected,
      date: date || null,
      expectedDelayMinutes: delay.trim() === '' ? null : Number(delay),
      attachments: photos,
    });
  };

  return (
    <form onSubmit={submit} noValidate aria-label={t('disruption.reportTitle')} className="card space-y-4 p-4">
      <h2 className="text-lg font-semibold text-slate-900">{t('disruption.reportTitle')}</h2>
      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('disruption.category')}>
          <DropdownSelect
            label={t('disruption.category')}
            value={category}
            onChange={value => setCategory(value as DisruptionCategory)}
            options={DISRUPTION_CATEGORIES.map(value => ({value, label: t(`disruption.categories.${value}`)}))}
          />
        </Field>
        <Field label={t('disruption.day')}>
          <DropdownSelect
            label={t('disruption.day')}
            value={date}
            onChange={setDate}
            options={[
              {value: '', label: t('disruption.noDay')},
              ...days.flatMap((day, i) =>
                dayDate(day)
                  ? [{value: dayDate(day), label: t('disruption.dayOption', {number: i + 1, date: formatDate(day.date)})}]
                  : [],
              ),
            ]}
          />
        </Field>
      </div>

      {category === 'other' && (
        <Field label={t('disruption.customCategory')} htmlFor="disruption-custom">
          <input
            id="disruption-custom"
            className="field w-full"
            maxLength={60}
            value={customCategory}
            onChange={e => setCustomCategory(e.target.value)}
          />
        </Field>
      )}

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-slate-700">{t('disruption.activities')}</legend>
        <p className="mb-2 text-xs text-slate-500">{t('disruption.activitiesHint')}</p>
        <div className="max-h-56 space-y-3 overflow-y-auto rounded-xl p-3 ring-1 ring-slate-200">
          {days.map((day, i) => (
            <div key={day._id ?? i}>
              <p className="text-xs font-semibold text-slate-500">
                {t('disruption.dayOption', {number: i + 1, date: day.date ? formatDate(day.date) : '-'})}
              </p>
              {day.challenges.map(challenge => (
                <label key={challenge._id} className="flex items-center gap-2 py-1 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    className="size-4 accent-brand-700"
                    checked={selected.includes(challenge._id)}
                    onChange={() => toggle(challenge._id)}
                  />
                  {challenge.nameLocation || challenge.challengeSummary}
                </label>
              ))}
            </div>
          ))}
        </div>
      </fieldset>

      <Field
        label={t('disruption.description')}
        htmlFor="disruption-description"
        error={touched && descriptionError && t('disruption.errors.description')}>
        <textarea
          id="disruption-description"
          className="field min-h-24 w-full"
          maxLength={1000}
          placeholder={t('disruption.descriptionPlaceholder')}
          value={description}
          onChange={e => setDescription(e.target.value)}
        />
      </Field>

      <Field
        label={t('disruption.delay')}
        htmlFor="disruption-delay"
        error={touched && delayError && t('disruption.errors.delay')}>
        <input
          id="disruption-delay"
          className="field w-full"
          inputMode="numeric"
          value={delay}
          onChange={e => setDelay(e.target.value)}
        />
      </Field>

      <div>
        <p className="mb-1.5 text-sm font-medium text-slate-700">{t('disruption.attachments')}</p>
        <div className="flex flex-wrap items-center gap-2">
          {photos.map((url, i) => (
            <div key={url} className="relative">
              <img src={url} alt={t('disruption.photo', {number: i + 1})} className="size-16 rounded-lg object-cover" />
              <button
                type="button"
                aria-label={t('disruption.removePhoto', {number: i + 1})}
                onClick={() => setPhotos(current => current.filter(item => item !== url))}
                className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-slate-900 text-white">
                <IoClose size={14} />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="btn btn-outline cursor-pointer">
              {uploading ? <Spinner /> : <IoImageOutline size={18} />}
              {t('disruption.addPhoto')}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                aria-label={t('disruption.addPhoto')}
                disabled={uploading}
                onChange={e => {
                  addPhoto(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>
        {photoError && (
          <p role="alert" className="mt-1 text-sm text-rose-600">
            {photoError}
          </p>
        )}
      </div>

      <button type="submit" className="btn btn-primary w-full" disabled={busy || uploading}>
        {t(busy ? 'disruption.submitting' : 'disruption.submit')}
      </button>
    </form>
  );
}
