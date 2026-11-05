/**
 * Academic & Exam Study Engine with Dual-Core (Online Gemini 2.5 Flash + Offline Heuristics)
 */

export interface ExamStudyResult {
  coreConcept: string;
  stepByStepSolution: string[];
  keyFormulasOrRules: string[];
  commonExamTrap: string;
  mnemonicOrTip: string;
  isOfflineFallback?: boolean;
}

export async function solveExamProblem(
  problemText: string,
  subject: string = 'General'
): Promise<ExamStudyResult> {
  const clean = problemText.trim();

  // Try Online server route first
  try {
    const res = await fetch('/api/study-exam', {
      method: 'POST',
      // Fail fast on weak/captive connections so the offline engine takes over.
      signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        problemText: clean,
        subject,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data && data.stepByStepSolution) {
        return {
          coreConcept: data.coreConcept || 'Fundamental Principle',
          stepByStepSolution: Array.isArray(data.stepByStepSolution)
            ? data.stepByStepSolution
            : [data.stepByStepSolution],
          keyFormulasOrRules: Array.isArray(data.keyFormulasOrRules)
            ? data.keyFormulasOrRules
            : [data.keyFormulasOrRules],
          commonExamTrap: data.commonExamTrap || 'Misreading initial boundary conditions.',
          mnemonicOrTip: data.mnemonicOrTip || 'Work backward from the required target variables.',
          isOfflineFallback: false,
        };
      }
    }
  } catch (err) {
    console.warn('Online study route unavailable, using offline heuristic analysis:', err);
  }

  // Offline Heuristic Breakdown
  return {
    coreConcept: 'First Principles & Structural Decomposition',
    stepByStepSolution: [
      `1. Identify Givens: Extract constraints and variables from "${clean.slice(0, 45)}...".`,
      `2. State Relevant Laws: Formulate the governing equation or historical/literary framework.`,
      `3. Execute Derivation: Eliminate intermediate unknowns step by step.`,
      `4. Verify Units & Dimensional Consistency: Ensure boundaries hold.`,
    ],
    keyFormulasOrRules: [
      'Conservation of Energy / Logical Consistency',
      'Dimensional Analysis: [LHS] == [RHS]',
      'Boundary Conditions: Test extreme limits (0 and infinity)'
    ],
    commonExamTrap: 'Rushing into arithmetic before verifying definitions or units.',
    mnemonicOrTip: 'G.U.E.S.S. Method: Givens, Unknowns, Equations, Substitute, Solve.',
    isOfflineFallback: true,
  };
}

/**
 * Checks if a user's utterance is an exam question or study prompt
 */
export function parseExamStudyIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const examKeywords = [
    'exam', 'test', 'quiz', 'study', 'solve', 'calculate', 'derivative',
    'integral', 'formula', 'theorem', 'prove', 'step by step', 'physics problem',
    'chemistry', 'homework', 'how to solve', 'explain the concept of'
  ];
  return examKeywords.some(k => lower.includes(k));
}
