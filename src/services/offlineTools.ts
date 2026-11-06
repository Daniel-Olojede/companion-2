/**
 * Small personal-assistant tools that work with no internet and no AI model:
 * time and date, a calculator, unit conversion, memories about the user,
 * notes, a to-do list, a journal, reminders and timers.
 * Everything is stored on the device.
 */
import { loadUserProfile, saveUserProfile, updateUserProfile } from './userProfile';

export interface ToolReply {
  response: string;
  notice?: string;
  skill?: string;
  /** Text to speak instead of the full response (e.g. long lists). */
  spoken?: string;
}

// ---------------------------------------------------------------- storage

interface Item {
  id: string;
  text: string;
  at: number;
  done?: boolean;
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

const NOTES_KEY = 'companion_notes_v1';
const TODOS_KEY = 'companion_todos_v1';
const JOURNAL_KEY = 'companion_journal_v1';
const REMINDERS_KEY = 'companion_reminders_v1';

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const clean = (s: string) => s.trim().replace(/^["'“]|["'”]$/g, '').replace(/[.!?]+$/, '').trim();
const fmtDate = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const fmtTime = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

// ---------------------------------------------------------------- reminders

export interface Reminder {
  id: string;
  text: string;
  due: number;
  kind: 'reminder' | 'timer';
}

export function listReminders(): Reminder[] {
  return load<Reminder[]>(REMINDERS_KEY, []).sort((a, b) => a.due - b.due);
}

function saveReminders(list: Reminder[]) {
  save(REMINDERS_KEY, list);
}

let reminderTimer: number | null = null;

/** Checks for due reminders every few seconds while the app is open. */
export function startReminderLoop(onFire: (r: Reminder) => void): () => void {
  const tick = () => {
    const now = Date.now();
    const all = listReminders();
    const due = all.filter((r) => r.due <= now);
    if (!due.length) return;
    saveReminders(all.filter((r) => r.due > now));
    due.forEach((r) => {
      onFire(r);
      showNotification(r);
    });
  };
  tick();
  if (reminderTimer) clearInterval(reminderTimer);
  reminderTimer = window.setInterval(tick, 5000);
  const onVisible = () => document.visibilityState === 'visible' && tick();
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    if (reminderTimer) clearInterval(reminderTimer);
    reminderTimer = null;
    document.removeEventListener('visibilitychange', onVisible);
  };
}

function showNotification(r: Reminder) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const title = r.kind === 'timer' ? "Time's up" : 'Reminder';
    const body = r.text;
    navigator.serviceWorker?.getRegistration?.().then((reg) => {
      if (reg) reg.showNotification(title, { body, icon: '/pwa-192x192.png', tag: r.id });
      else new Notification(title, { body, icon: '/pwa-192x192.png' });
    });
    navigator.vibrate?.([200, 100, 200]);
  } catch {
    /* ignore */
  }
}

function askNotificationPermission() {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  } catch {
    /* ignore */
  }
}

const UNIT_MS: Record<string, number> = {
  s: 1000, sec: 1000, secs: 1000, second: 1000, seconds: 1000,
  m: 60000, min: 60000, mins: 60000, minute: 60000, minutes: 60000,
  h: 3600000, hr: 3600000, hrs: 3600000, hour: 3600000, hours: 3600000,
  day: 86400000, days: 86400000,
};

const WORD_NUM: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, half: 0.5,
};

function parseDuration(text: string): number | null {
  const re = /(\d+(?:\.\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|fifty|sixty|half)\s*(?:an?\s+)?(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?)\b/gi;
  let total = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const n = WORD_NUM[m[1].toLowerCase()] ?? parseFloat(m[1]);
    total += n * (UNIT_MS[m[2].toLowerCase()] || 0);
  }
  if (/half an hour/i.test(text)) total += 1800000;
  return total > 0 ? total : null;
}

function parseClockTime(text: string): number | null {
  const m = text.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?\b/i);
  if (!m || (!m[2] && !m[3])) return null;
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  const ap = m[3]?.toLowerCase().replace(/\./g, '');
  if (h > 23 || min > 59) return null;
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  const d = new Date();
  if (/\btomorrow\b/i.test(text)) d.setDate(d.getDate() + 1);
  d.setHours(h, min, 0, 0);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

function humanDuration(ms: number): string {
  const mins = Math.round(ms / 60000);
  if (ms < 60000) return `${Math.round(ms / 1000)} seconds`;
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'}`;
  const h = Math.floor(mins / 60);
  const r = mins % 60;
  return `${h} hour${h === 1 ? '' : 's'}${r ? ` ${r} minute${r === 1 ? '' : 's'}` : ''}`;
}

function reminderTool(input: string): ToolReply | null {
  const t = input.trim();

  if (/\b(my|show|list|what are my|any)\s+(reminders?|timers?)\b/i.test(t) && !/\b(cancel|clear|delete|remove)\b/i.test(t)) {
    const list = listReminders();
    if (!list.length) return { response: "You don't have any reminders or timers set.", skill: 'Reminders' };
    return {
      response: `Here's what's coming up:\n${list
        .map((r) => `• ${r.kind === 'timer' ? 'Timer' : r.text} — ${fmtDate(r.due)} at ${fmtTime(r.due)}`)
        .join('\n')}`,
      skill: 'Reminders',
    };
  }

  if (/\b(cancel|clear|delete|remove|stop)\s+(?:all\s+|my\s+|the\s+)*(reminders?|timers?)\b/i.test(t)) {
    const kind = /timer/i.test(t) ? 'timer' : /reminder/i.test(t) ? 'reminder' : null;
    const keep = listReminders().filter((r) => kind && r.kind !== kind);
    const removed = listReminders().length - keep.length;
    saveReminders(keep);
    return { response: removed ? `Done, I cancelled ${removed} ${kind || 'item'}${removed === 1 ? '' : 's'}.` : 'There was nothing to cancel.', skill: 'Reminders' };
  }

  const timer = t.match(/\b(?:set (?:a |an )?)?timer (?:for )?(.+)$/i) || t.match(/^(.+?)\s+timer$/i);
  if (timer && /\btimer\b/i.test(t)) {
    const ms = parseDuration(timer[1]);
    if (!ms) return null;
    const r: Reminder = { id: uid(), text: `Your ${humanDuration(ms)} timer is done.`, due: Date.now() + ms, kind: 'timer' };
    saveReminders([...listReminders(), r]);
    askNotificationPermission();
    return { response: `Timer set for ${humanDuration(ms)}. I'll let you know when it's done.`, skill: 'Timer' };
  }

  const rem = t.match(/\bremind me\s+(.+)$/i);
  if (rem) {
    const body = rem[1];
    let due: number | null = null;
    const inMatch = body.match(/\bin\s+([^,]+?)(?=\s+(?:to|that|about)\b|$)/i);
    if (inMatch) {
      const ms = parseDuration(inMatch[1]);
      if (ms) due = Date.now() + ms;
    }
    if (!due) due = parseClockTime(body);
    if (!due && /\btomorrow\b/i.test(body)) {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      due = d.getTime();
    }
    let what = body
      .replace(/\bin\s+[^,]+?(?=\s+(?:to|that|about)\b|$)/i, '')
      .replace(/\b(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)/i, '')
      .replace(/\btomorrow\b/i, '')
      .replace(/^\s*(?:to|that|about)\s+/i, '')
      .replace(/\s+(?:to|that|about)\s*$/i, '');
    what = clean(what.replace(/^\s*(?:to|that|about)\s+/i, ''));
    if (!due) {
      return {
        response: `When should I remind you${what ? ` to ${what}` : ''}? Try "remind me in 20 minutes to ${what || 'call mum'}" or "remind me at 6pm to ${what || 'study'}".`,
        skill: 'Reminders',
      };
    }
    const text = what ? `Reminder: ${what}` : 'Reminder!';
    saveReminders([...listReminders(), { id: uid(), text, due, kind: 'reminder' }]);
    askNotificationPermission();
    return {
      response: `Okay, I'll remind you${what ? ` to ${what}` : ''} ${
        due - Date.now() < 86400000 && new Date(due).getDate() === new Date().getDate() ? 'today' : `on ${fmtDate(due)}`
      } at ${fmtTime(due)}. Keep me open (or in the background) so I can alert you.`,
      skill: 'Reminders',
    };
  }
  return null;
}

// ---------------------------------------------------------------- calculator

function tokenize(src: string): string[] | null {
  const tokens: string[] = [];
  const re = /\s*(\d+(?:\.\d+)?|sqrt|[-+*/^%()])/gy;
  let m: RegExpExecArray | null;
  let pos = 0;
  while (pos < src.length) {
    re.lastIndex = pos;
    m = re.exec(src);
    if (!m) {
      if (/^\s+$/.test(src.slice(pos))) break;
      return null;
    }
    tokens.push(m[1]);
    pos = re.lastIndex;
  }
  return tokens;
}

/** Safe arithmetic evaluator (no eval): + - * / ^ % parentheses and sqrt. */
export function evaluate(expr: string): number | null {
  const tokens = tokenize(expr);
  if (!tokens || !tokens.length) return null;
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];

  const primary = (): number => {
    const tk = next();
    if (tk === undefined) throw new Error('end');
    if (tk === '(') {
      const v = additive();
      if (next() !== ')') throw new Error('paren');
      return v;
    }
    if (tk === '-') return -unary();
    if (tk === '+') return unary();
    if (tk === 'sqrt') return Math.sqrt(unary());
    const n = parseFloat(tk);
    if (Number.isNaN(n)) throw new Error('nan');
    if (peek() === '%') {
      next();
      return n / 100;
    }
    return n;
  };
  const unary = (): number => {
    const base = primary();
    if (peek() === '^') {
      next();
      return Math.pow(base, unary());
    }
    return base;
  };
  const multiplicative = (): number => {
    let v = unary();
    while (peek() === '*' || peek() === '/' || peek() === '(') {
      const op = peek() === '(' ? '*' : next();
      const r = unary();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  const additive = (): number => {
    let v = multiplicative();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const r = multiplicative();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  try {
    const v = additive();
    if (i !== tokens.length || !Number.isFinite(v)) return null;
    return v;
  } catch {
    return null;
  }
}

const fmtNum = (n: number) =>
  Math.abs(n) >= 1e12 || (Math.abs(n) < 1e-6 && n !== 0) ? n.toExponential(4) : String(Math.round(n * 1e8) / 1e8);

function calculatorTool(input: string): ToolReply | null {
  let t = input.toLowerCase().trim();
  // "15% of 200"
  const pct = t.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)/);
  if (pct) {
    const v = (parseFloat(pct[1]) / 100) * parseFloat(pct[2]);
    return { response: `${pct[1]}% of ${pct[2]} is ${fmtNum(v)}.`, skill: 'Calculator' };
  }
  const hasMathCue = /^(?:what(?:'s| is)|calculate|compute|work out|solve|how much is)\b/.test(t);
  t = t
    .replace(/^(?:what(?:'s| is)|calculate|compute|work out|solve|how much is)\s+/, '')
    .replace(/[?=!]+\s*$/, '')
    .replace(/\bsquare root of\b/g, 'sqrt ')
    .replace(/\b(\d+(?:\.\d+)?)\s+squared\b/g, '$1^2')
    .replace(/\b(\d+(?:\.\d+)?)\s+cubed\b/g, '$1^3')
    .replace(/\bto the power of\b/g, '^')
    .replace(/\b(?:times|multiplied by)\b/g, '*')
    .replace(/[x×]/g, '*')
    .replace(/\b(?:divided by|over)\b/g, '/')
    .replace(/÷/g, '/')
    .replace(/\bplus\b/g, '+')
    .replace(/\b(?:minus|less)\b/g, '-')
    .replace(/,(?=\d{3})/g, '')
    .trim();
  if (!/\d/.test(t) || !/[-+*/^%]|sqrt/.test(t)) return null;
  if (!hasMathCue && /[a-z]{2,}/.test(t.replace(/sqrt/g, ''))) return null;
  const v = evaluate(t);
  if (v === null) return null;
  return { response: `${t.replace(/sqrt\s*/g, '√').replace(/\*/g, '×').replace(/\//g, '÷')} = ${fmtNum(v)}`, skill: 'Calculator', spoken: `That's ${fmtNum(v)}.` };
}

// ---------------------------------------------------------------- unit conversion

const UNITS: Record<string, { dim: string; f: number }> = {
  mm: { dim: 'len', f: 0.001 }, cm: { dim: 'len', f: 0.01 }, m: { dim: 'len', f: 1 }, meter: { dim: 'len', f: 1 }, metre: { dim: 'len', f: 1 },
  km: { dim: 'len', f: 1000 }, kilometer: { dim: 'len', f: 1000 }, kilometre: { dim: 'len', f: 1000 },
  in: { dim: 'len', f: 0.0254 }, inch: { dim: 'len', f: 0.0254 }, inches: { dim: 'len', f: 0.0254 },
  ft: { dim: 'len', f: 0.3048 }, foot: { dim: 'len', f: 0.3048 }, feet: { dim: 'len', f: 0.3048 },
  yd: { dim: 'len', f: 0.9144 }, yard: { dim: 'len', f: 0.9144 }, mile: { dim: 'len', f: 1609.344 }, mi: { dim: 'len', f: 1609.344 },
  g: { dim: 'mass', f: 1 }, gram: { dim: 'mass', f: 1 }, kg: { dim: 'mass', f: 1000 }, kilogram: { dim: 'mass', f: 1000 },
  lb: { dim: 'mass', f: 453.592 }, lbs: { dim: 'mass', f: 453.592 }, pound: { dim: 'mass', f: 453.592 }, oz: { dim: 'mass', f: 28.3495 }, ounce: { dim: 'mass', f: 28.3495 },
  ml: { dim: 'vol', f: 0.001 }, l: { dim: 'vol', f: 1 }, liter: { dim: 'vol', f: 1 }, litre: { dim: 'vol', f: 1 },
  gallon: { dim: 'vol', f: 3.78541 }, gal: { dim: 'vol', f: 3.78541 }, cup: { dim: 'vol', f: 0.24 },
};

function unitKey(u: string): string | null {
  const k = u.toLowerCase().replace(/\.$/, '');
  if (UNITS[k]) return k;
  if (k.endsWith('s') && UNITS[k.slice(0, -1)]) return k.slice(0, -1);
  if (k.endsWith('es') && UNITS[k.slice(0, -2)]) return k.slice(0, -2);
  return null;
}

function conversionTool(input: string): ToolReply | null {
  const m = input.match(/(-?\d+(?:\.\d+)?)\s*°?\s*([a-zA-Z]+)\s+(?:to|in|into)\s+°?([a-zA-Z]+)/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const from = m[2].toLowerCase();
  const to = m[3].toLowerCase();
  const isC = (u: string) => /^(c|celsius|centigrade)$/.test(u);
  const isF = (u: string) => /^(f|fahrenheit)$/.test(u);
  if (isC(from) && isF(to)) return { response: `${n}°C is ${fmtNum(Math.round(((n * 9) / 5 + 32) * 10) / 10)}°F.`, skill: 'Unit converter' };
  if (isF(from) && isC(to)) return { response: `${n}°F is ${fmtNum(Math.round((((n - 32) * 5) / 9) * 10) / 10)}°C.`, skill: 'Unit converter' };
  const a = unitKey(from);
  const b = unitKey(to);
  if (!a || !b || UNITS[a].dim !== UNITS[b].dim) return null;
  const v = (n * UNITS[a].f) / UNITS[b].f;
  return { response: `${n} ${m[2]} is about ${fmtNum(Math.round(v * 1000) / 1000)} ${m[3]}.`, skill: 'Unit converter' };
}

// ---------------------------------------------------------------- time & date

function timeTool(input: string): ToolReply | null {
  const t = input.toLowerCase();
  if (/\bwhat(?:'s| is)? (?:the )?time\b|\btime is it\b/.test(t)) {
    return { response: `It's ${fmtTime(Date.now())}.`, skill: 'Clock' };
  }
  if (/\bwhat(?:'s| is)? (?:the |today'?s )?date\b|\bwhat day is (?:it|today)\b|\btoday'?s date\b/.test(t)) {
    const d = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return { response: `Today is ${d}.`, skill: 'Calendar' };
  }
  const until = t.match(/how many days (?:until|till|to|before) (.+?)\??$/);
  if (until) {
    const target = new Date(until[1].replace(/\b(\d+)(st|nd|rd|th)\b/, '$1'));
    if (!Number.isNaN(target.getTime())) {
      if (!/\b\d{4}\b/.test(until[1])) target.setFullYear(new Date().getFullYear());
      if (target.getTime() < Date.now()) target.setFullYear(target.getFullYear() + 1);
      const days = Math.ceil((target.getTime() - Date.now()) / 86400000);
      return { response: `${days} day${days === 1 ? '' : 's'} until ${target.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.`, skill: 'Calendar' };
    }
  }
  return null;
}

// ---------------------------------------------------------------- memory, notes, to-dos, journal

function listTool(input: string): ToolReply | null {
  const t = input.trim();

  // Memories about the user
  const remember = t.match(/^(?:please\s+)?remember(?: that)?\s+(.+)$/i);
  if (remember && !/^(?:me|when|what|how|if)\b/i.test(remember[1])) {
    const text = clean(remember[1].replace(/\bmy\b/gi, 'my').replace(/\bI am\b/g, 'I am'));
    const profile = loadUserProfile();
    profile.facts = [...profile.facts, { id: uid(), text, at: Date.now() }].slice(-50);
    saveUserProfile(profile);
    return { response: `Got it. I'll remember that ${text.replace(/\bmy\b/gi, 'your').replace(/\bI(?:'m| am)\b/g, "you're")}.`, skill: 'Memory' };
  }
  const myName = t.match(/^(?:my name is|call me)\s+([A-Za-z][\w' -]{0,30})$/i);
  if (myName) {
    const name = clean(myName[1]);
    updateUserProfile({ name });
    return { response: `Nice to meet you properly, ${name}. I'll call you that from now on.`, skill: 'Memory' };
  }
  if (/\bwhat(?:'s| is) my name\b/i.test(t)) {
    const name = loadUserProfile().name;
    return { response: name ? `You're ${name}.` : "You haven't told me yet. Say \"my name is …\" and I'll remember.", skill: 'Memory' };
  }
  if (/\bwhat do you (?:know|remember) about me\b|\bwhat have i told you\b|\bwhat do you remember\b/i.test(t)) {
    const p = loadUserProfile();
    const lines = [
      p.name && `Your name is ${p.name}.`,
      p.occupation && `You're ${p.occupation}.`,
      p.interests && `You're into ${p.interests}.`,
      p.goals && `You wanted my help with ${p.goals}.`,
      ...p.facts.map((f) => `• ${f.text}`),
    ].filter(Boolean);
    return {
      response: lines.length
        ? `Here's what I know about you:\n${lines.join('\n')}\n\nSay "forget everything about me" if you'd like me to wipe it.`
        : "I don't know much about you yet. Just tell me about yourself as we chat and I'll pick things up.",
      skill: 'Memory',
    };
  }
  if (/\bforget (?:everything|all) about me\b/i.test(t)) {
    const p = loadUserProfile();
    saveUserProfile({ facts: [], onboardedAt: p.onboardedAt });
    return { response: "Done. I've forgotten everything you told me about yourself.", skill: 'Memory' };
  }
  const forget = t.match(/^forget (?:that\s+)?(.+)$/i);
  if (forget) {
    const q = forget[1].toLowerCase();
    const p = loadUserProfile();
    const before = p.facts.length;
    p.facts = p.facts.filter((f) => !f.text.toLowerCase().includes(q) && !q.includes(f.text.toLowerCase()));
    saveUserProfile(p);
    return { response: before > p.facts.length ? "Okay, I've forgotten that." : "I couldn't find that in what I remember.", skill: 'Memory' };
  }

  // Notes
  const note = t.match(/^(?:take a note|make a note|note(?: down)?|write down|save (?:a )?note)[:,]?\s+(?:that\s+)?(.+)$/i);
  if (note) {
    const notes = load<Item[]>(NOTES_KEY, []);
    notes.push({ id: uid(), text: clean(note[1]), at: Date.now() });
    save(NOTES_KEY, notes.slice(-200));
    return { response: `Noted: "${clean(note[1])}".`, skill: 'Notes' };
  }
  if (/\b(?:show|read|list|what are) (?:me )?my notes\b|^my notes\??$/i.test(t)) {
    const notes = load<Item[]>(NOTES_KEY, []);
    if (!notes.length) return { response: 'You have no notes yet. Say "take a note: …" to add one.', skill: 'Notes' };
    return {
      response: `Your notes:\n${notes.slice(-15).map((n) => `• ${n.text} (${fmtDate(n.at)})`).join('\n')}`,
      spoken: `You have ${notes.length} note${notes.length === 1 ? '' : 's'}. They're on screen.`,
      skill: 'Notes',
    };
  }
  if (/\b(?:delete|clear|erase) (?:all )?my notes\b/i.test(t)) {
    save(NOTES_KEY, []);
    return { response: 'All your notes are cleared.', skill: 'Notes' };
  }

  // To-do list
  const addTodo =
    t.match(/^add\s+(.+?)\s+to\s+(?:my\s+)?(?:to-?do(?:\s+list)?|todos|list|shopping list|tasks?)$/i) ||
    t.match(/^(?:to-?do|task)[:,]\s*(.+)$/i);
  if (addTodo) {
    const todos = load<Item[]>(TODOS_KEY, []);
    const items = addTodo[1].split(/\s*(?:,|\band\b)\s*/).map(clean).filter(Boolean);
    items.forEach((text) => todos.push({ id: uid(), text, at: Date.now() }));
    save(TODOS_KEY, todos);
    return { response: `Added ${items.map((i) => `"${i}"`).join(', ')} to your list. You have ${todos.filter((x) => !x.done).length} thing${todos.length === 1 ? '' : 's'} to do.`, skill: 'To-do list' };
  }
  if (/\b(?:show|read|what(?:'s| is) on|list) (?:me )?my (?:to-?do(?:\s+list)?|todos|list|tasks)\b|^my (?:to-?do(?:\s+list)?|list|tasks)\??$|\bwhat do i (?:need|have) to do\b/i.test(t)) {
    const todos = load<Item[]>(TODOS_KEY, []).filter((x) => !x.done);
    if (!todos.length) return { response: 'Your to-do list is empty. Say "add … to my list" to add something.', skill: 'To-do list' };
    return { response: `On your list:\n${todos.map((x, i) => `${i + 1}. ${x.text}`).join('\n')}`, skill: 'To-do list' };
  }
  const done = t.match(/^(?:i(?:'ve| have)? (?:done|finished|completed)|done with|finished|tick off|cross off|remove)\s+(.+?)(?:\s+from my (?:to-?do(?:\s+list)?|list|tasks))?$/i);
  if (done) {
    const todos = load<Item[]>(TODOS_KEY, []);
    const q = clean(done[1]).toLowerCase();
    const num = parseInt(q.replace(/^(?:number|no\.?|#)\s*/, ''), 10);
    const open = todos.filter((x) => !x.done);
    const hit = !Number.isNaN(num) && open[num - 1] ? open[num - 1] : open.find((x) => x.text.toLowerCase().includes(q) || q.includes(x.text.toLowerCase()));
    if (hit) {
      hit.done = true;
      save(TODOS_KEY, todos);
      return { response: `Nice work! Ticked off "${hit.text}".`, skill: 'To-do list' };
    }
  }
  if (/\bclear (?:my )?(?:to-?do(?:\s+list)?|list|tasks)\b/i.test(t)) {
    save(TODOS_KEY, []);
    return { response: 'Your to-do list is cleared.', skill: 'To-do list' };
  }

  // Journal
  const journal = t.match(/^(?:journal|dear diary|diary|log my day|today i felt|i feel(?:ing)?)[:,]?\s+(.+)$/i);
  if (journal && /^(journal|dear diary|diary|log my day)/i.test(t)) {
    const entries = load<Item[]>(JOURNAL_KEY, []);
    entries.push({ id: uid(), text: clean(journal[1]), at: Date.now() });
    save(JOURNAL_KEY, entries.slice(-365));
    return { response: `Saved to your journal for ${fmtDate(Date.now())}. Thanks for sharing that with me.`, skill: 'Journal' };
  }
  if (/\b(?:read|show) (?:me )?my journal\b|\bmy journal entries\b/i.test(t)) {
    const entries = load<Item[]>(JOURNAL_KEY, []);
    if (!entries.length) return { response: 'Your journal is empty. Start with "journal: …".', skill: 'Journal' };
    return {
      response: `Your recent journal entries:\n${entries.slice(-7).map((e) => `• ${fmtDate(e.at)}: ${e.text}`).join('\n')}`,
      spoken: 'Here are your recent journal entries.',
      skill: 'Journal',
    };
  }
  return null;
}

// ---------------------------------------------------------------- entry point

// ---------------------------------------------------------------- equations

/**
 * Exact offline solver for linear and quadratic equations in one variable,
 * e.g. "solve 2x^2 + 3x - 5 = 0" or "solve 3(x - 2) = 12". Shows the working.
 */
function equationTool(input: string): ToolReply | null {
  const m = input.match(/^\s*(?:please\s+)?(?:solve|find x(?: in| if)?|what is x(?: in| if)?)[:\s]+(?:for x[:\s]+)?(.+?=.+?)\s*[?.!]*\s*$/i);
  if (!m) return null;
  const eq = m[1].replace(/×/g, '*').replace(/÷/g, '/').replace(/²/g, '^2').replace(/\s+/g, '');
  const vars = eq.match(/[a-z]/gi);
  if (!vars || new Set(vars.map((v) => v.toLowerCase())).size !== 1 || /sqrt/i.test(eq)) return null;
  const v = vars[0].toLowerCase();
  const [lhs, rhs] = eq.split('=');
  if (!lhs || !rhs || eq.split('=').length !== 2) return null;
  const sub = (side: string, x: number) =>
    evaluate(side.replace(/(\d|\))(?=[a-z(])/gi, '$1*').replace(new RegExp(v, 'gi'), `(${x})`).replace(/\)\(/g, ')*('));
  const f = (x: number) => {
    const a = sub(lhs, x);
    const b = sub(rhs, x);
    return a === null || b === null ? null : a - b;
  };
  const f0 = f(0), f1 = f(1), fm = f(-1), f2 = f(2), f3 = f(-3);
  if ([f0, f1, fm, f2, f3].some((n) => n === null)) return null;
  const c = f0!;
  const a = (f1! + fm!) / 2 - c;
  const b = (f1! - fm!) / 2;
  const fit = (x: number) => a * x * x + b * x + c;
  if (Math.abs(fit(2) - f2!) > 1e-6 || Math.abs(fit(-3) - f3!) > 1e-6) return null; // not linear/quadratic
  const r = (n: number) => fmtNum(n);
  const lines = [`Rearranged so everything is on one side: ${Math.abs(a) > 1e-12 ? `${r(a)}${v}² ` : ''}${b >= 0 ? '+ ' : '- '}${r(Math.abs(b))}${v} ${c >= 0 ? '+ ' : '- '}${r(Math.abs(c))} = 0`.replace(': + ', ': ').replace(': - ', ': -')];
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) return { response: c === 0 ? 'Every value works: both sides are always equal.' : 'There is no solution: the two sides can never be equal.', skill: 'Equation solver' };
    lines.push(`It's linear, so ${v} = ${r(-c)} ÷ ${r(b)}.`, `${v} = ${r(-c / b)}`);
    return { response: lines.join('\n'), spoken: `${v} equals ${r(-c / b)}.`, skill: 'Equation solver' };
  }
  const d = b * b - 4 * a * c;
  lines.push(`It's quadratic: a = ${r(a)}, b = ${r(b)}, c = ${r(c)}.`, `Discriminant b² − 4ac = ${r(d)}.`);
  if (d < -1e-12) {
    const re = -b / (2 * a), im = Math.sqrt(-d) / (2 * Math.abs(a));
    lines.push(`It's negative, so there are no real solutions. Complex: ${v} = ${r(re)} ± ${r(im)}i`);
    return { response: lines.join('\n'), spoken: `No real solutions. The complex ones are ${r(re)} plus or minus ${r(im)} i.`, skill: 'Equation solver' };
  }
  const s1 = (-b + Math.sqrt(Math.max(0, d))) / (2 * a), s2 = (-b - Math.sqrt(Math.max(0, d))) / (2 * a);
  lines.push(`Using ${v} = (−b ± √(b² − 4ac)) ÷ 2a:`);
  lines.push(Math.abs(d) < 1e-12 ? `${v} = ${r(s1)} (a repeated root)` : `${v} = ${r(s1)} or ${v} = ${r(s2)}`);
  return { response: lines.join('\n'), spoken: Math.abs(d) < 1e-12 ? `${v} equals ${r(s1)}.` : `${v} equals ${r(s1)} or ${r(s2)}.`, skill: 'Equation solver' };
}

/** Tries every offline tool; returns null if none applies. */
export function runOfflineTool(input: string): ToolReply | null {
  return timeTool(input) || reminderTool(input) || listTool(input) || conversionTool(input) || equationTool(input) || calculatorTool(input);
}
