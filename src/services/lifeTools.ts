/**
 * More everyday tools that run entirely on the device with no internet and
 * no AI model: a spending tracker with budgets, habit streaks, mood check-ins,
 * flashcards with spaced repetition (and a quiz mode), focus sessions,
 * guided breathing, coin / dice / random picks, password generator, bill
 * splitting, tips and discounts, BMI, date maths, number bases, word counts,
 * a daily briefing and a weekly review.
 *
 * The AI (cloud or on-device) can also use these by adding hidden
 * [[run:command]] tags to its reply; see ASSISTANT_TOOLS_PROMPT.
 */
import { localHour } from './locale';
import {
  type ToolReply,
  type Item,
  load,
  save,
  uid,
  fmtNum,
  fmtDate,
  TODOS_KEY,
  NOTES_KEY,
  JOURNAL_KEY,
  listReminders,
  addReminder,
  parseDuration,
  humanDuration,
} from './offlineTools';
import { loadUserProfile } from './userProfile';

// ---------------------------------------------------------------- helpers

const SPEND_KEY = 'companion_spending_v1';
const BUDGET_KEY = 'companion_budget_v1';
const HABITS_KEY = 'companion_habits_v1';
const MOOD_KEY = 'companion_moods_v1';
const CARDS_KEY = 'companion_flashcards_v1';

const DAY = 86400000;
const clean = (s: string) => s.trim().replace(/^["'“]|["'”]$/g, '').replace(/[.!]+$/, '').trim();
const dayKey = (t: number = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const startOfDay = (t: number = Date.now()) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const WORD_NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const toNum = (s: string) => WORD_NUM[s.toLowerCase()] ?? parseFloat(s.replace(/,/g, ''));
const randInt = (min: number, max: number) => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return min + (buf[0] % (max - min + 1));
};
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\b(the|a|an|my|of|to)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Rough similarity between two short phrases (0..1). */
function similarity(a: string, b: string): number {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.includes(y) || y.includes(x)) return 0.85;
  const xs = new Set(x.split(' '));
  const ys = y.split(' ');
  const hit = ys.filter((w) => xs.has(w)).length;
  return hit / Math.max(xs.size, ys.length);
}

// ---------------------------------------------------------------- spending

export interface Expense {
  id: string;
  amount: number;
  category: string;
  note: string;
  cur: string;
  at: number;
}

export interface Budget {
  amount: number;
  period: 'week' | 'month';
  cur: string;
}

const CURRENCY_WORDS: Record<string, string> = {
  naira: '₦', ngn: '₦', dollar: '$', dollars: '$', usd: '$', bucks: '$', pound: '£', pounds: '£', gbp: '£', quid: '£',
  euro: '€', euros: '€', eur: '€', cedi: 'GH₵', cedis: 'GH₵', ghs: 'GH₵', shilling: 'KSh', shillings: 'KSh', ksh: 'KSh',
  rand: 'R', zar: 'R', rupee: '₹', rupees: '₹', inr: '₹', yen: '¥', cfa: 'CFA', francs: 'CFA',
};

const CATEGORY_WORDS: [string, RegExp][] = [
  ['Food', /\b(food|lunch|dinner|breakfast|groceries|grocery|snacks?|restaurant|meal|drinks?|coffee|pizza|rice|bread|suya|chicken|shawarma|takeaway|eat)\b/i],
  ['Transport', /\b(taxi|uber|bolt|bus|fuel|petrol|gas|transport|keke|okada|train|fare|ride|parking|flight|car)\b/i],
  ['Bills', /\b(rent|electricity|light bill|nepa|water bill|data|airtime|internet|wifi|bills?|subscription|netflix|spotify|phone)\b/i],
  ['Shopping', /\b(clothes|shoes|shirt|dress|shopping|bag|gift|phone case|cosmetics|makeup|hair)\b/i],
  ['Health', /\b(medicine|drugs|pharmacy|hospital|doctor|clinic|gym|health)\b/i],
  ['Education', /\b(books?|school|fees|tuition|course|class|exam|stationery)\b/i],
  ['Fun', /\b(movies?|cinema|games?|party|club|concert|outing|fun|betting)\b/i],
];

function categorise(what: string): string {
  for (const [name, re] of CATEGORY_WORDS) if (re.test(what)) return name;
  const w = clean(what).split(/\s+/).slice(0, 3).join(' ');
  return w ? w[0].toUpperCase() + w.slice(1) : 'Other';
}

export function listExpenses(): Expense[] {
  return load<Expense[]>(SPEND_KEY, []);
}
export function saveExpenses(list: Expense[]) {
  save(SPEND_KEY, list.slice(-1000));
}
export function getBudget(): Budget | null {
  return load<Budget | null>(BUDGET_KEY, null);
}
const money = (n: number, cur = '') => `${cur}${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const lastCur = () => listExpenses().slice(-1)[0]?.cur || getBudget()?.cur || '';

function periodStart(period: string): { from: number; label: string } {
  const now = new Date();
  if (/today/.test(period)) return { from: startOfDay(), label: 'today' };
  if (/yesterday/.test(period)) return { from: startOfDay() - DAY, label: 'since yesterday' };
  if (/week/.test(period)) {
    const d = new Date(startOfDay());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return { from: d.getTime(), label: 'this week' };
  }
  if (/year/.test(period)) return { from: new Date(now.getFullYear(), 0, 1).getTime(), label: 'this year' };
  if (/all|ever|total/.test(period)) return { from: 0, label: 'in total' };
  return { from: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), label: 'this month' };
}

export function spendingSince(from: number) {
  const items = listExpenses().filter((e) => e.at >= from);
  const total = items.reduce((s, e) => s + e.amount, 0);
  const byCat: Record<string, number> = {};
  items.forEach((e) => (byCat[e.category] = (byCat[e.category] || 0) + e.amount));
  return { items, total, byCat };
}

function budgetLine(): string {
  const b = getBudget();
  if (!b) return '';
  const { total } = spendingSince(periodStart(b.period).from);
  const left = b.amount - total;
  return left >= 0
    ? `You have ${money(left, b.cur)} left of your ${money(b.amount, b.cur)} ${b.period}ly budget.`
    : `Heads up: you're ${money(-left, b.cur)} over your ${money(b.amount, b.cur)} ${b.period}ly budget.`;
}

function spendingTool(t: string): ToolReply | null {
  const spent =
    t.match(/^(?:i\s+(?:just\s+)?)?(?:spent|paid)\s+([$€£₦¥₹]|gh₵|ksh|r)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*([a-z]+)?\s+(?:on|for)\s+(.+)$/i) ||
    t.match(/^(?:log|add|record)\s+(?:an?\s+)?expense[:,]?\s+([$€£₦¥₹]|gh₵|ksh|r)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*([a-z]+)?\s+(?:on|for)?\s*(.+)$/i) ||
    t.match(/^expense[:,]\s*([$€£₦¥₹]|gh₵|ksh|r)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*([a-z]+)?\s+(?:on|for)?\s*(.+)$/i);
  const bought = !spent && t.match(/^i\s+(?:just\s+)?bought\s+(.+?)\s+for\s+([$€£₦¥₹]|gh₵|ksh|r)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*([a-z]+)?$/i);
  if (bought) return spendingTool(`spent ${bought[2] || ''}${bought[3]}${bought[4] || ''} ${bought[5] || ''} on ${bought[1]}`.replace(/\s+/g, ' '));
  if (spent) {
    let amount = parseFloat(spent[2].replace(/,/g, ''));
    if (spent[3]) amount *= 1000;
    let what = spent[5];
    let cur = spent[1] || '';
    const word = spent[4]?.toLowerCase();
    if (word && CURRENCY_WORDS[word]) cur = CURRENCY_WORDS[word];
    else if (word && !['on', 'for'].includes(word)) what = `${spent[4]} ${what}`;
    if (!cur) cur = lastCur();
    if (/^r$/i.test(cur)) cur = 'R';
    if (/^ksh$/i.test(cur)) cur = 'KSh';
    if (/^gh₵$/i.test(cur)) cur = 'GH₵';
    what = clean(what.replace(/\s+(?:today|just now|yesterday)$/i, ''));
    const at = /\byesterday\b/i.test(t) ? Date.now() - DAY : Date.now();
    const e: Expense = { id: uid(), amount, category: categorise(what), note: what, cur, at };
    saveExpenses([...listExpenses(), e]);
    const today = spendingSince(startOfDay()).total;
    return {
      response: `Logged ${money(amount, cur)} on ${what} (${e.category}). That's ${money(today, cur)} spent today. ${budgetLine()}`.trim(),
      skill: 'Spending tracker',
    };
  }

  const budget = t.match(/\bset\s+(?:a\s+|my\s+)?(weekly|monthly)?\s*budget\s+(?:of|to|at|as)?\s*([$€£₦¥₹])?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*([a-z]+)?\s*(?:a|per|each|every)?\s*(week|month)?/i);
  if (budget) {
    let amount = parseFloat(budget[3].replace(/,/g, ''));
    if (budget[4]) amount *= 1000;
    const period: Budget['period'] = /week/i.test(`${budget[1] || ''} ${budget[6] || ''}`) ? 'week' : 'month';
    const w = budget[5]?.toLowerCase();
    const cur = budget[2] || (w && CURRENCY_WORDS[w]) || lastCur();
    save(BUDGET_KEY, { amount, period, cur } as Budget);
    return { response: `Your ${period}ly budget is now ${money(amount, cur)}. ${budgetLine()}`, skill: 'Spending tracker' };
  }
  if (/\b(?:remove|clear|delete|cancel)\s+(?:my\s+)?budget\b/i.test(t)) {
    save(BUDGET_KEY, null);
    return { response: 'Budget removed.', skill: 'Spending tracker' };
  }

  if (/\b(?:undo|delete|remove)\s+(?:my\s+|the\s+)?last\s+(?:expense|spend(?:ing)?|purchase)\b/i.test(t)) {
    const list = listExpenses();
    const last = list.pop();
    if (!last) return { response: "There's nothing to undo.", skill: 'Spending tracker' };
    saveExpenses(list);
    return { response: `Removed ${money(last.amount, last.cur)} on ${last.note}.`, skill: 'Spending tracker' };
  }
  if (/\b(?:clear|reset|delete)\s+(?:all\s+)?(?:my\s+)?(?:spending|expenses)\b/i.test(t)) {
    saveExpenses([]);
    return { response: 'Your spending history is cleared.', skill: 'Spending tracker' };
  }

  if (
    /\bhow much (?:have i|did i|i(?:'ve| have)?|i) (?:spent|spend)\b|\bmy (?:spending|expenses)\b|\b(?:spending|expense) (?:summary|report)\b|\bwhere (?:is|did) my money go\b|\bmy budget\b/i.test(t)
  ) {
    const { from, label } = periodStart(t.toLowerCase());
    const { items, total, byCat } = spendingSince(from);
    const cur = lastCur();
    if (!items.length) {
      return {
        response: `You haven't logged any spending ${label}. Just tell me "I spent 2000 on food" and I'll keep track. ${budgetLine()}`.trim(),
        skill: 'Spending tracker',
      };
    }
    const cats = Object.entries(byCat)
      .sort((a, b) => b[1] - a[1])
      .map(([c, v]) => `• ${c}: ${money(v, cur)} (${Math.round((v / total) * 100)}%)`)
      .join('\n');
    const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
    return {
      response: `You've spent ${money(total, cur)} ${label} across ${plural(items.length, 'purchase')}.\n${cats}\n${budgetLine()}`.trim(),
      spoken: `You've spent ${money(total, cur)} ${label}. Most of it went on ${top[0].toLowerCase()}. ${budgetLine()}`.trim(),
      skill: 'Spending tracker',
    };
  }
  return null;
}

// ---------------------------------------------------------------- habits

export interface Habit {
  id: string;
  name: string;
  created: number;
  days: string[];
}

export function listHabits(): Habit[] {
  return load<Habit[]>(HABITS_KEY, []);
}
export function saveHabits(list: Habit[]) {
  save(HABITS_KEY, list);
}

export function habitStreak(h: Habit): number {
  const set = new Set(h.days);
  let t = Date.now();
  if (!set.has(dayKey(t))) t -= DAY; // today isn't over yet
  let n = 0;
  while (set.has(dayKey(t))) {
    n++;
    t -= DAY;
  }
  return n;
}

export function toggleHabitToday(id: string): Habit | null {
  const list = listHabits();
  const h = list.find((x) => x.id === id);
  if (!h) return null;
  const k = dayKey();
  h.days = h.days.includes(k) ? h.days.filter((d) => d !== k) : [...h.days, k].slice(-400);
  saveHabits(list);
  return h;
}

function findHabit(q: string): Habit | undefined {
  let best: Habit | undefined;
  let score = 0;
  for (const h of listHabits()) {
    const s = similarity(q, h.name);
    if (s > score) {
      score = s;
      best = h;
    }
  }
  return score >= 0.5 ? best : undefined;
}

function habitTool(t: string): ToolReply | null {
  const add = t.match(/^(?:add|start|track|create|begin|new)\s+(?:a\s+)?(?:new\s+)?(?:daily\s+)?habit(?:\s+of|\s+to|:|,)?\s+(.+)$/i) || t.match(/^(?:track|start tracking)\s+(?:my\s+)?(.+?)\s+(?:every ?day|daily|as a habit)$/i);
  if (add) {
    const name = clean(add[1]).replace(/^(?:to|of)\s+/i, '');
    if (findHabit(name)?.name.toLowerCase() === name.toLowerCase()) return { response: `You're already tracking "${name}".`, skill: 'Habits' };
    saveHabits([...listHabits(), { id: uid(), name, created: Date.now(), days: [] }]);
    return { response: `New habit: "${name}". When you've done it, just tell me "I did ${name}" and I'll keep your streak going.`, skill: 'Habits' };
  }
  const remove = t.match(/^(?:remove|delete|stop tracking|drop)\s+(?:the\s+|my\s+)?habit\s+(.+)$/i);
  if (remove) {
    const h = findHabit(remove[1]);
    if (!h) return { response: "I couldn't find that habit.", skill: 'Habits' };
    saveHabits(listHabits().filter((x) => x.id !== h.id));
    return { response: `Stopped tracking "${h.name}".`, skill: 'Habits' };
  }
  if (/\bmy habits\b|\bhabit (?:streaks?|tracker|progress)\b|\bhow are my habits\b|\bmy streaks?\b/i.test(t)) {
    const list = listHabits();
    if (!list.length) return { response: 'You\'re not tracking any habits yet. Say "add habit drink 8 glasses of water" to start one.', skill: 'Habits' };
    const today = dayKey();
    const lines = list.map((h) => `${h.days.includes(today) ? '✓' : '○'} ${h.name}: ${plural(habitStreak(h), 'day')} streak`);
    const left = list.filter((h) => !h.days.includes(today)).length;
    return {
      response: `Your habits:\n${lines.join('\n')}\n\n${left ? `${plural(left, 'habit')} still to do today.` : 'All done for today, nice!'}`,
      spoken: left ? `You've got ${plural(left, 'habit')} left for today. Your streaks are on screen.` : 'All your habits are done today. Nice work!',
      skill: 'Habits',
    };
  }
  // Check-in: only claims the message if it names a habit that exists.
  const did = t.match(/^(?:i\s+(?:just\s+)?(?:did|done|have done|'ve done|completed|finished)|done|did|completed|checked? in|mark)\s+(?:my\s+|the\s+)?(.+?)(?:\s+(?:today|as done|done))?$/i);
  if (did && listHabits().length) {
    const h = findHabit(did[1]);
    if (h) {
      if (h.days.includes(dayKey())) return { response: `"${h.name}" is already ticked off for today. Streak: ${plural(habitStreak(h), 'day')}.`, skill: 'Habits' };
      const u = toggleHabitToday(h.id)!;
      const s = habitStreak(u);
      const cheer = s >= 30 ? "That's a whole month. Seriously impressive." : s >= 7 ? "A full week or more, you're on fire." : s >= 3 ? 'Keep it rolling.' : 'Nice start.';
      return { response: `Ticked off "${h.name}". ${plural(s, 'day')} in a row. ${cheer}`, skill: 'Habits' };
    }
  }
  return null;
}

// ---------------------------------------------------------------- mood

export interface MoodEntry {
  id: string;
  score: number;
  word: string;
  at: number;
}

const MOOD_WORDS: [RegExp, number][] = [
  [/\b(amazing|fantastic|ecstatic|awesome|wonderful|excellent|great)\b/i, 9],
  [/\b(happy|good|glad|excited|grateful|joyful|cheerful)\b/i, 8],
  [/\b(fine|okay|ok|alright|calm|chill|relaxed|content)\b/i, 6],
  [/\b(meh|bored|tired|so-so|blah|confused)\b/i, 5],
  [/\b(stressed|anxious|worried|nervous|frustrated|annoyed|lonely)\b/i, 4],
  [/\b(sad|down|upset|angry|hurt|low)\b/i, 3],
  [/\b(terrible|awful|depressed|miserable|horrible|hopeless)\b/i, 2],
];

export function listMoods(): MoodEntry[] {
  return load<MoodEntry[]>(MOOD_KEY, []);
}

function moodTool(t: string): ToolReply | null {
  const log = t.match(/^(?:log|track|record|save)\s+(?:my\s+)?mood(?:\s+as|:|,)?\s+(.+)$/i) || t.match(/^(?:my mood is|mood:|mood check[- ]?in:?|rate my mood)\s*(.+)$/i);
  if (log) {
    const body = clean(log[1]);
    const n = body.match(/\b(10|[1-9])(?:\s*(?:\/|out of)\s*10)?\b/);
    let score = n ? parseInt(n[1], 10) : 0;
    if (!score) for (const [re, s] of MOOD_WORDS) if (re.test(body)) { score = s; break; }
    if (!score) score = 5;
    const word = body.replace(/\b(10|[1-9])(?:\s*(?:\/|out of)\s*10)?\b/, '').trim() || (score >= 7 ? 'good' : score >= 5 ? 'okay' : 'low');
    save(MOOD_KEY, [...listMoods(), { id: uid(), score, word, at: Date.now() }].slice(-500));
    const reply = score >= 8 ? "Love that. I'll remember today was a good one." : score >= 5 ? 'Noted. Thanks for checking in.' : "I'm sorry it's a rough one. I've noted it. Want to talk about it, or try a quick breathing exercise?";
    return { response: `Mood logged: ${score}/10 (${word}). ${reply}`, skill: 'Mood check-in' };
  }
  if (/\bhow (?:has|have|is|was) my moods?(?: been)?\b|\bmy mood (?:history|log|trend|this week)\b|\bmood (?:history|trend|report)\b/i.test(t)) {
    const recent = listMoods().filter((m) => m.at > Date.now() - 14 * DAY);
    if (!recent.length) return { response: 'You haven\'t logged a mood lately. Say "log mood 7" or "my mood is tired" any time.', skill: 'Mood check-in' };
    const avg = recent.reduce((s, m) => s + m.score, 0) / recent.length;
    const lines = recent.slice(-10).map((m) => `• ${fmtDate(m.at)}: ${m.score}/10 ${m.word}`);
    const half = Math.floor(recent.length / 2);
    const trend =
      recent.length >= 4
        ? (() => {
            const a = recent.slice(0, half).reduce((s, m) => s + m.score, 0) / half;
            const b = recent.slice(half).reduce((s, m) => s + m.score, 0) / (recent.length - half);
            return b - a > 0.7 ? "and it's been picking up lately" : a - b > 0.7 ? "and it's dipped a bit lately" : "and it's been fairly steady";
          })()
        : '';
    return {
      response: `Over the last two weeks your mood averaged ${avg.toFixed(1)}/10${trend ? `, ${trend}` : ''}.\n${lines.join('\n')}`,
      spoken: `Your mood has averaged ${avg.toFixed(1)} out of 10 over the last two weeks${trend ? `, ${trend}` : ''}.`,
      skill: 'Mood check-in',
    };
  }
  return null;
}

// ---------------------------------------------------------------- flashcards

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  box: number;
  due: number;
  at: number;
}

const BOX_DAYS = [0, 1, 3, 7, 16, 35];

export function listCards(): Flashcard[] {
  return load<Flashcard[]>(CARDS_KEY, []);
}
export function saveCards(list: Flashcard[]) {
  save(CARDS_KEY, list.slice(-2000));
}
export function dueCards(): Flashcard[] {
  const now = Date.now();
  return listCards()
    .filter((c) => c.due <= now)
    .sort((a, b) => a.box - b.box || a.due - b.due);
}
export function addCard(front: string, back: string): Flashcard {
  const c: Flashcard = { id: uid(), front: clean(front), back: clean(back), box: 0, due: Date.now(), at: Date.now() };
  saveCards([...listCards(), c]);
  return c;
}

/** Spaced repetition: right answers move the card to a later box. */
export function gradeCard(id: string, right: boolean) {
  const list = listCards();
  const c = list.find((x) => x.id === id);
  if (!c) return;
  c.box = right ? Math.min(c.box + 1, BOX_DAYS.length - 1) : 0;
  c.due = right ? startOfDay() + BOX_DAYS[c.box] * DAY : Date.now() + 10 * 60000;
  saveCards(list);
}

interface QuizSession {
  cardId: string;
  asked: number;
  right: number;
  last: number;
  seen: string[];
}
let quiz: QuizSession | null = null;

/** True while a flashcard quiz is waiting for the user's answer. */
export function isQuizActive(): boolean {
  if (quiz && Date.now() - quiz.last > 20 * 60000) quiz = null;
  return !!quiz;
}

function nextQuestion(prefix = ''): ToolReply {
  const pool = dueCards().filter((c) => !quiz?.seen.includes(c.id));
  const card = pool[0];
  if (!card || (quiz && quiz.asked >= 15)) {
    const s = quiz;
    quiz = null;
    const later = listCards().filter((c) => c.due > Date.now()).sort((a, b) => a.due - b.due)[0];
    const score = s && s.asked ? `You got ${s.right} out of ${s.asked}. ` : '';
    return {
      response: `${prefix}${prefix ? '\n\n' : ''}That's the end of the quiz. ${score}${later ? `Your next card is due ${fmtDate(later.due)}.` : ''}`.trim(),
      skill: 'Flashcards',
    };
  }
  quiz = quiz
    ? { ...quiz, cardId: card.id, last: Date.now(), seen: [...quiz.seen, card.id] }
    : { cardId: card.id, asked: 0, right: 0, last: Date.now(), seen: [card.id] };
  return {
    response: `${prefix}${prefix ? '\n\n' : ''}Question: ${card.front}\n\n(Answer, or say "skip" or "stop".)`,
    spoken: `${prefix ? `${prefix} ` : ''}Next: ${card.front}`,
    skill: 'Flashcards',
  };
}

function splitCard(body: string): [string, string] | null {
  const parts =
    body.split(/\s*(?:\||=|->|→|;|\banswer:)\s*/i).filter(Boolean).length >= 2
      ? body.split(/\s*(?:\||=|->|→|;|\banswer:)\s*/i)
      : body.includes('?') && body.indexOf('?') < body.length - 1
        ? [body.slice(0, body.indexOf('?') + 1), body.slice(body.indexOf('?') + 1)]
        : body.split(/\s+-\s+|:\s+/);
  const [front, ...rest] = parts.map((p) => p.trim()).filter(Boolean);
  const back = rest.join(' ').trim();
  return front && back ? [front.replace(/^(?:q:|question:)\s*/i, ''), back] : null;
}

function flashcardTool(t: string): ToolReply | null {
  // Answering during a quiz.
  if (isQuizActive()) {
    const card = listCards().find((c) => c.id === quiz!.cardId);
    if (/^(?:stop|end|quit|exit|finish|cancel)(?: (?:the )?(?:quiz|flash ?cards|studying))?$/i.test(t) || !card) {
      const s = quiz!;
      quiz = null;
      return { response: `Quiz stopped. ${s.asked ? `You got ${s.right} out of ${s.asked}.` : ''}`.trim(), skill: 'Flashcards' };
    }
    if (t.length > 160) {
      quiz = null; // they've moved on to something else
      return null;
    }
    quiz!.asked++;
    quiz!.last = Date.now();
    if (/^(?:skip|pass|i don'?t know|no idea|show(?: me)? (?:the )?answer|reveal|dunno|idk)$/i.test(t)) {
      gradeCard(card.id, false);
      return nextQuestion(`The answer is: ${card.back}`);
    }
    const right = similarity(t, card.back) >= 0.6 || norm(card.back).split(' ').length > 4 && similarity(t, card.back) >= 0.4;
    gradeCard(card.id, right);
    if (right) quiz!.right++;
    return nextQuestion(right ? `Correct! ${norm(t) === norm(card.back) ? '' : `(${card.back})`}`.trim() : `Not quite. It's: ${card.back}`);
  }

  const add = t.match(/^(?:make|add|create|new|save)\s+(?:a\s+)?flash ?card[:,]?\s+(.+)$/i) || t.match(/^flash ?card[:,]\s*(.+)$/i);
  if (add) {
    const pair = splitCard(add[1]);
    if (!pair) return { response: 'Give me the question and answer separated by a bar, like "flashcard: capital of Ghana | Accra".', skill: 'Flashcards' };
    addCard(pair[0], pair[1]);
    return { response: `Flashcard saved: "${pair[0]}" → "${pair[1]}". You have ${plural(listCards().length, 'card')}. Say "quiz me" to practise.`, skill: 'Flashcards' };
  }
  if (/^(?:quiz|test) me(?: on (?:my )?(?:flash ?cards|cards))?$|\b(?:study|review|practi[cs]e|revise)\s+(?:my\s+)?flash ?cards\b|^flash ?card quiz$/i.test(t)) {
    if (!listCards().length) {
      if (/^(?:quiz|test) me$/i.test(t)) return null; // let the brain make up a quiz instead
      return { response: 'You have no flashcards yet. Say "flashcard: question | answer" to make one, or ask me to make flashcards on a topic.', skill: 'Flashcards' };
    }
    if (!dueCards().length) {
      const later = listCards().sort((a, b) => a.due - b.due)[0];
      return { response: `You're all caught up! No cards are due. The next one is due ${fmtDate(later.due)}.`, skill: 'Flashcards' };
    }
    quiz = null;
    return nextQuestion(`Let's go. ${plural(dueCards().length, 'card')} due.`);
  }
  if (/\b(?:my|show(?: me)?(?: my)?|list(?: my)?) flash ?cards\b/i.test(t) && !/\b(?:delete|clear|remove)\b/i.test(t)) {
    const list = listCards();
    if (!list.length) return { response: 'You have no flashcards yet. Say "flashcard: question | answer" to add one.', skill: 'Flashcards' };
    return {
      response: `You have ${plural(list.length, 'flashcard')}, ${dueCards().length} due now.\n${list.slice(-15).map((c) => `• ${c.front} → ${c.back}`).join('\n')}`,
      spoken: `You have ${plural(list.length, 'flashcard')}, and ${dueCards().length} are due. Say "quiz me" to practise.`,
      skill: 'Flashcards',
    };
  }
  if (/\b(?:delete|clear|remove)\s+(?:all\s+)?(?:my\s+)?flash ?cards\b/i.test(t)) {
    saveCards([]);
    return { response: 'All flashcards deleted.', skill: 'Flashcards' };
  }
  return null;
}

// ---------------------------------------------------------------- focus & breathing

function focusTool(t: string): ToolReply | null {
  const m =
    t.match(/^(?:start\s+)?(?:a\s+)?(?:focus|pomodoro|deep work|study (?:session|timer|block))\s*(?:session|timer|mode|block)?(?:\s+(?:for|of)\s+(.+))?$/i) ||
    t.match(/^(?:help me\s+)?(?:focus|concentrate|study|work)\s+for\s+(.+)$/i);
  if (!m) return null;
  const asked = m[1] ? parseDuration(m[1]) : null;
  if (m[1] && !asked) return null; // e.g. "study for my exam" is not a timer request
  const ms = asked || 25 * 60000;
  addReminder(`Focus session done (${humanDuration(ms)}). Take a 5 minute break: stand up, drink some water, rest your eyes.`, ms, 'timer');
  return {
    response: `Focus session started: ${humanDuration(ms)}. Put your phone face down, pick one task, and I'll tell you when it's break time. Tip: say "keep the screen on" if you want me visible the whole time.`,
    spoken: `Okay, ${humanDuration(ms)} of focus starts now. I'll tell you when it's break time.`,
    skill: 'Focus timer',
  };
}

function breathingTool(t: string): ToolReply | null {
  if (!/\b(?:breathing exercise|breathe with me|help me (?:breathe|calm down|relax)|calm me down|box breathing|4[- ]7[- ]8|guided breathing|i need to calm down)\b/i.test(t)) return null;
  const four = /4[- ]7[- ]8/.test(t);
  if (four) {
    return {
      response: '4-7-8 breathing. Repeat 4 times:\n1. Breathe in quietly through your nose for 4 seconds.\n2. Hold your breath for 7 seconds.\n3. Breathe out slowly through your mouth for 8 seconds.',
      spoken: "Let's do 4 7 8 breathing. Breathe in through your nose... two... three... four. Hold it... two... three... four... five... six... seven. Now out slowly through your mouth... two... three... four... five... six... seven... eight. Nice. Do that three more times at your own pace.",
      skill: 'Breathing',
    };
  }
  return {
    response: "Box breathing. Let's do four rounds together:\n1. Breathe in for 4 seconds.\n2. Hold for 4.\n3. Breathe out for 4.\n4. Hold for 4.\n\nDrop your shoulders and unclench your jaw. You're okay.",
    spoken: "Okay, let's breathe together. Drop your shoulders. Breathe in... two... three... four. Hold... two... three... four. And out... two... three... four. Hold... two... three... four. Again. In... two... three... four. Hold... two... three... four. Out... two... three... four. Hold... two... three... four. Good. Keep going at that pace for a couple more rounds. You're doing fine.",
    skill: 'Breathing',
  };
}

// ---------------------------------------------------------------- random & passwords

function randomTool(t: string): ToolReply | null {
  if (/\b(?:flip|toss) (?:a |the )?coin\b|^heads or tails\??$/i.test(t)) {
    const r = randInt(0, 1) ? 'Heads' : 'Tails';
    return { response: `${r}!`, skill: 'Coin flip' };
  }
  const dice = t.match(/\broll\s+(?:a\s+|an?\s+|(\d+|two|three|four|five|six)\s+)?(?:dice|die|d(\d+))\b/i) || t.match(/\broll\s+(\d+)d(\d+)\b/i);
  if (dice) {
    const count = Math.min(dice[1] ? toNum(dice[1]) : 1, 20);
    const sides = dice[2] ? Math.min(parseInt(dice[2], 10), 1000) : 6;
    const rolls = Array.from({ length: count }, () => randInt(1, sides));
    const total = rolls.reduce((a, b) => a + b, 0);
    return { response: count > 1 ? `🎲 ${rolls.join(', ')} (total ${total})` : `🎲 You rolled a ${rolls[0]}.`, spoken: count > 1 ? `${rolls.join(', ')}. That's ${total} total.` : `You rolled a ${rolls[0]}.`, skill: 'Dice' };
  }
  const num = t.match(/\b(?:random|pick a|choose a|give me a) number (?:between|from) (-?\d+) (?:and|to) (-?\d+)/i);
  if (num) {
    const a = parseInt(num[1], 10);
    const b = parseInt(num[2], 10);
    return { response: `${randInt(Math.min(a, b), Math.max(a, b))}.`, skill: 'Random' };
  }
  const pick = t.match(/^(?:pick|choose|decide|help me (?:pick|choose|decide))(?:\s+(?:one|for me|between|from))*[:,]?\s+(.+?\s+or\s+.+?)\??$/i);
  if (pick) {
    const options = pick[1].split(/\s*,\s*(?:or\s+)?|\s+or\s+/i).map(clean).filter(Boolean);
    if (options.length >= 2) {
      const choice = options[randInt(0, options.length - 1)];
      return { response: `I pick ${choice}. Final answer.`, skill: 'Decision maker' };
    }
  }
  const pw = t.match(/\b(?:generate|make|create|give me|need)\s+(?:me\s+)?(?:a\s+)?(?:new\s+)?(?:strong\s+|secure\s+|random\s+|good\s+)*password(?:\s+(?:of|with)\s+(\d+))?/i);
  if (pw) {
    const len = Math.min(Math.max(pw[1] ? parseInt(pw[1], 10) : 16, 8), 64);
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?-_';
    const buf = new Uint32Array(len);
    crypto.getRandomValues(buf);
    const p = Array.from(buf, (n) => chars[n % chars.length]).join('');
    return { response: `Here's a strong password (made on your phone, I haven't saved it anywhere):\n${p}`, spoken: "Here's a strong password. It's on screen, and I haven't saved it anywhere.", skill: 'Password generator' };
  }
  return null;
}

// ---------------------------------------------------------------- money & health maths

function moneyMathTool(t: string): ToolReply | null {
  const split = t.match(/\bsplit\s+(?:the\s+)?(?:bill\s+(?:of\s+)?)?([$€£₦¥₹])?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:[a-z]+\s+)?(?:between|among|by|into|for|with)\s+(\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:people|persons|friends|ways|of us)?/i);
  if (split) {
    let total = parseFloat(split[2].replace(/,/g, ''));
    if (split[3]) total *= 1000;
    const n = toNum(split[4]);
    if (n > 0) {
      const each = Math.ceil((total / n) * 100) / 100;
      return { response: `${money(total, split[1] || '')} split ${n} ways is ${money(each, split[1] || '')} each.`, skill: 'Bill splitter' };
    }
  }
  const tip = t.match(/\b(\d+(?:\.\d+)?)\s*%\s*tip\s+(?:on|for)\s+([$€£₦¥₹])?\s*(\d[\d,]*(?:\.\d+)?)/i) || t.match(/\btip\s+(?:of\s+)?(\d+(?:\.\d+)?)\s*%?\s*(?:on|for)\s+([$€£₦¥₹])?\s*(\d[\d,]*(?:\.\d+)?)/i);
  if (tip) {
    const pct = parseFloat(tip[1]);
    const bill = parseFloat(tip[3].replace(/,/g, ''));
    const amt = (bill * pct) / 100;
    const c = tip[2] || '';
    return { response: `A ${pct}% tip on ${money(bill, c)} is ${money(amt, c)}, so ${money(bill + amt, c)} in total.`, skill: 'Tip calculator' };
  }
  const off = t.match(/\b(\d+(?:\.\d+)?)\s*%\s*off\s+(?:of\s+)?([$€£₦¥₹])?\s*(\d[\d,]*(?:\.\d+)?)/i);
  if (off) {
    const pct = parseFloat(off[1]);
    const price = parseFloat(off[3].replace(/,/g, ''));
    const c = off[2] || '';
    return { response: `${pct}% off ${money(price, c)} saves ${money((price * pct) / 100, c)}. You'd pay ${money(price * (1 - pct / 100), c)}.`, skill: 'Discount calculator' };
  }
  if (/\bbmi\b/i.test(t)) {
    const kg = t.match(/(\d+(?:\.\d+)?)\s*(kg|kilos?|kilograms?|lbs?|pounds)/i);
    if (!kg && !/\b(?:my bmi|calculate|work out|check)\b/i.test(t)) return null;
    const cm = t.match(/(\d+(?:\.\d+)?)\s*(cm|centimet(?:er|re)s?|m\b|met(?:er|re)s?)/i);
    const ft = t.match(/(\d)\s*(?:ft|foot|feet|')\s*(\d{1,2})?\s*(?:in|inches|")?/i);
    if (!kg || (!cm && !ft)) return { response: 'Tell me your weight and height, like "my BMI, 70 kg and 175 cm".', skill: 'BMI' };
    const w = /lb|pound/i.test(kg[2]) ? parseFloat(kg[1]) * 0.4536 : parseFloat(kg[1]);
    const h = cm ? (/^c/i.test(cm[2]) ? parseFloat(cm[1]) / 100 : parseFloat(cm[1])) : (parseInt(ft![1], 10) * 12 + (ft![2] ? parseInt(ft![2], 10) : 0)) * 0.0254;
    if (!(h > 0.5 && h < 2.7)) return null;
    const bmi = w / (h * h);
    const band = bmi < 18.5 ? 'underweight' : bmi < 25 ? 'a healthy weight' : bmi < 30 ? 'overweight' : 'in the obese range';
    return { response: `Your BMI is ${bmi.toFixed(1)}, which counts as ${band}. BMI is only a rough guide; it doesn't know about muscle or body shape.`, skill: 'BMI' };
  }
  return null;
}

// ---------------------------------------------------------------- dates, numbers, text

function parseDate(s: string): Date | null {
  const x = s.replace(/\b(\d+)(st|nd|rd|th)\b/gi, '$1').replace(/\bof\b/gi, '').trim();
  const dmy = x.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (dmy) {
    const y = parseInt(dmy[3], 10);
    return new Date(y < 100 ? 2000 + y : y, parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
  }
  const d = new Date(x);
  return Number.isNaN(d.getTime()) ? null : d;
}

function dateTool(t: string): ToolReply | null {
  const dow = t.match(/^what day (?:of the week )?(?:was|is|will be|does|did)\s+(.+?)(?:\s+(?:fall on|land on|be))?\??$/i);
  if (dow && !/\b(today|it)\b/i.test(dow[1])) {
    const d = parseDate(dow[1]);
    if (d) return { response: `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} ${d.getTime() < startOfDay() ? 'was' : 'is'} a ${d.toLocaleDateString(undefined, { weekday: 'long' })}.`, skill: 'Calendar' };
  }
  const age = t.match(/\b(?:how old (?:am i|is (?:someone|a person|he|she|they)|would i be)|age of (?:someone|a person))\s*(?:if|who was|when)?\s*(?:i was\s+|was\s+)?born\s+(?:on|in)?\s*(.+?)\??$/i);
  if (age) {
    const raw = age[1].trim();
    const d = /^\d{4}$/.test(raw) ? new Date(parseInt(raw, 10), 0, 1) : parseDate(raw);
    if (d) {
      const now = new Date();
      let years = now.getFullYear() - d.getFullYear();
      if (!/^\d{4}$/.test(raw) && (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate()))) years--;
      const days = Math.floor((Date.now() - d.getTime()) / DAY);
      return { response: /^\d{4}$/.test(raw) ? `Born in ${raw}, you'd be ${years - 1} or ${years} this year.` : `That's ${years} years old (about ${days.toLocaleString()} days).`, skill: 'Calendar' };
    }
  }
  const ahead = t.match(/\b(?:what(?:'s| is| will be) the date|what date is it|what date will it be)\s+in\s+(\d+)\s+(days?|weeks?|months?)\b|\b(\d+)\s+(days?|weeks?|months?)\s+from\s+(?:now|today)\b/i);
  if (ahead) {
    const n = parseInt(ahead[1] || ahead[3], 10);
    const unit = (ahead[2] || ahead[4]).toLowerCase();
    const d = new Date();
    if (unit.startsWith('day')) d.setDate(d.getDate() + n);
    else if (unit.startsWith('week')) d.setDate(d.getDate() + n * 7);
    else d.setMonth(d.getMonth() + n);
    return { response: `${n} ${unit} from today is ${d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`, skill: 'Calendar' };
  }
  const between = t.match(/\bhow many days (?:between|from)\s+(.+?)\s+(?:and|to|until)\s+(.+?)\??$/i);
  if (between) {
    const a = parseDate(between[1]);
    const b = parseDate(between[2]);
    if (a && b) {
      const n = Math.round(Math.abs(b.getTime() - a.getTime()) / DAY);
      return { response: `There are ${plural(n, 'day')} between those dates (about ${(n / 7).toFixed(1)} weeks).`, skill: 'Calendar' };
    }
  }
  return null;
}

const ROMAN: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];

function numberTool(t: string): ToolReply | null {
  const base = t.match(/\b(?:convert\s+)?(\d+)\s+(?:to|in|into)\s+(binary|hex(?:adecimal)?|octal|roman(?: numerals?)?)\b/i);
  if (base) {
    const n = parseInt(base[1], 10);
    const kind = base[2].toLowerCase();
    if (kind.startsWith('roman')) {
      if (n < 1 || n > 3999) return { response: 'Roman numerals only go from 1 to 3999.', skill: 'Number converter' };
      let r = '';
      let v = n;
      for (const [k, s] of ROMAN) while (v >= k) { r += s; v -= k; }
      return { response: `${n} in Roman numerals is ${r}.`, skill: 'Number converter' };
    }
    const radix = kind.startsWith('bin') ? 2 : kind.startsWith('hex') ? 16 : 8;
    return { response: `${n} in ${kind.replace(/adecimal/, '')} is ${n.toString(radix).toUpperCase()}.`, skill: 'Number converter' };
  }
  const from = t.match(/\b(?:binary|hex(?:adecimal)?|octal)\s+([0-9a-f]+)\s+(?:to|in)\s+decimal\b/i);
  if (from) {
    const radix = /bin/i.test(t) ? 2 : /hex/i.test(t) ? 16 : 8;
    const v = parseInt(from[1], radix);
    if (!Number.isNaN(v)) return { response: `That's ${v} in decimal.`, skill: 'Number converter' };
  }
  return null;
}

function textTool(t: string): ToolReply | null {
  const wc = t.match(/^(?:count (?:the )?words(?: in)?|word count(?: of| for)?|how many words (?:are )?in)[:,]?\s+([\s\S]+)$/i);
  if (wc) {
    const body = wc[1].trim();
    const words = body.split(/\s+/).filter(Boolean).length;
    const chars = body.length;
    const mins = Math.max(1, Math.round(words / 200));
    return { response: `${plural(words, 'word')}, ${plural(chars, 'character')}. About ${plural(mins, 'minute')} to read and ${plural(Math.max(1, Math.round(words / 130)), 'minute')} to say out loud.`, skill: 'Word counter' };
  }
  return null;
}

// ---------------------------------------------------------------- briefing & weekly review

function briefingTool(t: string): ToolReply | null {
  const isMorning = /^(?:good\s*morning|morning|gm)(?:\s+\w+)?[!. ]*$/i.test(t);
  const isBrief = /\b(?:brief me|daily (?:briefing|summary)|my briefing|what(?:'s| is) (?:on )?(?:my|the) (?:day|agenda|schedule|plan)(?: (?:today|like|looking like))?|plan (?:for )?my day|what do i have (?:on )?today|what'?s happening today)\b/i.test(t);
  const isWeek = /\b(?:weekly review|how was my week|review my week|my week in review|week summary)\b/i.test(t);
  if (!isMorning && !isBrief && !isWeek) return null;

  const name = loadUserProfile().name;
  const todos = load<Item[]>(TODOS_KEY, []);
  const open = todos.filter((x) => !x.done);
  const habits = listHabits();
  const today = dayKey();

  if (isWeek) {
    const from = Date.now() - 7 * DAY;
    const spent = spendingSince(from);
    const moods = listMoods().filter((m) => m.at >= from);
    const journal = load<Item[]>(JOURNAL_KEY, []).filter((j) => j.at >= from).length;
    const notes = load<Item[]>(NOTES_KEY, []).filter((j) => j.at >= from).length;
    const doneCount = todos.filter((x) => x.done && x.at >= from).length;
    const habitLines = habits.map((h) => {
      const n = h.days.filter((d) => d >= dayKey(from)).length;
      return `• ${h.name}: ${n}/7 days`;
    });
    const lines = [
      `Your last 7 days${name ? `, ${name}` : ''}:`,
      doneCount || open.length ? `• To-dos: ${doneCount} done, ${open.length} still open` : '',
      spent.items.length ? `• Spending: ${money(spent.total, lastCur())} across ${plural(spent.items.length, 'purchase')}` : '',
      moods.length ? `• Mood: averaged ${(moods.reduce((s, m) => s + m.score, 0) / moods.length).toFixed(1)}/10 over ${plural(moods.length, 'check-in')}` : '',
      journal ? `• Journal: ${plural(journal, 'entry')}`.replace('entrys', 'entries') : '',
      notes ? `• Notes: ${plural(notes, 'new note')}` : '',
      ...(habitLines.length ? ['Habits:', ...habitLines] : []),
    ].filter(Boolean);
    if (lines.length === 1) lines.push("Not much logged yet. Try tracking a habit, your spending or your mood, and I'll sum it up for you each week.");
    return { response: lines.join('\n'), spoken: "Here's your week. The details are on screen.", skill: 'Weekly review' };
  }

  const h = localHour();
  const greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const dateStr = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const endToday = startOfDay() + DAY;
  const rem = listReminders().filter((r) => r.due < endToday);
  const pendingHabits = habits.filter((x) => !x.days.includes(today));
  const due = dueCards().length;
  const spentToday = spendingSince(startOfDay()).total;
  const parts: string[] = [`${greet}${name ? `, ${name}` : ''}! It's ${dateStr}.`];
  const spoken: string[] = [parts[0]];
  if (rem.length) {
    parts.push(`Coming up today:\n${rem.map((r) => `• ${new Date(r.due).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} ${r.kind === 'timer' ? 'timer' : r.text.replace(/^Reminder:\s*/, '')}`).join('\n')}`);
    spoken.push(`You've got ${plural(rem.length, 'reminder')} today.`);
  }
  if (open.length) {
    parts.push(`On your list (${open.length}):\n${open.slice(0, 5).map((x, i) => `${i + 1}. ${x.text}`).join('\n')}${open.length > 5 ? '\n…' : ''}`);
    spoken.push(`${plural(open.length, 'thing')} on your to-do list, starting with ${open[0].text}.`);
  }
  if (pendingHabits.length) {
    parts.push(`Habits for today: ${pendingHabits.map((x) => x.name).join(', ')}.`);
    spoken.push(`And ${plural(pendingHabits.length, 'habit')} to keep your streaks going.`);
  }
  if (due) {
    parts.push(`${plural(due, 'flashcard')} due for review. Say "quiz me" when you have five minutes.`);
    spoken.push(`${plural(due, 'flashcard')} are due.`);
  }
  if (spentToday) parts.push(`Spent today: ${money(spentToday, lastCur())}. ${budgetLine()}`.trim());
  else if (getBudget()) parts.push(budgetLine());
  if (parts.length === 1) {
    if (isMorning) return null; // nothing to brief: let the companion just say good morning back
    parts.push('Your day looks clear. Want to add something to your list or set a reminder?');
    spoken.push('Your day looks clear.');
  }
  return { response: parts.join('\n\n'), spoken: spoken.join(' '), skill: 'Daily briefing' };
}

// ---------------------------------------------------------------- AI integration

/** Instructions that let the AI use these tools by adding hidden tags. */
export const ASSISTANT_TOOLS_PROMPT = `You also run the user's on-device organiser. To use it, put [[run:COMMAND]] at the very end of your reply (several tags are fine). COMMAND is a plain command such as:
remind me in 20 minutes to call mum | remind me at 6pm to study | set a timer for 10 minutes | add milk, eggs to my list | take a note: ... | journal: ... | spent 2500 on food | set my monthly budget to 50000 | add habit read 10 pages | I did read 10 pages | log mood 7 tired | flashcard: question | answer | start a focus session for 25 minutes | remember that ...
Use it when the user asks for one of these in any wording, or agrees to your offer (e.g. when they want help memorising something, make 3-8 flashcards). Say briefly what you did; the user never sees the tags. Never use it for things they didn't ask for.`;

/** A compact picture of the user's lists so the AI can plan with them. */
export function organiserSummary(): string {
  const open = load<Item[]>(TODOS_KEY, []).filter((x) => !x.done);
  const rem = listReminders().slice(0, 5);
  const habits = listHabits();
  const today = dayKey();
  const month = spendingSince(periodStart('month').from);
  const mood = listMoods().slice(-1)[0];
  const lines = [
    open.length ? `Open to-dos: ${open.slice(0, 8).map((x) => x.text).join('; ')}` : '',
    rem.length ? `Upcoming reminders: ${rem.map((r) => `${r.text.replace(/^Reminder:\s*/, '')} (${new Date(r.due).toLocaleString()})`).join('; ')}` : '',
    habits.length ? `Habits: ${habits.map((h) => `${h.name} (${habitStreak(h)}-day streak${h.days.includes(today) ? ', done today' : ''})`).join('; ')}` : '',
    month.items.length ? `Spent this month: ${money(month.total, lastCur())}. ${budgetLine()}` : '',
    mood && mood.at > Date.now() - 2 * DAY ? `Latest mood check-in: ${mood.score}/10 ${mood.word}` : '',
    listCards().length ? `Flashcards: ${listCards().length} (${dueCards().length} due)` : '',
  ].filter(Boolean);
  return lines.length ? `The user's organiser right now:\n${lines.join('\n')}` : '';
}

/** Tries every life tool; returns null if none applies. */
export function runLifeTool(input: string): ToolReply | null {
  const t = input.trim().replace(/[.!]+$/, '');
  if (!t) return null;
  return (
    flashcardTool(t) ||
    briefingTool(t) ||
    spendingTool(t) ||
    habitTool(t) ||
    moodTool(t) ||
    focusTool(t) ||
    breathingTool(t) ||
    randomTool(t) ||
    moneyMathTool(t) ||
    dateTool(t) ||
    numberTool(t) ||
    textTool(t)
  );
}
