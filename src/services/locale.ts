/**
 * The user's country, language and local time.
 *
 * Chosen once on first use (pre-filled from the phone's own settings) and
 * changeable later. Everything here works offline: the time zone comes from
 * the chosen country and the phone's clock. When online, the clock is also
 * checked against the server so reminders and "what time is it" stay right
 * even if the phone's clock has drifted; the last correction is kept for
 * offline use.
 */
import { LANGUAGES } from './offlineTranslator';

export interface Country {
  code: string;
  name: string;
  /** IANA time zones, main one first. */
  zones: string[];
  /** Language keys (see offlineTranslator LANGUAGES), most common first. */
  languages: string[];
}

const C = (code: string, name: string, zones: string | string[], languages: string | string[]): Country => ({
  code,
  name,
  zones: Array.isArray(zones) ? zones : [zones],
  languages: Array.isArray(languages) ? languages : [languages],
});

export const COUNTRIES: Country[] = [
  C('AF', 'Afghanistan', 'Asia/Kabul', ['persian', 'english']),
  C('AL', 'Albania', 'Europe/Tirane', 'english'),
  C('DZ', 'Algeria', 'Africa/Algiers', ['arabic', 'french']),
  C('AO', 'Angola', 'Africa/Luanda', 'portuguese'),
  C('AR', 'Argentina', 'America/Argentina/Buenos_Aires', 'spanish'),
  C('AU', 'Australia', ['Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Australia/Adelaide', 'Australia/Perth', 'Australia/Darwin', 'Australia/Hobart'], 'english'),
  C('AT', 'Austria', 'Europe/Vienna', 'german'),
  C('BD', 'Bangladesh', 'Asia/Dhaka', ['bengali', 'english']),
  C('BE', 'Belgium', 'Europe/Brussels', ['dutch', 'french', 'german']),
  C('BJ', 'Benin', 'Africa/Porto-Novo', ['french', 'yoruba']),
  C('BO', 'Bolivia', 'America/La_Paz', 'spanish'),
  C('BW', 'Botswana', 'Africa/Gaborone', 'english'),
  C('BR', 'Brazil', ['America/Sao_Paulo', 'America/Manaus', 'America/Fortaleza', 'America/Noronha'], 'portuguese'),
  C('BG', 'Bulgaria', 'Europe/Sofia', 'english'),
  C('BF', 'Burkina Faso', 'Africa/Ouagadougou', 'french'),
  C('CM', 'Cameroon', 'Africa/Douala', ['french', 'english']),
  C('CA', 'Canada', ['America/Toronto', 'America/Vancouver', 'America/Edmonton', 'America/Winnipeg', 'America/Halifax', 'America/St_Johns'], ['english', 'french']),
  C('CL', 'Chile', 'America/Santiago', 'spanish'),
  C('CN', 'China', 'Asia/Shanghai', 'chinese'),
  C('CO', 'Colombia', 'America/Bogota', 'spanish'),
  C('CD', 'DR Congo', ['Africa/Kinshasa', 'Africa/Lubumbashi'], ['french', 'swahili']),
  C('CR', 'Costa Rica', 'America/Costa_Rica', 'spanish'),
  C('CI', "Côte d'Ivoire", 'Africa/Abidjan', 'french'),
  C('HR', 'Croatia', 'Europe/Zagreb', 'english'),
  C('CU', 'Cuba', 'America/Havana', 'spanish'),
  C('CY', 'Cyprus', 'Asia/Nicosia', ['greek', 'turkish', 'english']),
  C('CZ', 'Czechia', 'Europe/Prague', 'czech'),
  C('DK', 'Denmark', 'Europe/Copenhagen', 'danish'),
  C('DO', 'Dominican Republic', 'America/Santo_Domingo', 'spanish'),
  C('EC', 'Ecuador', 'America/Guayaquil', 'spanish'),
  C('EG', 'Egypt', 'Africa/Cairo', ['arabic', 'english']),
  C('SV', 'El Salvador', 'America/El_Salvador', 'spanish'),
  C('EE', 'Estonia', 'Europe/Tallinn', 'english'),
  C('ET', 'Ethiopia', 'Africa/Addis_Ababa', ['amharic', 'somali', 'english']),
  C('FI', 'Finland', 'Europe/Helsinki', ['finnish', 'swedish']),
  C('FR', 'France', 'Europe/Paris', 'french'),
  C('DE', 'Germany', 'Europe/Berlin', 'german'),
  C('GH', 'Ghana', 'Africa/Accra', 'english'),
  C('GR', 'Greece', 'Europe/Athens', 'greek'),
  C('GT', 'Guatemala', 'America/Guatemala', 'spanish'),
  C('HT', 'Haiti', 'America/Port-au-Prince', 'french'),
  C('HN', 'Honduras', 'America/Tegucigalpa', 'spanish'),
  C('HK', 'Hong Kong', 'Asia/Hong_Kong', ['chinese', 'english']),
  C('HU', 'Hungary', 'Europe/Budapest', 'hungarian'),
  C('IS', 'Iceland', 'Atlantic/Reykjavik', 'english'),
  C('IN', 'India', 'Asia/Kolkata', ['hindi', 'english', 'bengali', 'tamil', 'urdu']),
  C('ID', 'Indonesia', ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'], 'indonesian'),
  C('IR', 'Iran', 'Asia/Tehran', 'persian'),
  C('IQ', 'Iraq', 'Asia/Baghdad', 'arabic'),
  C('IE', 'Ireland', 'Europe/Dublin', 'english'),
  C('IL', 'Israel', 'Asia/Jerusalem', ['hebrew', 'arabic', 'english']),
  C('IT', 'Italy', 'Europe/Rome', 'italian'),
  C('JM', 'Jamaica', 'America/Jamaica', 'english'),
  C('JP', 'Japan', 'Asia/Tokyo', 'japanese'),
  C('JO', 'Jordan', 'Asia/Amman', 'arabic'),
  C('KZ', 'Kazakhstan', ['Asia/Almaty', 'Asia/Aqtobe'], 'russian'),
  C('KE', 'Kenya', 'Africa/Nairobi', ['english', 'swahili']),
  C('KW', 'Kuwait', 'Asia/Kuwait', 'arabic'),
  C('LV', 'Latvia', 'Europe/Riga', 'english'),
  C('LB', 'Lebanon', 'Asia/Beirut', ['arabic', 'french']),
  C('LR', 'Liberia', 'Africa/Monrovia', 'english'),
  C('LY', 'Libya', 'Africa/Tripoli', 'arabic'),
  C('LT', 'Lithuania', 'Europe/Vilnius', 'english'),
  C('LU', 'Luxembourg', 'Europe/Luxembourg', ['french', 'german']),
  C('MG', 'Madagascar', 'Indian/Antananarivo', 'french'),
  C('MW', 'Malawi', 'Africa/Blantyre', 'english'),
  C('MY', 'Malaysia', 'Asia/Kuala_Lumpur', ['malay', 'english', 'chinese', 'tamil']),
  C('ML', 'Mali', 'Africa/Bamako', 'french'),
  C('MT', 'Malta', 'Europe/Malta', 'english'),
  C('MX', 'Mexico', ['America/Mexico_City', 'America/Cancun', 'America/Chihuahua', 'America/Tijuana'], 'spanish'),
  C('MA', 'Morocco', 'Africa/Casablanca', ['arabic', 'french']),
  C('MZ', 'Mozambique', 'Africa/Maputo', 'portuguese'),
  C('MM', 'Myanmar', 'Asia/Yangon', 'english'),
  C('NA', 'Namibia', 'Africa/Windhoek', ['english', 'afrikaans']),
  C('NP', 'Nepal', 'Asia/Kathmandu', ['hindi', 'english']),
  C('NL', 'Netherlands', 'Europe/Amsterdam', 'dutch'),
  C('NZ', 'New Zealand', 'Pacific/Auckland', 'english'),
  C('NI', 'Nicaragua', 'America/Managua', 'spanish'),
  C('NE', 'Niger', 'Africa/Niamey', ['french', 'hausa']),
  C('NG', 'Nigeria', 'Africa/Lagos', ['english', 'yoruba', 'igbo', 'hausa']),
  C('NO', 'Norway', 'Europe/Oslo', 'english'),
  C('OM', 'Oman', 'Asia/Muscat', 'arabic'),
  C('PK', 'Pakistan', 'Asia/Karachi', ['urdu', 'english']),
  C('PS', 'Palestine', 'Asia/Gaza', 'arabic'),
  C('PA', 'Panama', 'America/Panama', 'spanish'),
  C('PY', 'Paraguay', 'America/Asuncion', 'spanish'),
  C('PE', 'Peru', 'America/Lima', 'spanish'),
  C('PH', 'Philippines', 'Asia/Manila', 'english'),
  C('PL', 'Poland', 'Europe/Warsaw', 'polish'),
  C('PT', 'Portugal', 'Europe/Lisbon', 'portuguese'),
  C('PR', 'Puerto Rico', 'America/Puerto_Rico', ['spanish', 'english']),
  C('QA', 'Qatar', 'Asia/Qatar', 'arabic'),
  C('RO', 'Romania', 'Europe/Bucharest', 'romanian'),
  C('RU', 'Russia', ['Europe/Moscow', 'Europe/Samara', 'Asia/Yekaterinburg', 'Asia/Novosibirsk', 'Asia/Krasnoyarsk', 'Asia/Irkutsk', 'Asia/Vladivostok'], 'russian'),
  C('RW', 'Rwanda', 'Africa/Kigali', ['english', 'french', 'swahili']),
  C('SA', 'Saudi Arabia', 'Asia/Riyadh', 'arabic'),
  C('SN', 'Senegal', 'Africa/Dakar', 'french'),
  C('RS', 'Serbia', 'Europe/Belgrade', 'english'),
  C('SL', 'Sierra Leone', 'Africa/Freetown', 'english'),
  C('SG', 'Singapore', 'Asia/Singapore', ['english', 'chinese', 'malay', 'tamil']),
  C('SK', 'Slovakia', 'Europe/Bratislava', 'czech'),
  C('SI', 'Slovenia', 'Europe/Ljubljana', 'english'),
  C('SO', 'Somalia', 'Africa/Mogadishu', ['somali', 'arabic']),
  C('ZA', 'South Africa', 'Africa/Johannesburg', ['english', 'zulu', 'xhosa', 'afrikaans']),
  C('KR', 'South Korea', 'Asia/Seoul', 'korean'),
  C('SS', 'South Sudan', 'Africa/Juba', 'english'),
  C('ES', 'Spain', ['Europe/Madrid', 'Atlantic/Canary'], 'spanish'),
  C('LK', 'Sri Lanka', 'Asia/Colombo', ['tamil', 'english']),
  C('SD', 'Sudan', 'Africa/Khartoum', ['arabic', 'english']),
  C('SE', 'Sweden', 'Europe/Stockholm', 'swedish'),
  C('CH', 'Switzerland', 'Europe/Zurich', ['german', 'french', 'italian']),
  C('SY', 'Syria', 'Asia/Damascus', 'arabic'),
  C('TW', 'Taiwan', 'Asia/Taipei', 'chinese'),
  C('TZ', 'Tanzania', 'Africa/Dar_es_Salaam', ['swahili', 'english']),
  C('TH', 'Thailand', 'Asia/Bangkok', 'thai'),
  C('TG', 'Togo', 'Africa/Lome', 'french'),
  C('TT', 'Trinidad and Tobago', 'America/Port_of_Spain', 'english'),
  C('TN', 'Tunisia', 'Africa/Tunis', ['arabic', 'french']),
  C('TR', 'Türkiye', 'Europe/Istanbul', 'turkish'),
  C('UG', 'Uganda', 'Africa/Kampala', ['english', 'swahili']),
  C('UA', 'Ukraine', 'Europe/Kyiv', ['ukrainian', 'russian']),
  C('AE', 'United Arab Emirates', 'Asia/Dubai', ['arabic', 'english']),
  C('GB', 'United Kingdom', 'Europe/London', 'english'),
  C('US', 'United States', ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu'], ['english', 'spanish']),
  C('UY', 'Uruguay', 'America/Montevideo', 'spanish'),
  C('UZ', 'Uzbekistan', 'Asia/Tashkent', 'russian'),
  C('VE', 'Venezuela', 'America/Caracas', 'spanish'),
  C('VN', 'Vietnam', 'Asia/Ho_Chi_Minh', 'vietnamese'),
  C('YE', 'Yemen', 'Asia/Aden', 'arabic'),
  C('ZM', 'Zambia', 'Africa/Lusaka', 'english'),
  C('ZW', 'Zimbabwe', 'Africa/Harare', 'english'),
];

/** BCP 47 tags for each language, used for speech, dates and the mic. */
export const LANGUAGE_TAGS: Record<string, string> = {
  english: 'en', french: 'fr', spanish: 'es', german: 'de', italian: 'it', portuguese: 'pt', dutch: 'nl',
  russian: 'ru', ukrainian: 'uk', polish: 'pl', czech: 'cs', romanian: 'ro', hungarian: 'hu', swedish: 'sv',
  danish: 'da', finnish: 'fi', greek: 'el', turkish: 'tr', arabic: 'ar', hebrew: 'he', persian: 'fa', hindi: 'hi',
  urdu: 'ur', bengali: 'bn', tamil: 'ta', chinese: 'zh', japanese: 'ja', korean: 'ko', vietnamese: 'vi',
  thai: 'th', indonesian: 'id', malay: 'ms', yoruba: 'yo', igbo: 'ig', hausa: 'ha', swahili: 'sw',
  amharic: 'am', somali: 'so', zulu: 'zu', xhosa: 'xh', afrikaans: 'af',
};

/**
 * Languages the companion can reply in (each works fully offline once its
 * language pack is saved). A function, not a constant, so it is safe to use
 * however the modules happen to load.
 */
export function replyLanguages(): string[] {
  return Object.keys(LANGUAGES)
    .filter((k) => k === 'english' || !!LANGUAGES[k].fromEn)
    .sort((a, b) => (a === 'english' ? -1 : b === 'english' ? 1 : LANGUAGES[a].name.localeCompare(LANGUAGES[b].name)));
}

export interface LocaleSettings {
  country: string;
  language: string;
  timeZone: string;
}

const KEY = 'companion_locale_v1';
const CLOCK_KEY = 'companion_clock_offset_v1';

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function countryByCode(code?: string): Country | undefined {
  return code ? COUNTRIES.find((c) => c.code === code) : undefined;
}

/** Best time zone for a country: the phone's own zone if it's in that country, else the country's main zone. */
export function zoneForCountry(country: Country): string {
  const dev = deviceTimeZone();
  return country.zones.includes(dev) ? dev : country.zones[0];
}

/** A first guess from the phone's own region, language and time zone. */
export function guessLocale(): LocaleSettings {
  const dev = deviceTimeZone();
  const navLang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
  const [langTag, region] = navLang.split('-');
  const country =
    COUNTRIES.find((c) => c.zones.includes(dev)) ||
    countryByCode(region?.toUpperCase()) ||
    countryByCode('US')!;
  const fromTag = Object.entries(LANGUAGE_TAGS).find(([, t]) => t === langTag.toLowerCase())?.[0];
  const langs = replyLanguages();
  const language = fromTag && langs.includes(fromTag) ? fromTag : country.languages.find((l) => langs.includes(l)) || 'english';
  return { country: country.code, language, timeZone: zoneForCountry(country) };
}

let cached: LocaleSettings | null | undefined;

/** The user's saved choice, or null if they haven't picked yet. */
export function getSavedLocale(): LocaleSettings | null {
  if (cached !== undefined) return cached;
  try {
    const raw = localStorage.getItem(KEY);
    const p = raw ? JSON.parse(raw) : null;
    cached = p && p.country && p.language && p.timeZone ? p : null;
  } catch {
    cached = null;
  }
  return cached ?? null;
}

export function getLocale(): LocaleSettings {
  return getSavedLocale() || guessLocale();
}

const listeners = new Set<(l: LocaleSettings) => void>();
export function onLocaleChange(fn: (l: LocaleSettings) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function saveLocale(next: LocaleSettings): void {
  cached = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn(next));
}

export function languageName(key: string = getLocale().language): string {
  return LANGUAGES[key]?.name || 'English';
}

export function isEnglish(): boolean {
  return getLocale().language === 'english';
}

/** e.g. "fr-FR", for dates, speech and the mic. Falls back to a valid tag. */
const tagCache = new Map<string, string>();
export function localeTag(l: LocaleSettings = getLocale()): string {
  const base = LANGUAGE_TAGS[l.language] || 'en';
  const tag = `${base}-${l.country}`;
  let out = tagCache.get(tag);
  if (!out) {
    try {
      out = Intl.DateTimeFormat.supportedLocalesOf([tag]).length ? tag : base;
    } catch {
      out = base;
    }
    tagCache.set(tag, out);
  }
  return out;
}

/** Language tag for speech and the mic, e.g. "fr-FR" or "en-NG". */
export function speechTag(l: LocaleSettings = getLocale()): string {
  return `${LANGUAGE_TAGS[l.language] || 'en'}-${l.country}`;
}

// ---------------------------------------------------------------- clock

let clockOffset = (() => {
  try {
    const n = Number(localStorage.getItem(CLOCK_KEY));
    return Number.isFinite(n) && Math.abs(n) < 7 * 86400000 ? n : 0;
  } catch {
    return 0;
  }
})();

/** Current time, corrected for any drift found the last time we were online. */
export function now(): number {
  return Date.now() + clockOffset;
}

/** Checks the phone's clock against the server (only when online). Silent on failure. */
export async function syncClock(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    const sent = Date.now();
    const res = await fetch('/api/time', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return;
    const data = await res.json();
    const received = Date.now();
    if (typeof data?.now !== 'number') return;
    const offset = data.now - (sent + received) / 2;
    // Ignore tiny differences; they're just network noise.
    clockOffset = Math.abs(offset) < 30000 ? 0 : Math.round(offset);
    localStorage.setItem(CLOCK_KEY, String(clockOffset));
  } catch {
    /* offline or slow network: keep the last known correction */
  }
}

/** Wall-clock parts of a moment in the user's time zone. */
export function zonedParts(t: number = now(), timeZone = getLocale().timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  const p: Record<string, number> = {};
  for (const part of fmt.formatToParts(new Date(t))) if (part.type !== 'literal') p[part.type] = parseInt(part.value, 10);
  return { year: p.year, month: p.month, day: p.day, hour: p.hour % 24, minute: p.minute, second: p.second };
}

/** Hour of the day (0-23) where the user is. */
export function localHour(): number {
  return zonedParts().hour;
}

/**
 * The moment when the user's clock next reads h:m (today, or tomorrow if
 * that's passed). `dayOffset` moves it forward whole days.
 */
export function atLocalTime(h: number, m: number, dayOffset = 0, allowPast = false): number {
  const timeZone = getLocale().timeZone;
  const p = zonedParts(now(), timeZone);
  const build = (days: number) => {
    // Start from the wall-clock time as if it were UTC, then correct by the zone's offset.
    const guess = Date.UTC(p.year, p.month - 1, p.day + days, h, m, 0);
    const q = zonedParts(guess, timeZone);
    const asUtc = Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute, q.second);
    return guess - (asUtc - guess);
  };
  let t = build(dayOffset);
  if (!allowPast && t <= now()) t = build(dayOffset + 1);
  return t;
}

/** e.g. "Friday, 6 November 2026, 14:05 (Africa/Lagos, Nigeria)", for the AI prompts. */
export function localTimeDescription(): string {
  const l = getLocale();
  const country = countryByCode(l.country);
  const s = new Date(now()).toLocaleString('en-GB', {
    timeZone: l.timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${s} (${l.timeZone}${country ? `, ${country.name}` : ''})`;
}

/** Instruction added to every AI prompt so replies come in the user's language. */
export function languageInstruction(): string {
  const l = getLocale();
  const country = countryByCode(l.country);
  const where = country ? `The user lives in ${country.name}.` : '';
  if (l.language === 'english') return `${where} Reply in English.`.trim();
  const lang = languageName(l.language);
  return `${where} The user's chosen language is ${lang}. Always reply in natural, everyday ${lang}, unless they write to you in another language or ask you to switch.`.trim();
}

/**
 * Makes every date and time on screen use the user's chosen time zone and
 * language, without touching each place that formats a date.
 */
export function installLocaleDefaults(): void {
  const proto = Date.prototype as any;
  if (proto.__companionLocale) return;
  proto.__companionLocale = true;
  for (const method of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'] as const) {
    const original = proto[method];
    proto[method] = function (locales?: string | string[], options?: Intl.DateTimeFormatOptions) {
      const l = getSavedLocale();
      if (!l) return original.call(this, locales, options);
      const opts = options && options.timeZone ? options : { ...(options || {}), timeZone: l.timeZone };
      try {
        return original.call(this, locales ?? localeTag(l), opts);
      } catch {
        return original.call(this, locales, options);
      }
    };
  }
}
