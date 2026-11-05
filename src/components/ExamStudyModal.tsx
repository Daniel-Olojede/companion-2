import React, { useState } from 'react';
import { GraduationCap, Sparkles, X, CheckCircle, AlertTriangle, Lightbulb, BookOpen } from 'lucide-react';
import { solveExamProblem, ExamStudyResult } from '../services/examStudy';

interface ExamStudyModalProps {
  isOpen: boolean;
  onClose: () => void;
  companionName: string;
}

const SUBJECTS = [
  'General / Cross-Disciplinary',
  'Mathematics & Calculus',
  'Physics & Engineering',
  'Chemistry & Biochemistry',
  'Biology & Medicine',
  'History & Social Sciences',
  'Literature & Philosophy',
  'Law & Jurisprudence',
  'Computer Science & Algorithms'
];

export const ExamStudyModal: React.FC<ExamStudyModalProps> = ({
  isOpen,
  onClose,
  companionName,
}) => {
  const [problemText, setProblemText] = useState('');
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [result, setResult] = useState<ExamStudyResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!problemText.trim() || isLoading) return;

    setIsLoading(true);
    try {
      const data = await solveExamProblem(problemText, subject);
      setResult(data);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-fade-in">
      <div className="relative w-full max-w-xl rounded-2xl bg-slate-950/95 border border-slate-800 p-5 shadow-2xl text-slate-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-950 text-indigo-400 border border-indigo-800/60">
              <GraduationCap className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-wider uppercase font-mono text-white">
                Exam Strategist & Study Solver
              </h2>
              <p className="text-[11px] text-slate-400">
                {companionName} breaks down exam problems, reveals test traps, and derives step-by-step proofs.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 flex-1 overflow-y-auto pr-1">
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Academic Subject:
            </label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-indigo-300 focus:outline-none focus:border-indigo-400"
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Exam Question, Problem, or Theorem to Solve:
            </label>
            <textarea
              rows={3}
              value={problemText}
              onChange={(e) => setProblemText(e.target.value)}
              placeholder="Paste any exam question, calculus problem, chemistry reaction, or essay prompt..."
              className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs sm:text-sm font-mono focus:outline-none focus:border-indigo-400 resize-none"
              required
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!problemText.trim() || isLoading}
              className="px-4 py-2 rounded-xl text-xs font-mono font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md transition flex items-center gap-1.5 disabled:opacity-40"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isLoading ? 'Solving Problem...' : 'Dissect & Solve for Exam'}</span>
            </button>
          </div>

          {/* Structured Solution Breakdown Card */}
          {result && (
            <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3 animate-fade-in shadow-inner text-xs">
              <div>
                <span className="text-[10px] font-mono uppercase text-indigo-400 font-bold block">
                  Core Concept / Underlying Law:
                </span>
                <span className="text-sm font-semibold text-white">{result.coreConcept}</span>
              </div>

              {/* Step-by-Step Breakdown */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-mono uppercase text-slate-400 font-bold block">
                  Step-by-Step Derivation & Solution:
                </span>
                <div className="space-y-1 bg-slate-950/70 p-3 rounded-lg border border-slate-800 font-mono text-[11px] text-slate-200">
                  {result.stepByStepSolution.map((step, idx) => (
                    <div key={idx} className="leading-relaxed">
                      {step}
                    </div>
                  ))}
                </div>
              </div>

              {/* Key Formulas */}
              {result.keyFormulasOrRules.length > 0 && (
                <div>
                  <span className="text-[10px] font-mono uppercase text-cyan-400 font-bold block mb-1">
                    Key Formulas / Rules to Memorize:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {result.keyFormulasOrRules.map((f, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded bg-cyan-950/50 text-cyan-300 border border-cyan-800/60 font-mono text-[11px]"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Common Exam Trap */}
              {result.commonExamTrap && (
                <div className="p-2.5 rounded-lg bg-amber-950/20 border border-amber-900/40 text-amber-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[11px] font-bold block uppercase text-amber-200">
                      Common Exam Trap:
                    </strong>
                    <span className="text-[11px] text-amber-300/90">{result.commonExamTrap}</span>
                  </div>
                </div>
              )}

              {/* Mnemonic / Test Strategy */}
              {result.mnemonicOrTip && (
                <div className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-900/40 text-emerald-300 flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[11px] font-bold block uppercase text-emerald-200">
                      Mnemonic / Strategy Trick:
                    </strong>
                    <span className="text-[11px] text-emerald-300/90">{result.mnemonicOrTip}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="pt-3 mt-3 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-500">
          <span>Trained in STEM, Humanities, Law & Medical curricula</span>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded-lg text-xs font-mono text-slate-300 hover:text-white bg-slate-900 border border-slate-800 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
