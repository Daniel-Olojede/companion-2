import React, { useMemo, useState } from 'react';
import { X, CalendarCheck, Wallet, Flame, Layers, Smile, Check, Circle } from 'lucide-react';
import { load, save, TODOS_KEY, listReminders, type Item } from '../services/offlineTools';
import {
  listHabits,
  habitStreak,
  toggleHabitToday,
  listExpenses,
  spendingSince,
  getBudget,
  listCards,
  dueCards,
  listMoods,
} from '../services/lifeTools';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  companionName: string;
  /** Sends a phrase to the companion as if the user typed it. */
  onAsk: (text: string) => void;
}

const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const money = (n: number, cur = '') => `${cur}${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

const Section: React.FC<{ icon: React.ReactNode; title: string; action?: React.ReactNode; children: React.ReactNode }> = ({ icon, title, action, children }) => (
  <section className="rounded-2xl bg-slate-900/60 border border-slate-800 p-3.5">
    <div className="flex items-center justify-between mb-2">
      <h3 className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-cyan-300">
        {icon} {title}
      </h3>
      {action}
    </div>
    {children}
  </section>
);

const Hint: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="text-xs text-slate-400 leading-relaxed">{children}</p>;

/**
 * Everything the companion organises for the user, at a glance: to-dos,
 * reminders, habit streaks, spending, flashcards and mood. Stored on the
 * device, so it all works offline.
 */
export const OrganiserModal: React.FC<Props> = ({ isOpen, onClose, companionName, onAsk }) => {
  const [rev, setRev] = useState(0);
  const refresh = () => setRev((r) => r + 1);

  const data = useMemo(() => {
    if (!isOpen) return null;
    const todos = load<Item[]>(TODOS_KEY, []);
    const budget = getBudget();
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const weekStart = (() => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      return d.getTime();
    })();
    const period = budget ? spendingSince(budget.period === 'week' ? weekStart : monthStart) : spendingSince(monthStart);
    const cur = listExpenses().slice(-1)[0]?.cur || budget?.cur || '';
    const moods = listMoods().slice(-14);
    return {
      todos,
      open: todos.filter((t) => !t.done),
      reminders: listReminders().slice(0, 6),
      habits: listHabits(),
      budget,
      period,
      cur,
      recent: listExpenses().slice(-5).reverse(),
      cards: listCards().length,
      due: dueCards().length,
      moods,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, rev]);

  if (!isOpen || !data) return null;
  const today = dayKey();
  const ask = (q: string) => {
    onClose();
    onAsk(q);
  };
  const toggleTodo = (id: string) => {
    const list = load<Item[]>(TODOS_KEY, []);
    const it = list.find((x) => x.id === id);
    if (it) it.done = !it.done;
    save(TODOS_KEY, list);
    refresh();
  };
  const chip = (label: string, q: string) => (
    <button onClick={() => ask(q)} className="text-[11px] px-2.5 py-1 rounded-full bg-cyan-500/10 text-cyan-200 border border-cyan-500/30 hover:bg-cyan-500/20 transition">
      {label}
    </button>
  );
  const used = data.budget ? Math.min(1, data.period.total / data.budget.amount) : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="w-full sm:max-w-md max-h-[88vh] bg-[#070b16] border border-slate-800 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-3 flex items-start justify-between">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">Works offline</p>
            <h2 className="text-white text-lg font-semibold mt-0.5">My day with {companionName}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 pb-2 flex flex-wrap gap-1.5">
          {chip('Brief me', 'brief me')}
          {chip('Weekly review', 'weekly review')}
          {chip('Focus 25 min', 'start a focus session')}
          {chip('Breathe', 'breathe with me')}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3" style={{ touchAction: 'pan-y' }}>
          <Section icon={<CalendarCheck className="w-3.5 h-3.5" />} title={`To-do · ${data.open.length} open`}>
            {data.todos.length === 0 ? (
              <Hint>Say "add milk and bread to my list".</Hint>
            ) : (
              <ul className="space-y-1">
                {[...data.open, ...data.todos.filter((t) => t.done).slice(-3)].slice(0, 12).map((t) => (
                  <li key={t.id}>
                    <button onClick={() => toggleTodo(t.id)} className="w-full flex items-center gap-2 text-left text-sm py-0.5">
                      {t.done ? <Check className="w-4 h-4 text-cyan-400 shrink-0" /> : <Circle className="w-4 h-4 text-slate-500 shrink-0" />}
                      <span className={t.done ? 'line-through text-slate-500' : 'text-slate-200'}>{t.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {data.reminders.length > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-800 space-y-0.5">
                {data.reminders.map((r) => (
                  <p key={r.id} className="text-xs text-slate-400">
                    <span className="text-slate-300 font-mono">
                      {new Date(r.due).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}
                    </span>{' '}
                    {r.kind === 'timer' ? 'Timer' : r.text.replace(/^Reminder:\s*/, '')}
                  </p>
                ))}
              </div>
            )}
          </Section>

          <Section icon={<Flame className="w-3.5 h-3.5" />} title="Habits">
            {data.habits.length === 0 ? (
              <Hint>Say "add habit drink 8 glasses of water". Tap a habit here to tick it off for today.</Hint>
            ) : (
              <ul className="space-y-1.5">
                {data.habits.map((h) => {
                  const done = h.days.includes(today);
                  return (
                    <li key={h.id}>
                      <button
                        onClick={() => {
                          toggleHabitToday(h.id);
                          navigator.vibrate?.(20);
                          refresh();
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 border text-sm transition ${
                          done ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-100' : 'bg-slate-950/60 border-slate-800 text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {done ? <Check className="w-4 h-4 text-cyan-400" /> : <Circle className="w-4 h-4 text-slate-500" />}
                          {h.name}
                        </span>
                        <span className="font-mono text-xs text-slate-400">🔥 {habitStreak(h)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <Section icon={<Wallet className="w-3.5 h-3.5" />} title={data.budget ? `Spending this ${data.budget.period}` : 'Spending this month'}>
            {data.period.items.length === 0 && !data.budget ? (
              <Hint>Say "I spent 2000 on food". Set a limit with "set my monthly budget to 50000".</Hint>
            ) : (
              <>
                <p className="text-white text-xl font-semibold">
                  {money(data.period.total, data.cur)}
                  {data.budget && <span className="text-slate-500 text-sm font-normal"> / {money(data.budget.amount, data.budget.cur)}</span>}
                </p>
                {data.budget && (
                  <div className="mt-2 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div className={`h-full rounded-full ${used >= 1 ? 'bg-rose-400' : used > 0.8 ? 'bg-amber-300' : 'bg-cyan-400'}`} style={{ width: `${used * 100}%` }} />
                  </div>
                )}
                <div className="mt-2 space-y-0.5">
                  {Object.entries(data.period.byCat)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 5)
                    .map(([c, v]) => (
                      <p key={c} className="flex justify-between text-xs text-slate-300">
                        <span>{c}</span>
                        <span className="font-mono">{money(v, data.cur)}</span>
                      </p>
                    ))}
                </div>
              </>
            )}
          </Section>

          <Section icon={<Layers className="w-3.5 h-3.5" />} title="Flashcards" action={data.due > 0 ? chip(`Quiz me · ${data.due}`, 'quiz me on my flashcards') : undefined}>
            {data.cards === 0 ? (
              <Hint>Say "flashcard: capital of Kenya | Nairobi", or ask me to "make flashcards on photosynthesis" when the brain is ready.</Hint>
            ) : (
              <Hint>
                {data.cards} cards, {data.due} due now. Cards you get right come back less often, so you remember them for longer.
              </Hint>
            )}
          </Section>

          <Section icon={<Smile className="w-3.5 h-3.5" />} title="Mood">
            {data.moods.length === 0 ? (
              <Hint>Say "log mood 7 tired" and I'll track how you've been feeling.</Hint>
            ) : (
              <div className="flex items-end gap-1 h-14" role="img" aria-label="Recent mood check-ins">
                {data.moods.map((m) => (
                  <div key={m.id} className="flex-1 flex flex-col items-center justify-end h-full" title={`${new Date(m.at).toLocaleDateString()}: ${m.score}/10 ${m.word}`}>
                    <div className="w-full max-w-[14px] rounded-t bg-cyan-400/70" style={{ height: `${m.score * 10}%` }} />
                  </div>
                ))}
              </div>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
};
