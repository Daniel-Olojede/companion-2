import React from 'react';
import { BookSkill } from '../types';
import { X, BookOpen, Award, Sparkles } from 'lucide-react';

interface SkillsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  skills: BookSkill[];
  companionName: string;
}

export const SkillsDrawer: React.FC<SkillsDrawerProps> = ({
  isOpen,
  onClose,
  skills,
  companionName,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-5 sm:p-6 shadow-2xl text-slate-100 flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-950 text-cyan-400 border border-cyan-800">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                {companionName}&apos;s Acquired Skills
              </h2>
              <p className="text-xs text-slate-400">
                Skills derived and integrated autonomously from books and literature.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Skills list */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-3 pr-1">
          {skills.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-xs font-mono">
              No literature digested yet. Use &ldquo;Feed Book&rdquo; to expand {companionName}&apos;s capabilities!
            </div>
          ) : (
            skills.map((skill) => (
              <div
                key={skill.id}
                className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800/90 hover:border-cyan-500/50 transition flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span className="font-bold text-sm text-white tracking-wide">
                      {skill.skillName}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                    {skill.learnedAt}
                  </span>
                </div>

                <div className="text-xs text-slate-300">
                  <span className="text-slate-400 font-mono text-[11px] block">
                    Synthesized from: <strong className="text-cyan-300 font-medium">{skill.bookTitle}</strong>
                  </span>
                  <p className="mt-1 text-slate-300 leading-relaxed text-xs">
                    {skill.description}
                  </p>
                </div>

                {skill.signatureInsight && (
                  <div className="mt-1 p-2 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] font-mono text-cyan-200 italic">
                    ✦ &ldquo;{skill.signatureInsight}&rdquo;
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 mt-1">
                  {skill.extractedConcepts.map((concept, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-950/40 text-cyan-300 border border-cyan-800/50"
                    >
                      {concept}
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 mt-3 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
