import React, { useMemo, useState } from 'react';
import {
  COUNTRIES,
  LocaleSettings,
  countryByCode,
  getLocale,
  replyLanguages,
  zoneForCountry,
} from '../services/locale';
import { LANGUAGES, LANGUAGE_PACK_MB } from '../services/offlineTranslator';

interface Props {
  color: string;
  /** Shown above the pickers. */
  title?: string;
  subtitle?: string;
  submitLabel?: string;
  onSave: (l: LocaleSettings) => void;
  onCancel?: () => void;
}

const select =
  'w-full bg-slate-900/80 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400';

function zoneLabel(zone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).formatToParts(new Date());
    const time = parts.filter((p) => p.type === 'hour' || p.type === 'minute').map((p) => p.value).join(':');
    const name = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    return `${zone.split('/').pop()!.replace(/_/g, ' ')} (${time}${name ? `, ${name}` : ''})`;
  } catch {
    return zone;
  }
}

/** Country, language and time zone picker. Everything is saved on the phone. */
export const LocaleSetup: React.FC<Props> = ({ color, title, subtitle, submitLabel = 'Continue', onSave, onCancel }) => {
  const initial = useMemo(() => getLocale(), []);
  const [countryCode, setCountryCode] = useState(initial.country);
  const [language, setLanguage] = useState(initial.language);
  const [zone, setZone] = useState(initial.timeZone);
  const [filter, setFilter] = useState('');

  const country = countryByCode(countryCode) || COUNTRIES[0];
  const languages = replyLanguages();
  // The country's own languages go first.
  const orderedLanguages = [
    ...country.languages.filter((l) => languages.includes(l)),
    ...languages.filter((l) => !country.languages.includes(l)),
  ];
  const countries = COUNTRIES.filter((c) => !filter.trim() || c.name.toLowerCase().includes(filter.trim().toLowerCase()));

  const chooseCountry = (code: string) => {
    const c = countryByCode(code);
    if (!c) return;
    setCountryCode(code);
    setZone(zoneForCountry(c));
    // Switch to the country's main language unless the user already picked one it uses.
    if (!c.languages.includes(language)) setLanguage(c.languages.find((l) => languages.includes(l)) || 'english');
  };

  const localNow = (() => {
    try {
      return new Date().toLocaleString('en-GB', { timeZone: zone, weekday: 'long', hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  })();

  return (
    <form
      className="flex-1 flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ country: country.code, language, timeZone: zone });
      }}
    >
      <h1 className="text-xl font-bold">{title || 'Where are you, and which language do you speak?'}</h1>
      <p className="text-sm text-slate-400">
        {subtitle || "I'll keep to your local time and talk to you in your language. You can change this any time by saying \"change my language\"."}
      </p>

      <label className="space-y-1.5 block">
        <span className="text-sm text-slate-300">Country</span>
        <input
          className={`${select} placeholder-slate-500 select-text`}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            const q = e.target.value.trim().toLowerCase();
            const first = q && COUNTRIES.find((c) => c.name.toLowerCase().startsWith(q));
            if (first) chooseCountry(first.code);
          }}
          placeholder="Search countries"
          aria-label="Search countries"
        />
        <select className={select} value={country.code} onChange={(e) => chooseCountry(e.target.value)}>
          {!countries.some((c) => c.code === country.code) && <option value={country.code}>{country.name}</option>}
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      {country.zones.length > 1 && (
        <label className="space-y-1.5 block">
          <span className="text-sm text-slate-300">Time zone</span>
          <select className={select} value={zone} onChange={(e) => setZone(e.target.value)}>
            {country.zones.map((z) => (
              <option key={z} value={z}>
                {zoneLabel(z)}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="space-y-1.5 block">
        <span className="text-sm text-slate-300">Language</span>
        <select className={select} value={language} onChange={(e) => setLanguage(e.target.value)}>
          {orderedLanguages.map((l) => (
            <option key={l} value={l}>
              {LANGUAGES[l]?.name || l}
            </option>
          ))}
        </select>
      </label>

      <div className="text-xs text-slate-400 space-y-1">
        {localNow && <p>Your local time: <span style={{ color }}>{localNow}</span></p>}
        {language !== 'english' && (
          <p>
            I'll save a {LANGUAGES[language]?.name} language pack (about {LANGUAGE_PACK_MB} MB) the next time you're on Wi-Fi or data, so I can keep
            speaking it with no internet.
          </p>
        )}
      </div>

      <div className="mt-auto pt-4 flex gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="flex-1 py-3 rounded-xl font-semibold text-slate-300 border border-slate-700">
            Cancel
          </button>
        )}
        <button type="submit" className="flex-1 py-3 rounded-xl font-semibold text-slate-950 active:scale-[0.98] transition" style={{ backgroundColor: color }}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
};
