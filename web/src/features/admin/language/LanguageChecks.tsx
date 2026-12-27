// A set of languages picked with checkboxes (never a native <select multiple>).
export default function LanguageChecks({
  label,
  languages,
  value,
  onChange,
}: {
  label: string;
  languages: {code: string; name: string}[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-slate-800">{label}</legend>
      <div className="flex max-h-40 flex-wrap gap-x-4 gap-y-1 overflow-y-auto rounded-lg border border-slate-200 p-3">
        {languages.map(({code, name}) => (
          <label key={code} className="flex items-center gap-1.5 text-sm text-slate-700">
            <input
              type="checkbox"
              className="size-4 accent-brand-700"
              checked={value.includes(code)}
              onChange={e => onChange(e.target.checked ? [...value, code] : value.filter(item => item !== code))}
            />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
